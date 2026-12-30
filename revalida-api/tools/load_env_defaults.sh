#!/usr/bin/env bash

load_dotenv_defaults() {
  local env_file="${1:-.env}"

  if [ ! -f "${env_file}" ]; then
    return 0
  fi

  while IFS= read -r raw_line || [ -n "${raw_line}" ]; do
    local line="${raw_line#"${raw_line%%[![:space:]]*}"}"
    line="${line%"${line##*[![:space:]]}"}"

    case "${line}" in
      ''|\#*)
        continue
        ;;
    esac

    if [[ "${line}" != *=* ]]; then
      continue
    fi

    local key="${line%%=*}"
    local value="${line#*=}"

    key="${key#"${key%%[![:space:]]*}"}"
    key="${key%"${key##*[![:space:]]}"}"
    value="${value#"${value%%[![:space:]]*}"}"
    value="${value%"${value##*[![:space:]]}"}"

    if [ -z "${key}" ] || [ -n "${!key+x}" ]; then
      continue
    fi

    case "${value}" in
      \"*\")
        value="${value#\"}"
        value="${value%\"}"
        ;;
      \'*\')
        value="${value#\'}"
        value="${value%\'}"
        ;;
    esac

    export "${key}=${value}"
  done < "${env_file}"
}
