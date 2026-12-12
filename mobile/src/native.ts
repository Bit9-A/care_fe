import { Capacitor } from "@capacitor/core";
import { Geolocation } from "@capacitor/geolocation";
import { LocalNotifications } from "@capacitor/local-notifications";
import { PushNotifications } from "@capacitor/push-notifications";
import { NativeBiometric } from "@capgo/capacitor-native-biometric";

const BIOMETRIC_SERVER = "ve.gob.tachira.salud.movil";

export interface GeoCoords {
  lat: number;
  lng: number;
}

export function haversineKm(
  a: GeoCoords,
  b: GeoCoords,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLon = Math.sin(dLon / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLon * sinLon;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export async function getCurrentLocation(): Promise<GeoCoords | null> {
  try {
    if (Capacitor.isNativePlatform()) {
      const perms = await Geolocation.checkPermissions();
      if (perms.location !== "granted") {
        const req = await Geolocation.requestPermissions();
        if (req.location !== "granted" && req.coarseLocation !== "granted") {
          return null;
        }
      }
      const pos = await Geolocation.getCurrentPosition({
        enableHighAccuracy: false,
        timeout: 6000,
      });
      return { lat: pos.coords.latitude, lng: pos.coords.longitude };
    }

    if (!("geolocation" in navigator)) return null;
    return await new Promise<GeoCoords | null>((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) =>
          resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        () => resolve(null),
        { enableHighAccuracy: false, timeout: 6000, maximumAge: 300_000 },
      );
    });
  } catch {
    return null;
  }
}

async function ensureLocalNotificationPermission(): Promise<boolean> {
  try {
    if (Capacitor.isNativePlatform()) {
      const current = await LocalNotifications.checkPermissions();
      if (current.display === "granted") return true;
      const asked = await LocalNotifications.requestPermissions();
      return asked.display === "granted";
    }
    if ("Notification" in window) {
      if (Notification.permission === "granted") return true;
      if (Notification.permission === "denied") return false;
      return (await Notification.requestPermission()) === "granted";
    }
    return false;
  } catch {
    return false;
  }
}

export async function scheduleAppointmentReminders(input: {
  id: string;
  startsAt: string;
  facilityName: string;
}): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  const granted = await ensureLocalNotificationPermission();
  if (!granted) return;

  const startMs = new Date(input.startsAt).getTime();
  const now = Date.now();
  const baseId = Math.abs(
    Array.from(input.id).reduce((acc, ch) => acc * 31 + ch.charCodeAt(0), 7),
  ) % 100_000;

  const notifications = [
    {
      id: baseId + 1,
      title: "Recordatorio de cita médica",
      body: `Mañana tiene cita en ${input.facilityName}.`,
      schedule: { at: new Date(startMs - 24 * 60 * 60 * 1000) },
    },
    {
      id: baseId + 2,
      title: "Su cita es en 2 horas",
      body: `Recuerde llevar su pase QR a ${input.facilityName}.`,
      schedule: { at: new Date(startMs - 2 * 60 * 60 * 1000) },
    },
  ].filter((n) => n.schedule.at.getTime() > now + 60_000);

  if (notifications.length === 0) return;
  try {
    await LocalNotifications.schedule({ notifications });
  } catch {
    // Ignore scheduling errors on unsupported emulators.
  }
}

export async function notifyNow(title: string, body: string): Promise<void> {
  const granted = await ensureLocalNotificationPermission();
  if (!granted) return;

  try {
    if (Capacitor.isNativePlatform()) {
      await LocalNotifications.schedule({
        notifications: [
          {
            id: Math.floor(Date.now() % 1_000_000),
            title,
            body,
            schedule: { at: new Date(Date.now() + 250) },
          },
        ],
      });
    } else if ("Notification" in window && Notification.permission === "granted") {
      new Notification(title, { body, icon: "/logo.png" });
    }
  } catch {
    // Best-effort notification.
  }
}

export async function registerPushIfAvailable(): Promise<string | null> {
  if (!Capacitor.isNativePlatform()) return null;
  try {
    const perms = await PushNotifications.checkPermissions();
    const status =
      perms.receive === "granted"
        ? perms.receive
        : (await PushNotifications.requestPermissions()).receive;
    if (status !== "granted") return null;

    return await new Promise<string | null>((resolve) => {
      const timeout = window.setTimeout(() => resolve(null), 4000);
      void PushNotifications.addListener("registration", (token) => {
        window.clearTimeout(timeout);
        resolve(token.value);
      });
      void PushNotifications.addListener("registrationError", () => {
        window.clearTimeout(timeout);
        resolve(null);
      });
      void PushNotifications.register().catch(() => {
        window.clearTimeout(timeout);
        resolve(null);
      });
    });
  } catch {
    return null;
  }
}

export async function isBiometricReady(): Promise<{
  available: boolean;
  hasSavedCredentials: boolean;
}> {
  if (!Capacitor.isNativePlatform()) {
    return { available: false, hasSavedCredentials: false };
  }
  try {
    const avail = await NativeBiometric.isAvailable({ useFallback: true });
    if (!avail.isAvailable) {
      return { available: false, hasSavedCredentials: false };
    }
    const saved = await NativeBiometric.isCredentialsSaved({
      server: BIOMETRIC_SERVER,
    });
    return { available: true, hasSavedCredentials: Boolean(saved.isSaved) };
  } catch {
    return { available: false, hasSavedCredentials: false };
  }
}

export async function saveBiometricCredentials(
  username: string,
  password: string,
): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false;
  try {
    const avail = await NativeBiometric.isAvailable({ useFallback: true });
    if (!avail.isAvailable) return false;
    await NativeBiometric.setCredentials({
      server: BIOMETRIC_SERVER,
      username,
      password,
    });
    return true;
  } catch {
    return false;
  }
}

export async function loginWithBiometricPrompt(): Promise<{
  username: string;
  password: string;
} | null> {
  if (!Capacitor.isNativePlatform()) return null;
  try {
    await NativeBiometric.verifyIdentity({
      title: "Ingresar a SIGMED",
      subtitle: "Confirma tu identidad con huella o biometría",
      negativeButtonText: "Usar contraseña",
      useFallback: true,
    });
    const creds = await NativeBiometric.getCredentials({
      server: BIOMETRIC_SERVER,
    });
    if (!creds.username || !creds.password) return null;
    return { username: creds.username, password: creds.password };
  } catch {
    return null;
  }
}

export async function clearBiometricCredentials(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await NativeBiometric.deleteCredentials({ server: BIOMETRIC_SERVER });
  } catch {
    // Ignore if nothing was saved
  }
}
