import {
  EncountersDayValue,
  IndicatorRollupResponse,
  IndicatorSummaryResponse,
  MetricKey,
  MetricQuality,
  OccupancyCurrentValue,
  StockoutRiskValue,
  TokenNoshowRateValue,
} from "./indicators";

export type TrafficLightStatus = "red" | "yellow" | "green" | "gray";

export const TRAFFIC_LIGHT_ORDER: readonly TrafficLightStatus[] = [
  "red",
  "yellow",
  "green",
  "gray",
] as const;

export const TRAFFIC_LIGHT_SEVERITY: Record<TrafficLightStatus, number> = {
  red: 3,
  yellow: 2,
  green: 1,
  gray: 0,
};

export interface TrafficLightMeta {
  status: TrafficLightStatus;
  bgClass: string;
  textClass: string;
  badgeClass: string;
  pinRingClass: string;
  dotClass: string;
  labelKey: string;
}

export const TRAFFIC_LIGHT_META: Record<TrafficLightStatus, TrafficLightMeta> =
  {
    red: {
      status: "red",
      bgClass: "bg-red-500",
      textClass: "text-red-700",
      badgeClass: "border-red-200 bg-red-50 text-red-700",
      pinRingClass: "ring-red-400/45",
      dotClass: "bg-red-500",
      labelKey: "indicator_status_red",
    },
    yellow: {
      status: "yellow",
      bgClass: "bg-amber-500",
      textClass: "text-amber-700",
      badgeClass: "border-amber-200 bg-amber-50 text-amber-700",
      pinRingClass: "ring-amber-400/45",
      dotClass: "bg-amber-500",
      labelKey: "indicator_status_yellow",
    },
    green: {
      status: "green",
      bgClass: "bg-emerald-500",
      textClass: "text-emerald-700",
      badgeClass: "border-emerald-200 bg-emerald-50 text-emerald-700",
      pinRingClass: "ring-emerald-400/45",
      dotClass: "bg-emerald-500",
      labelKey: "indicator_status_green",
    },
    gray: {
      status: "gray",
      bgClass: "bg-gray-400",
      textClass: "text-gray-600",
      badgeClass: "border-gray-200 bg-gray-100 text-gray-600",
      pinRingClass: "ring-gray-400/45",
      dotClass: "bg-gray-400",
      labelKey: "indicator_status_gray",
    },
  };

export const HEADLINE_METRIC_KEYS = [
  "occupancy_current",
  "stockout_risk",
  "encounters_day",
  "hours_coverage",
] as const satisfies readonly MetricKey[];

export type HeadlineMetricKey = (typeof HEADLINE_METRIC_KEYS)[number];

export interface MetricThresholdConfig {
  /** Primary numeric field(s) checked in order when extracting a scalar score. */
  fields: readonly string[];
  /** "high" means values >= threshold are worse; "low" means values < threshold are worse. */
  direction: "high" | "low";
  /** Warning threshold, or null if no warning band exists. */
  yellow: number | null;
  /** Critical threshold, or null if no critical band exists. */
  red: number | null;
}

export const INDICATOR_THRESHOLDS: Record<MetricKey, MetricThresholdConfig> = {
  occupancy_current: {
    fields: ["rate"],
    direction: "high",
    yellow: 0.75,
    red: 0.9,
  },
  occupancy_daily: {
    fields: ["rate"],
    direction: "high",
    yellow: 0.75,
    red: 0.9,
  },
  los_median: {
    fields: [
      "median_days_30d",
      "weighted_mean_days_30d",
      "median_days_90d",
      "weighted_mean_days_90d",
    ],
    direction: "high",
    yellow: 7,
    red: 10,
  },
  hours_coverage: {
    fields: ["mean_hours_per_week", "hours_per_week"],
    direction: "low",
    yellow: 40,
    red: 24,
  },
  encounters_day: {
    fields: ["total"],
    direction: "low",
    yellow: 1,
    red: null,
  },
  encounters_top_dx: {
    fields: ["total"],
    direction: "low",
    yellow: 1,
    red: null,
  },
  token_noshow_rate: {
    fields: ["rate"],
    direction: "high",
    yellow: 0.15,
    red: 0.25,
  },
  stockout_risk: {
    fields: ["at_risk_count"],
    direction: "high",
    yellow: 1,
    red: 3,
  },
  expiry_risk: {
    fields: ["items_at_risk"],
    direction: "high",
    yellow: 1,
    red: 5,
  },
  resource_requests_open: {
    fields: ["total"],
    direction: "high",
    yellow: 1,
    red: 5,
  },
  staff_active: {
    fields: ["total"],
    direction: "low",
    yellow: 5,
    red: 2,
  },
};

