const REQUEST_TIMEOUT_MS = 15000;

export class BridgeApiClient {
  constructor(apiUrl, kioskToken) {
    this.baseUrl = String(apiUrl || '').replace(/\/+$/, '');
    this.kioskToken = String(kioskToken || '');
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

      const data = await response.json().catch(() => null);
      if (!response.ok) {
        const msg = data?.message || `HTTP ${response.status}`;
        console.error(`[API] Gagal ${path}: ${msg}`);
        return null;
      }

      return data;
    } catch (err) {
      const reason = err?.name === 'AbortError' ? 'timeout 15 detik' : err?.message || String(err);
      console.error(`[API] Kesalahan jaringan pada ${path}: ${reason}`);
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
