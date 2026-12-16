#!/usr/bin/env bash
set -Eeuo pipefail

APP_DIR="/opt/campusflow"
MONITOR_ENV_FILE="/etc/campusflow-monitor.env"
STATE_DIR="/var/lib/campusflow-monitor"
STATE_FILE="${STATE_DIR}/state"
HOSTNAME_VALUE="$(hostname -s)"

mkdir -p "${STATE_DIR}"
chmod 700 "${STATE_DIR}"

read_env_value() {
  local key="$1"
  [[ -f "${MONITOR_ENV_FILE}" ]] || return 0
  awk -F= -v key="${key}" '$1 == key {
    sub(/^[^=]*=/, "")
    gsub(/^[[:space:]]+|[[:space:]]+$/, "")
    if (substr($0, 1, 1) == "\"" && substr($0, length($0), 1) == "\"") {
      $0 = substr($0, 2, length($0) - 2)
    }
    print
    exit
  }' "${MONITOR_ENV_FILE}"
}

telegram_enabled="$(read_env_value TELEGRAM_ENABLED || true)"
telegram_token="$(read_env_value TELEGRAM_BOT_TOKEN || true)"
telegram_chat_id="$(read_env_value TELEGRAM_CHAT_ID || true)"

send_telegram() {
  local message="$1"
  [[ "${telegram_enabled,,}" == "true" ]] || return 0
  [[ -n "${telegram_token}" && -n "${telegram_chat_id}" ]] || return 0
  curl --fail --silent --show-error --max-time 15 \
    -X POST "https://api.telegram.org/bot${telegram_token}/sendMessage" \
    --data-urlencode "chat_id=${telegram_chat_id}" \
    --data-urlencode "text=${message}" \
    -o /dev/null || logger -t campusflow-monitor "Telegram alert failed"
}

failures=()

check_http() {
  local name="$1"
  local url="$2"
  local expected="$3"
  local status
  status="$(curl --silent --show-error --location --output /dev/null \
    --write-out '%{http_code}' --max-time 20 "${url}" 2>/dev/null || true)"
  [[ "${status}" == "${expected}" ]] || failures+=("${name} returned ${status:-no response}")
}

check_http "website" "https://campusflowlms.xyz/" "200"
check_http "api health" "https://api.campusflowlms.xyz/health/live" "200"
check_http "favicon" "https://campusflowlms.xyz/campusflow-logo-square.png" "200"

if ! systemctl is-active --quiet nginx; then
  failures+=("nginx is not active")
fi
if ! systemctl is-active --quiet docker; then
  failures+=("docker is not active")
fi
if ! systemctl is-active --quiet fail2ban; then
  failures+=("fail2ban is not active")
fi
if ! ufw status 2>/dev/null | grep -q '^Status: active'; then
  failures+=("ufw is not active")
fi
if ! fail2ban-client status sshd >/dev/null 2>&1; then
  failures+=("fail2ban sshd jail is unavailable")
fi

if [[ -f "${APP_DIR}/docker-compose.vps.yml" && -f "${APP_DIR}/.env" ]]; then
  for service in frontend backend postgres; do
    container_id="$(docker compose -f "${APP_DIR}/docker-compose.vps.yml" --env-file "${APP_DIR}/.env" ps -q "${service}" 2>/dev/null | head -n 1)"
    if [[ -z "${container_id}" ]]; then
      failures+=("${service} container is missing")
      continue
    fi
    status="$(docker inspect --format '{{.State.Status}}' "${container_id}" 2>/dev/null || true)"
    [[ "${status}" == "running" ]] || failures+=("${service} container is ${status:-unknown}")
    if [[ "${service}" == "postgres" ]]; then
      health="$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' "${container_id}" 2>/dev/null || true)"
      [[ "${health}" == "healthy" ]] || failures+=("postgres health is ${health:-unknown}")
    fi
  done
else
  failures+=("CampusFlow deployment files are missing")
fi

root_used="$(df --output=pcent / | tail -n 1 | tr -dc '0-9')"
if [[ -n "${root_used}" ]] && (( root_used >= 85 )); then
  failures+=("root disk usage is ${root_used}%")
fi

if ((${#failures[@]} == 0)); then
  new_state="OK"
  details="all checks passed"
else
  new_state="FAIL"
  details="$(IFS='; '; printf '%s' "${failures[*]}")"
fi

previous_state="$(cat "${STATE_FILE}" 2>/dev/null || printf 'UNKNOWN')"
if [[ "${new_state}" != "${previous_state}" ]]; then
  if [[ "${new_state}" == "FAIL" ]]; then
    message="CampusFlow ALERT on ${HOSTNAME_VALUE}: ${details}"
    logger -t campusflow-monitor "${message}"
    send_telegram "${message}"
  elif [[ "${previous_state}" == "FAIL" ]]; then
    message="CampusFlow RECOVERED on ${HOSTNAME_VALUE}: all checks passed"
    logger -t campusflow-monitor "${message}"
    send_telegram "${message}"
  fi
fi

printf '%s\n' "${new_state}" > "${STATE_FILE}.tmp"
chmod 600 "${STATE_FILE}.tmp"
mv -f "${STATE_FILE}.tmp" "${STATE_FILE}"

logger -t campusflow-monitor "state=${new_state}; ${details}"
[[ "${new_state}" == "OK" ]]
