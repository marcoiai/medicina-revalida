#!/opt/homebrew/bin/bash
set -Eeuo pipefail

# Cheapest practical setup for this repo on a single GCE e2-micro VM.
# It installs Nginx, PHP, Node, Composer, configures Laravel API as a systemd
# service, serves Vite static build, and enables HTTPS with Certbot.

APP_DOMAIN="${APP_DOMAIN:-}"
LETSENCRYPT_EMAIL="${LETSENCRYPT_EMAIL:-}"
REPO_URL="${REPO_URL:-}"
REPO_BRANCH="${REPO_BRANCH:-main}"
APP_ROOT="${APP_ROOT:-/var/www/medicina-valida}"
BACKEND_PORT="${BACKEND_PORT:-8001}"
SKIP_SSL="${SKIP_SSL:-0}"

GOOGLE_CLIENT_ID="${GOOGLE_CLIENT_ID:-}"
GOOGLE_CLIENT_SECRET="${GOOGLE_CLIENT_SECRET:-}"

if [[ -z "$APP_DOMAIN" ]]; then
  echo "[ERROR] APP_DOMAIN is required"
  echo "Example: APP_DOMAIN=app.example.com"
  exit 1
fi

if [[ "$SKIP_SSL" != "1" && -z "$LETSENCRYPT_EMAIL" ]]; then
  echo "[ERROR] LETSENCRYPT_EMAIL is required when SKIP_SSL!=1"
  echo "Example: LETSENCRYPT_EMAIL=you@example.com"
  exit 1
fi

if [[ "$EUID" -eq 0 ]]; then
  SUDO=""
else
  SUDO="sudo"
fi

log() {
  echo "[bootstrap] $*"
}

upsert_env() {
  local key="$1"
  local value="$2"
  local file="$3"
  local escaped_value

  escaped_value="$(printf '%s' "$value" | sed 's/[|&]/\\&/g')"

  if grep -qE "^${key}=" "$file"; then
    sed -i.bak "s|^${key}=.*|${key}=${escaped_value}|" "$file"
  else
    echo "${key}=${value}" >> "$file"
  fi
}

install_base_packages() {
  log "Installing base packages"
  export DEBIAN_FRONTEND=noninteractive
  $SUDO apt-get update
  $SUDO apt-get install -y \
    ca-certificates curl git unzip jq sqlite3 \
    nginx certbot python3-certbot-nginx \
    php php-cli php-fpm php-mbstring php-xml php-curl php-zip php-bcmath php-intl php-sqlite3 \
    composer
}

install_node_if_needed() {
  local need_node=1

  if command -v node >/dev/null 2>&1; then
    local major
    major="$(node -p 'process.versions.node.split(".")[0]')"
    if [[ "$major" -ge 20 ]]; then
      need_node=0
    fi
  fi

  if [[ "$need_node" -eq 1 ]]; then
    log "Installing Node.js 22 (required for Vite 8)"
    curl -fsSL https://deb.nodesource.com/setup_22.x | $SUDO -E bash -
    $SUDO apt-get install -y nodejs
  fi

  log "Node version: $(node -v)"
  log "NPM version: $(npm -v)"
}

prepare_repo() {
  log "Preparing app directory"
  $SUDO mkdir -p "$APP_ROOT"
  $SUDO chown -R "$USER":"$USER" "$APP_ROOT"

  if [[ -n "$REPO_URL" && ! -d "$APP_ROOT/current/.git" ]]; then
    log "Cloning repository"
    git clone --branch "$REPO_BRANCH" "$REPO_URL" "$APP_ROOT/current"
  fi

  if [[ ! -d "$APP_ROOT/current/revalida-api" ]]; then
    echo "[ERROR] Backend directory not found: $APP_ROOT/current/revalida-api"
    echo "Set REPO_URL or copy project files to $APP_ROOT/current first"
    exit 1
  fi

  if [[ ! -f "$APP_ROOT/current/package.json" ]]; then
    echo "[ERROR] Frontend package.json not found at $APP_ROOT/current"
    exit 1
  fi
}

