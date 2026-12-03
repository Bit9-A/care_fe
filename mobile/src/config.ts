function normalizeApiBase(rawUrl: string | undefined): string {
  const fallback = "http://127.0.0.1:9000/api/v1";
  const trimmed = (rawUrl ?? "").trim().replace(/\/+$/, "");
  if (!trimmed) return fallback;
  if (trimmed.endsWith("/api/v1")) return trimmed;
  if (trimmed.endsWith("/api")) return `${trimmed}/v1`;
  return `${trimmed}/api/v1`;
}

/**
 * Base URL for the CARE backend API, configured via VITE_API_URL in .env.
 */
export const API_BASE = normalizeApiBase(import.meta.env.VITE_API_URL);

/**
 * Root origin + base path without /api/v1, used for plugin endpoints (/api/<plugin>/).
 */
export const API_ROOT = API_BASE.replace(/\/api\/v1$/, "");

/**
 * When true, uses local cold data (src/mock/db.ts) instead of HTTP requests.
 */
export const IS_DEMO = import.meta.env.VITE_DEMO_MODE === "true";
