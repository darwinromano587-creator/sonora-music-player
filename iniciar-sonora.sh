#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

if ! command -v node >/dev/null 2>&1; then
  echo ""
  echo "[Sonora] Node.js no está instalado en este sistema."
  echo "Instala Node.js 20+ desde https://nodejs.org y vuelve a intentarlo."
  echo ""
  exit 1
fi

SERVER_PID=""
cleanup() {
  if [[ -n "${SERVER_PID}" ]] && kill -0 "${SERVER_PID}" 2>/dev/null; then
    kill "${SERVER_PID}" 2>/dev/null || true
  fi
}
trap cleanup EXIT INT TERM

echo "Iniciando Sonora en http://127.0.0.1:5173 ..."
echo "Pulsa Ctrl+C para detener la aplicación."

node server.mjs &
SERVER_PID=$!

if command -v xdg-open >/dev/null 2>&1; then
  (sleep 1.5 && xdg-open "http://127.0.0.1:5173" >/dev/null 2>&1 || true) &
fi

wait "${SERVER_PID}"
