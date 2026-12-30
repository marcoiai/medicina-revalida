#!/usr/bin/env bash
set -Eeuo pipefail

# Copy one PostgreSQL database into another using pg_dump + pg_restore.
#
# Usage (env):
#   SRC_URL='postgresql://user:pass@host:5432/source_db' \
#   DST_URL='postgresql://user:pass@host:5432/target_db' \
#   bash scripts/gcp/postgres_dump_copy.sh
#
# Usage (flags):
#   bash scripts/gcp/postgres_dump_copy.sh \
#     --src-url 'postgresql://user:pass@host:5432/source_db' \
#     --dst-url 'postgresql://user:pass@host:5432/target_db'
#
# Options:
#   --no-clean          Do not drop existing objects in destination first
#   --install-client    Install postgresql-client automatically if missing

SRC_URL="${SRC_URL:-}"
DST_URL="${DST_URL:-}"
CLEAN_DEST=1
INSTALL_CLIENT=0

while [[ $# -gt 0 ]]; do
  case "$1" in
    --src-url)
      SRC_URL="${2:-}"
      shift 2
      ;;
    --dst-url)
      DST_URL="${2:-}"
      shift 2
      ;;
    --no-clean)
      CLEAN_DEST=0
      shift
      ;;
    --install-client)
      INSTALL_CLIENT=1
      shift
      ;;
    -h|--help)
      sed -n '1,40p' "$0"
      exit 0
      ;;
    *)
      echo "[ERROR] Unknown option: $1"
      exit 1
      ;;
  esac
done

if [[ -z "$SRC_URL" || -z "$DST_URL" ]]; then
  echo "[ERROR] SRC_URL and DST_URL are required."
  echo
  echo "Example:"
  echo "  SRC_URL='postgresql://user:pass@host:5432/source_db' \\"
  echo "  DST_URL='postgresql://user:pass@host:5432/target_db' \\"
  echo "  bash scripts/gcp/postgres_dump_copy.sh"
  exit 1
fi

if [[ "$SRC_URL" == "$DST_URL" ]]; then
  echo "[ERROR] Source and destination URLs are identical. Aborting."
  exit 1
fi

need_tool() {
  local tool="$1"
  command -v "$tool" >/dev/null 2>&1
}

install_client_if_needed() {
  if need_tool pg_dump && need_tool pg_restore && need_tool psql; then
    return 0
  fi

  if [[ "$INSTALL_CLIENT" -ne 1 ]]; then
    echo "[ERROR] Missing PostgreSQL client tools (pg_dump/pg_restore/psql)."
    echo "Run again with --install-client, or install postgresql-client manually."
    exit 1
  fi

  if ! command -v apt-get >/dev/null 2>&1; then
    echo "[ERROR] Auto-install supports apt-get environments only."
    exit 1
  fi

  echo "[info] Installing postgresql-client..."
  if command -v sudo >/dev/null 2>&1; then
    sudo apt-get update
    sudo apt-get install -y postgresql-client
  else
    apt-get update
    apt-get install -y postgresql-client
  fi
}

install_client_if_needed

echo "[info] Checking source connection..."
psql "$SRC_URL" -v ON_ERROR_STOP=1 -c "select current_database(), now();" >/dev/null

echo "[info] Checking destination connection..."
psql "$DST_URL" -v ON_ERROR_STOP=1 -c "select current_database(), now();" >/dev/null

echo "[info] Starting copy (pg_dump -> pg_restore)..."
if [[ "$CLEAN_DEST" -eq 1 ]]; then
  pg_dump \
    --format=custom \
    --no-owner \
    --no-privileges \
    "$SRC_URL" \
  | pg_restore \
    --clean \
    --if-exists \
    --no-owner \
    --no-privileges \
    --exit-on-error \
    --dbname="$DST_URL"
else
  pg_dump \
    --format=custom \
    --no-owner \
    --no-privileges \
    "$SRC_URL" \
  | pg_restore \
    --no-owner \
    --no-privileges \
    --exit-on-error \
    --dbname="$DST_URL"
fi

echo "[ok] Copy completed."
