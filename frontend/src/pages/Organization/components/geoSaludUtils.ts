import { FacilityListRead } from "@/types/facility/facility";
import {
  TRAFFIC_LIGHT_META,
  TrafficLightStatus,
} from "@/types/indicators/thresholds";

/** Default viewport for Venezuela-focused maps and location pickers. */
export const VENEZUELA_CENTER: [number, number] = [7.15, -66.58];
export const VENEZUELA_DEFAULT_ZOOM = 6;

function isValidLatitude(latitude: number): boolean {
  return Number.isFinite(latitude) && latitude >= -90 && latitude <= 90;
}

function isValidLongitude(longitude: number): boolean {
  return Number.isFinite(longitude) && longitude >= -180 && longitude <= 180;
}

function formatGeoPath(obj: {
  name: string;
  parent?: { name?: string; parent?: unknown };
}): string {
  const levels: string[] = [];
  let current:
    | { name?: string; parent?: { name?: string; parent?: unknown } }
    | undefined = obj;
  while (current?.name) {
    levels.push(current.name);
    current = current.parent as
      | { name?: string; parent?: { name?: string; parent?: unknown } }
      | undefined;
  }
  return levels.join(", ");
}

export type GeoSaludColorMode = "category" | "metrics";

export interface MarkerVisualMeta {
  bgClass: string;
  pinRingClass: string;
  labelKey: string;
}

export type LocationFilterStatus = "all" | "located" | "unlocated";

export type MapStyleId = "voyager" | "positron" | "osm";

export type FacilityCategoryId =
  | "hospital"
  | "ambulatory"
  | "integral_care"
  | "clinic"
  | "diagnostics_pharmacy"
  | "other";

export interface GeoCoordinates {
  lat: number;
  lng: number;
}

export interface MapViewport {
  center: [number, number];
  zoom: number;
}

export interface FacilityCategoryMeta {
  id: FacilityCategoryId;
  labelKey: string;
  bgClass: string;
  pinRingClass: string;
}

export interface GeoSaludFacilityItem {
  facility: FacilityListRead;
  coords: GeoCoordinates | null;
  category: FacilityCategoryMeta;
  geoPath: string;
}

export interface LocatedGeoSaludFacility extends GeoSaludFacilityItem {
  coords: GeoCoordinates;
}

export interface SingleMapMarker {
  type: "single";
  id: string;
  item: LocatedGeoSaludFacility;
  /** Deterministic spiderfy offset in pixels [dx, dy] for co-located facilities. */
  pixelOffset: [number, number];
}

export interface ClusterMapMarker {
  type: "cluster";
  id: string;
  center: [number, number];
  items: LocatedGeoSaludFacility[];
}

export type MapMarkerItem = SingleMapMarker | ClusterMapMarker;

export const FACILITY_FOCUS_ZOOM = 15;
export const MIN_MAP_ZOOM = 3;
export const MAX_MAP_ZOOM = 18;
export const CLUSTER_ZOOM_THRESHOLD = 14;
export const CLUSTER_PIXEL_RADIUS = 54;

/**
 * CARTO dejó de servir sus basemaps sin clave: el tile vuelve con la leyenda
 * "API KEY REQUIRED". Si no hay clave configurada, se usa OpenStreetMap, que
 * no requiere registro.
 */
const CARTO_API_KEY = (import.meta.env?.REACT_CARTO_API_KEY ?? "").trim();

const cartoUrl = (
  stylePath: string,
  x: number,
  y: number,
  z: number,
  dpr?: number,
) =>
  `https://basemaps.cartocdn.com/${stylePath}/${z}/${x}/${y}${
    dpr && dpr >= 2 ? "@2x" : ""
  }.png${CARTO_API_KEY ? `?api_key=${CARTO_API_KEY}` : ""}`;

export const hasCartoApiKey = () => CARTO_API_KEY.length > 0;

export const MAP_TILE_PROVIDERS: Record<
  MapStyleId,
  (x: number, y: number, z: number, dpr?: number) => string
> = {
  voyager: (x, y, z, dpr) => cartoUrl("rastertiles/voyager", x, y, z, dpr),
  positron: (x, y, z, dpr) => cartoUrl("light_all", x, y, z, dpr),
  osm: (x, y, z) => `https://tile.openstreetmap.org/${z}/${x}/${y}.png`,
};