export function extractMetricNumericValue(
  key: MetricKey,
  value: Record<string, unknown> | null | undefined,
): number | null {
  if (!value || typeof value !== "object" || "error" in value) {
    return null;
  }

  const config = INDICATOR_THRESHOLDS[key];
  for (const field of config.fields) {
    const raw = value[field];
    if (typeof raw === "number") {
      if (Number.isFinite(raw)) {
        return raw;
      }
      continue;
    }
    if (typeof raw === "string") {
      const trimmed = raw.trim();
      if (trimmed === "") {
        continue;
      }
      const parsed = Number(trimmed);
      if (Number.isFinite(parsed)) {
        return parsed;
      }
    }
  }

  return null;
}

export function evaluateMetricTrafficLight(
  key: MetricKey,
  value: Record<string, unknown> | null | undefined,
  quality: MetricQuality,
): TrafficLightStatus {
  if (quality === "no_data") {
    return "gray";
  }

  if (!value || typeof value !== "object" || "error" in value) {
    return "gray";
  }

  const numericValue = extractMetricNumericValue(key, value);
  if (numericValue === null) {
    return "gray";
  }

  const config = INDICATOR_THRESHOLDS[key];

  if (config.direction === "high") {
    if (config.red !== null && numericValue >= config.red) {
      return "red";
    }
    if (config.yellow !== null && numericValue >= config.yellow) {
      return "yellow";
    }
    return "green";
  }

  if (config.red !== null && numericValue < config.red) {
    return "red";
  }
  if (config.yellow !== null && numericValue < config.yellow) {
    return "yellow";
  }
  return "green";
}

export function getWorstTrafficLight(
  statuses: Iterable<TrafficLightStatus>,
): TrafficLightStatus {
  let worst: TrafficLightStatus = "gray";
  for (const status of statuses) {
    if (TRAFFIC_LIGHT_SEVERITY[status] > TRAFFIC_LIGHT_SEVERITY[worst]) {
      worst = status;
    }
  }
  return worst;
}

export interface FacilityIndicatorMetricEntry {
  key: MetricKey;
  date: string;
  value: Record<string, unknown>;
  quality: MetricQuality;
  status: TrafficLightStatus;
}

export interface FacilityIndicatorCardData {
  facility: string;
  facility_name: string;
  geo_organization: string | null;
  geo_organization_name: string | null;
  metrics: Partial<Record<MetricKey, FacilityIndicatorMetricEntry>>;
  worstStatus: TrafficLightStatus;
  latestDate: string | null;
}

export type FacilityIndicatorSortBy = "severity" | "name";

export function sortFacilityIndicatorCards(
  cards: readonly FacilityIndicatorCardData[],
  sortBy: FacilityIndicatorSortBy = "severity",
): FacilityIndicatorCardData[] {
  return [...cards].sort((a, b) => {
    if (sortBy === "severity") {
      const severityDiff =
        TRAFFIC_LIGHT_SEVERITY[b.worstStatus] -
        TRAFFIC_LIGHT_SEVERITY[a.worstStatus];
      if (severityDiff !== 0) {
        return severityDiff;
      }
    }
    return a.facility_name.localeCompare(b.facility_name);
  });
}

