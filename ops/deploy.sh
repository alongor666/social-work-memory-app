#!/usr/bin/env bash
set -euo pipefail

APP_ROOT="${APP_ROOT:-/opt/social-work-memory-app}"
RELEASES_DIR="${RELEASES_DIR:-${APP_ROOT}/releases}"
CURRENT_LINK="${CURRENT_LINK:-${APP_ROOT}/current}"
DATA_DIR="${DATA_DIR:-/var/lib/social-work-memory-app}"
PUBLIC_PATH="${PUBLIC_PATH:-/}"
HEALTH_URL="${HEALTH_URL:-http://127.0.0.1:3100/health}"
PM2_CONFIG="${PM2_CONFIG:-${CURRENT_LINK}/ops/pm2.ecosystem.config.cjs}"

release_id="$(date +%Y%m%d-%H%M%S)"
release_dir="${RELEASES_DIR}/${release_id}"

npm ci
npm run quality:questions
PUBLIC_PATH="${PUBLIC_PATH}" npm run build

DATA_DIR="${DATA_DIR}" bash "ops/backup-data.sh"

mkdir -p "${release_dir}"
rsync -a --delete \
  --exclude ".git" \
  --exclude ".env" \
  --exclude "data" \
  --exclude "node_modules" \
  --exclude ".playwright-mcp" \
  ./ "${release_dir}/"

(cd "${release_dir}" && npm ci --omit=dev)

ln -sfn "${release_dir}" "${CURRENT_LINK}"
pm2 startOrReload "${PM2_CONFIG}" --env production

curl -fsS "${HEALTH_URL}" >/dev/null
echo "deployed release: ${release_dir}"
