#!/usr/bin/env bash
set -Eeuo pipefail

# Redeploy helper for subsequent releases on the same single VM setup.

APP_ROOT="${APP_ROOT:-/var/www/medicina-valida}"
REPO_BRANCH="${REPO_BRANCH:-main}"
APP_DOMAIN="${APP_DOMAIN:-}"

if [[ -z "$APP_DOMAIN" ]]; then
  echo "[ERROR] APP_DOMAIN is required"
  echo "Example: APP_DOMAIN=app.example.com"
  exit 1
fi

if [[ ! -d "$APP_ROOT/current/.git" ]]; then
  echo "[ERROR] Git repo not found at $APP_ROOT/current"
  exit 1
fi

if [[ "$EUID" -eq 0 ]]; then
  SUDO=""
else
  SUDO="sudo"
fi

cd "$APP_ROOT/current"

git fetch --all --prune
git checkout "$REPO_BRANCH"
git pull --ff-only origin "$REPO_BRANCH"

npm ci
cat > .env.production <<EOT
VITE_API_BASE_URL=https://$APP_DOMAIN/api
EOT
npm run build

cd "$APP_ROOT/current/revalida-api"
composer install --no-dev --optimize-autoloader --no-interaction
php artisan migrate --force
php artisan config:cache
php artisan route:cache

$SUDO chown -R www-data:www-data \
  "$APP_ROOT/current/revalida-api/storage" \
  "$APP_ROOT/current/revalida-api/bootstrap/cache" \
  "$APP_ROOT/current/revalida-api/database"

$SUDO chmod -R ug+rwX \
  "$APP_ROOT/current/revalida-api/storage" \
  "$APP_ROOT/current/revalida-api/bootstrap/cache" \
  "$APP_ROOT/current/revalida-api/database"

$SUDO systemctl restart medicina-valida-api
$SUDO systemctl reload nginx

echo "Redeploy concluído: https://$APP_DOMAIN"
