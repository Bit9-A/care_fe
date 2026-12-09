import { ArrowUpRight, BarChart3, Building2 } from "lucide-react";
import { Link } from "raviger";
import { useTranslation } from "react-i18next";

import { cn } from "@/lib/utils";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
} from "@/components/ui/card";

import {
  EncountersDayValue,
  HoursCoverageValue,
  METRIC_KEYS,
  OccupancyCurrentValue,
  StockoutRiskValue,
} from "@/types/indicators/indicators";
import {
  FacilityIndicatorCardData,
  FacilityIndicatorMetricEntry,
  HEADLINE_METRIC_KEYS,
  HeadlineMetricKey,
  TRAFFIC_LIGHT_META,
} from "@/types/indicators/thresholds";

import { IndicatorSparkline, SparklineMetricKey } from "./IndicatorSparkline";

const SPARKLINE_LABEL_KEYS: Record<SparklineMetricKey, string> = {
  occupancy_current: "indicator_metric_occupancy_current",
  encounters_day: "indicator_metric_encounters_day",
  stockout_risk: "indicator_metric_stockout_risk",
  token_noshow_rate: "indicator_metric_token_noshow_rate",
};

const HEADLINE_LABEL_KEYS: Record<HeadlineMetricKey, string> = {
  occupancy_current: "indicator_metric_occupancy_current",
  stockout_risk: "indicator_metric_stockout_risk",
  encounters_day: "indicator_metric_encounters_day",
  hours_coverage: "indicator_metric_hours_coverage",
};

function hasErrorPayload(
  entry: FacilityIndicatorMetricEntry | undefined,
): boolean {
  return Boolean(
    !entry ||
    entry.quality === "no_data" ||
    !entry.value ||
    "error" in entry.value,
  );
}

interface FormattedMetric {
  primary: string | null;
  secondary: string | null;
}

function formatHeadlineMetric(
  key: HeadlineMetricKey,
  entry: FacilityIndicatorMetricEntry | undefined,
  t: (key: string, options?: Record<string, unknown>) => string,
): FormattedMetric {
  if (hasErrorPayload(entry) || !entry) {
    return { primary: null, secondary: null };
  }

  switch (key) {
    case "occupancy_current": {
      const val = entry.value as unknown as OccupancyCurrentValue;
      if (val.rate === null || val.rate === undefined) {
        return { primary: null, secondary: null };
      }
      return {
        primary: `${Math.round(val.rate * 100)}%`,
        secondary: `${val.occupied ?? 0}/${val.total ?? 0}`,
      };
    }
    case "stockout_risk": {
      const val = entry.value as unknown as StockoutRiskValue;
      if (val.at_risk_count === null || val.at_risk_count === undefined) {
        return { primary: null, secondary: null };
      }
      return {
        primary: String(val.at_risk_count),
        secondary:
          typeof val.total_items === "number" ? `/ ${val.total_items}` : null,
      };
    }
    case "encounters_day": {
      const val = entry.value as unknown as EncountersDayValue;
      if (val.total === null || val.total === undefined) {
        return { primary: null, secondary: null };
      }
      return {
        primary: String(val.total),
        secondary: null,
      };
    }
    case "hours_coverage": {
      const val = entry.value as unknown as HoursCoverageValue;
      if (val.hours_per_week === null || val.hours_per_week === undefined) {
        return { primary: null, secondary: null };
      }
      if (val.is_24_hours) {
        return {
          primary: t("indicator_24_7"),
          secondary: null,
        };
      }
      return {
        primary: t("indicator_hours_per_week_value", {
          hours: Math.round(val.hours_per_week),
        }),
        secondary: null,
      };
    }
  }
}

interface IndicatorFacilityCardProps {
  card: FacilityIndicatorCardData;
  sparklineMetric: SparklineMetricKey;
  isHighlighted?: boolean;
  cardRef?: (el: HTMLDivElement | null) => void;
  onViewAllIndicators?: () => void;
}

