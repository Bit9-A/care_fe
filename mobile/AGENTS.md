# care-mobile — app pública de pacientes

Handoff para continuar el desarrollo. Leer esto antes de tocar código.

## Qué es

App móvil para el **público**: consultar, agendar y saber el turno. Es un
proyecto **independiente** del core de CARE; no modifica `care/` ni `care_fe/`.

```
Centro-Medico/mobile/          ← este repositorio (rama master)
Centro-Medico/backend/         → care      (Django, API)
Centro-Medico/frontend/        → care_fe   (React, web interna)
```

## Stack

React 19 + Vite 6 + TypeScript + **Capacitor 7** (Android).
Sin router ni librería de estado: la navegación es un estado en `App.tsx`.

### Comandos

```bash
npm install
npm run dev                 # http://localhost:5174

npm run build               # tsc + vite build → dist/
npx cap sync android        # copia dist/ al proyecto nativo
cd android && ./gradlew assembleDebug --no-daemon
# APK: android/app/build/outputs/apk/debug/app-debug.apk

npx tsc --noEmit            # tipos (siempre antes de commitear)
```

Android SDK: `ANDROID_HOME=~/Android/Sdk`. El archivo `android/local.properties`
apunta ahí y **no se versiona**.

## Arquitectura

```
src/
├── App.tsx          pantallas: Login, Home, Book, Detail
├── api.ts           ← ÚNICO punto de conexión con los datos
├── mock/db.ts       almacén en frío (localStorage)
├── config.ts        URL de la API + red del despliegue (hoy hardcodeada)
└── styles.css       tokens SPNS (azul #00a3ff, Outfit, radios 16-18px)
```

### La regla que no se rompe

Las pantallas **solo** hablan con `api` (`src/api.ts`). Hoy `api = demo`
(datos en frío). Para conectar el backend real se implementa un `httpApi` con
las mismas funciones y se cambia esa línea. **Ninguna pantalla cambia.**

### Datos en frío

- `mock/db.ts` genera horarios como el hospital real: 18 min por cupo, 3 cupos,
  mañanas, lunes a viernes, sin fines de semana.
- Las citas creadas y canceladas se guardan en `localStorage`
  (`spns_demo_appointments`).
- Hay 2 pacientes de demostración para poder mostrar el flujo sin backend.

## API real (cuando se conecte)

Todos los endpoints existen y se probaron contra el backend local.

| Método | Ruta | Cuerpo | Nota |
|---|---|---|---|
| POST | `/api/v1/otp/send/` | `{phone_number}` | el código sale por SMS |
| POST | `/api/v1/otp/login/` | `{phone_number, otp}` | devuelve `{access}` |
| GET | `/api/v1/otp/patient/` | — | pacientes de ese teléfono |
| POST | `/api/v1/otp/slots/get_slots_for_day/` | `{facility, resource_type:"practitioner", resource_id, day}` | **`resource_id` es el id de USUARIO del médico**, no el del recurso de agenda |
| POST | `/api/v1/otp/slots/{slot_id}/create_appointment/` | `{patient, note, tags}` | crea la cita |
| POST | `/api/v1/otp/slots/cancel_appointment/` | `{patient, appointment}` | cancelar |
| GET | `/api/v1/otp/slots/get_appointments/` | — | mis citas |

Autenticación: token de paciente en `Authorization: Bearer <access>`.

**Límite conocido:** el backend solo autentica pacientes por **OTP**. La app hoy
usa cédula sin contraseña porque trabaja con datos fríos. Al conectar la API hay
que elegir: pedir el OTP en la app, o agregar login por cédula en el backend
(como **plugin**, nunca en el core).

## Estado actual

| Pieza | Estado |
|---|---|
| Login por cédula (V/E) + modo demostración | ✅ |
| Mis citas (próximas y canceladas) | ✅ |
| Agendar: especialidad → día → horario → confirmar | ✅ |
| Detalle + cancelar con confirmación | ✅ |
| Tarjeta de turno (número y cuántos faltan) | ✅ |
| Android + APK debug | ✅ |
| Notificaciones | ❌ (ver abajo) |
| Catálogo de establecimientos/profesionales por API | ❌ (hardcodeado en `config.ts`) |

## Pendiente 1 — Notificaciones (diseño acordado)

Tres niveles, del más simple al más caro. Implementar en ese orden.

### Nivel 1 · Aviso dentro de la app (sin permisos) ← empezar acá

Sin backend ni permisos. Sirve para "ya casi es tu turno".

- Mientras la pestaña está visible y hay una cita hoy, consultar la posición
  cada **30 s** (en el mock: recalcular desde `localStorage`).
- Si `ahead` baja, mostrar un **banner** en la parte superior
  ("Faltan 3 personas · Turno 14") y actualizar la tarjeta.
- Cuando `ahead === 0`: banner destacado "Es su turno" + `navigator.vibrate(200)`.
- Detener el sondeo con `visibilitychange` (no gastar batería en segundo plano).
- Accesible: el banner debe ser `role="status"` y `aria-live="polite"`.

Archivos: `src/hooks/useQueuePosition.ts` (nuevo) + banner en `App.tsx`.

### Nivel 2 · Notificación local del recordatorio (sin servidor)

- Plugin `@capacitor/local-notifications`.
- Al confirmar una cita, programar un aviso **24 h antes** y otro **2 h antes**.
- Al cancelar, cancelar los avisos programados.
- Android 13+ pide permiso `POST_NOTIFICATIONS`: pedirlo solo la primera vez que
  se agenda, con explicación previa (no al abrir la app).

### Nivel 3 · Push real (requiere backend)

- Firebase Cloud Messaging + plugin de CARE (`care-notifications`) que guarde
  los device tokens y los dispare cuando el turno pasa a "llamado".
- Requiere cuenta de Firebase del hospital y un endpoint nuevo para registrar
  el token. **No tocar el core**: va como plugin.

## Pendiente 2 — Catálogo real

Hoy `src/config.ts` tiene a mano el establecimiento y los profesionales porque
la API OTP **no expone un listado público**. Opciones:

1. Endpoint público de establecimientos/profesionales (plugin).
2. Dejarlo hardcodeado por instalación (una app por hospital).

Decidir antes de escalar a varias instituciones.

## Convenciones

- **Todo el texto de UI en español**. Nada de inglés visible.
- Tokens visuales SPNS: `#00a3ff`, `#0076be`, `#03254c`, Outfit + Plus Jakarta.
- Áreas táctiles ≥ 44 px; respetar `env(safe-area-inset-*)`.
- `prefers-reduced-motion` ya está contemplado: no agregar animaciones que lo
  ignoren.
- Commits en inglés, conventional commits (`feat:`, `fix:`, `docs:`).
- Antes de commitear: `npx tsc --noEmit`.

## Cómo probar sin dispositivo

```bash
npm run dev
# Playwright con viewport 420x900; hay pacientes demo listados en el login
```

Los flujos se probaron con Playwright contra el dev server: login → home →
agendar (16 cupos) → confirmar → detalle → cancelar.

## Riesgos

- **APK debug**: no sirve para distribuir. Falta firmar release (`keystore`) y
  decidir si se publica en Play Store o se instala por APK.
- **Sin tests automatizados**. Si se agrega lógica de notificaciones, conviene
  un test de la posición de la cola.
- **Cache**: el `dist/` se copia con `cap sync`; si se olvida, el APK queda con
  la versión vieja.
