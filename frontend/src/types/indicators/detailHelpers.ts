import {
  EncountersTopDxCode,
  IndicatorSummaryItem,
  MetricKey,
  MetricQuality,
} from "./indicators";
import { evaluateMetricTrafficLight, TrafficLightStatus } from "./thresholds";

export type IndicatorGroupId = "capacity" | "clinical" | "operations";

export interface IndicatorGroupDefinition {
  id: IndicatorGroupId;
  labelKey: string;
  keys: readonly MetricKey[];
}

export const INDICATOR_GROUPS: readonly IndicatorGroupDefinition[] = [
  {
    id: "capacity",
    labelKey: "indicator_group_capacity",
    keys: [
      "occupancy_current",
      "occupancy_daily",
      "los_median",
      "hours_coverage",
    ],
  },
  {
    id: "clinical",
    labelKey: "indicator_group_clinical",
    keys: ["encounters_day", "token_noshow_rate", "encounters_top_dx"],
  },
  {
    id: "operations",
    labelKey: "indicator_group_operations",
    keys: [
      "stockout_risk",
      "expiry_risk",
      "resource_requests_open",
      "staff_active",
    ],
  },
] as const;

export type TrendMetricKey = Exclude<MetricKey, "encounters_top_dx">;

export const TREND_METRIC_KEYS: readonly TrendMetricKey[] = [
  "occupancy_current",
  "occupancy_daily",
  "los_median",
  "hours_coverage",
  "encounters_day",
  "token_noshow_rate",
  "stockout_risk",
  "expiry_risk",
  "resource_requests_open",
  "staff_active",
] as const;

export function isTrendMetricKey(key: MetricKey): key is TrendMetricKey {
  return key !== "encounters_top_dx";
}

export const METRIC_LABEL_KEYS: Record<MetricKey, string> = {
  occupancy_current: "indicator_metric_occupancy_current",
  occupancy_daily: "indicator_metric_occupancy_daily",
  los_median: "indicator_metric_los_median",
  hours_coverage: "indicator_metric_hours_coverage",
  encounters_day: "indicator_metric_encounters_day",
  encounters_top_dx: "indicator_metric_encounters_top_dx",
  token_noshow_rate: "indicator_metric_token_noshow_rate",
  stockout_risk: "indicator_metric_stockout_risk",
  expiry_risk: "indicator_metric_expiry_risk",
  resource_requests_open: "indicator_metric_resource_requests_open",
  staff_active: "indicator_metric_staff_active",
};

export const STAFF_BUCKET_ORDER = [
  "doctor",
  "nurse",
  "pharmacist",
  "admin",
  "staff",
  "volunteer",
  "other",
] as const;

export type KnownStaffBucket = (typeof STAFF_BUCKET_ORDER)[number];

export const STAFF_BUCKET_LABEL_KEYS: Record<KnownStaffBucket, string> = {
  doctor: "indicator_staff_bucket_doctor",
  nurse: "indicator_staff_bucket_nurse",
  pharmacist: "indicator_staff_bucket_pharmacist",
  admin: "indicator_staff_bucket_admin",
  staff: "indicator_staff_bucket_staff",
  volunteer: "indicator_staff_bucket_volunteer",
  other: "indicator_staff_bucket_other",
};

export function getStaffBucketLabelKey(bucket: string): string | null {
  const normalized = bucket.trim().toLowerCase() as KnownStaffBucket;
  return normalized in STAFF_BUCKET_LABEL_KEYS
    ? STAFF_BUCKET_LABEL_KEYS[normalized]
    : null;
}

export interface OccupancyCurrentDetail {
  rate: number;
  occupied: number | null;
  total: number | null;
}

export interface OccupancyDailyDetail {
  rate: number;
  meanOccupied: number | null;
  totalBeds: number | null;
}

export interface LosMedianDetail {
  primaryDays: number;
  primaryWindow: "30d" | "90d";
  medianDays30d: number | null;
  medianDays90d: number | null;
  sampleSize30d: number | null;
  sampleSize90d: number | null;
}

export interface HoursCoverageDetail {
  hoursPerWeek: number;
  is24Hours: boolean;
  daysOpen: number | null;
  daysClosed: number | null;
  hoursOnDate: number | null;
}

export interface EncountersDayDetail {
  total: number;
  imp: number | null;
  amb: number | null;
  emer: number | null;
  other: number | null;
}

export interface EncountersTopDxDetail {
  total: number;
  windowDays: number | null;
  topCodes: EncountersTopDxCode[];
}

