const VIDEO_CACHE_NAME = "sigmed-tv-videos-v1";
const inFlightDownloads = new Set<string>();

function isCacheApiAvailable(): boolean {
  return typeof window !== "undefined" && "caches" in window;
}

/** Pre-descarga videos de la playlist en CacheStorage y limpia los eliminados. */
export async function syncPlaylistVideoCache(urls: string[]): Promise<void> {
  if (!isCacheApiAvailable()) return;
  const cleanUrls = Array.from(new Set(urls.filter(Boolean)));
  try {
    const cache = await window.caches.open(VIDEO_CACHE_NAME);
    const existingKeys = await cache.keys();
    const keepSet = new Set(cleanUrls);

    for (const req of existingKeys) {
      if (!keepSet.has(req.url)) {
        await cache.delete(req);
      }
    }

    for (const url of cleanUrls) {
      if (inFlightDownloads.has(url)) continue;
      const hit = await cache.match(url);
      if (hit) continue;

      inFlightDownloads.add(url);
      try {
        const res = await fetch(url, { mode: "cors" });
        if (res.ok) {
          await cache.put(url, res.clone());
        }
      } catch {
        // Sin conexión; se reintentará en el próximo sync
      } finally {
        inFlightDownloads.delete(url);
      }
    }
  } catch {
    // CacheStorage no disponible en este contexto
  }
}

/** Devuelve un ObjectURL desde caché local si existe, o null si aún no está descargado. */
export async function getCachedVideoObjectUrl(
  url: string,
): Promise<string | null> {
  if (!isCacheApiAvailable() || !url) return null;
  try {
    const cache = await window.caches.open(VIDEO_CACHE_NAME);
    const hit = await cache.match(url);
    if (!hit) return null;
    const blob = await hit.blob();
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}
