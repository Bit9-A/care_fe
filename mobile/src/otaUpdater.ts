import { Capacitor } from "@capacitor/core";
import { CapacitorUpdater } from "@capgo/capacitor-updater";

const OTA_VERSION_KEY = "sigmed_ota_version";
const DEFAULT_BUNDLE_VERSION = "0.1.0";
const UPDATES_BASE = "https://sigmed-tachira.site/updates";
const CHECK_INTERVAL_MS = 10 * 60 * 1000; // 10 min (clave para Tótem 24/7)

export type OtaTarget = "mobile" | "totem" | "tv";

interface OtaManifest {
  version: string;
  url: string;
}

let updaterInitialized = false;
let checkInFlight = false;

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

    const currentVersion =
      localStorage.getItem(OTA_VERSION_KEY) || DEFAULT_BUNDLE_VERSION;
    if (manifest.version === currentVersion) return;

    const sep = manifest.url.includes("?") ? "&" : "?";
    const bundleUrl = `${manifest.url}${sep}v=${encodeURIComponent(manifest.version)}`;

    const bundle = await CapacitorUpdater.download({
      url: bundleUrl,
      version: manifest.version,
    });
    await CapacitorUpdater.set(bundle);
    localStorage.setItem(OTA_VERSION_KEY, manifest.version);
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

  void checkForOtaUpdate(target);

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
