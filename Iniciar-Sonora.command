#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

if ! command -v node >/dev/null 2>&1; then
  echo ""
  echo "[Sonora] Node.js no está instalado en este Mac."
  echo "Descarga e instala Node.js LTS desde https://nodejs.org y vuelve a abrir este archivo."
  echo ""
  read -r -p "Pulsa Enter para cerrar..."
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
echo "Deja esta ventana abierta mientras uses Sonora (Ctrl+C o cierra para detener)."

node server.mjs &
SERVER_PID=$!

(sleep 1.5 && open "http://127.0.0.1:5173" >/dev/null 2>&1 || true) &
wait "${SERVER_PID}"
