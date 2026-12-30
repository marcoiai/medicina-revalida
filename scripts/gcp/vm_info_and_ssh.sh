#!/usr/bin/env bash
set -Eeuo pipefail

# Usage:
#   bash scripts/gcp/vm_info_and_ssh.sh
#   bash scripts/gcp/vm_info_and_ssh.sh --ssh
#   bash scripts/gcp/vm_info_and_ssh.sh --project my-project-id
#   bash scripts/gcp/vm_info_and_ssh.sh --project my-project-id --ssh

SSH_NOW=0
PROJECT_OVERRIDE=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    --ssh)
      SSH_NOW=1
      shift
      ;;
    --project)
      PROJECT_OVERRIDE="${2:-}"
      if [[ -z "$PROJECT_OVERRIDE" ]]; then
        echo "[ERROR] --project requires a value"
        exit 1
      fi
      shift 2
      ;;
    -h|--help)
      sed -n '1,20p' "$0"
      exit 0
      ;;
    *)
      echo "[ERROR] Unknown option: $1"
      echo "Use --help"
      exit 1
      ;;
  esac
done

if [[ -n "$PROJECT_OVERRIDE" ]]; then
  gcloud config set project "$PROJECT_OVERRIDE" >/dev/null
fi

PROJECT_ID="$(gcloud config get-value project 2>/dev/null || true)"
if [[ -z "$PROJECT_ID" || "$PROJECT_ID" == "(unset)" ]]; then
  echo "[ERROR] No active GCP project."
  echo "Run: gcloud config set project YOUR_PROJECT_ID"
  exit 1
fi

mapfile -t ROWS < <(gcloud compute instances list --format='value(name,zone.basename(),status)')

if [[ ${#ROWS[@]} -eq 0 ]]; then
  echo "[ERROR] No VM found in project: $PROJECT_ID"
  echo "Check projects with: gcloud projects list --format='table(projectId,name)'"
  exit 2
fi

VM=""
ZONE=""
STATUS=""

for row in "${ROWS[@]}"; do
  # shellcheck disable=SC2086
  read -r name zone status <<< "$row"
  if [[ "$status" == "RUNNING" ]]; then
    VM="$name"
    ZONE="$zone"
    STATUS="$status"
    break
  fi
done

if [[ -z "$VM" ]]; then
  # Fall back to first VM if none are running.
  # shellcheck disable=SC2086
  read -r VM ZONE STATUS <<< "${ROWS[0]}"
fi

echo "PROJECT_ID=$PROJECT_ID"
echo "VM=$VM"
echo "ZONE=$ZONE"
echo "STATUS=$STATUS"
echo "SSH_COMMAND=gcloud compute ssh \"$VM\" --zone \"$ZONE\""

if [[ "$STATUS" != "RUNNING" ]]; then
  echo "NOTE=VM is not RUNNING; start with: gcloud compute instances start \"$VM\" --zone \"$ZONE\""
fi

if [[ "$SSH_NOW" -eq 1 ]]; then
  if [[ "$STATUS" != "RUNNING" ]]; then
    gcloud compute instances start "$VM" --zone "$ZONE"
  fi
  gcloud compute ssh "$VM" --zone "$ZONE"
fi
