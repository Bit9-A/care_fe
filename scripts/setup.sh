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
# Un solo seed, idempotente: en una base nueva carga todo y en una ya
# inicializada no duplica nada.
docker compose exec -T backend python manage.py load_fixtures --path care/fixtures/scripts/spns_seed.py

if [ "$WITH_MOBILE" = true ]; then
  echo "==> 7. Compilando Frontend Web y App TV (/tv/)..."
  docker compose exec -T frontend npm run build
  if command -v npm >/dev/null 2>&1; then
    (
      cd "$ROOT_DIR/tv"
      if [ ! -d node_modules/@capacitor/core ]; then
        npm install --workspaces=false --no-audit --no-fund
      fi
      VITE_BASE_PATH=/tv/ npx vite build
    )
  else
    docker run --rm -v "$ROOT_DIR:/repo" -w /repo/tv node:22-bookworm-slim \
      bash -lc "([ -d node_modules/@capacitor/core ] || npm install --workspaces=false --no-audit --no-fund) && VITE_BASE_PATH=/tv/ npx vite build"
  fi
  echo "==> 8. Reiniciando backend y celery para aplicar cambios..."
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
