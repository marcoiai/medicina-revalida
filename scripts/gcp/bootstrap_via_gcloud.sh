#!/usr/bin/env bash
set -Eeuo pipefail

# One-command deploy helper:
# - Finds VM + zone in GCP project
# - Starts VM if needed
# - SSHes into VM and runs bootstrap script remotely
#
# Usage examples:
#   bash scripts/gcp/bootstrap_via_gcloud.sh \
#     --app-domain 34.123.45.67 \
#     --skip-ssl
#
#   bash scripts/gcp/bootstrap_via_gcloud.sh \
#     --project my-gcp-project \
#     --app-domain app.example.com \
#     --email you@example.com \
#     --repo-url https://github.com/USER/medicina-valida.git \
#     --repo-branch main

PROJECT_OVERRIDE=""
VM_OVERRIDE=""
ZONE_OVERRIDE=""
SSH_USER=""
APP_DOMAIN=""
LETSENCRYPT_EMAIL=""
REPO_URL=""
REPO_BRANCH="main"
APP_ROOT="/var/www/medicina-valida"
BACKEND_PORT="8001"
SKIP_SSL="0"
GOOGLE_CLIENT_ID=""
GOOGLE_CLIENT_SECRET=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    --project)
      PROJECT_OVERRIDE="${2:-}"
      shift 2
      ;;
    --vm)
      VM_OVERRIDE="${2:-}"
      shift 2
      ;;
    --zone)
      ZONE_OVERRIDE="${2:-}"
      shift 2
      ;;
    --ssh-user)
      SSH_USER="${2:-}"
      shift 2
      ;;
    --app-domain)
      APP_DOMAIN="${2:-}"
      shift 2
      ;;
    --email)
      LETSENCRYPT_EMAIL="${2:-}"
      shift 2
      ;;
    --repo-url)
      REPO_URL="${2:-}"
      shift 2
      ;;
    --repo-branch)
      REPO_BRANCH="${2:-}"
      shift 2
      ;;
    --app-root)
      APP_ROOT="${2:-}"
      shift 2
      ;;
    --backend-port)
      BACKEND_PORT="${2:-}"
      shift 2
      ;;
    --skip-ssl)
      SKIP_SSL="1"
      shift
      ;;
    --google-client-id)
      GOOGLE_CLIENT_ID="${2:-}"
      shift 2
      ;;
    --google-client-secret)
      GOOGLE_CLIENT_SECRET="${2:-}"
      shift 2
      ;;
    -h|--help)
      sed -n '1,60p' "$0"
      exit 0
      ;;
    *)
      echo "[ERROR] Unknown option: $1"
      echo "Use --help"
      exit 1
      ;;
  esac
done

if [[ -z "$APP_DOMAIN" ]]; then
  echo "[ERROR] --app-domain is required"
  echo "Use your domain or VM external IP"
  exit 1
fi

if [[ "$SKIP_SSL" != "1" && -z "$LETSENCRYPT_EMAIL" ]]; then
  echo "[ERROR] --email is required unless you pass --skip-ssl"
  exit 1
fi

if [[ -z "$REPO_URL" ]]; then
  if git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
    REPO_URL="$(git remote get-url origin 2>/dev/null || true)"
  fi
fi

if [[ -z "$REPO_URL" ]]; then
  echo "[ERROR] Could not infer repo URL. Pass --repo-url"
  exit 1
fi

if [[ -n "$PROJECT_OVERRIDE" ]]; then
  gcloud config set project "$PROJECT_OVERRIDE" >/dev/null
fi

PROJECT_ID="$(gcloud config get-value project 2>/dev/null || true)"
if [[ -z "$PROJECT_ID" || "$PROJECT_ID" == "(unset)" ]]; then
  echo "[ERROR] No active GCP project. Run: gcloud config set project YOUR_PROJECT_ID"
  exit 1
fi

if [[ -n "$VM_OVERRIDE" && -n "$ZONE_OVERRIDE" ]]; then
  VM="$VM_OVERRIDE"
  ZONE="$ZONE_OVERRIDE"
  STATUS="UNKNOWN"
else
  mapfile -t rows < <(gcloud compute instances list --format='value(name,zone.basename(),status)')
  if [[ ${#rows[@]} -eq 0 ]]; then
    echo "[ERROR] No VM found in project: $PROJECT_ID"
    exit 2
  fi

  VM=""
  ZONE=""
  STATUS=""
  for row in "${rows[@]}"; do
    read -r name zone status <<< "$row"
    if [[ "$status" == "RUNNING" ]]; then
      VM="$name"
      ZONE="$zone"
      STATUS="$status"
      break
    fi
  done

  if [[ -z "$VM" ]]; then
    read -r VM ZONE STATUS <<< "${rows[0]}"
  fi
fi

if [[ "$STATUS" != "RUNNING" ]]; then
  echo "[info] Starting VM: $VM ($ZONE)"
  gcloud compute instances start "$VM" --zone "$ZONE" >/dev/null
fi

TARGET="$VM"
if [[ -n "$SSH_USER" ]]; then
  TARGET="$SSH_USER@$VM"
fi

q() {
  printf '%q' "$1"
}

REMOTE_BOOTSTRAP_CMD="set -euo pipefail; \
mkdir -p $(q "$APP_ROOT"); \
if [ ! -d $(q "$APP_ROOT/current/.git") ]; then \
  git clone --branch $(q "$REPO_BRANCH") $(q "$REPO_URL") $(q "$APP_ROOT/current"); \
else \
  cd $(q "$APP_ROOT/current") && git fetch --all --prune && git checkout $(q "$REPO_BRANCH") && git pull --ff-only origin $(q "$REPO_BRANCH"); \
fi; \
cd $(q "$APP_ROOT/current"); \
APP_DOMAIN=$(q "$APP_DOMAIN") \
LETSENCRYPT_EMAIL=$(q "$LETSENCRYPT_EMAIL") \
REPO_URL=$(q "$REPO_URL") \
REPO_BRANCH=$(q "$REPO_BRANCH") \
APP_ROOT=$(q "$APP_ROOT") \
BACKEND_PORT=$(q "$BACKEND_PORT") \
SKIP_SSL=$(q "$SKIP_SSL") \
GOOGLE_CLIENT_ID=$(q "$GOOGLE_CLIENT_ID") \
GOOGLE_CLIENT_SECRET=$(q "$GOOGLE_CLIENT_SECRET") \
bash scripts/gcp/bootstrap_single_vm.sh"

echo "PROJECT_ID=$PROJECT_ID"
echo "VM=$VM"
echo "ZONE=$ZONE"
echo "APP_DOMAIN=$APP_DOMAIN"
echo "REPO_URL=$REPO_URL"
echo "[info] Running remote bootstrap..."

gcloud compute ssh "$TARGET" \
  --zone "$ZONE" \
  --project "$PROJECT_ID" \
  --command "$REMOTE_BOOTSTRAP_CMD"

echo "[done] Bootstrap finished"
