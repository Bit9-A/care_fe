import type { TvCredentials, TvSnapshot } from "./types";

const STORAGE_KEY = "sigmed_tv_credentials_v1";
const LEGACY_STORAGE_KEY = "sigmet_tv_credentials_v1";
const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, "") || "";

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
        "X-Poll-Secret": session.poll_secret,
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
): Promise<{ status: 304 } | { status: 200; data: TvSnapshot; etag: string | null }> {
  const headers: Record<string, string> = {
    Authorization: `Device ${creds.device_id}:${creds.secret}`,
  };
  if (etag) {
    headers["If-None-Match"] = etag;
  }

  const res = await fetch(
    `${API_BASE}/api/tv_signage/v1/screens/${encodeURIComponent(creds.screen.code)}/snapshot/`,
    { headers },
  );

  if (res.status === 401 || res.status === 403 || res.status === 404) {
    throw new UnauthorizedDeviceError();
  }
  if (res.status === 304) {
    return { status: 304 };
  }
  if (!res.ok) {
    throw new Error(`Error al consultar snapshot (${res.status})`);
  }

  return {
    status: 200,
    data: (await res.json()) as TvSnapshot,
    etag: res.headers.get("ETag"),
  };
}

export async function sendHeartbeat(creds: TvCredentials): Promise<void> {
  const res = await fetch(
    `${API_BASE}/api/tv_signage/v1/screens/${encodeURIComponent(creds.screen.code)}/heartbeat/`,
    {
      method: "POST",
      headers: {
        Authorization: `Device ${creds.device_id}:${creds.secret}`,
      },
    },
  );
  if (res.status === 401) {
    throw new UnauthorizedDeviceError();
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
