#!/usr/bin/env bash
# Lanza el tótem en pantalla completa con impresión silenciosa (sin diálogo de impresora)
# Requiere tener configurada la impresora térmica como predeterminada en el sistema.
URL="${1:-http://localhost:5175}"

if command -v google-chrome >/dev/null 2>&1; then
  BROWSER="google-chrome"
elif command -v chromium >/dev/null 2>&1; then
  BROWSER="chromium"
elif command -v chromium-browser >/dev/null 2>&1; then
  BROWSER="chromium-browser"
else
  echo "No se encontró Chromium o Google Chrome instalado." >&2
  exit 1
fi

exec "$BROWSER" --kiosk --kiosk-printing --noerrdialogs --disable-infobars "$URL"
