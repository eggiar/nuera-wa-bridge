import fs from 'node:fs';
import path from 'node:path';
import pino from 'pino';
import makeWASocket, {
  DisconnectReason,
  fetchLatestBaileysVersion,
  useMultiFileAuthState,
} from '@whiskeysockets/baileys';

const BRIDGE_VERSION = '1.0.0';
const SENT_MESSAGE_TTL_MS = 30 * 60 * 1000;
const MAX_STORED_MESSAGES = 500;
const CONNECT_WARMUP_MS = 3000;
const GROUPS_SYNC_INTERVAL_MS = 5 * 60 * 1000;

export class WhatsAppBridge {
  constructor(apiClient, authDir) {
    this.api = apiClient;
    this.authDir = authDir;
    this.sock = null;
    this.state = 'disconnected';
    this.qr = null;
    this.phone = null;
    this.shuttingDown = false;
    this.reconnectAttempts = 0;
    this.reconnectTimer = null;
    this.readyAt = 0;
    this.lastGroupsSyncAt = 0;
    this.sentMessages = new Map();
    this.logger = pino({ level: 'silent' });
  }

  getStatusPayload(groups = undefined) {
    const payload = {
      state: this.state,
      qr: this.state === 'qr' ? this.qr : undefined,
      phone: this.state === 'connected' ? this.phone : undefined,
      version: BRIDGE_VERSION,
    };
    if (Array.isArray(groups)) {
      payload.groups = groups;
    }
    return payload;
  }

  isConnected() {
    return this.state === 'connected' && this.sock !== null;
  }

