#!/usr/bin/env bash
set -Eeuo pipefail

APP_ROOT="${1:-/home/auser/medicina-valida/current}"
HOST_URL="${2:-http://34.133.57.95}"
API_URL="${HOST_URL%/}/api"

upsert() {
  local key="$1"
  local value="$2"
  local file="$3"

  if [[ ! -f "$file" ]]; then
    touch "$file"
  fi

  if grep -qE "^${key}=" "$file"; then
    sed -i "s|^${key}=.*|${key}=${value}|" "$file"
  else
    echo "${key}=${value}" >> "$file"
  fi
}

upsert "VITE_API_BASE_URL" "$API_URL" "$APP_ROOT/.env.production"
upsert "APP_URL" "$HOST_URL" "$APP_ROOT/revalida-api/.env"
upsert "FRONTEND_URL" "$HOST_URL" "$APP_ROOT/revalida-api/.env"
upsert "FRONTEND_URL_ALT" "$HOST_URL" "$APP_ROOT/revalida-api/.env"
upsert "CORS_ALLOWED_ORIGINS" "$HOST_URL" "$APP_ROOT/revalida-api/.env"
upsert "GOOGLE_REDIRECT_URI" "$HOST_URL" "$APP_ROOT/revalida-api/.env"

echo "== FRONTEND ENV =="
cat "$APP_ROOT/.env.production"

echo "== BACKEND ENV =="
grep -E "^(APP_URL|FRONTEND_URL|FRONTEND_URL_ALT|CORS_ALLOWED_ORIGINS|GOOGLE_REDIRECT_URI)=" "$APP_ROOT/revalida-api/.env"

cd "$APP_ROOT"
npm run build

cd "$APP_ROOT/revalida-api"
php artisan config:clear
php artisan route:clear
php artisan config:cache
php artisan route:cache

sudo systemctl restart medicina-valida-api
sudo systemctl reload nginx

echo "== TESTES =="
curl -sS -D - http://127.0.0.1/ -o /dev/null | head -n 12
curl -sS -D - http://127.0.0.1/api/questions/summary -o /dev/null | head -n 14