configure_backend_env() {
  local env_file="$APP_ROOT/current/revalida-api/.env"
  local env_example="$APP_ROOT/current/revalida-api/.env.example"

  if [[ ! -f "$env_file" ]]; then
    cp "$env_example" "$env_file"
  fi

  upsert_env "APP_ENV" "production" "$env_file"
  upsert_env "APP_DEBUG" "false" "$env_file"
  upsert_env "APP_URL" "https://$APP_DOMAIN" "$env_file"

  upsert_env "FRONTEND_URL" "https://$APP_DOMAIN" "$env_file"
  upsert_env "FRONTEND_URL_ALT" "https://$APP_DOMAIN" "$env_file"
  upsert_env "CORS_ALLOWED_ORIGINS" "https://$APP_DOMAIN" "$env_file"

  upsert_env "DB_CONNECTION" "sqlite" "$env_file"
  upsert_env "SESSION_DRIVER" "database" "$env_file"
  upsert_env "CACHE_STORE" "database" "$env_file"
  upsert_env "QUEUE_CONNECTION" "database" "$env_file"

  upsert_env "GOOGLE_REDIRECT_URI" "https://$APP_DOMAIN" "$env_file"

  if [[ -n "$GOOGLE_CLIENT_ID" ]]; then
    upsert_env "GOOGLE_CLIENT_ID" "$GOOGLE_CLIENT_ID" "$env_file"
  fi

  if [[ -n "$GOOGLE_CLIENT_SECRET" ]]; then
    upsert_env "GOOGLE_CLIENT_SECRET" "$GOOGLE_CLIENT_SECRET" "$env_file"
  fi
}

build_and_migrate() {
  log "Installing frontend dependencies and building"
  cd "$APP_ROOT/current"
  npm ci

  cat > .env.production <<EOT
VITE_API_BASE_URL=https://$APP_DOMAIN/api
EOT

  npm run build

  log "Installing backend dependencies"
  cd "$APP_ROOT/current/revalida-api"
  composer install --no-dev --optimize-autoloader --no-interaction

  mkdir -p database
  touch database/database.sqlite

  if ! grep -qE '^APP_KEY=base64:' .env; then
    php artisan key:generate --force
  fi

  php artisan migrate --force
  php artisan config:cache
  php artisan route:cache

  php artisan storage:link || true

  $SUDO chown -R www-data:www-data \
    "$APP_ROOT/current/revalida-api/storage" \
    "$APP_ROOT/current/revalida-api/bootstrap/cache" \
    "$APP_ROOT/current/revalida-api/database"

  $SUDO chmod -R ug+rwX \
    "$APP_ROOT/current/revalida-api/storage" \
    "$APP_ROOT/current/revalida-api/bootstrap/cache" \
    "$APP_ROOT/current/revalida-api/database"
}

install_systemd_service() {
  log "Installing systemd service for Laravel API"

  cat <<EOF_SERVICE | $SUDO tee /etc/systemd/system/medicina-valida-api.service >/dev/null
[Unit]
Description=Medicina Valida Laravel API (artisan serve)
After=network.target

[Service]
Type=simple
User=www-data
Group=www-data
WorkingDirectory=$APP_ROOT/current/revalida-api
ExecStart=/usr/bin/php artisan serve --host=127.0.0.1 --port=$BACKEND_PORT
Restart=always
RestartSec=3
Environment=APP_ENV=production
Environment=HOME=/var/www

[Install]
WantedBy=multi-user.target
EOF_SERVICE

  $SUDO systemctl daemon-reload
  $SUDO systemctl enable --now medicina-valida-api.service
}

install_nginx_config() {
  log "Configuring Nginx"

  cat <<EOF_NGINX | $SUDO tee /etc/nginx/sites-available/medicina-valida >/dev/null
server {
    listen 80;
    listen [::]:80;
    server_name $APP_DOMAIN;

    root $APP_ROOT/current/dist;
    index index.html;

    client_max_body_size 20m;

    location = /api {
        proxy_pass http://127.0.0.1:$BACKEND_PORT/api;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }

    location ^~ /api/ {
        proxy_pass http://127.0.0.1:$BACKEND_PORT;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }

    location / {
        try_files \$uri /index.html;
    }

    location ~ /\. {
        deny all;
    }
}
EOF_NGINX

  $SUDO ln -sf /etc/nginx/sites-available/medicina-valida /etc/nginx/sites-enabled/medicina-valida
  $SUDO rm -f /etc/nginx/sites-enabled/default
  $SUDO nginx -t
  $SUDO systemctl reload nginx
}

enable_ssl_if_needed() {
  if [[ "$SKIP_SSL" == "1" ]]; then
    log "Skipping SSL setup (SKIP_SSL=1)"
    return
  fi

  log "Requesting Let's Encrypt certificate"
  $SUDO certbot --nginx --non-interactive --agree-tos \
    -m "$LETSENCRYPT_EMAIL" \
    -d "$APP_DOMAIN" \
    --redirect
}

print_summary() {
  log "Done"
  echo
  echo "URL: https://$APP_DOMAIN"
  echo "API health check: curl -i https://$APP_DOMAIN/api/questions/summary"
  echo
  echo "Useful commands:"
  echo "  sudo systemctl status medicina-valida-api"
  echo "  sudo journalctl -u medicina-valida-api -f"
  echo "  sudo nginx -t"
  echo "  sudo certbot renew --dry-run"
}

main() {
  install_base_packages
  install_node_if_needed
  prepare_repo
  configure_backend_env
  build_and_migrate
  install_systemd_service
  install_nginx_config
  enable_ssl_if_needed
  print_summary
}

main "$@"