export function IndicatorFacilityCard({
  card,
  sparklineMetric,
  isHighlighted = false,
  cardRef,
  onViewAllIndicators,
}: IndicatorFacilityCardProps) {
  const { t } = useTranslation();
  const worstMeta = TRAFFIC_LIGHT_META[card.worstStatus];
  const sparklineEntry = card.metrics[sparklineMetric];

  return (
    <Card
      ref={cardRef}
      className={cn(
        "flex h-full flex-col justify-between transition-all",
        isHighlighted
          ? "border-primary-500 ring-primary-500/30 bg-primary-50/20 shadow-md ring-2"
          : "hover:border-gray-300 hover:shadow-xs",
      )}
    >
      <CardHeader className="space-y-2 pb-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <h3 className="line-clamp-1 text-sm font-semibold text-gray-900">
              {card.facility_name}
            </h3>
            {card.geo_organization_name && (
              <p className="mt-0.5 flex items-center gap-1 text-xs text-gray-500">
                <Building2 className="size-3 shrink-0 text-gray-400" />
                <span className="truncate">{card.geo_organization_name}</span>
              </p>
            )}
          </div>
          <Badge
            variant="outline"
            className={cn(
              "inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium",
              worstMeta.badgeClass,
            )}
          >
            <span
              aria-hidden="true"
              className={cn("size-2 rounded-full", worstMeta.dotClass)}
            />
            {t(worstMeta.labelKey)}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-4 pb-3">
        <div className="grid grid-cols-2 gap-2">
          {HEADLINE_METRIC_KEYS.map((key) => {
            const entry = card.metrics[key];
            const status = entry?.status ?? "gray";
            const statusMeta = TRAFFIC_LIGHT_META[status];
            const formatted = formatHeadlineMetric(key, entry, t);

            return (
              <div
                key={key}
                className="rounded-lg border border-gray-100 bg-gray-50/70 p-2.5"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="truncate text-[11px] font-medium text-gray-500">
                    {t(HEADLINE_LABEL_KEYS[key])}
                  </span>
                  <span
                    aria-label={t(statusMeta.labelKey)}
                    className={cn(
                      "size-2 shrink-0 rounded-full",
                      statusMeta.dotClass,
                    )}
                  />
                </div>
                <div className="mt-1 flex items-baseline gap-1">
                  {formatted.primary !== null ? (
                    <>
                      <span className="text-base font-semibold text-gray-900 tabular-nums">
                        {formatted.primary}
                      </span>
                      {formatted.secondary && (
                        <span className="text-[11px] text-gray-500 tabular-nums">
                          {formatted.secondary}
                        </span>
                      )}
                    </>
                  ) : (
                    <span className="text-xs font-medium text-gray-400">
                      {t("indicator_no_data")}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] text-gray-500">
            <span>{t(SPARKLINE_LABEL_KEYS[sparklineMetric])}</span>
            <span>{t("indicator_trend_30d")}</span>
          </div>
          <IndicatorSparkline
            facilityId={card.facility}
            metricKey={sparklineMetric}
            status={sparklineEntry?.status ?? "gray"}
            hasSnapshots={card.latestDate !== null}
          />
        </div>
      </CardContent>

      <CardFooter className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 pt-3">
        <span className="text-[11px] text-gray-500">
          {card.latestDate
            ? t("indicator_updated_on", { date: card.latestDate })
            : t("indicator_no_snapshot_yet")}
        </span>
        <div className="flex items-center gap-3">
          {onViewAllIndicators && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onViewAllIndicators}
              className="text-primary-700 hover:bg-primary-50 hover:text-primary-800 h-7 gap-1 px-2 text-xs font-medium"
            >
              <BarChart3 className="size-3.5" />
              {t("indicator_view_all_count", { count: METRIC_KEYS.length })}
            </Button>
          )}
          <Button variant="link" size="sm" asChild className="h-auto p-0">
            <Link
              href={`/facility/${card.facility}/settings/general`}
              className="inline-flex items-center gap-1 text-xs font-medium"
            >
              {t("view_facility")}
              <ArrowUpRight className="size-3.5" />
            </Link>
          </Button>
        </div>
      </CardFooter>
    </Card>
  );
}
