import { Capacitor } from "@capacitor/core";
import { CapacitorUpdater } from "@capgo/capacitor-updater";

const OTA_VERSION_KEY = "sigmed_ota_version";
const DEFAULT_BUNDLE_VERSION = "0.1.0";
const UPDATES_BASE = "https://sigmed-tachira.site/updates";

export type OtaTarget = "mobile" | "totem" | "tv";

interface OtaManifest {
  version: string;
  url: string;
}

export async function initOtaUpdater(target: OtaTarget): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;

  try {
    await CapacitorUpdater.notifyAppReady();
  } catch {
    // Ignore on older runtimes
  }

  try {
    const res = await fetch(`${UPDATES_BASE}/${target}/manifest.json`, {
      cache: "no-store",
    });
    if (!res.ok) return;
    const manifest = (await res.json()) as Partial<OtaManifest>;
    if (!manifest.version || !manifest.url) return;

    const currentVersion =
      localStorage.getItem(OTA_VERSION_KEY) || DEFAULT_BUNDLE_VERSION;
    if (manifest.version === currentVersion) return;

    const bundle = await CapacitorUpdater.download({
      url: manifest.url,
      version: manifest.version,
    });
    localStorage.setItem(OTA_VERSION_KEY, manifest.version);
    await CapacitorUpdater.set(bundle);
  } catch {
    // Offline or no update available; continue running current bundle
  }
}