export interface MapStyleOption {
  id: MapStyleId;
  labelKey: string;
  attributionKey: string;
}

const OSM_STYLE: MapStyleOption = {
  id: "osm",
  labelKey: "geosalud_style_osm",
  attributionKey: "geosalud_attribution_osm",
};

/** Los estilos CARTO solo se ofrecen si hay clave configurada. */
export const MAP_STYLE_OPTIONS: MapStyleOption[] = hasCartoApiKey()
  ? [
      {
        id: "voyager",
        labelKey: "geosalud_style_voyager",
        attributionKey: "geosalud_attribution_carto",
      },
      {
        id: "positron",
        labelKey: "geosalud_style_positron",
        attributionKey: "geosalud_attribution_carto",
      },
      OSM_STYLE,
    ]
  : [OSM_STYLE];

export const DEFAULT_MAP_STYLE: MapStyleId = MAP_STYLE_OPTIONS[0].id;

export const FACILITY_CATEGORY_META: Record<
  FacilityCategoryId,
  FacilityCategoryMeta
> = {
  hospital: {
    id: "hospital",
    labelKey: "geosalud_category_hospital",
    bgClass: "bg-rose-500",
    pinRingClass: "ring-rose-400/45",
  },
  ambulatory: {
    id: "ambulatory",
    labelKey: "geosalud_category_ambulatory",
    bgClass: "bg-primary-500",
    pinRingClass: "ring-primary-400/45",
  },
  integral_care: {
    id: "integral_care",
    labelKey: "geosalud_category_integral_care",
    bgClass: "bg-emerald-500",
    pinRingClass: "ring-emerald-400/45",
  },
  clinic: {
    id: "clinic",
    labelKey: "geosalud_category_clinic",
    bgClass: "bg-violet-500",
    pinRingClass: "ring-violet-400/45",
  },
  diagnostics_pharmacy: {
    id: "diagnostics_pharmacy",
    labelKey: "geosalud_category_diagnostics_pharmacy",
    bgClass: "bg-amber-500",
    pinRingClass: "ring-amber-400/45",
  },
  other: {
    id: "other",
    labelKey: "geosalud_category_other",
    bgClass: "bg-sky-600",
    pinRingClass: "ring-sky-400/45",
  },
};

export const FACILITY_CATEGORY_ORDER: FacilityCategoryId[] = [
  "hospital",
  "ambulatory",
  "integral_care",
  "clinic",
  "diagnostics_pharmacy",
  "other",
];

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function categorizeFacilityType(
  facilityType?: string,
): FacilityCategoryMeta {
  if (!facilityType) {
    return FACILITY_CATEGORY_META.other;
  }

  const normalized = normalizeText(facilityType);

  if (normalized.includes("hospital")) {
    return FACILITY_CATEGORY_META.hospital;
  }

  if (
    normalized.includes("cdi") ||
    normalized.includes("diagnostico integral") ||
    normalized.includes("sri") ||
    normalized.includes("rehabilitacion integral") ||
    normalized.includes("alta tecnologia") ||
    /\bcat\b/.test(normalized)
  ) {
    return FACILITY_CATEGORY_META.integral_care;
  }

  if (
    normalized.includes("ambulatorio") ||
    normalized.includes("consultorio") ||
    normalized.includes("consulta") ||
    normalized.includes("casa de la mujer") ||
    normalized.includes("salud sexual")
  ) {
    return FACILITY_CATEGORY_META.ambulatory;
  }

  if (
    normalized.includes("farmacia") ||
    normalized.includes("laboratorio") ||
    normalized.includes("banco de sangre")
  ) {
    return FACILITY_CATEGORY_META.diagnostics_pharmacy;
  }

  if (
    (normalized.includes("clinica") && !normalized.includes("no clinica")) ||
    normalized.includes("policlinico") ||
    normalized.includes("telemedicina") ||
    normalized.includes("optica") ||
    normalized.includes("centro")
  ) {
    return FACILITY_CATEGORY_META.clinic;
  }

  return FACILITY_CATEGORY_META.other;
}

