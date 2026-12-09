export const METRIC_KEYS = [
  "occupancy_current",
  "occupancy_daily",
  "los_median",
  "hours_coverage",
  "encounters_day",
  "encounters_top_dx",
  "token_noshow_rate",
  "stockout_risk",
  "expiry_risk",
  "resource_requests_open",
  "staff_active",
] as const;

export type MetricKey = (typeof METRIC_KEYS)[number];

export type MetricQuality = "ok" | "partial" | "no_data";

export interface OccupancyCurrentValue {
  rate: number | null;
  occupied: number;
  total: number;
  numerator?: number;
  denominator?: number;
}

export interface OccupancyDailyValue {
  rate: number | null;
  mean_occupied: number;
  total_beds: number;
  numerator: number;
  denominator: number;
}

export interface LosMedianValue {
  median_days_30d?: number | null;
  median_days_90d?: number | null;
  weighted_mean_days_30d?: number | null;
  weighted_mean_days_90d?: number | null;
  sample_size_30d: number;
  sample_size_90d: number;
  total_days_30d: number;
  total_days_90d: number;
}

export interface HoursCoverageValue {
  hours_per_week: number;
  is_24_hours?: boolean;
  has_24h_days?: boolean;
  days_open: number;
  days_closed: number;
  days_configured: number;
  hours_on_date: number;
  mean_hours_per_week?: number | null;
  facilities_24_hours?: number;
}

export interface EncountersDayValue {
  imp: number;
  amb: number;
  emer: number;
  other: number;
  total: number;
}

export interface EncountersTopDxCode {
  code: string;
  display: string;
  count: number;
}

export interface EncountersTopDxValue {
  window_days: number;
  total: number;
  top_codes: EncountersTopDxCode[];
  by_chapter: Record<string, number>;
}

export interface TokenNoshowRateValue {
  rate: number | null;
  numerator: number;
  denominator: number;
  noshow: number;
  cancelled: number;
  window_days: number;
}

export interface StockoutRiskValue {
  horizon_days: number;
  at_risk_count: number;
  at_risk_products?: number;
  total_items: number;
  numerator: number;
  denominator: number;
  rate: number | null;
  by_rotation_level: Record<string, number>;
  at_risk_by_rotation_level?: Record<string, number>;
  truncated: boolean;
}

export interface ExpiryRiskValue {
  expiry_risk_units: number;
  items_at_risk: number;
  total_items: number;
  total_units: number;
  numerator: number;
  denominator: number;
  rate: number | null;
  truncated: boolean;
}

export interface ResourceRequestsOpenValue {
  total: number;
  pending: number;
  approved_unassigned: number;
  emergency: number;
  by_category: Record<string, number>;
}

export interface StaffActiveValue {
  total: number;
  by_bucket: Record<string, number>;
  by_role: Record<string, number>;
}

export interface IndicatorFacilityRef {
  facility: string;
  facility_name: string;
  geo_organization: string | null;
  geo_organization_name: string | null;
}

export interface IndicatorSummaryItem extends IndicatorFacilityRef {
  date: string;
  key: MetricKey;
  value: Record<string, unknown>;
  quality: MetricQuality;
}

export interface IndicatorSummaryResponse {
  as_of: string;
  count: number;
  facilities_count: number;
  facilities: IndicatorFacilityRef[];
  results: IndicatorSummaryItem[];
}

export interface IndicatorTimeseriesPoint {
  date: string;
  value: Record<string, unknown>;
  quality: MetricQuality;
}

export interface IndicatorTimeseriesResponse {
  facility: string;
  facility_name: string;
  key: MetricKey;
  from: string;
  to: string;
  points: IndicatorTimeseriesPoint[];
}

export interface IndicatorRollupPoint {
  date: string;
  value: Record<string, unknown>;
  quality: MetricQuality;
  reporting_facilities: number;
  no_data_facilities: number;
}

export interface IndicatorRollupResponse {
  org: string;
  org_name: string;
  key: MetricKey;
  from: string;
  to: string;
  total_facilities: number;
  points: IndicatorRollupPoint[];
}

export interface IndicatorRadarItem extends IndicatorFacilityRef {
  date: string;
  key: MetricKey;
  score: number;
  value: Record<string, unknown>;
  quality: MetricQuality;
}

export interface IndicatorRadarResponse {
  key: MetricKey;
  date: string;
  horizon: number;
  threshold: number;
  count: number;
  results: IndicatorRadarItem[];
}

export interface IndicatorSummaryParams {
  date?: string;
  org?: string;
  asics?: string | string[];
  facility?: string;
  keys?: MetricKey[] | string;
}

export interface IndicatorTimeseriesParams {
  facility: string;
  key: MetricKey;
  from?: string;
  to?: string;
}

export interface IndicatorRollupParams {
  org: string;
  key: MetricKey;
  from?: string;
  to?: string;
}

export interface IndicatorRadarParams {
  key: MetricKey;
  date?: string;
  org?: string;
  asics?: string | string[];
  horizon?: number;
  threshold?: number;
  limit?: number;
}
