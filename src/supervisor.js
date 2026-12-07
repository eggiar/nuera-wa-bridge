import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const indexPath = path.join(rootDir, 'src', 'index.js');
const pidPath = path.join(rootDir, 'bridge.pid');
const logsDir = path.join(rootDir, 'logs');
const logPath = path.join(logsDir, 'bridge.log');
const oldLogPath = path.join(logsDir, 'bridge.old.log');

const MAX_LOG_BYTES = 5 * 1024 * 1024;
const RESTART_DELAY_MS = 10000;

function formatTimestamp(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

function rotateLogIfNeeded() {
  try {
    if (!fs.existsSync(logPath)) return;
    const stats = fs.statSync(logPath);
    if (stats.size > MAX_LOG_BYTES) {
      fs.rmSync(oldLogPath, { force: true });
      fs.renameSync(logPath, oldLogPath);
    }
  } catch {
    // Ignore rotation errors so logging never crashes the supervisor.
  }
}

function writeLog(line) {
  const formatted = `${formatTimestamp()} ${line}`;
  try {
    fs.mkdirSync(logsDir, { recursive: true });
    rotateLogIfNeeded();
    fs.appendFileSync(logPath, `${formatted}\n`, 'utf8');
  } catch {
    // Ignore file write errors.
  }

  try {
    process.stdout.write(`${formatted}\n`);
  } catch {
    // Ignore stdout errors when running detached/hidden.
  }
}

function attachLineLogger(stream) {
  let buffer = '';
  stream.on('data', (chunk) => {
    buffer += chunk.toString('utf8');
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      if (line.length > 0) {
        writeLog(line);
      }
    }
  });
  stream.on('end', () => {
    const remaining = buffer.trim();
    if (remaining.length > 0) {
      writeLog(remaining);
    }
    buffer = '';
  });
}

function isPidAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function removePidFile() {
  try {
    if (fs.existsSync(pidPath)) {
      const current = fs.readFileSync(pidPath, 'utf8').trim();
      if (current === String(process.pid)) {
        fs.rmSync(pidPath, { force: true });
      }
    }
  } catch {
    // Ignore cleanup errors.
  }
}

function acquireSingleInstanceLock() {
  if (fs.existsSync(pidPath)) {
    const raw = fs.readFileSync(pidPath, 'utf8').trim();
    const existingPid = Number.parseInt(raw, 10);
    if (Number.isInteger(existingPid) && existingPid > 0 && isPidAlive(existingPid)) {
      writeLog(`[Supervisor] NUERA WA Bridge sudah berjalan (PID ${existingPid}). Keluar.`);
      process.exit(0);
    }
  }
  fs.writeFileSync(pidPath, String(process.pid), 'utf8');
}

acquireSingleInstanceLock();

let child = null;
let shuttingDown = false;
let restartTimer = null;

function startChild() {
  if (shuttingDown) return;

  writeLog('[Supervisor] Menjalankan NUERA WA Bridge...');
  child = spawn(process.execPath, [indexPath], {
    cwd: rootDir,
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });

  if (child.stdout) attachLineLogger(child.stdout);
  if (child.stderr) attachLineLogger(child.stderr);

  child.on('exit', (code, signal) => {
    child = null;
    if (shuttingDown) {
      removePidFile();
      process.exit(0);
      return;
    }

    const reason = signal ? `sinyal ${signal}` : `kode ${code ?? 0}`;
    writeLog(`[Supervisor] Bridge berhenti (${reason}). Memulai ulang dalam 10 detik...`);
    restartTimer = setTimeout(() => {
      restartTimer = null;
      startChild();
    }, RESTART_DELAY_MS);
  });

  child.on('error', (err) => {
    writeLog(`[Supervisor] Gagal menjalankan proses bridge: ${err?.message || err}`);
  });
}

function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  writeLog(`[Supervisor] Menerima ${signal}, menghentikan NUERA WA Bridge...`);

  if (restartTimer) {
    clearTimeout(restartTimer);
    restartTimer = null;
  }

  if (child) {
    const activeChild = child;
    const forceKillTimer = setTimeout(() => {
      try {
        activeChild.kill('SIGKILL');
      } catch {
        // Ignore force kill error.
      }
      removePidFile();
      process.exit(0);
    }, 5000);

    activeChild.once('exit', () => {
      clearTimeout(forceKillTimer);
      removePidFile();
      process.exit(0);
    });

    try {
      activeChild.kill('SIGTERM');
    } catch {
      clearTimeout(forceKillTimer);
      removePidFile();
      process.exit(0);
    }
  } else {
    removePidFile();
    process.exit(0);
  }
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

startChild();
