import { Capacitor } from "@capacitor/core";
import { CapacitorUpdater } from "@capgo/capacitor-updater";

const OTA_VERSION_KEY = "sigmed_ota_version";
const OTA_PENDING_KEY = "sigmed_ota_pending";
const DEFAULT_BUNDLE_VERSION = "0.1.0";
const UPDATES_BASE = "https://sigmed-tachira.site/updates";
const CHECK_INTERVAL_MS = 10 * 60 * 1000; // 10 min (clave para Tótem 24/7)

/**
 * El tótem no pasa a segundo plano nunca, así que `next()` no se dispararía
 * solo. A esa hora se aplica el bundle pendiente.
 */
const QUIET_HOUR = 3;

export type OtaTarget = "mobile" | "totem" | "tv";

interface OtaManifest {
  version: string;
  url: string;
}

let updaterInitialized = false;
let checkInFlight = false;

/** Próxima ocurrencia de la hora tranquila, en ISO 8601. */
function nextQuietHour(): string {
  const now = new Date();
  const target = new Date(now);
  target.setHours(QUIET_HOUR, 0, 0, 0);
  if (target.getTime() <= now.getTime()) {
    target.setDate(target.getDate() + 1);
  }
  return target.toISOString();
}

/**
 * Sincroniza la versión realmente en ejecución. Si el bundle pendiente ya es
 * el que corre, se olvida para no volver a descargarlo.
 */
async function syncRunningVersion(): Promise<void> {
  try {
    const current = await CapacitorUpdater.current();
    const running = current?.bundle?.version;
    if (!running) return;
    localStorage.setItem(OTA_VERSION_KEY, running);
    if (localStorage.getItem(OTA_PENDING_KEY) === running) {
      localStorage.removeItem(OTA_PENDING_KEY);
    }
  } catch {
    // Runtime viejo sin `current()`: seguimos con lo que haya guardado
  }
}

async function checkForOtaUpdate(target: OtaTarget): Promise<void> {
  if (!Capacitor.isNativePlatform() || checkInFlight) return;
  checkInFlight = true;
  try {
    const res = await fetch(
      `${UPDATES_BASE}/${target}/manifest.json?t=${Date.now()}`,
      { cache: "no-store" },
    );
    if (!res.ok) return;
    const manifest = (await res.json()) as Partial<OtaManifest>;
    if (!manifest.version || !manifest.url) return;

    const running =
      localStorage.getItem(OTA_VERSION_KEY) || DEFAULT_BUNDLE_VERSION;
    const pending = localStorage.getItem(OTA_PENDING_KEY);
    if (manifest.version === running || manifest.version === pending) return;

    const sep = manifest.url.includes("?") ? "&" : "?";
    const bundleUrl = `${manifest.url}${sep}v=${encodeURIComponent(manifest.version)}`;

    const bundle = await CapacitorUpdater.download({
      url: bundleUrl,
      version: manifest.version,
    });

    if (target === "totem") {
      await CapacitorUpdater.setMultiDelay({
        conditionMode: "or",
        delayConditions: [{ kind: "date", value: nextQuietHour() }],
      });
    }

    // `next()` aplica el bundle al salir de la app o al reiniciarla; no corta
    // la sesión del paciente como hacía `set()`, que recargaba al instante.
    await CapacitorUpdater.next({ id: bundle.id });
    localStorage.setItem(OTA_PENDING_KEY, manifest.version);
  } catch {
    // Sin conexión o sin actualización válida; seguir con el bundle actual
  } finally {
    checkInFlight = false;
  }
}

export async function initOtaUpdater(target: OtaTarget): Promise<void> {
  if (!Capacitor.isNativePlatform() || updaterInitialized) return;
  updaterInitialized = true;

  try {
    await CapacitorUpdater.notifyAppReady();
  } catch {
    // Ignore on older runtimes
  }

  void syncRunningVersion().then(() => checkForOtaUpdate(target));

  window.setInterval(() => {
    void checkForOtaUpdate(target);
  }, CHECK_INTERVAL_MS);

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      void checkForOtaUpdate(target);
    }
  });

  window.addEventListener("online", () => {
    void checkForOtaUpdate(target);
  });
}
