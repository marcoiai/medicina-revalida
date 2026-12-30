#!/usr/bin/env bash
set -Eeuo pipefail

# Creates a cheap GCE VM (e2-micro) and runs bootstrap on it.
#
# Examples:
#   bash scripts/gcp/create_vm_and_bootstrap.sh \
#     --project my-project-id \
#     --app-domain 34.123.45.67 \
#     --skip-ssl
#
#   bash scripts/gcp/create_vm_and_bootstrap.sh \
#     --project my-project-id \
#     --name medicina-valida-vm \
#     --zone us-central1-a \
#     --app-domain app.example.com \
#     --email you@example.com

PROJECT_ID=""
VM_NAME="medicina-valida-vm"
ZONE="us-central1-a"
MACHINE_TYPE="e2-micro"
DISK_SIZE="30GB"
NETWORK_TAG="medicina-valida"
NETWORK="default"
IMAGE_FAMILY="ubuntu-2404-lts-amd64"
IMAGE_PROJECT="ubuntu-os-cloud"
WITH_FIREWALL="0"

APP_DOMAIN=""
LETSENCRYPT_EMAIL=""
REPO_URL=""
REPO_BRANCH="main"
SKIP_SSL="0"
SSH_USER=""
GOOGLE_CLIENT_ID=""
GOOGLE_CLIENT_SECRET=""
BACKEND_PORT="8001"
APP_ROOT="/var/www/medicina-valida"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --project)
      PROJECT_ID="${2:-}"
      shift 2
      ;;
    --name)
      VM_NAME="${2:-}"
      shift 2
      ;;
    --zone)
      ZONE="${2:-}"
      shift 2
      ;;
    --machine-type)
      MACHINE_TYPE="${2:-}"
      shift 2
      ;;
    --disk-size)
      DISK_SIZE="${2:-}"
      shift 2
      ;;
    --image-family)
      IMAGE_FAMILY="${2:-}"
      shift 2
      ;;
    --image-project)
      IMAGE_PROJECT="${2:-}"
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
    --skip-ssl)
      SKIP_SSL="1"
      shift
      ;;
    --with-firewall)
      WITH_FIREWALL="1"
      shift
      ;;
    --ssh-user)
      SSH_USER="${2:-}"
      shift 2
      ;;
    --google-client-id)
      GOOGLE_CLIENT_ID="${2:-}"
      shift 2
      ;;
    --google-client-secret)
      GOOGLE_CLIENT_SECRET="${2:-}"
      shift 2
      ;;
    --backend-port)
      BACKEND_PORT="${2:-}"
      shift 2
      ;;
    --app-root)
      APP_ROOT="${2:-}"
      shift 2
      ;;
    -h|--help)
      sed -n '1,80p' "$0"
      exit 0
      ;;
    *)
      echo "[ERROR] Unknown option: $1"
      echo "Use --help"
      exit 1
      ;;
  esac
done

if [[ -z "$PROJECT_ID" ]]; then
  PROJECT_ID="$(gcloud config get-value project 2>/dev/null || true)"
fi

if [[ -z "$PROJECT_ID" || "$PROJECT_ID" == "(unset)" ]]; then
  echo "[ERROR] Project not set. Pass --project or run: gcloud config set project YOUR_PROJECT_ID"
  exit 1
fi

gcloud config set project "$PROJECT_ID" >/dev/null

if [[ -z "$REPO_URL" ]]; then
  if git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
    REPO_URL="$(git remote get-url origin 2>/dev/null || true)"
  fi
fi
if [[ -z "$REPO_URL" ]]; then
  echo "[ERROR] Could not infer repo URL. Pass --repo-url"
  exit 1
fi

