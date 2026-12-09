import { useQuery } from "@tanstack/react-query";

import query from "@/Utils/request/query";
import { QueryParams } from "@/Utils/request/types";
import {
  IndicatorRadarParams,
  IndicatorRollupParams,
  IndicatorSummaryParams,
  IndicatorTimeseriesParams,
} from "@/types/indicators/indicators";
import indicatorsApi from "@/types/indicators/indicatorsApi";

const INDICATOR_STALE_TIME_MS = 60_000;

interface IndicatorQueryOptions {
  enabled?: boolean;
}

function serializeCommaParam(value?: string | string[]): string | undefined {
  if (Array.isArray(value)) {
    const joined = value.filter(Boolean).join(",");
    return joined || undefined;
  }
  const trimmed = value?.trim();
  return trimmed || undefined;
}

function cleanQueryParams(params: QueryParams): QueryParams {
  const cleaned: QueryParams = {};
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") {
      cleaned[key] = value;
    }
  }
  return cleaned;
}

export function useIndicatorSummary(
  params: IndicatorSummaryParams,
  options?: IndicatorQueryOptions,
) {
  const queryParams = cleanQueryParams({
    date: params.date,
    org: params.org,
    asics: serializeCommaParam(params.asics),
    facility: params.facility,
    keys: serializeCommaParam(params.keys),
  });

  return useQuery({
    queryKey: ["indicators", "summary", queryParams],
    queryFn: query(indicatorsApi.summary, { queryParams }),
    staleTime: INDICATOR_STALE_TIME_MS,
    enabled: options?.enabled ?? true,
  });
}

export function useIndicatorTimeseries(
  params: IndicatorTimeseriesParams,
  options?: IndicatorQueryOptions,
) {
  const queryParams = cleanQueryParams({
    facility: params.facility,
    key: params.key,
    from: params.from,
    to: params.to,
  });

  return useQuery({
    queryKey: ["indicators", "timeseries", queryParams],
    queryFn: query(indicatorsApi.timeseries, { queryParams }),
    staleTime: INDICATOR_STALE_TIME_MS,
    enabled:
      (options?.enabled ?? true) &&
      Boolean(params.facility) &&
      Boolean(params.key),
  });
}

export function useIndicatorRollup(
  params: IndicatorRollupParams,
  options?: IndicatorQueryOptions,
) {
  const queryParams = cleanQueryParams({
    org: params.org,
    key: params.key,
    from: params.from,
    to: params.to,
  });

  return useQuery({
    queryKey: ["indicators", "rollup", queryParams],
    queryFn: query(indicatorsApi.rollup, { queryParams }),
    staleTime: INDICATOR_STALE_TIME_MS,
    enabled:
      (options?.enabled ?? true) && Boolean(params.org) && Boolean(params.key),
  });
}

export function useIndicatorRadar(
  params: IndicatorRadarParams,
  options?: IndicatorQueryOptions,
) {
  const queryParams = cleanQueryParams({
    key: params.key,
    date: params.date,
    org: params.org,
    asics: serializeCommaParam(params.asics),
    horizon: params.horizon,
    threshold: params.threshold,
    limit: params.limit,
  });

  return useQuery({
    queryKey: ["indicators", "radar", queryParams],
    queryFn: query(indicatorsApi.radar, { queryParams }),
    staleTime: INDICATOR_STALE_TIME_MS,
    enabled: (options?.enabled ?? true) && Boolean(params.key),
  });
}
