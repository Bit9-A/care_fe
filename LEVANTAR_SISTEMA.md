# Guía Completa para Levantar el Sistema SIGMED (SPNS)

Este documento describe la arquitectura de servicios del monorepo y los pasos exactos para levantar el sistema completo con **Docker**, en **producción (Caddy + Docker)** y en **desarrollo local**.

---

## 1. Arquitectura y Servicios (`docker-compose.yml`)

Red Docker por defecto: `spns`.

| Servicio | Imagen / Base | Puerto Host → Contenedor | Perfil | Descripción |
|---|---|---|---|---|
| `db` | `postgres:17-alpine` | `5434:5432` | default | Base de datos PostgreSQL |
| `redis` | `redis:8-alpine` | `6380:6379` | default | Cache y broker de Celery |
| `minio` | `pgsty/silo:latest` | `9100:9000`, `9001:9001` | default | Almacenamiento de archivos/videos (S3 + consola) |
| `backend` | `./backend/docker/dev.Dockerfile` (Python 3.13) | `9000:9000`, `9876:9876` | default | API Django + plugins (`tv_signage`, `patient_auth`) |
| `celery` | `./backend/docker/dev.Dockerfile` | — | default | Workers asíncronos (conversión de videos WebM, correos) |
| `frontend` | `node:22-bookworm-slim` | `3000:4000` | default | Aplicación web principal (React + Vite) |
| `mobile` | `node:22-bookworm-slim` | `5174:5174` | `mobile` | Servidor dev de App Móvil / Tótem |
| `tv` | `node:22-bookworm-slim` | `5176:5176` | `mobile` | Servidor dev de App TV |

---

## 2. Requisitos Previos y Archivos de Entorno

### Requisitos en el host
- **Docker** y **Docker Compose v2** (`docker compose`)
- **Node.js 22+** y **npm** (para scripts raíz y builds de `tv/` / `mobile/`)
- **Caddy** (solo en servidor de producción para HTTPS y proxy inverso)

### Archivos de configuración necesarios
Antes de levantar por primera vez, verificá que existan:
- `backend/docker/.prebuilt.env` (credenciales de Postgres para el contenedor `db`)
- `backend/docker/.local.env` (variables de Django, Redis, MinIO, correo y plugins)
- `frontend/.env` (el script `scripts/setup.sh` lo copia de `frontend/.example.env` si no existe)
- `frontend/.env.local` (con `REACT_CARE_API_URL=http://127.0.0.1:9000` en desarrollo)
- `mobile/.env` (copiado de `mobile/.env.example` si no existe)

> **Importante:** Nunca subas archivos `.env` ni credenciales reales al repositorio Git.

---

## 3. Levantar el Sistema con Docker (Forma Recomendada)

### A. Primera vez o despliegue completo (todo el stack)
Desde la raíz del proyecto:

```bash
npm run deploy:all
```

Este comando ejecuta `bash scripts/setup.sh --all` y realiza automáticamente:
1. Crea los `.env` faltantes.
2. Ejecuta `docker compose --profile mobile up -d --build`.
3. Espera a que `backend` esté listo y aplica migraciones (`python manage.py migrate --noinput`).
4. Genera claves JWKS (`generate_jwks`) si aún no existen (`backend/jwks.b64.txt`).
5. Carga los datos base idempotentes (`spns_seed.py`).
6. Compila `frontend` para producción (`/var/SPNS/frontend/build`) y `tv` (`/var/SPNS/tv/dist`).
7. Reinicia `backend` y `celery`.

### B. Levantar solo servicios base (sin perfil `mobile`)
```bash
npm run start
```
*(Equivalente a `bash scripts/setup.sh` sin `--all`: levanta `db`, `redis`, `minio`, `backend`, `celery` y `frontend`).*

### C. Levantar o detener contenedores ya construidos
```bash
# Levantar servicios base en segundo plano
npm run up

# Levantar incluyendo perfil mobile (mobile + tv)
npm run up:all

# Ver estado y logs
npm run ps
npm run logs

# Detener contenedores (SIN borrar la base de datos)
npm run down
```

> **Advertencia:** **NUNCA ejecutes `docker compose down -v`**, ya que elimina los volúmenes `postgres-data` y `redis-data`.

---

## 4. Producción con Caddy (`sigmed-tachira.site`)

En el servidor de producción, **Caddy** (`/etc/caddy/Caddyfile`) atiende los puertos `80` y `443` y enruta el tráfico así:

- `/api/*`, `/admin/*`, `/static/*`, `/media/*` → `reverse_proxy 127.0.0.1:9000` (`spns-backend-1`)
- `/tv/*` → archivos estáticos en `/var/SPNS/tv/dist`
- `/` (y `/updates/*`, `/downloads/*`) → archivos estáticos en `/var/SPNS/frontend/build`
- `api.sigmed-tachira.site` → `reverse_proxy 127.0.0.1:9000`

Por eso, en producción cada vez que cambies el frontend web o los bundles OTA/APKs debes compilar los estáticos:

```bash
docker compose exec -T frontend npm run build
cd /var/SPNS/tv && VITE_BASE_PATH=/ npx vite build
```

Si modificaste Caddyfile:
```bash
sudo systemctl reload caddy
```

---

## 5. Comandos por Módulo (Desarrollo Local)

### Backend (Django dentro de Docker)
```bash
# Migraciones
docker compose exec backend python manage.py makemigrations
docker compose exec backend python manage.py migrate

# Cargar fixtures base del SPNS
npm run seed:all

# Pruebas enfocadas en una app
docker compose exec backend python manage.py test care.users

# Linter / formato
docker compose exec backend ruff check --fix .
docker compose exec backend ruff format .
```

### Frontend Web (`frontend/`)
- En Docker queda escuchando en `http://localhost:3000`.
- En local:
  ```bash
  npm run frontend:dev
  ```

### App Móvil y Tótem (`mobile/`)
- **App Móvil (pacientes):**
  ```bash
  cd mobile
  npm run dev          # puerto 5174
  ```
- **App Tótem (`IS_KIOSK`):**
  ```bash
  cd mobile
  npm run dev:kiosk    # puerto 5175
  ```

### App TV (`tv/`)
- En Docker (`--profile mobile`) queda en `http://localhost:5176`.
- En local:
  ```bash
  npm run tv:dev       # puerto 5176
  ```

---

## 6. Verificación Rápida de Salud

```bash
# 1. Contenedores arriba y healthy
docker ps --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}"

# 2. Backend responde
curl -sS -o /dev/null -w "%{http_code}\n" http://127.0.0.1:9000/api/v1/plug_config/

# 3. Manifests OTA publicados
curl -sS https://sigmed-tachira.site/updates/tv/manifest.json
curl -sS https://sigmed-tachira.site/updates/totem/manifest.json
curl -sS https://sigmed-tachira.site/updates/mobile/manifest.json
```

---

## 7. Problemas Comunes y Soluciones

1. **Error `EACCES: permission denied` en `tv/node_modules` o `tsconfig.tsbuildinfo`:**
   Ocurre cuando un contenedor Docker creó archivos como `root`. Solución en el servidor:
   ```bash
   sudo chown -R $USER:$USER /var/SPNS/tv /var/SPNS/frontend/build
   ```
2. **Error de migraciones en conflicto (`multiple leaf nodes`):**
   ```bash
   docker compose exec backend python manage.py makemigrations --merge
   docker compose exec backend python manage.py migrate
   ```
3. **Cambios en Python no se reflejan:**
   Reiniciá `backend` y `celery`:
   ```bash
   docker compose restart backend celery
   ```
