import type { TvCredentials, TvSnapshot } from "./types";

const STORAGE_KEY = "sigmed_tv_credentials_v1";
const LEGACY_STORAGE_KEY = "sigmet_tv_credentials_v1";
const FALLBACK_URL_KEY = "sigmed_tv_fallback_url_v1";
const SNAPSHOT_CACHE_PREFIX = "sigmed_tv_snapshot_v1:";
const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, "") || "";

export function normalizeRelayUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/$/, "");
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return trimmed.includes(":") ? `http://${trimmed}` : `http://${trimmed}:8787`;
}

export function loadFallbackUrl(): string {
  try {
    return localStorage.getItem(FALLBACK_URL_KEY) || "";
  } catch {
    return "";
  }
}

export function saveFallbackUrl(rawUrl: string): string {
  const normalized = normalizeRelayUrl(rawUrl);
  try {
    if (normalized) {
      localStorage.setItem(FALLBACK_URL_KEY, normalized);
    } else {
      localStorage.removeItem(FALLBACK_URL_KEY);
    }
  } catch {
    // ignore storage quota errors
  }
  return normalized;
}

export function loadCachedSnapshot(screenCode: string): TvSnapshot | null {
  try {
    const raw = localStorage.getItem(`${SNAPSHOT_CACHE_PREFIX}${screenCode}`);
    return raw ? (JSON.parse(raw) as TvSnapshot) : null;
  } catch {
    return null;
  }
}

export function saveCachedSnapshot(screenCode: string, snapshot: TvSnapshot): void {
  try {
    localStorage.setItem(`${SNAPSHOT_CACHE_PREFIX}${screenCode}`, JSON.stringify(snapshot));
  } catch {
    // ignore storage quota errors
  }
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs = 3500,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export function loadStoredCredentials(): TvCredentials | null {
  try {
    let raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      raw = localStorage.getItem(LEGACY_STORAGE_KEY);
      if (raw) {
        localStorage.setItem(STORAGE_KEY, raw);
        localStorage.removeItem(LEGACY_STORAGE_KEY);
      }
    }
    if (!raw) return null;
    const parsed = JSON.parse(raw) as TvCredentials;
    if (!parsed.device_id || !parsed.secret || !parsed.screen?.code) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveStoredCredentials(creds: TvCredentials): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(creds));
}

export function clearStoredCredentials(): void {
  localStorage.removeItem(STORAGE_KEY);
}

export async function enrollScreen(code: string): Promise<TvCredentials> {
  const res = await fetch(`${API_BASE}/api/tv_signage/v1/enroll/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code: code.trim().toUpperCase() }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.detail || `Error de vinculación (${res.status})`);
  }
  return (await res.json()) as TvCredentials;
}

export interface QrPairingSession {
  session_id: string;
  qr_payload: string;
  poll_secret: string;
  expires_at: string;
}

export async function createQrPairingSession(): Promise<QrPairingSession> {
  const res = await fetch(`${API_BASE}/api/tv_signage/v1/pairing-session/`, {
    method: "POST",
  });
  if (!res.ok) {
    throw new Error("No se pudo iniciar sesión QR");
  }
  return (await res.json()) as QrPairingSession;
}

export async function pollQrPairingSession(
  session: QrPairingSession,
): Promise<
  | { status: "PENDING" | "EXPIRED" }
  | { status: "CLAIMED"; credentials: TvCredentials }
> {
  const res = await fetch(
    `${API_BASE}/api/tv_signage/v1/pairing-session/${encodeURIComponent(session.session_id)}/status/`,
    {
      headers: {
        Authorization: `Poll ${session.poll_secret}`,
      },
    },
  );
  if (!res.ok) {
    throw new Error(`Error consultando estado QR (${res.status})`);
  }
  return (await res.json()) as
    | { status: "PENDING" | "EXPIRED" }
    | { status: "CLAIMED"; credentials: TvCredentials };
}

export class UnauthorizedDeviceError extends Error {
  constructor() {
    super("Dispositivo revocado o no autorizado");
  }
}

export async function fetchScreenSnapshot(
  creds: TvCredentials,
  etag?: string | null,
): Promise<
  | { status: 304; source: "primary" | "lan" }
  | { status: 200; data: TvSnapshot; etag: string | null; source: "primary" | "lan" }
> {
  const headers: Record<string, string> = {
    Authorization: `Device ${creds.device_id}:${creds.secret}`,
  };
  if (etag) {
    headers["If-None-Match"] = etag;
  }

  const path = `/api/tv_signage/v1/screens/${encodeURIComponent(creds.screen.code)}/snapshot/`;
  let primaryError: unknown = null;

  try {
    const res = await fetchWithTimeout(`${API_BASE}${path}`, { headers });
    if (res.status === 401 || res.status === 403 || res.status === 404) {
      throw new UnauthorizedDeviceError();
    }
    if (res.status === 304) {
      return { status: 304, source: "primary" };
    }
    if (res.ok) {
      const data = (await res.json()) as TvSnapshot;
      saveCachedSnapshot(creds.screen.code, data);
      return { status: 200, data, etag: res.headers.get("ETag"), source: "primary" };
    }
    primaryError = new Error(`Error al consultar snapshot (${res.status})`);
  } catch (err) {
    if (err instanceof UnauthorizedDeviceError) throw err;
    primaryError = err;
  }

  const fallbackBase = loadFallbackUrl();
  if (fallbackBase) {
    const lanRes = await fetchWithTimeout(`${fallbackBase}${path}`, { headers });
    if (lanRes.status === 401 || lanRes.status === 403 || lanRes.status === 404) {
      throw new UnauthorizedDeviceError();
    }
    if (lanRes.status === 304) {
      return { status: 304, source: "lan" };
    }
    if (lanRes.ok) {
      const data = (await lanRes.json()) as TvSnapshot;
      saveCachedSnapshot(creds.screen.code, data);
      return { status: 200, data, etag: lanRes.headers.get("ETag"), source: "lan" };
    }
  }

  throw primaryError instanceof Error
    ? primaryError
    : new Error("Error al consultar snapshot");
}

export async function sendHeartbeat(creds: TvCredentials): Promise<void> {
  const path = `/api/tv_signage/v1/screens/${encodeURIComponent(creds.screen.code)}/heartbeat/`;
  const init: RequestInit = {
    method: "POST",
    headers: {
      Authorization: `Device ${creds.device_id}:${creds.secret}`,
    },
  };
  try {
    const res = await fetchWithTimeout(`${API_BASE}${path}`, init);
    if (res.status === 401) {
      throw new UnauthorizedDeviceError();
    }
    if (res.ok) return;
  } catch (err) {
    if (err instanceof UnauthorizedDeviceError) throw err;
  }

  const fallbackBase = loadFallbackUrl();
  if (fallbackBase) {
    await fetchWithTimeout(`${fallbackBase}${path}`, init).catch(() => undefined);
  }
}

export async function logoutScreen(creds: TvCredentials, pin?: string): Promise<void> {
  const res = await fetch(
    `${API_BASE}/api/tv_signage/v1/screens/${encodeURIComponent(creds.screen.code)}/logout/`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Device ${creds.device_id}:${creds.secret}`,
      },
      body: JSON.stringify({ pin: pin || "" }),
    },
  );
  if (res.status === 401) {
    return;
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.detail || "No se pudo desvincular la pantalla");
  }
}