# Optionally create firewall rules for tagged instances.
if [[ "$WITH_FIREWALL" == "1" ]]; then
  ensure_firewall_rule() {
    local rule_name="$1"
    local allow_value="$2"

    if gcloud compute firewall-rules describe "$rule_name" --project "$PROJECT_ID" >/dev/null 2>&1; then
      return 0
    fi

    gcloud compute firewall-rules create "$rule_name" \
      --project "$PROJECT_ID" \
      --network "$NETWORK" \
      --direction INGRESS \
      --priority 1000 \
      --allow "$allow_value" \
      --target-tags "$NETWORK_TAG" \
      --source-ranges 0.0.0.0/0 >/dev/null
  }

  ensure_firewall_rule "${NETWORK_TAG}-allow-ssh" "tcp:22"
  ensure_firewall_rule "${NETWORK_TAG}-allow-http" "tcp:80"
  ensure_firewall_rule "${NETWORK_TAG}-allow-https" "tcp:443"
fi

# Create VM if it does not exist.
if ! gcloud compute instances describe "$VM_NAME" --zone "$ZONE" --project "$PROJECT_ID" >/dev/null 2>&1; then
  echo "[info] Creating VM $VM_NAME in $ZONE..."
  gcloud compute instances create "$VM_NAME" \
    --project "$PROJECT_ID" \
    --zone "$ZONE" \
    --machine-type "$MACHINE_TYPE" \
    --network "$NETWORK" \
    --tags "$NETWORK_TAG" \
    --boot-disk-type pd-standard \
    --boot-disk-size "$DISK_SIZE" \
    --image-family "$IMAGE_FAMILY" \
    --image-project "$IMAGE_PROJECT" >/dev/null
else
  echo "[info] VM already exists: $VM_NAME ($ZONE)"
fi

STATUS="$(gcloud compute instances describe "$VM_NAME" --zone "$ZONE" --project "$PROJECT_ID" --format='value(status)')"
if [[ "$STATUS" != "RUNNING" ]]; then
  echo "[info] Starting VM $VM_NAME..."
  gcloud compute instances start "$VM_NAME" --zone "$ZONE" --project "$PROJECT_ID" >/dev/null
fi

EXTERNAL_IP="$(gcloud compute instances describe "$VM_NAME" --zone "$ZONE" --project "$PROJECT_ID" --format='value(networkInterfaces[0].accessConfigs[0].natIP)')"

if [[ -z "$APP_DOMAIN" ]]; then
  APP_DOMAIN="$EXTERNAL_IP"
  SKIP_SSL="1"
  echo "[info] No domain provided; using VM IP as APP_DOMAIN and forcing --skip-ssl"
fi

if [[ "$SKIP_SSL" != "1" && -z "$LETSENCRYPT_EMAIL" ]]; then
  echo "[ERROR] --email is required when using SSL with domain"
  exit 1
fi

BOOTSTRAP_SCRIPT="$(dirname "$0")/bootstrap_via_gcloud.sh"
if [[ ! -x "$BOOTSTRAP_SCRIPT" ]]; then
  echo "[ERROR] Missing executable: $BOOTSTRAP_SCRIPT"
  exit 1
fi

echo "PROJECT_ID=$PROJECT_ID"
echo "VM=$VM_NAME"
echo "ZONE=$ZONE"
echo "EXTERNAL_IP=$EXTERNAL_IP"
echo "APP_DOMAIN=$APP_DOMAIN"

a=()
a+=("--project" "$PROJECT_ID")
a+=("--vm" "$VM_NAME")
a+=("--zone" "$ZONE")
a+=("--app-domain" "$APP_DOMAIN")
a+=("--repo-url" "$REPO_URL")
a+=("--repo-branch" "$REPO_BRANCH")
a+=("--backend-port" "$BACKEND_PORT")
a+=("--app-root" "$APP_ROOT")

if [[ -n "$SSH_USER" ]]; then
  a+=("--ssh-user" "$SSH_USER")
fi
if [[ "$SKIP_SSL" == "1" ]]; then
  a+=("--skip-ssl")
else
  a+=("--email" "$LETSENCRYPT_EMAIL")
fi
if [[ -n "$GOOGLE_CLIENT_ID" ]]; then
  a+=("--google-client-id" "$GOOGLE_CLIENT_ID")
fi
if [[ -n "$GOOGLE_CLIENT_SECRET" ]]; then
  a+=("--google-client-secret" "$GOOGLE_CLIENT_SECRET")
fi

"$BOOTSTRAP_SCRIPT" "${a[@]}"