export interface TokenNoshowRateDetail {
  rate: number;
  noshow: number | null;
  cancelled: number | null;
  denominator: number | null;
  windowDays: number | null;
}

export interface StockoutRiskDetail {
  atRiskCount: number;
  totalItems: number | null;
  rate: number | null;
  horizonDays: number | null;
  byRotationLevel: {
    high: number | null;
    medium: number | null;
    low: number | null;
  };
  truncated: boolean;
}

export interface ExpiryRiskDetail {
  expiryRiskUnits: number | null;
  itemsAtRisk: number;
  totalItems: number | null;
  truncated: boolean;
}

export interface ResourceRequestsOpenDetail {
  total: number;
  emergency: number | null;
  pending: number | null;
  approvedUnassigned: number | null;
  topCategories: Array<{ category: string; count: number }>;
}

export interface StaffActiveDetail {
  total: number;
  byBucket: Array<{ bucket: string; count: number }>;
}

export interface IndicatorDetailMap {
  occupancy_current: OccupancyCurrentDetail;
  occupancy_daily: OccupancyDailyDetail;
  los_median: LosMedianDetail;
  hours_coverage: HoursCoverageDetail;
  encounters_day: EncountersDayDetail;
  encounters_top_dx: EncountersTopDxDetail;
  token_noshow_rate: TokenNoshowRateDetail;
  stockout_risk: StockoutRiskDetail;
  expiry_risk: ExpiryRiskDetail;
  resource_requests_open: ResourceRequestsOpenDetail;
  staff_active: StaffActiveDetail;
}

export type ParsedIndicatorDetailFor<K extends MetricKey> = K extends MetricKey
  ? | {
        key: K;
        hasData: false;
        status: "gray";
        quality: MetricQuality;
        date: string | null;
        isPartial: false;
        details: null;
      }
    | {
        key: K;
        hasData: true;
        status: TrafficLightStatus;
        quality: MetricQuality;
        date: string | null;
        isPartial: boolean;
        details: IndicatorDetailMap[K];
      }
  : never;

export type ParsedIndicatorDetail = ParsedIndicatorDetailFor<MetricKey>;

function isValidIndicatorEntry(
  entry: IndicatorSummaryItem | undefined,
): entry is IndicatorSummaryItem {
  return Boolean(
    entry &&
    entry.quality !== "no_data" &&
    entry.value &&
    typeof entry.value === "object" &&
    !Array.isArray(entry.value) &&
    !("error" in entry.value),
  );
}

function asFiniteNumber(raw: unknown): number | null {
  if (typeof raw === "number") {
    return Number.isFinite(raw) ? raw : null;
  }
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (trimmed === "") {
      return null;
    }
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function asFiniteNumberRecord(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return {};
  }
  const result: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const num = asFiniteNumber(v);
    if (num !== null) {
      result[k] = num;
    }
  }
  return result;
}

function parseRotationBreakdown(
  rawPrimary: unknown,
  rawFallback: unknown,
): { high: number | null; medium: number | null; low: number | null } {
  const hasPrimaryObject =
    Boolean(rawPrimary) &&
    typeof rawPrimary === "object" &&
    !Array.isArray(rawPrimary);
  const source = hasPrimaryObject
    ? asFiniteNumberRecord(rawPrimary)
    : asFiniteNumberRecord(rawFallback);

  const normalized: Record<string, number> = {};
  for (const [k, v] of Object.entries(source)) {
    normalized[k.trim().toLowerCase()] = v;
  }

  return {
    high: "high" in normalized ? normalized.high : null,
    medium: "medium" in normalized ? normalized.medium : null,
    low: "low" in normalized ? normalized.low : null,
  };
}

function parseTopDxCodes(raw: unknown): EncountersTopDxCode[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const items: EncountersTopDxCode[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      continue;
    }
    const record = item as Record<string, unknown>;
    const code = typeof record.code === "string" ? record.code.trim() : "";
    const display =
      typeof record.display === "string" ? record.display.trim() : "";
    const count = asFiniteNumber(record.count);
    if ((code || display) && count !== null) {
      items.push({ code, display, count });
    }
  }
  return items.slice(0, 5);
}

function parseTopCategories(
  raw: unknown,
): Array<{ category: string; count: number }> {
  const record = asFiniteNumberRecord(raw);
  return Object.entries(record)
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 4)
    .map(([category, count]) => ({ category, count }));
}

