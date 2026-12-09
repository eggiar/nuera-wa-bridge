#!/usr/bin/env bash
set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BRIDGE_DIR="$REPO_DIR/wa-bridge"
BRANCH="${WA_BRIDGE_BRANCH:-wa-bridge-prod}"
SERVICE_NAME="${WA_BRIDGE_SERVICE:-nuera-wa-bridge}"
export PATH="/usr/local/bin:$PATH"

cd "$REPO_DIR"

git fetch origin "$BRANCH" --depth=1
LOCAL_SHA="$(git rev-parse HEAD)"
REMOTE_SHA="$(git rev-parse "origin/$BRANCH")"

if [ "$LOCAL_SHA" = "$REMOTE_SHA" ]; then
  echo "[Update] Sudah versi terbaru ($LOCAL_SHA)."
  exit 0
fi

OLD_LOCK_HASH=""
if [ -f "$BRIDGE_DIR/package-lock.json" ]; then
  OLD_LOCK_HASH="$(sha256sum "$BRIDGE_DIR/package-lock.json" | awk '{print $1}')"
fi

echo "[Update] Mengunduh pembaruan dari origin/$BRANCH ($LOCAL_SHA -> $REMOTE_SHA)..."
git reset --hard "origin/$BRANCH"

NEW_LOCK_HASH=""
if [ -f "$BRIDGE_DIR/package-lock.json" ]; then
  NEW_LOCK_HASH="$(sha256sum "$BRIDGE_DIR/package-lock.json" | awk '{print $1}')"
fi

if [ "$OLD_LOCK_HASH" != "$NEW_LOCK_HASH" ]; then
  echo "[Update] package-lock.json berubah, menjalankan npm install --omit=dev..."
  cd "$BRIDGE_DIR"
  npm install --omit=dev
  npm cache clean --force
fi

if systemctl list-unit-files | grep -q "^${SERVICE_NAME}.service"; then
  echo "[Update] Me-restart service $SERVICE_NAME..."
  systemctl restart "$SERVICE_NAME"
fi

echo "[Update] Selesai diperbarui ke $REMOTE_SHA."
