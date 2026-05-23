#!/usr/bin/env bash
set -euo pipefail

DATA_DIR="${DATA_DIR:-/var/lib/social-work-memory-app}"
BACKUP_ROOT="${BACKUP_ROOT:-/var/backups/social-work-memory-app}"
STAMP="$(date +%Y%m%d-%H%M%S)"
BACKUP_DIR="${BACKUP_ROOT}/${STAMP}"

required_files=(
  "question-bank.json"
  "knowledge-base.json"
  "study-store.json"
)

for file in "${required_files[@]}"; do
  if [[ ! -f "${DATA_DIR}/${file}" ]]; then
    echo "missing required data file: ${DATA_DIR}/${file}" >&2
    exit 1
  fi
done

mkdir -p "${BACKUP_DIR}"
for file in "${required_files[@]}"; do
  cp -p "${DATA_DIR}/${file}" "${BACKUP_DIR}/${file}"
done

echo "backup created: ${BACKUP_DIR}"
