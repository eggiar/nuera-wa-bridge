#!/usr/bin/env bash
set -euo pipefail

REPO_URL="${1:-https://github.com/eggiar/nuera-wa-bridge.git}"
BRANCH="${2:-main}"
BRIDGE_DIR="/opt/nuera-wa-bridge"
export PATH="/usr/local/bin:$PATH"

if ! command -v node >/dev/null 2>&1; then
  echo "[Setup] Menginstall Node.js 22 LTS..."
  ARCH="$(uname -m)"
  case "$ARCH" in
    aarch64|arm64) NODE_ARCH="linux-arm64" ;;
    x86_64|amd64) NODE_ARCH="linux-x64" ;;
    *) echo "Arsitektur $ARCH tidak didukung."; exit 1 ;;
  esac
  NODE_FILE="$(curl -fsSL https://nodejs.org/dist/latest-v22.x/SHASUMS256.txt | grep -o "node-v[^ ]*${NODE_ARCH}.tar.xz" | head -n 1)"
  curl -fsSL "https://nodejs.org/dist/latest-v22.x/${NODE_FILE}" | tar -xJ -C /usr/local --strip-components=1
fi

if [ ! -d "$BRIDGE_DIR/.git" ]; then
  echo "[Setup] Meng-clone $REPO_URL (branch $BRANCH)..."
  git clone --depth=1 --branch "$BRANCH" "$REPO_URL" "$BRIDGE_DIR"
else
  echo "[Setup] Repo sudah ada di $BRIDGE_DIR."
fi

cd "$BRIDGE_DIR"
if [ ! -f "$BRIDGE_DIR/config.json" ]; then
  cp "$BRIDGE_DIR/config.example.json" "$BRIDGE_DIR/config.json"
  echo "[Setup] config.json dibuat dari contoh. WAJIB isi apiUrl dan kioskToken di $BRIDGE_DIR/config.json!"
fi

npm install --omit=dev
npm cache clean --force
chmod +x "$BRIDGE_DIR/update-linux.sh" "$BRIDGE_DIR/install-linux.sh"

cat <<EOF > /etc/systemd/system/nuera-wa-bridge.service
[Unit]
Description=NUERA WA Bridge
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=root
WorkingDirectory=${BRIDGE_DIR}
ExecStart=/usr/local/bin/node ${BRIDGE_DIR}/src/index.js
Restart=always
RestartSec=5
Environment=NODE_ENV=production

[Install]
WantedBy=multi-user.target
EOF

cat <<EOF > /etc/systemd/system/nuera-wa-bridge-update.service
[Unit]
Description=NUERA WA Bridge Auto Update from GitHub
After=network-online.target
Wants=network-online.target

[Service]
Type=oneshot
ExecStart=/usr/bin/env bash ${BRIDGE_DIR}/update-linux.sh
EOF

cat <<EOF > /etc/systemd/system/nuera-wa-bridge-update.timer
[Unit]
Description=Daily update check for NUERA WA Bridge

[Timer]
OnCalendar=*-*-* 02:00:00
RandomizedDelaySec=15m
Persistent=true

[Install]
WantedBy=timers.target
EOF

systemctl daemon-reload
systemctl enable --now nuera-wa-bridge.service
systemctl enable --now nuera-wa-bridge-update.timer

echo "[Setup] Selesai. Cek status dengan: systemctl status nuera-wa-bridge"