export function parseFacilityCoordinates(
  latitude?: string | number | null,
  longitude?: string | number | null,
): GeoCoordinates | null {
  const latStr = String(latitude ?? "").trim();
  const lngStr = String(longitude ?? "").trim();

  if (!latStr || !lngStr) {
    return null;
  }

  const lat = Number(latStr);
  const lng = Number(lngStr);

  if (!isValidLatitude(lat) || !isValidLongitude(lng)) {
    return null;
  }

  if (lat === 0 && lng === 0) {
    return null;
  }

  return { lat, lng };
}

export function enrichFacilityForGeoSalud(
  facility: FacilityListRead,
): GeoSaludFacilityItem {
  const coords = parseFacilityCoordinates(
    facility.latitude,
    facility.longitude,
  );
  const category = categorizeFacilityType(facility.facility_type);
  const geoPath = facility.geo_organization
    ? formatGeoPath(facility.geo_organization)
    : "";

  return {
    facility,
    coords,
    category,
    geoPath,
  };
}

export function getMarkerVisualMeta(
  item: GeoSaludFacilityItem,
  colorMode: GeoSaludColorMode,
  status?: TrafficLightStatus,
): MarkerVisualMeta {
  if (colorMode === "metrics") {
    const meta = TRAFFIC_LIGHT_META[status ?? "gray"];
    return {
      bgClass: meta.bgClass,
      pinRingClass: meta.pinRingClass,
      labelKey: meta.labelKey,
    };
  }

  return {
    bgClass: item.category.bgClass,
    pinRingClass: item.category.pinRingClass,
    labelKey: item.category.labelKey,
  };
}

export function isLocatedFacility(
  item: GeoSaludFacilityItem,
): item is LocatedGeoSaludFacility {
  return item.coords !== null;
}

export function abortableDelay(
  ms: number,
  signal?: AbortSignal,
): Promise<void> {
  if (signal?.aborted) {
    return Promise.reject(new DOMException("Aborted", "AbortError"));
  }

  return new Promise((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException("Aborted", "AbortError"));
    };

    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);

    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

const MAX_MERCATOR_LAT = 85.05112878;

function clampMercatorLat(lat: number): number {
  return Math.max(-MAX_MERCATOR_LAT, Math.min(MAX_MERCATOR_LAT, lat));
}

function latToMercatorY(lat: number): number {
  const clampedLat = clampMercatorLat(lat);
  const sinLat = Math.sin((clampedLat * Math.PI) / 180);
  return 0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI);
}

function latLngToWorldPixel(
  lat: number,
  lng: number,
  zoom: number,
): [number, number] {
  const scale = 256 * Math.pow(2, zoom);
  const x = ((lng + 180) / 360) * scale;
  const y = latToMercatorY(lat) * scale;
  return [x, y];
}

function buildSpiderfiedSingles(
  items: LocatedGeoSaludFacility[],
): SingleMapMarker[] {
  // Group facilities sharing identical or near-identical (~1 m) coordinates
  const buckets = new Map<string, LocatedGeoSaludFacility[]>();

  for (const item of items) {
    const key = `${item.coords.lat.toFixed(5)},${item.coords.lng.toFixed(5)}`;
    const group = buckets.get(key);
    if (group) {
      group.push(item);
    } else {
      buckets.set(key, [item]);
    }
  }

  const markers: SingleMapMarker[] = [];

  for (const group of buckets.values()) {
    if (group.length === 1) {
      markers.push({
        type: "single",
        id: group[0].facility.id,
        item: group[0],
        pixelOffset: [0, 0],
      });
      continue;
    }

    const sorted = [...group].sort((a, b) =>
      a.facility.id.localeCompare(b.facility.id),
    );
    const radius = Math.min(34, 20 + (sorted.length - 2) * 3);

    sorted.forEach((item, index) => {
      const angle = (2 * Math.PI * index) / sorted.length - Math.PI / 2;
      const dx = Math.round(radius * Math.cos(angle));
      const dy = Math.round(radius * Math.sin(angle));

      markers.push({
        type: "single",
        id: item.facility.id,
        item,
        pixelOffset: [dx, dy],
      });
    });
  }

  return markers;
}

