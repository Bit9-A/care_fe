#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

COMPOSE_PROFILES_ARGS=()
WITH_MOBILE=false
if [ "${1:-}" = "--all" ]; then
  COMPOSE_PROFILES_ARGS=(--profile mobile)
  WITH_MOBILE=true
fi

# Comprueba que cada index.html solo referencie archivos que existen a su lado.
# Sirve para detectar builds mezclados (index de un build + assets de otro), que
# terminan en "Expected a JavaScript module script ... text/html".
verify_build_assets() {
  local label="$1" index="$2"
  if [ ! -f "$index" ]; then
    echo "  ✗ $label: falta $index"
    return 1
  fi
  python3 - "$index" "$label" <<'PY'
import os
import re
import sys

index, label = sys.argv[1], sys.argv[2]
base = os.path.dirname(index)
with open(index, encoding="utf-8") as handle:
    html = handle.read()

refs = {
    ref
    for ref in re.findall(r'(?:src|href)="([^"]+\.(?:js|css))"', html)
    if not ref.startswith(("http://", "https://", "//"))
}
missing = []
for ref in sorted(refs):
    rel = ref[2:] if ref.startswith("./") else ref.lstrip("/")
    if not os.path.exists(os.path.join(base, rel)):
        missing.append(ref)

if missing:
    print(f"  ✗ {label}: faltan {', '.join(missing)}")
    sys.exit(1)
print(f"  ✓ {label}: {len(refs)} assets presentes")
PY
}

echo "==> 1. Verificando archivos de entorno..."
if [ ! -f frontend/.env ] && [ -f frontend/.example.env ]; then
  cp frontend/.example.env frontend/.env
fi

if [ ! -f frontend/.env.local ]; then
  printf "REACT_CARE_API_URL=http://127.0.0.1:9000\n" > frontend/.env.local
fi

if [ ! -f mobile/.env ] && [ -f mobile/.env.example ]; then
  cp mobile/.env.example mobile/.env
fi

echo "==> 2. Levantando contenedores..."
docker compose "${COMPOSE_PROFILES_ARGS[@]}" up -d --build

echo "==> 3. Esperando que el backend responda..."
for i in $(seq 1 30); do
  if docker compose exec -T backend python -c "import django" >/dev/null 2>&1; then
    break
  fi
  sleep 2
done

echo "==> 4. Ejecutando migraciones..."
docker compose exec -T backend python manage.py migrate --noinput

if [ ! -f backend/jwks.b64.txt ]; then
  echo "==> 5. Generando claves JWKS..."
  docker compose exec -T backend python manage.py generate_jwks
fi

echo "==> 6. Cargando datos base del SPNS (roles, ASIC, sedes, personal, identificadores)..."
# El seed sincroniza roles con un lock de Redis de 15 minutos. Un despliegue
# anterior interrumpido (o un segundo deploy en paralelo) lo deja tomado y el
# seed aborta con ObjectLocked: se libera y se reintenta.
release_roles_lock() {
  docker compose exec -T backend python manage.py shell -c \
    "from django.core.cache import cache; print('liberado' if cache.delete('lock:sync_permissions_roles') else 'sin lock')" \
    2>/dev/null | tail -n 1 | tr -d '\r'
}

# celery corre `sync_permissions_roles` al arrancar (scripts/celery-dev.sh) y
# toma el mismo lock que el seed: se lo detiene mientras se cargan los datos.
start_celery() {
  docker compose start celery >/dev/null 2>&1 || true
}
trap start_celery EXIT
docker compose stop celery >/dev/null 2>&1 || true

for intento in 1 2 3; do
  echo "  lock de roles: $(release_roles_lock)"
  if docker compose exec -T backend python manage.py load_fixtures --path care/fixtures/scripts/spns_seed.py; then
    break
  fi
  if [ "$intento" = "3" ]; then
    echo "  ✗ el seed sigue bloqueado tras 3 intentos"
    exit 1
  fi
  echo "  reintentando en 20 s..."
  sleep 20
done

if [ "$WITH_MOBILE" = true ]; then
  echo "==> 7. Empaquetando bundles OTA (mobile, totem, tv)..."

  docker compose "${COMPOSE_PROFILES_ARGS[@]}" run --rm --no-deps mobile bash -lc \
    "([ -d node_modules/@capgo/capacitor-updater ] && [ -d node_modules/@capgo/capacitor-native-biometric ]) || npm install --no-audit --no-fund; npm run build"
  bash "$ROOT_DIR/scripts/ota-pack.sh" mobile "$ROOT_DIR/mobile/dist"

  docker compose "${COMPOSE_PROFILES_ARGS[@]}" run --rm --no-deps mobile bash -lc \
    "([ -d node_modules/@capgo/capacitor-updater ] && [ -d node_modules/@capgo/capacitor-native-biometric ]) || npm install --no-audit --no-fund; npm run build:kiosk"
  bash "$ROOT_DIR/scripts/ota-pack.sh" totem "$ROOT_DIR/mobile/dist-kiosk"

  docker compose "${COMPOSE_PROFILES_ARGS[@]}" run --rm --no-deps tv bash -lc \
    "([ -d node_modules/@capgo/capacitor-updater ] || npm install --workspaces=false --no-audit --no-fund); VITE_BASE_PATH=./ npm run build"
  bash "$ROOT_DIR/scripts/ota-pack.sh" tv "$ROOT_DIR/tv/dist"

  echo "==> 8. Compilando el Frontend Web (publica los bundles OTA)..."
  # Se compila en un contenedor efímero: el servicio de desarrollo puede estar
  # reiniciándose (por ejemplo si el volumen de node_modules quedó viejo) y
  # `exec` fallaría con "Container ... is restarting".
  docker compose run --rm --no-deps frontend bash -lc '
    if [ ! -f node_modules/.package-lock.json ] || [ package-lock.json -nt node_modules/.package-lock.json ]; then
      npm install --ignore-scripts --no-audit --no-fund && npm run postinstall
    fi
    npm run build'

  echo "==> 8b. Verificando que cada index.html referencia assets que existen..."
  # Un index.html que pide un chunk inexistente hace que el servidor devuelva
  # su index.html (text/html) y el navegador rechaza el módulo con
  # "Expected a JavaScript module script ... MIME type text/html".
  for pair in \
    "web:$ROOT_DIR/frontend/build/index.html" \
    "mobile:$ROOT_DIR/mobile/dist/index.html" \
    "totem:$ROOT_DIR/mobile/dist-kiosk/index.html" \
    "tv:$ROOT_DIR/tv/dist/index.html"; do
    verify_build_assets "${pair%%:*}" "${pair#*:}"
  done

  echo "==> 9. Reiniciando backend y celery para aplicar cambios..."
  docker compose restart backend celery
fi

echo ""
echo "Sistema SPNS listo:"
echo "  Frontend Web : http://localhost:4000"
if [ "$WITH_MOBILE" = true ]; then
  echo "  App Móvil    : http://localhost:5174"
fi
echo "  Backend API  : http://localhost:9000"
echo "  MinIO Console: http://localhost:9001"
