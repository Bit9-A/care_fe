import { Capacitor } from "@capacitor/core";
import { CapacitorUpdater } from "@capgo/capacitor-updater";

const OTA_VERSION_KEY = "sigmed_ota_version";
const OTA_PENDING_KEY = "sigmed_ota_pending";
const DEFAULT_BUNDLE_VERSION = "0.1.0";
const UPDATES_BASE = "https://sigmed-tachira.site/updates";
const CHECK_INTERVAL_MS = 10 * 60 * 1000; // 10 min (clave para Android TV 24/7)

interface OtaManifest {
  version: string;
  url: string;
}

let updaterInitialized = false;
let checkInFlight = false;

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

async function checkForOtaUpdate(): Promise<void> {
  if (!Capacitor.isNativePlatform() || checkInFlight) return;
  checkInFlight = true;
  try {
    const res = await fetch(
      `${UPDATES_BASE}/tv/manifest.json?t=${Date.now()}`,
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

    // `next()` aplica el bundle en el próximo reinicio o al pasar a segundo
    // plano; no interrumpe la cartelería como hacía `set()`.
    await CapacitorUpdater.next({ id: bundle.id });
    localStorage.setItem(OTA_PENDING_KEY, manifest.version);
  } catch {
    // Sin conexión o sin actualización válida; seguir con el bundle actual
  } finally {
    checkInFlight = false;
  }
}

export async function initOtaUpdater(): Promise<void> {
  if (!Capacitor.isNativePlatform() || updaterInitialized) return;
  updaterInitialized = true;

  try {
    await CapacitorUpdater.notifyAppReady();
  } catch {
    // Ignore on older runtimes
  }

  void syncRunningVersion().then(() => checkForOtaUpdate());

  window.setInterval(() => {
    void checkForOtaUpdate();
  }, CHECK_INTERVAL_MS);

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      void checkForOtaUpdate();
    }
  });

  window.addEventListener("online", () => {
    void checkForOtaUpdate();
  });
}
