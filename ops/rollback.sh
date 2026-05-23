#!/usr/bin/env bash
set -euo pipefail

APP_ROOT="${APP_ROOT:-/opt/social-work-memory-app}"
RELEASES_DIR="${RELEASES_DIR:-${APP_ROOT}/releases}"
CURRENT_LINK="${CURRENT_LINK:-${APP_ROOT}/current}"
HEALTH_URL="${HEALTH_URL:-http://127.0.0.1:3100/health}"
PM2_CONFIG="${PM2_CONFIG:-${CURRENT_LINK}/ops/pm2.ecosystem.config.cjs}"

current_target="$(readlink "${CURRENT_LINK}" || true)"
previous_release="$(
  find "${RELEASES_DIR}" -mindepth 1 -maxdepth 1 -type d | sort -r | while read -r release; do
    if [[ "${release}" != "${current_target}" ]]; then
      echo "${release}"
      break
    fi
  done
)"

if [[ -z "${previous_release}" ]]; then
  echo "no previous release found in ${RELEASES_DIR}" >&2
  exit 1
fi

ln -sfn "${previous_release}" "${CURRENT_LINK}"
pm2 startOrReload "${PM2_CONFIG}" --env production

curl -fsS "${HEALTH_URL}" >/dev/null
echo "rolled back to: ${previous_release}"
