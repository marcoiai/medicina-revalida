#!/usr/bin/env bash

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
VENV_DIR="${VENV_DIR:-$ROOT_DIR/.venv}"

requirements_path_for() {
  case "$1" in
    api)
      echo "revalida-api/tools/requirements.txt"
      ;;
    ai)
      echo "revalida-api/tools/requirements-ai.txt"
      ;;
    pipeline)
      echo "revalida-api/revalida_import_pipeline/tools/requirements.txt"
      ;;
    *)
      return 1
      ;;
  esac
}

usage() {
  cat <<EOF
Usage: $(basename "$0") [all|api|ai|pipeline]...

Creates a local Python virtual environment in:
  $VENV_DIR

If no arguments are provided, installs all available requirement sets.

Examples:
  ./scripts/setup-python-venv.sh
  ./scripts/setup-python-venv.sh api
  ./scripts/setup-python-venv.sh api ai

Optional environment variables:
  VENV_DIR=/custom/path/.venv
EOF
}

if [[ "${1:-}" == "-h" || "${1:-}" == "--help" ]]; then
  usage
  exit 0
fi

if ! command -v python3 >/dev/null 2>&1; then
  echo "python3 is required but was not found in PATH."
  exit 1
fi

targets=("$@")
if [[ ${#targets[@]} -eq 0 ]]; then
  targets=("all")
fi

expanded_targets=()
for target in "${targets[@]}"; do
  case "$target" in
    all)
      expanded_targets+=("api" "ai" "pipeline")
      ;;
    api|ai|pipeline)
      expanded_targets+=("$target")
      ;;
    *)
      echo "Unknown target: $target"
      echo
      usage
      exit 1
      ;;
  esac
done

mkdir -p "$(dirname "$VENV_DIR")"

if [[ ! -d "$VENV_DIR" ]]; then
  echo "Creating virtual environment at $VENV_DIR"
  python3 -m venv "$VENV_DIR"
else
  echo "Using existing virtual environment at $VENV_DIR"
fi

PYTHON_BIN="$VENV_DIR/bin/python"

if [[ ! -x "$PYTHON_BIN" ]]; then
  echo "Expected Python executable at $PYTHON_BIN, but it was not found."
  exit 1
fi

echo "Upgrading pip in $VENV_DIR"
"$PYTHON_BIN" -m pip install --upgrade pip

installed_any=0
processed_targets=" "

for target in "${expanded_targets[@]}"; do
  if [[ "$processed_targets" == *" $target "* ]]; then
    continue
  fi
  processed_targets="${processed_targets}${target} "

  requirements_relative_path="$(requirements_path_for "$target")"
  requirements_path="$ROOT_DIR/$requirements_relative_path"
  if [[ ! -f "$requirements_path" ]]; then
    echo "Skipping missing requirements file: $requirements_path"
    continue
  fi

  echo "Installing $target requirements from $requirements_relative_path"
  "$PYTHON_BIN" -m pip install -r "$requirements_path"
  installed_any=1
done

if [[ "$installed_any" -eq 0 ]]; then
  echo "No requirements were installed."
  exit 1
fi

echo
echo "Done."
echo "Activate with:"
echo "  source \"$VENV_DIR/bin/activate\""