  async start() {
    if (this.shuttingDown) return;

    fs.mkdirSync(this.authDir, { recursive: true });
    const { state, saveCreds } = await useMultiFileAuthState(this.authDir);
    const { version } = await fetchLatestBaileysVersion();

    const sock = makeWASocket({
      version,
      auth: state,
      logger: this.logger,
      browser: ['NUERA Bridge', 'Desktop', BRIDGE_VERSION],
      printQRInTerminal: false,
      markOnlineOnConnect: false,
      getMessage: async (key) => this.getStoredMessage(key),
    });

    this.sock = sock;
    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', async (update) => {
      if (this.sock !== sock) return;

      const { connection, lastDisconnect, qr } = update;

      if (qr) {
        this.state = 'qr';
        this.qr = qr;
        this.phone = null;
        const res = await this.api.heartbeat(this.getStatusPayload());
        if (res !== null) {
          console.log('[WA] Kode QR baru siap dipindai di Portal Admin.');
        } else {
          console.log('[WA] Kode QR siap, tetapi belum bisa dikirim ke server. Perbaiki koneksi ke server agar QR muncul di Portal Admin.');
        }
      }

      if (connection === 'open') {
        this.state = 'connected';
        this.qr = null;
        this.reconnectAttempts = 0;
        this.readyAt = Date.now() + CONNECT_WARMUP_MS;
        this.lastGroupsSyncAt = 0;
        this.phone = this.extractPhone(sock.user?.id);
        console.log(`[WA] Tersambung sebagai ${this.phone || 'nomor sekolah'}.`);
        const groups = await this.syncGroups(true);
        await this.api.heartbeat(this.getStatusPayload(groups));
      }

      if (connection === 'close') {
        const statusCode = lastDisconnect?.error?.output?.statusCode;
        const isLoggedOut = statusCode === DisconnectReason.loggedOut;

        this.state = 'disconnected';
        this.qr = null;
        this.phone = null;
        this.sock = null;

        if (this.shuttingDown) return;

        if (isLoggedOut) {
          console.log('[WA] Sesi keluar. Menghapus auth dan membuat QR baru...');
          this.clearAuth();
          await this.api.heartbeat(this.getStatusPayload());
          this.scheduleReconnect(1000);
        } else {
          const delayMs = Math.min(30000, 2000 * Math.pow(2, this.reconnectAttempts));
          this.reconnectAttempts += 1;
          console.log(`[WA] Koneksi terputus (kode ${statusCode ?? '-'}). Menyambung ulang dalam ${delayMs / 1000} detik...`);
          await this.api.heartbeat(this.getStatusPayload());
          this.scheduleReconnect(delayMs);
        }
      }
    });
  }

  scheduleReconnect(delayMs) {
    if (this.shuttingDown) return;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = setTimeout(() => {
      this.start().catch((err) => {
        console.error('[WA] Gagal memulai ulang koneksi:', err?.message || err);
        this.scheduleReconnect(10000);
      });
    }, delayMs);
  }

  async syncGroups(force = false) {
    if (!this.isConnected()) return undefined;
    if (!force && Date.now() - this.lastGroupsSyncAt < GROUPS_SYNC_INTERVAL_MS) {
      return undefined;
    }

    try {
      const participating = await this.sock.groupFetchAllParticipating();
      const groups = Object.values(participating || {})
        .map((group) => ({
          id: String(group?.id || '').trim(),
          subject: String(group?.subject || 'Grup Tanpa Nama').trim().slice(0, 120) || 'Grup Tanpa Nama',
          size: Array.isArray(group?.participants) ? group.participants.length : 0,
        }))
        .filter((group) => group.id.endsWith('@g.us'))
        .sort((a, b) => a.subject.localeCompare(b.subject));

      this.lastGroupsSyncAt = Date.now();
      return groups;
    } catch (err) {
      console.error('[WA] Gagal mengambil daftar grup:', err?.message || err);
      return undefined;
    }
  }

  async sendMessage(target, message) {
    if (!this.isConnected()) {
      throw new Error('WhatsApp belum tersambung.');
    }

    const waitMs = this.readyAt - Date.now();
    if (waitMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, waitMs));
      if (!this.isConnected()) {
        throw new Error('WhatsApp terputus sebelum pesan sempat dikirim.');
      }
    }

    const jid = target.endsWith('@g.us') ? target : `${target}@s.whatsapp.net`;
    const sent = await this.sock.sendMessage(jid, { text: message });
    if (sent?.key?.id) {
      this.rememberSentMessage(sent.key.id, sent.message || { conversation: message });
    }
  }

  rememberSentMessage(id, protoMessage) {
    this.pruneSentMessages();
    this.sentMessages.set(id, {
      message: protoMessage,
      createdAt: Date.now(),
    });
  }

  getStoredMessage(key) {
    const id = key?.id;
    if (!id) return undefined;
    this.pruneSentMessages();
    return this.sentMessages.get(id)?.message;
  }

  pruneSentMessages() {
    const cutoff = Date.now() - SENT_MESSAGE_TTL_MS;
    for (const [id, entry] of this.sentMessages.entries()) {
      if (entry.createdAt < cutoff) {
        this.sentMessages.delete(id);
      }
    }
    while (this.sentMessages.size > MAX_STORED_MESSAGES) {
      const oldestKey = this.sentMessages.keys().next().value;
      if (!oldestKey) break;
      this.sentMessages.delete(oldestKey);
    }
  }

  async logoutAndReset() {
    console.log('[WA] Permintaan keluar diterima dari Portal Admin.');
    const activeSock = this.sock;
    this.sock = null;
    this.state = 'disconnected';
    this.qr = null;
    this.phone = null;

    if (activeSock) {
      try {
        await activeSock.logout();
      } catch {
        // Ignore errors if socket is already closing.
      }
    }

    this.clearAuth();
    this.sentMessages.clear();
    this.lastGroupsSyncAt = 0;
    await this.api.heartbeat(this.getStatusPayload());
    this.reconnectAttempts = 0;
    this.scheduleReconnect(1000);
  }

  async shutdown() {
    this.shuttingDown = true;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);

    const activeSock = this.sock;
    this.sock = null;
    this.state = 'disconnected';
    this.qr = null;
    this.sentMessages.clear();
    this.lastGroupsSyncAt = 0;

    if (activeSock) {
      try {
        activeSock.end(undefined);
      } catch {
        // Ignore shutdown errors.
      }
    }

    await this.api.heartbeat(this.getStatusPayload());
  }

  clearAuth() {
    fs.rmSync(path.resolve(this.authDir), { recursive: true, force: true });
  }

  extractPhone(jid) {
    if (!jid) return null;
    return String(jid).split(':')[0].split('@')[0] || null;
  }
}