export function clusterFacilities(
  items: LocatedGeoSaludFacility[],
  zoom: number,
  pixelRadius = CLUSTER_PIXEL_RADIUS,
): MapMarkerItem[] {
  if (items.length === 0) {
    return [];
  }

  if (zoom >= CLUSTER_ZOOM_THRESHOLD) {
    return buildSpiderfiedSingles(items);
  }

  const effectiveZoom = Math.max(MIN_MAP_ZOOM, Math.floor(zoom));
  const radiusSquared = pixelRadius * pixelRadius;

  interface WorkingCluster {
    items: LocatedGeoSaludFacility[];
    sumLat: number;
    sumLng: number;
    sumX: number;
    sumY: number;
    centerX: number;
    centerY: number;
  }

  const clusters: WorkingCluster[] = [];

  for (const item of items) {
    const [px, py] = latLngToWorldPixel(
      item.coords.lat,
      item.coords.lng,
      effectiveZoom,
    );

    let matchedCluster: WorkingCluster | null = null;
    let bestDistSq = radiusSquared;

    for (const cluster of clusters) {
      const dx = px - cluster.centerX;
      const dy = py - cluster.centerY;
      const distSq = dx * dx + dy * dy;
      if (distSq <= bestDistSq) {
        bestDistSq = distSq;
        matchedCluster = cluster;
      }
    }

    if (matchedCluster) {
      matchedCluster.items.push(item);
      matchedCluster.sumLat += item.coords.lat;
      matchedCluster.sumLng += item.coords.lng;
      matchedCluster.sumX += px;
      matchedCluster.sumY += py;
      const count = matchedCluster.items.length;
      matchedCluster.centerX = matchedCluster.sumX / count;
      matchedCluster.centerY = matchedCluster.sumY / count;
    } else {
      clusters.push({
        items: [item],
        sumLat: item.coords.lat,
        sumLng: item.coords.lng,
        sumX: px,
        sumY: py,
        centerX: px,
        centerY: py,
      });
    }
  }

  return clusters.map((cluster) => {
    if (cluster.items.length === 1) {
      const only = cluster.items[0];
      return {
        type: "single",
        id: only.facility.id,
        item: only,
        pixelOffset: [0, 0],
      };
    }

    const count = cluster.items.length;
    const centerLat = clampMercatorLat(cluster.sumLat / count);
    const centerLng = cluster.sumLng / count;
    const firstId = cluster.items[0].facility.id;

    return {
      type: "cluster",
      id: `cluster-${firstId}-${count}`,
      center: [centerLat, centerLng],
      items: cluster.items,
    };
  });
}

export function computeViewportForFacilities(
  items: LocatedGeoSaludFacility[],
  mapWidth: number,
  mapHeight: number,
): MapViewport {
  if (items.length === 0) {
    return {
      center: VENEZUELA_CENTER,
      zoom: VENEZUELA_DEFAULT_ZOOM,
    };
  }

  if (items.length === 1) {
    return {
      center: [clampMercatorLat(items[0].coords.lat), items[0].coords.lng],
      zoom: FACILITY_FOCUS_ZOOM,
    };
  }

  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLng = Infinity;
  let maxLng = -Infinity;

  for (const item of items) {
    const { lat, lng } = item.coords;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
    if (lng < minLng) minLng = lng;
    if (lng > maxLng) maxLng = lng;
  }

  const centerLat = clampMercatorLat((minLat + maxLat) / 2);
  const centerLng = (minLng + maxLng) / 2;

  const usableWidth = Math.max(120, Math.min(mapWidth, mapWidth - 140));
  const usableHeight = Math.max(120, Math.min(mapHeight, mapHeight - 140));

  const lngFraction = Math.abs(maxLng - minLng) / 360;
  const latFraction = Math.abs(latToMercatorY(maxLat) - latToMercatorY(minLat));

  let zoom = FACILITY_FOCUS_ZOOM;

  if (lngFraction > 1e-6) {
    const lngZoom = Math.log2(usableWidth / (256 * lngFraction));
    zoom = Math.min(zoom, lngZoom);
  }

  if (latFraction > 1e-6) {
    const latZoom = Math.log2(usableHeight / (256 * latFraction));
    zoom = Math.min(zoom, latZoom);
  }

  const clampedZoom = Math.max(
    MIN_MAP_ZOOM,
    Math.min(FACILITY_FOCUS_ZOOM, Math.floor(zoom)),
  );

  return {
    center: [centerLat, centerLng],
    zoom: clampedZoom,
  };
}