export function groupSummaryByFacility(
  summary: IndicatorSummaryResponse,
  sortBy: FacilityIndicatorSortBy = "severity",
  scopeKeys?: readonly MetricKey[],
): FacilityIndicatorCardData[] {
  const byFacility = new Map<string, FacilityIndicatorCardData>();

  for (const fac of summary.facilities) {
    byFacility.set(fac.facility, {
      facility: fac.facility,
      facility_name: fac.facility_name,
      geo_organization: fac.geo_organization,
      geo_organization_name: fac.geo_organization_name,
      metrics: {},
      worstStatus: "gray",
      latestDate: null,
    });
  }

  for (const item of summary.results) {
    let entry = byFacility.get(item.facility);
    if (!entry) {
      entry = {
        facility: item.facility,
        facility_name: item.facility_name,
        geo_organization: item.geo_organization,
        geo_organization_name: item.geo_organization_name,
        metrics: {},
        worstStatus: "gray",
        latestDate: null,
      };
      byFacility.set(item.facility, entry);
    }

    const status = evaluateMetricTrafficLight(
      item.key,
      item.value,
      item.quality,
    );

    entry.metrics[item.key] = {
      key: item.key,
      date: item.date,
      value: item.value,
      quality: item.quality,
      status,
    };

    if (!entry.latestDate || item.date > entry.latestDate) {
      entry.latestDate = item.date;
    }
  }

  for (const entry of byFacility.values()) {
    const statuses = scopeKeys
      ? scopeKeys.map((key) => entry.metrics[key]?.status ?? "gray")
      : Object.values(entry.metrics).map((m) => m.status);
    entry.worstStatus = getWorstTrafficLight(statuses);
  }

  return sortFacilityIndicatorCards(Array.from(byFacility.values()), sortBy);
}

export type RollupKpiKey =
  | "occupancy_current"
  | "stockout_risk"
  | "encounters_day"
  | "token_noshow_rate";

export interface FormattedRollupKpi {
  primary: string | null;
  secondary: string | null;
  status: TrafficLightStatus;
  reporting: number;
  total: number;
}

export function formatRollupKpiValue(
  metricKey: RollupKpiKey,
  data: IndicatorRollupResponse | undefined,
): FormattedRollupKpi {
  const total = data?.total_facilities ?? 0;
  const latest = data?.points?.length
    ? data.points[data.points.length - 1]
    : null;

  if (
    !latest ||
    latest.reporting_facilities === 0 ||
    latest.quality === "no_data" ||
    !latest.value ||
    typeof latest.value !== "object" ||
    "error" in latest.value
  ) {
    return {
      primary: null,
      secondary: null,
      status: "gray",
      reporting: latest?.reporting_facilities ?? 0,
      total,
    };
  }

  const status = evaluateMetricTrafficLight(
    metricKey,
    latest.value,
    latest.quality,
  );
  const reporting = latest.reporting_facilities;

  switch (metricKey) {
    case "occupancy_current": {
      const val = latest.value as unknown as OccupancyCurrentValue;
      if (typeof val.rate !== "number" || !Number.isFinite(val.rate)) {
        return {
          primary: null,
          secondary: null,
          status: "gray",
          reporting,
          total,
        };
      }
      const num = val.numerator ?? val.occupied ?? 0;
      const den = val.denominator ?? val.total ?? 0;
      return {
        primary: `${Math.round(val.rate * 100)}%`,
        secondary: `${num}/${den}`,
        status,
        reporting,
        total,
      };
    }
    case "stockout_risk": {
      const val = latest.value as unknown as StockoutRiskValue;
      if (
        typeof val.at_risk_count !== "number" ||
        !Number.isFinite(val.at_risk_count)
      ) {
        return {
          primary: null,
          secondary: null,
          status: "gray",
          reporting,
          total,
        };
      }
      const rateSuffix =
        typeof val.rate === "number" && Number.isFinite(val.rate)
          ? `${Math.round(val.rate * 100)}%`
          : null;
      return {
        primary: String(val.at_risk_count),
        secondary: rateSuffix,
        status,
        reporting,
        total,
      };
    }
    case "encounters_day": {
      const val = latest.value as unknown as EncountersDayValue;
      if (typeof val.total !== "number" || !Number.isFinite(val.total)) {
        return {
          primary: null,
          secondary: null,
          status: "gray",
          reporting,
          total,
        };
      }
      return {
        primary: String(val.total),
        secondary: null,
        status,
        reporting,
        total,
      };
    }
    case "token_noshow_rate": {
      const val = latest.value as unknown as TokenNoshowRateValue;
      if (typeof val.rate !== "number" || !Number.isFinite(val.rate)) {
        return {
          primary: null,
          secondary: null,
          status: "gray",
          reporting,
          total,
        };
      }
      return {
        primary: `${Math.round(val.rate * 100)}%`,
        secondary: `${val.numerator ?? 0}/${val.denominator ?? 0}`,
        status,
        reporting,
        total,
      };
    }
  }
}