function parseStaffBuckets(
  raw: unknown,
): Array<{ bucket: string; count: number }> {
  const record = asFiniteNumberRecord(raw);
  const normalized = new Map<string, number>();

  for (const [key, count] of Object.entries(record)) {
    const trimmed = key.trim().toLowerCase();
    if (!trimmed || count <= 0) {
      continue;
    }
    normalized.set(trimmed, (normalized.get(trimmed) ?? 0) + count);
  }

  const ordered: Array<{ bucket: string; count: number }> = [];
  for (const canonical of STAFF_BUCKET_ORDER) {
    const count = normalized.get(canonical);
    if (count !== undefined) {
      ordered.push({ bucket: canonical, count });
      normalized.delete(canonical);
    }
  }

  const extras = Array.from(normalized.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([bucket, count]) => ({ bucket, count }));

  return [...ordered, ...extras];
}

function makeNoDataResult(
  key: MetricKey,
  entry: IndicatorSummaryItem | undefined,
): ParsedIndicatorDetail {
  return {
    key,
    hasData: false,
    status: "gray",
    quality: entry?.quality ?? "no_data",
    date: entry?.date ?? null,
    isPartial: false,
    details: null,
  };
}

export function formatCompactDecimal(value: number): string {
  if (Number.isInteger(value)) {
    return String(value);
  }
  return String(Number(value.toFixed(1)));
}

export function indexSummaryByMetricKey(
  results: readonly IndicatorSummaryItem[] | undefined,
): Partial<Record<MetricKey, IndicatorSummaryItem>> {
  const indexed: Partial<Record<MetricKey, IndicatorSummaryItem>> = {};
  if (!results) {
    return indexed;
  }
  for (const item of results) {
    indexed[item.key] = item;
  }
  return indexed;
}

export function getLatestSummaryDate(
  results: readonly IndicatorSummaryItem[] | undefined,
): string | null {
  if (!results) {
    return null;
  }
  let latest: string | null = null;
  for (const item of results) {
    if (item.date && (!latest || item.date > latest)) {
      latest = item.date;
    }
  }
  return latest;
}

