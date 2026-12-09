import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useInView } from "react-intersection-observer";
import { Line, LineChart, ResponsiveContainer, Tooltip, YAxis } from "recharts";

import { Skeleton } from "@/components/ui/skeleton";

import { useIndicatorTimeseries } from "@/hooks/useIndicators";
import {
  formatCompactDecimal,
  TrendMetricKey,
} from "@/types/indicators/detailHelpers";
import {
  extractMetricNumericValue,
  TrafficLightStatus,
} from "@/types/indicators/thresholds";

export const SPARKLINE_METRIC_KEYS = [
  "occupancy_current",
  "encounters_day",
  "stockout_risk",
  "token_noshow_rate",
] as const;

export type SparklineMetricKey = (typeof SPARKLINE_METRIC_KEYS)[number];

const STATUS_STROKE_COLORS: Record<TrafficLightStatus, string> = {
  red: "#dc2626",
  yellow: "#d97706",
  green: "#059669",
  gray: "#64748b",
};

function isPercentMetric(key: TrendMetricKey): boolean {
  return (
    key === "occupancy_current" ||
    key === "occupancy_daily" ||
    key === "token_noshow_rate"
  );
}

function formatSparklineValue(
  key: TrendMetricKey,
  value: number,
  t: (key: string, options?: Record<string, unknown>) => string,
): string {
  if (isPercentMetric(key)) {
    return `${Math.round(value * 100)}%`;
  }
  if (key === "los_median") {
    return t("indicator_days_value", { days: formatCompactDecimal(value) });
  }
  if (key === "hours_coverage") {
    return t("indicator_hours_per_week_value", { hours: Math.round(value) });
  }
  return String(Math.round(value));
}

interface IndicatorSparklineProps {
  facilityId: string;
  metricKey: TrendMetricKey;
  status?: TrafficLightStatus;
  hasSnapshots?: boolean;
  eager?: boolean;
}

export function IndicatorSparkline({
  facilityId,
  metricKey,
  status = "gray",
  hasSnapshots = true,
  eager = false,
}: IndicatorSparklineProps) {
  const { t } = useTranslation();
  const { ref, inView } = useInView({
    triggerOnce: true,
    rootMargin: "200px",
  });

  const isVisible = eager || inView;
  const shouldFetch = hasSnapshots && isVisible;

  const { data, isLoading, isError } = useIndicatorTimeseries(
    {
      facility: facilityId,
      key: metricKey,
    },
    { enabled: shouldFetch },
  );

  const points = data?.points;
  const chartPoints = useMemo(() => {
    if (!points) {
      return [];
    }
    const valid: Array<{ date: string; value: number }> = [];
    for (const point of points) {
      if (point.quality === "no_data") {
        continue;
      }
      const numeric = extractMetricNumericValue(metricKey, point.value);
      if (numeric === null) {
        continue;
      }
      valid.push({ date: point.date, value: numeric });
    }
    return valid;
  }, [points, metricKey]);

  const strokeColor = STATUS_STROKE_COLORS[status];
  const yDomain: [number, number] | ["auto", "auto"] = isPercentMetric(
    metricKey,
  )
    ? [0, 1]
    : ["auto", "auto"];

  return (
    <div ref={ref} className="h-14 w-full">
      {!hasSnapshots ? (
        <div className="flex h-14 w-full items-center justify-center rounded-lg border border-dashed border-gray-200 bg-gray-50/70 text-xs text-gray-500">
          {t("indicator_no_data")}
        </div>
      ) : !isVisible || isLoading ? (
        <Skeleton className="h-14 w-full rounded-lg" />
      ) : isError ? (
        <div className="flex h-14 w-full items-center justify-center rounded-lg border border-dashed border-red-200 bg-red-50/50 text-xs text-red-600">
          {t("indicator_sparkline_error")}
        </div>
      ) : chartPoints.length === 0 ? (
        <div className="flex h-14 w-full items-center justify-center rounded-lg border border-dashed border-gray-200 bg-gray-50/70 text-xs text-gray-500">
          {t("indicator_no_data")}
        </div>
      ) : (
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <LineChart
            data={chartPoints}
            margin={{ top: 4, right: 6, bottom: 4, left: 6 }}
          >
            <YAxis hide domain={yDomain} />
            <Tooltip
              content={({ active, payload }) => {
                if (!active || !payload || payload.length === 0) {
                  return null;
                }
                const point = payload[0]?.payload as
                  { date: string; value: number } | undefined;
                if (!point) {
                  return null;
                }
                return (
                  <div className="rounded-md border border-gray-200 bg-white px-2 py-1 text-[11px] shadow-sm">
                    <div className="text-gray-500">{point.date}</div>
                    <div className="font-semibold text-gray-900">
                      {formatSparklineValue(metricKey, point.value, t)}
                    </div>
                  </div>
                );
              }}
            />
            <Line
              type="monotone"
              dataKey="value"
              stroke={strokeColor}
              strokeWidth={2}
              dot={
                chartPoints.length === 1 ? { r: 3, fill: strokeColor } : false
              }
              activeDot={{ r: 3.5, fill: strokeColor }}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}
