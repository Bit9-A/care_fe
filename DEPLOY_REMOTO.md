# Guía de Deploy Remoto — SIGMED (SPNS)

Esta guía explica cómo publicar cambios en el servidor de producción (`/var/SPNS`) cuando estás **fuera de la oficina**, usando GitHub como puente y SSH remoto.

---

## 1. Requisitos para conectarse desde fuera de la oficina

El servidor (`192.168.27.203`) está en la red interna de la oficina. Para llegar por SSH desde tu casa o fuera de la sede necesitás **una de estas dos opciones**:

1. **VPN a la red de la oficina** (WireGuard / OpenVPN / Tailscale / ZeroTier), y luego conectarte a la IP interna:
   ```bash
   ssh oduran@192.168.27.203
   ```
2. **SSH expuesto por IP pública o dominio** (si el router tiene port-forwarding hacia `192.168.27.203`):
   ```bash
   ssh -p <PUERTO_SSH> oduran@<IP_PUBLICA_O_DOMINIO>
   ```

> **Nota sobre Git:** el repositorio interno (`http://192.168.27.200:3000/Salud/SPNS.git` / `git.tachira.gob.ve`) puede no estar accesible o rechazar archivos grandes desde fuera. Por eso, en remoto el flujo recomendado es usar **GitHub (`github` -> `monorepo`)** como origen de verdad para el servidor.

---

## 2. Paso 1: Subir tus cambios desde tu PC local

Si modificaste código en tu computadora (fuera de la oficina), primero subí los cambios a GitHub:

```bash
git status
git add <archivos>
git commit -m "feat(...): descripción del cambio"
git push github master:monorepo
```

### Si modificaste las apps Android (`mobile/`, `totem`, `tv/`)
Antes de hacer `git push`, compilá los paquetes correspondientes desde tu PC:

- **App TV (`tv/`):**
  ```bash
  cd tv
  npm run build
  (cd dist && zip -r ../../frontend/public/updates/tv/bundle.zip .)
  # Solo si cambiaste código nativo Android (Java/Manifest/plugins):
  npx cap sync android && (cd android && ./gradlew assembleDebug)
  cp android/app/build/outputs/apk/debug/app-debug.apk ../frontend/public/downloads/sigmed-tv.apk
  ```
- **App Tótem (`mobile/` con `kiosk`):**
  ```bash
  cd mobile
  npm run build:kiosk
  (cd dist-kiosk && zip -r ../../frontend/public/updates/totem/bundle.zip .)
  # Solo si cambiaste código nativo Android:
  rm -rf dist && cp -r dist-kiosk dist
  npx cap sync android && (cd android && ./gradlew assembleDebug)
  cp android/app/build/outputs/apk/debug/app-debug.apk ../frontend/public/downloads/sigmed-totem.apk
  ```
- **App Móvil Pacientes (`mobile/`):**
  ```bash
  cd mobile
  VITE_BASE_PATH=/ npm run build
  (cd dist && zip -r ../../frontend/public/updates/mobile/bundle.zip .)
  # Solo si cambiaste código nativo Android:
  npx cap sync android && (cd android && ./gradlew assembleDebug)
  cp android/app/build/outputs/apk/debug/app-debug.apk ../frontend/public/downloads/sigmed-app-movil.apk
  ```

Recordá incrementar `"version"` en el `manifest.json` correspondiente (`frontend/public/updates/{tv,totem,mobile}/manifest.json`) para que los dispositivos descarguen la actualización OTA automáticamente.

---

## 3. Paso 2: Bajar los cambios en el servidor

Conectate por SSH al servidor y entrá a `/var/SPNS`:

```bash
ssh oduran@192.168.27.203
cd /var/SPNS
git pull --ff-only https://github.com/Bit9-A/care_fe.git monorepo
```

*(Si `git pull` falla por cambios locales sin commitear en archivos de configuración como `.env` o `docker-compose.yml`, verificá con `git status` antes de sobreescribir nada).*

---

## 4. Paso 3: Ejecutar el deploy según lo que cambió

### Opción A — Deploy completo (recomendado si tocó backend + frontend + TV)
Ejecuta el script completo del proyecto (`scripts/setup.sh --all`):

```bash
npm run deploy:all
```

Esto realiza en orden:
1. `docker compose --profile mobile up -d --build` (reconstruye imágenes si hubo cambios).
2. Espera a que Django responda y corre `python manage.py migrate --noinput`.
3. Ejecuta el seed idempotente `spns_seed.py`.
4. Compila `frontend` (`npm run build` dentro de `spns-frontend-1` -> actualiza `/var/SPNS/frontend/build`, incluyendo `/updates/*` y `/downloads/*`).
5. Compila `tv/` (`VITE_BASE_PATH=/ npx vite build` -> actualiza `/var/SPNS/tv/dist`).
6. Reinicia `spns-backend-1` y `spns-celery-1`.

### Opción B — Deploy rápido según capa (sin reconstruir Docker)

- **Solo Frontend Web, OTA (`updates/*`) o APKs (`downloads/*`):**
  ```bash
  docker compose exec -T frontend npm run build
  ```
- **Solo App TV Web (`/tv/` y `tv.sigmed-tachira.site`):**
  ```bash
  cd /var/SPNS/tv && VITE_BASE_PATH=/ npx vite build
  ```
- **Solo Backend Python (sin nuevas librerías en `Pipfile`):**
  ```bash
  docker compose exec -T backend python manage.py migrate --noinput
  docker compose restart backend celery
  ```

> **No ejecutes `docker compose down -v`**, ya que elimina el volumen de la base de datos.

---

## 5. Paso 4: Verificación post-deploy

Desde el servidor o desde tu PC:

```bash
# 1. Verificar contenedores activos
docker ps --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}"

# 2. Verificar que Caddy sirve las versiones OTA nuevas
curl -sS https://sigmed-tachira.site/updates/tv/manifest.json
curl -sS https://sigmed-tachira.site/updates/totem/manifest.json
curl -sS https://sigmed-tachira.site/updates/mobile/manifest.json
```

### Cuándo se actualizan los dispositivos Android
- **Por OTA (sin tocar el equipo):** si solo cambió código web/JS/CSS y subiste el `manifest.json` + `bundle.zip`, las apps TV, Tótem y Móvil revisan cada **10 minutos** (o al abrir la app) y se actualizan solas.
- **Instalando APK manualmente:** solo es necesario cuando se modifican archivos nativos en `android/` (`MainActivity.java`, `AndroidManifest.xml`, permisos o plugins de Capacitor). Los APKs quedan disponibles en `https://sigmed-tachira.site/downloads/`.
