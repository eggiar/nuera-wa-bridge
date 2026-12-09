import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BridgeApiClient } from './api.js';
import { WhatsAppBridge } from './whatsapp.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const configPath = path.join(rootDir, 'config.json');
const authDir = path.join(rootDir, 'auth');

function loadConfig() {
  if (!fs.existsSync(configPath)) {
    console.error('[Konfigurasi] File config.json tidak ditemukan. Salin config.example.json menjadi config.json lalu isi kioskToken.');
    process.exit(1);
  }

  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(configPath, 'utf8'));
  } catch (err) {
    console.error('[Konfigurasi] File config.json tidak valid:', err?.message || err);
    process.exit(1);
  }

  if (!parsed.apiUrl || !String(parsed.kioskToken || '').trim()) {
    console.error('[Konfigurasi] apiUrl dan kioskToken di config.json wajib diisi.');
    process.exit(1);
  }

  return {
    apiUrl: String(parsed.apiUrl).trim(),
    kioskToken: String(parsed.kioskToken).trim(),
    pollSeconds: Math.max(2, Number(parsed.pollSeconds) || 5),
    heartbeatSeconds: Math.max(5, Number(parsed.heartbeatSeconds) || 15),
    minDelayMs: Math.max(500, Number(parsed.minDelayMs) || 1500),
    maxDelayMs: Math.max(1000, Number(parsed.maxDelayMs) || 4000),
  };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function randomDelay(minMs, maxMs) {
  const low = Math.min(minMs, maxMs);
  const high = Math.max(minMs, maxMs);
  return Math.floor(low + Math.random() * (high - low + 1));
}

async function main() {
  const config = loadConfig();
  const api = new BridgeApiClient(config.apiUrl, config.kioskToken);
  const bridge = new WhatsAppBridge(api, authDir);

  // Prevent sending the same claimed outbox id twice during one process run.
  const sentIds = new Set();
  let shuttingDown = false;
  let pollingBusy = false;
  let heartbeatBusy = false;

  console.log('[Bridge] Memulai NUERA WA Bridge...');
  const initialRes = await api.heartbeat(bridge.getStatusPayload());
  if (initialRes !== null) {
    console.log(`[API] Tersambung ke server ${api.baseUrl}.`);
  }
  await bridge.start();

  const heartbeatInterval = setInterval(async () => {
    if (shuttingDown || heartbeatBusy) return;
    heartbeatBusy = true;
    try {
      const groups = await bridge.syncGroups(false);
      const res = await api.heartbeat(bridge.getStatusPayload(groups));
      if (res?.logout === true) {
        await bridge.logoutAndReset();
      } else if (res?.refresh_groups === true && bridge.isConnected()) {
        const freshGroups = await bridge.syncGroups(true);
        if (freshGroups) {
          await api.heartbeat(bridge.getStatusPayload(freshGroups));
        }
      }
    } finally {
      heartbeatBusy = false;
    }
  }, config.heartbeatSeconds * 1000);

  const pollInterval = setInterval(async () => {
    if (shuttingDown || pollingBusy || !bridge.isConnected()) return;
    pollingBusy = true;

    try {
      const items = await api.claim(5);
      if (items.length === 0) return;

      const results = [];
      for (let i = 0; i < items.length; i += 1) {
        if (shuttingDown || !bridge.isConnected()) break;

        const item = items[i];
        if (sentIds.has(item.id)) {
          continue;
        }

        try {
          await bridge.sendMessage(item.target, item.message);
          sentIds.add(item.id);
          results.push({ id: item.id, success: true });
          console.log(`[Kirim] Terkirim ke ${item.target} (ID #${item.id}).`);
        } catch (err) {
          const errMsg = String(err?.message || err || 'Gagal mengirim pesan').slice(0, 300);
          results.push({ id: item.id, success: false, error: errMsg });
          console.error(`[Kirim] Gagal ke ${item.target} (ID #${item.id}): ${errMsg}`);
        }

        if (i < items.length - 1 && !shuttingDown) {
          await sleep(randomDelay(config.minDelayMs, config.maxDelayMs));
        }
      }

      if (results.length > 0) {
        await api.report(results);
      }
    } finally {
      pollingBusy = false;
    }
  }, config.pollSeconds * 1000);

  const handleSignal = async (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`\n[Bridge] Menerima ${signal}, menutup koneksi dengan aman...`);
    clearInterval(heartbeatInterval);
    clearInterval(pollInterval);
    await bridge.shutdown();
    process.exit(0);
  };

  process.on('SIGINT', () => void handleSignal('SIGINT'));
  process.on('SIGTERM', () => void handleSignal('SIGTERM'));
}

main().catch((err) => {
  console.error('[Bridge] Kesalahan fatal:', err);
  process.exit(1);
});
