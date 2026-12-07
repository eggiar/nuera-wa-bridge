const REQUEST_TIMEOUT_MS = 15000;
const ERROR_LOG_COOLDOWN_MS = 5 * 60 * 1000;

export class BridgeApiClient {
  constructor(apiUrl, kioskToken) {
    this.baseUrl = String(apiUrl || '').replace(/\/+$/, '');
    this.kioskToken = String(kioskToken || '');
    this.serverReachable = false;
    this.hadFailure = false;
    this.lastErrorLogAt = new Map();
  }

  logErrorOnce(key, message) {
    const now = Date.now();
    const lastAt = this.lastErrorLogAt.get(key) ?? 0;
    if (now - lastAt >= ERROR_LOG_COOLDOWN_MS) {
      this.lastErrorLogAt.set(key, now);
      console.error(message);
    }
  }

  markSuccess() {
    if (this.hadFailure) {
      console.log('[API] Tersambung kembali ke server.');
      this.hadFailure = false;
      this.lastErrorLogAt.clear();
    }
    this.serverReachable = true;
  }

  markFailure() {
    this.serverReachable = false;
    this.hadFailure = true;
  }

  async post(path, body = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
      const response = await fetch(`${this.baseUrl}${path}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'X-Kiosk-Token': this.kioskToken,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      const contentType = response.headers.get('content-type') || '';
      const isJsonContentType = contentType.toLowerCase().includes('application/json');
      let data = null;
      let jsonValid = false;

      if (isJsonContentType) {
        try {
          data = await response.json();
          jsonValid = true;
        } catch {
          jsonValid = false;
        }
      }

      if (!isJsonContentType || !jsonValid) {
        const displayType = contentType || 'tanpa content-type';
        this.markFailure();
        this.logErrorOnce(
          `non_json:${response.status}:${displayType}`,
          `[API] Server di ${this.baseUrl} tidak menjawab sebagai API NUERA (menerima ${displayType}, HTTP ${response.status}). Periksa "apiUrl" di config.json: harus alamat backend Laravel yang dipakai Portal Admin, diakhiri /api/v1.`
        );
        return null;
      }

      if (!response.ok) {
        this.markFailure();
        if (response.status === 401 || response.status === 403) {
          this.logErrorOnce(
            `auth:${response.status}`,
            '[API] Token kiosk ditolak server. Periksa "kioskToken" di config.json (token perangkat kiosk dari Portal Admin).'
          );
        } else if (response.status === 404) {
          this.logErrorOnce(
            `not_found:${path}`,
            '[API] Endpoint bridge tidak ditemukan di server. Pastikan backend sudah diperbarui (deploy) dan migrasi sudah dijalankan.'
          );
        } else {
          const msg = data?.message || `HTTP ${response.status}`;
          this.logErrorOnce(`http:${response.status}:${path}`, `[API] Gagal ${path}: ${msg}`);
        }
        return null;
      }

      this.markSuccess();
      return data;
    } catch (err) {
      const reason = err?.name === 'AbortError' ? 'timeout 15 detik' : err?.message || String(err);
      this.markFailure();
      this.logErrorOnce(`net:${reason}`, `[API] Kesalahan jaringan pada ${path}: ${reason}`);
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  async heartbeat(payload) {
    return this.post('/kiosk/wa-bridge/heartbeat', payload);
  }

  async claim(limit = 5) {
    const res = await this.post('/kiosk/wa-bridge/claim', { limit });
    return Array.isArray(res?.data) ? res.data : [];
  }

  async report(results) {
    if (!Array.isArray(results) || results.length === 0) return null;
    return this.post('/kiosk/wa-bridge/report', { results });
  }
}