function parseIndicatorDetailEntryImpl(
  key: MetricKey,
  entry: IndicatorSummaryItem | undefined,
): ParsedIndicatorDetail {
  if (!isValidIndicatorEntry(entry)) {
    return makeNoDataResult(key, entry);
  }

  const val = entry.value;
  const status = evaluateMetricTrafficLight(key, val, entry.quality);
  const quality = entry.quality;
  const date = entry.date ?? null;
  const basePartial = quality === "partial";

  switch (key) {
    case "occupancy_current": {
      const rate = asFiniteNumber(val.rate);
      if (rate === null) {
        return makeNoDataResult(key, entry);
      }
      return {
        key,
        hasData: true,
        status,
        quality,
        date,
        isPartial: basePartial,
        details: {
          rate,
          occupied:
            asFiniteNumber(val.occupied) ?? asFiniteNumber(val.numerator),
          total: asFiniteNumber(val.total) ?? asFiniteNumber(val.denominator),
        },
      };
    }

    case "occupancy_daily": {
      const rate = asFiniteNumber(val.rate);
      if (rate === null) {
        return makeNoDataResult(key, entry);
      }
      return {
        key,
        hasData: true,
        status,
        quality,
        date,
        isPartial: basePartial,
        details: {
          rate,
          meanOccupied:
            asFiniteNumber(val.mean_occupied) ?? asFiniteNumber(val.numerator),
          totalBeds:
            asFiniteNumber(val.total_beds) ?? asFiniteNumber(val.denominator),
        },
      };
    }

    case "los_median": {
      const medianDays30d =
        asFiniteNumber(val.median_days_30d) ??
        asFiniteNumber(val.weighted_mean_days_30d);
      const medianDays90d =
        asFiniteNumber(val.median_days_90d) ??
        asFiniteNumber(val.weighted_mean_days_90d);
      if (medianDays30d === null && medianDays90d === null) {
        return makeNoDataResult(key, entry);
      }
      return {
        key,
        hasData: true,
        status,
        quality,
        date,
        isPartial: basePartial,
        details: {
          primaryDays: medianDays30d ?? (medianDays90d as number),
          primaryWindow: medianDays30d !== null ? "30d" : "90d",
          medianDays30d,
          medianDays90d,
          sampleSize30d: asFiniteNumber(val.sample_size_30d),
          sampleSize90d: asFiniteNumber(val.sample_size_90d),
        },
      };
    }

    case "hours_coverage": {
      const hoursPerWeek =
        asFiniteNumber(val.hours_per_week) ??
        asFiniteNumber(val.mean_hours_per_week);
      if (hoursPerWeek === null) {
        return makeNoDataResult(key, entry);
      }
      return {
        key,
        hasData: true,
        status,
        quality,
        date,
        isPartial: basePartial,
        details: {
          hoursPerWeek,
          is24Hours: val.is_24_hours === true,
          daysOpen: asFiniteNumber(val.days_open),
          daysClosed: asFiniteNumber(val.days_closed),
          hoursOnDate: asFiniteNumber(val.hours_on_date),
        },
      };
    }

    case "encounters_day": {
      const total = asFiniteNumber(val.total);
      if (total === null) {
        return makeNoDataResult(key, entry);
      }
      return {
        key,
        hasData: true,
        status,
        quality,
        date,
        isPartial: basePartial,
        details: {
          total,
          imp: asFiniteNumber(val.imp),
          amb: asFiniteNumber(val.amb),
          emer: asFiniteNumber(val.emer),
          other: asFiniteNumber(val.other),
        },
      };
    }

    case "encounters_top_dx": {
      const total = asFiniteNumber(val.total);
      if (total === null) {
        return makeNoDataResult(key, entry);
      }
      return {
        key,
        hasData: true,
        status,
        quality,
        date,
        isPartial: basePartial,
        details: {
          total,
          windowDays: asFiniteNumber(val.window_days),
          topCodes: parseTopDxCodes(val.top_codes),
        },
      };
    }

    case "token_noshow_rate": {
      const rate = asFiniteNumber(val.rate);
      if (rate === null) {
        return makeNoDataResult(key, entry);
      }
      return {
        key,
        hasData: true,
        status,
        quality,
        date,
        isPartial: basePartial,
        details: {
          rate,
          noshow: asFiniteNumber(val.noshow),
          cancelled: asFiniteNumber(val.cancelled),
          denominator: asFiniteNumber(val.denominator),
          windowDays: asFiniteNumber(val.window_days),
        },
      };
    }

    case "stockout_risk": {
      const atRiskCount = asFiniteNumber(val.at_risk_count);
      if (atRiskCount === null) {
        return makeNoDataResult(key, entry);
      }
      const truncated = val.truncated === true || basePartial;
      return {
        key,
        hasData: true,
        status,
        quality,
        date,
        isPartial: truncated,
        details: {
          atRiskCount,
          totalItems: asFiniteNumber(val.total_items),
          rate: asFiniteNumber(val.rate),
          horizonDays: asFiniteNumber(val.horizon_days),
          byRotationLevel: parseRotationBreakdown(
            val.at_risk_by_rotation_level,
            val.by_rotation_level,
          ),
          truncated,
        },
      };
    }

    case "expiry_risk": {
      const itemsAtRisk = asFiniteNumber(val.items_at_risk);
      if (itemsAtRisk === null) {
        return makeNoDataResult(key, entry);
      }
      const expiryRiskUnits = asFiniteNumber(val.expiry_risk_units);
      const truncated = val.truncated === true || basePartial;
      return {
        key,
        hasData: true,
        status,
        quality,
        date,
        isPartial: truncated,
        details: {
          expiryRiskUnits,
          itemsAtRisk,
          totalItems: asFiniteNumber(val.total_items),
          truncated,
        },
      };
    }

    case "resource_requests_open": {
      const total = asFiniteNumber(val.total);
      if (total === null) {
        return makeNoDataResult(key, entry);
      }
      return {
        key,
        hasData: true,
        status,
        quality,
        date,
        isPartial: basePartial,
        details: {
          total,
          emergency: asFiniteNumber(val.emergency),
          pending: asFiniteNumber(val.pending),
          approvedUnassigned: asFiniteNumber(val.approved_unassigned),
          topCategories: parseTopCategories(val.by_category),
        },
      };
    }

    case "staff_active": {
      const total = asFiniteNumber(val.total);
      if (total === null) {
        return makeNoDataResult(key, entry);
      }
      return {
        key,
        hasData: true,
        status,
        quality,
        date,
        isPartial: basePartial,
        details: {
          total,
          byBucket: parseStaffBuckets(val.by_bucket),
        },
      };
    }
  }
}

export function parseIndicatorDetailEntry<K extends MetricKey>(
  key: K,
  entry: IndicatorSummaryItem | undefined,
): ParsedIndicatorDetailFor<K> {
  return parseIndicatorDetailEntryImpl(
    key,
    entry,
  ) as ParsedIndicatorDetailFor<K>;
}
