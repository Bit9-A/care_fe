import {
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  BedDouble,
  Building2,
  Package,
  RefreshCw,
  Stethoscope,
  TrendingUp,
} from "lucide-react";
import { Link } from "raviger";
import { ReactNode, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { cn } from "@/lib/utils";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";

import { useIndicatorSummary } from "@/hooks/useIndicators";
import {
  formatCompactDecimal,
  getLatestSummaryDate,
  getStaffBucketLabelKey,
  indexSummaryByMetricKey,
  INDICATOR_GROUPS,
  IndicatorGroupId,
  isTrendMetricKey,
  METRIC_LABEL_KEYS,
  ParsedIndicatorDetail,
  parseIndicatorDetailEntry,
  TREND_METRIC_KEYS,
  TrendMetricKey,
} from "@/types/indicators/detailHelpers";
import { METRIC_KEYS, MetricKey } from "@/types/indicators/indicators";
import {
  getWorstTrafficLight,
  TRAFFIC_LIGHT_META,
} from "@/types/indicators/thresholds";

import { IndicatorSparkline } from "./IndicatorSparkline";

export interface IndicatorFacilityDetailSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  facilityId: string | null;
  facilityName: string;
  geoOrganizationName?: string | null;
  dashboardHref?: string | null;
}

const GROUP_ICONS: Record<IndicatorGroupId, typeof BedDouble> = {
  capacity: BedDouble,
  clinical: Stethoscope,
  operations: Package,
};

function DetailChip({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: "neutral" | "warn";
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md px-1.5 py-0.5 text-[11px] font-medium tabular-nums",
        tone === "warn"
          ? "bg-amber-50 text-amber-800 ring-1 ring-amber-200/80"
          : "bg-gray-100 text-gray-700",
      )}
    >
      {children}
    </span>
  );
}

function MetricDetailBody({ parsed }: { parsed: ParsedIndicatorDetail }) {
  const { t } = useTranslation();

  if (!parsed.hasData) {
    return (
      <p className="mt-2 text-xs font-medium text-gray-400">
        {t("indicator_no_data")}
      </p>
    );
  }

  switch (parsed.key) {
    case "occupancy_current": {
      const { rate, occupied, total } = parsed.details;
      return (
        <div className="mt-1.5 space-y-1.5">
          <div className="text-lg font-bold text-gray-900 tabular-nums">
            {`${Math.round(rate * 100)}%`}
          </div>
          {occupied !== null && total !== null && (
            <p className="text-[11px] text-gray-600 tabular-nums">
              {t("indicator_detail_beds_ratio", { occupied, total })}
            </p>
          )}
        </div>
      );
    }

    case "occupancy_daily": {
      const { rate, meanOccupied, totalBeds } = parsed.details;
      return (
        <div className="mt-1.5 space-y-1.5">
          <div className="text-lg font-bold text-gray-900 tabular-nums">
            {`${Math.round(rate * 100)}%`}
          </div>
          {meanOccupied !== null && totalBeds !== null && (
            <p className="text-[11px] text-gray-600 tabular-nums">
              {t("indicator_detail_mean_beds_ratio", {
                mean: formatCompactDecimal(meanOccupied),
                total: totalBeds,
              })}
            </p>
          )}
        </div>
      );
    }

    case "los_median": {
      const {
        primaryDays,
        medianDays30d,
        medianDays90d,
        sampleSize30d,
        sampleSize90d,
      } = parsed.details;
      return (
        <div className="mt-1.5 space-y-1.5">
          <div className="text-lg font-bold text-gray-900 tabular-nums">
            {t("indicator_days_value", {
              days: formatCompactDecimal(primaryDays),
            })}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {medianDays30d !== null && (
              <DetailChip>
                {sampleSize30d !== null
                  ? t("indicator_detail_los_30d", {
                      days: formatCompactDecimal(medianDays30d),
                      sample: sampleSize30d,
                    })
                  : t("indicator_detail_los_30d_no_sample", {
                      days: formatCompactDecimal(medianDays30d),
                    })}
              </DetailChip>
            )}
            {medianDays90d !== null && (
              <DetailChip>
                {sampleSize90d !== null
                  ? t("indicator_detail_los_90d", {
                      days: formatCompactDecimal(medianDays90d),
                      sample: sampleSize90d,
                    })
                  : t("indicator_detail_los_90d_no_sample", {
                      days: formatCompactDecimal(medianDays90d),
                    })}
              </DetailChip>
            )}
          </div>
        </div>
      );
    }

    case "hours_coverage": {
      const { hoursPerWeek, is24Hours, daysOpen, daysClosed, hoursOnDate } =
        parsed.details;
      return (
        <div className="mt-1.5 space-y-1.5">
          <div className="text-lg font-bold text-gray-900 tabular-nums">
            {is24Hours
              ? t("indicator_24_7")
              : t("indicator_hours_per_week_value", {
                  hours: Math.round(hoursPerWeek),
                })}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {daysOpen !== null && (
              <DetailChip>
                {t("indicator_detail_days_open", { count: daysOpen })}
              </DetailChip>
            )}
            {daysClosed !== null && daysClosed > 0 && (
              <DetailChip>
                {t("indicator_detail_days_closed", { count: daysClosed })}
              </DetailChip>
            )}
            {hoursOnDate !== null && (
              <DetailChip>
                {t("indicator_detail_hours_today", {
                  hours: formatCompactDecimal(hoursOnDate),
                })}
              </DetailChip>
            )}
          </div>
        </div>
      );
    }

    case "encounters_day": {
      const { total, imp, amb, emer, other } = parsed.details;
      return (
        <div className="mt-1.5 space-y-1.5">
          <div className="text-lg font-bold text-gray-900 tabular-nums">
            {String(total)}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {imp !== null && imp > 0 && (
              <DetailChip>
                {t("indicator_detail_enc_imp", { count: imp })}
              </DetailChip>
            )}
            {amb !== null && amb > 0 && (
              <DetailChip>
                {t("indicator_detail_enc_amb", { count: amb })}
              </DetailChip>
            )}
            {emer !== null && emer > 0 && (
              <DetailChip>
                {t("indicator_detail_enc_emer", { count: emer })}
              </DetailChip>
            )}
            {other !== null && other > 0 && (
              <DetailChip>
                {t("indicator_detail_enc_other", { count: other })}
              </DetailChip>
            )}
          </div>
        </div>
      );
    }

    case "encounters_top_dx": {
      const { total, windowDays, topCodes } = parsed.details;
      return (
        <div className="mt-1.5 space-y-2">
          <div className="flex items-baseline gap-2">
            <span className="text-lg font-bold text-gray-900 tabular-nums">
              {String(total)}
            </span>
            {windowDays !== null && (
              <span className="text-[11px] text-gray-500">
                {t("indicator_detail_dx_window", { days: windowDays })}
              </span>
            )}
          </div>
          {topCodes.length > 0 && (
            <ul className="space-y-1">
              {topCodes.map((item, idx) => (
                <li
                  key={`${item.code}-${idx}`}
                  className="truncate text-[11px] text-gray-700 tabular-nums"
                >
                  {item.code && item.display
                    ? t("indicator_detail_dx_item", {
                        code: item.code,
                        display: item.display,
                        count: item.count,
                      })
                    : t("indicator_detail_dx_item_plain", {
                        label: item.code || item.display,
                        count: item.count,
                      })}
                </li>
              ))}
            </ul>
          )}
        </div>
      );
    }

    case "token_noshow_rate": {
      const { rate, noshow, cancelled, denominator } = parsed.details;
      return (
        <div className="mt-1.5 space-y-1.5">
          <div className="text-lg font-bold text-gray-900 tabular-nums">
            {`${Math.round(rate * 100)}%`}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {noshow !== null && (
              <DetailChip>
                {t("indicator_detail_noshow_count", { count: noshow })}
              </DetailChip>
            )}
            {cancelled !== null && (
              <DetailChip>
                {t("indicator_detail_cancelled_count", { count: cancelled })}
              </DetailChip>
            )}
            {denominator !== null && (
              <DetailChip>
                {t("indicator_detail_denominator_count", {
                  count: denominator,
                })}
              </DetailChip>
            )}
          </div>
        </div>
      );
    }

    case "stockout_risk": {
      const { atRiskCount, totalItems, byRotationLevel, truncated } =
        parsed.details;
      return (
        <div className="mt-1.5 space-y-1.5">
          <div className="text-lg font-bold text-gray-900 tabular-nums">
            {String(atRiskCount)}
          </div>
          {totalItems !== null && (
            <p className="text-[11px] text-gray-600 tabular-nums">
              {t("indicator_detail_items_ratio", {
                atRisk: atRiskCount,
                total: totalItems,
              })}
            </p>
          )}
          <div className="flex flex-wrap gap-1.5">
            {byRotationLevel.high !== null && byRotationLevel.high > 0 && (
              <DetailChip>
                {t("indicator_rotation_high", { count: byRotationLevel.high })}
              </DetailChip>
            )}
            {byRotationLevel.medium !== null && byRotationLevel.medium > 0 && (
              <DetailChip>
                {t("indicator_rotation_medium", {
                  count: byRotationLevel.medium,
                })}
              </DetailChip>
            )}
            {byRotationLevel.low !== null && byRotationLevel.low > 0 && (
              <DetailChip>
                {t("indicator_rotation_low", { count: byRotationLevel.low })}
              </DetailChip>
            )}
          </div>
          {truncated && (
            <p className="flex items-center gap-1 text-[11px] font-medium text-amber-700">
              <AlertTriangle className="size-3 shrink-0" />
              <span>{t("indicator_truncated_notice")}</span>
            </p>
          )}
        </div>
      );
    }

    case "expiry_risk": {
      const { expiryRiskUnits, itemsAtRisk, totalItems, truncated } =
        parsed.details;
      return (
        <div className="mt-1.5 space-y-1.5">
          <div className="text-lg font-bold text-gray-900 tabular-nums">
            {expiryRiskUnits !== null
              ? t("indicator_detail_units_value", { count: expiryRiskUnits })
              : String(itemsAtRisk)}
          </div>
          {itemsAtRisk !== null && (
            <p className="text-[11px] text-gray-600 tabular-nums">
              {totalItems !== null
                ? t("indicator_detail_items_at_risk_ratio", {
                    atRisk: itemsAtRisk,
                    total: totalItems,
                  })
                : t("indicator_detail_items_at_risk_only", {
                    count: itemsAtRisk,
                  })}
            </p>
          )}
          {truncated && (
            <p className="flex items-center gap-1 text-[11px] font-medium text-amber-700">
              <AlertTriangle className="size-3 shrink-0" />
              <span>{t("indicator_truncated_notice")}</span>
            </p>
          )}
        </div>
      );
    }

    case "resource_requests_open": {
      const { total, emergency, pending, approvedUnassigned, topCategories } =
        parsed.details;
      return (
        <div className="mt-1.5 space-y-1.5">
          <div className="text-lg font-bold text-gray-900 tabular-nums">
            {String(total)}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {emergency !== null && emergency > 0 && (
              <DetailChip tone="warn">
                {t("indicator_detail_req_emergency", { count: emergency })}
              </DetailChip>
            )}
            {pending !== null && pending > 0 && (
              <DetailChip>
                {t("indicator_detail_req_pending", { count: pending })}
              </DetailChip>
            )}
            {approvedUnassigned !== null && approvedUnassigned > 0 && (
              <DetailChip>
                {t("indicator_detail_req_approved_unassigned", {
                  count: approvedUnassigned,
                })}
              </DetailChip>
            )}
            {topCategories.map((cat) => (
              <DetailChip key={cat.category}>
                {t("indicator_detail_bucket_count", {
                  label: cat.category,
                  count: cat.count,
                })}
              </DetailChip>
            ))}
          </div>
        </div>
      );
    }

    case "staff_active": {
      const { total, byBucket } = parsed.details;
      return (
        <div className="mt-1.5 space-y-1.5">
          <div className="text-lg font-bold text-gray-900 tabular-nums">
            {String(total)}
          </div>
          {byBucket.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {byBucket.map(({ bucket, count }) => {
                const labelKey = getStaffBucketLabelKey(bucket);
                const label = labelKey ? t(labelKey) : bucket;
                return (
                  <DetailChip key={bucket}>
                    {t("indicator_detail_bucket_count", { label, count })}
                  </DetailChip>
                );
              })}
            </div>
          )}
        </div>
      );
    }
  }
}

export function IndicatorFacilityDetailSheet({
  open,
  onOpenChange,
  facilityId,
  facilityName,
  geoOrganizationName,
  dashboardHref,
}: IndicatorFacilityDetailSheetProps) {
  const { t } = useTranslation();

  const [trendSelection, setTrendSelection] = useState<{
    facilityId: string | null;
    key: TrendMetricKey;
  }>({ facilityId: null, key: "occupancy_current" });

  const selectedTrendKey: TrendMetricKey =
    trendSelection.facilityId === facilityId
      ? trendSelection.key
      : "occupancy_current";

  const handleSelectTrendKey = (key: TrendMetricKey) => {
    setTrendSelection({ facilityId, key });
  };

  const {
    data: summary,
    isLoading,
    isError,
    refetch,
  } = useIndicatorSummary(
    { facility: facilityId ?? undefined },
    { enabled: open && Boolean(facilityId) },
  );

  const summaryByKey = useMemo(
    () => indexSummaryByMetricKey(summary?.results),
    [summary?.results],
  );

  const latestDate = useMemo(
    () => getLatestSummaryDate(summary?.results),
    [summary?.results],
  );

  const parsedByKey = useMemo(() => {
    const entries = {} as Record<MetricKey, ParsedIndicatorDetail>;
    for (const key of METRIC_KEYS) {
      entries[key] = parseIndicatorDetailEntry(key, summaryByKey[key]);
    }
    return entries;
  }, [summaryByKey]);

  const overallStatus = useMemo(
    () =>
      getWorstTrafficLight(METRIC_KEYS.map((key) => parsedByKey[key].status)),
    [parsedByKey],
  );

  const overallMeta = TRAFFIC_LIGHT_META[overallStatus];
  const selectedTrendStatus = parsedByKey[selectedTrendKey].status;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex w-full flex-col gap-0 p-0 sm:max-w-xl"
      >
        {/* Header */}
        <SheetHeader className="shrink-0 space-y-2.5 border-b border-gray-200 bg-white px-6 pt-5 pr-12 pb-4 text-left">
          <div className="space-y-1">
            <SheetTitle className="line-clamp-2 text-base font-bold text-gray-900">
              {facilityName}
            </SheetTitle>
            <SheetDescription className="flex items-center gap-1.5 text-xs text-gray-500">
              {geoOrganizationName ? (
                <>
                  <Building2 className="size-3.5 shrink-0 text-gray-400" />
                  <span className="truncate">{geoOrganizationName}</span>
                </>
              ) : (
                <span>{t("indicator_detail_subtitle")}</span>
              )}
            </SheetDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isLoading && !isError && (
              <Badge
                variant="outline"
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium",
                  overallMeta.badgeClass,
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn("size-2 rounded-full", overallMeta.dotClass)}
                />
                {t(overallMeta.labelKey)}
              </Badge>
            )}
            {latestDate && (
              <Badge
                variant="outline"
                className="rounded-full bg-gray-50 text-[11px] font-medium text-gray-600"
              >
                {t("indicator_as_of", { date: latestDate })}
              </Badge>
            )}
          </div>

          {facilityId && (
            <div className="flex flex-wrap items-center gap-3 pt-0.5">
              <Button variant="link" size="sm" asChild className="h-auto p-0">
                <Link
                  href={`/facility/${facilityId}/settings/general`}
                  onClick={() => onOpenChange(false)}
                  className="inline-flex items-center gap-1 text-xs font-medium"
                >
                  {t("view_facility")}
                  <ArrowUpRight className="size-3.5" />
                </Link>
              </Button>
              {dashboardHref && (
                <Button variant="link" size="sm" asChild className="h-auto p-0">
                  <Link
                    href={dashboardHref}
                    onClick={() => onOpenChange(false)}
                    className="inline-flex items-center gap-1 text-xs font-medium"
                  >
                    <BarChart3 className="size-3.5" />
                    {t("indicator_open_asic_dashboard")}
                    <ArrowUpRight className="size-3.5" />
                  </Link>
                </Button>
              )}
            </div>
          )}
        </SheetHeader>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-4">
          {isLoading ? (
            <div className="space-y-5">
              <div className="space-y-2 rounded-xl border border-gray-200 bg-gray-50/70 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <Skeleton className="h-4 w-28" />
                  <Skeleton className="h-8 w-44" />
                </div>
                <Skeleton className="h-14 w-full rounded-lg" />
              </div>
              {INDICATOR_GROUPS.map((group) => (
                <div key={group.id} className="space-y-2.5">
                  <Skeleton className="h-4 w-40" />
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {group.keys.map((key) => (
                      <Skeleton key={key} className="h-24 rounded-xl" />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : isError ? (
            <div
              role="alert"
              className="flex flex-col items-center justify-center rounded-xl border border-red-200/80 bg-red-50/40 p-6 text-center"
            >
              <div className="mb-2.5 flex size-10 items-center justify-center rounded-full bg-red-100 text-red-600">
                <AlertTriangle className="size-5" />
              </div>
              <h3 className="text-sm font-semibold text-gray-900">
                {t("indicator_error_title")}
              </h3>
              <p className="mt-1 max-w-sm text-xs text-gray-600">
                {t("indicator_error_description")}
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => refetch()}
                className="mt-4 gap-1.5"
              >
                <RefreshCw className="size-3.5" />
                {t("indicator_retry")}
              </Button>
            </div>
          ) : (
            <>
              {/* Interactive 30-day Trend Section */}
              {facilityId && (
                <div className="space-y-2.5 rounded-xl border border-gray-200 bg-gray-50/70 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-gray-700">
                      <TrendingUp className="text-primary-600 size-3.5 shrink-0" />
                      <span>{t("indicator_trend_30d")}</span>
                    </div>
                    <Select
                      value={selectedTrendKey}
                      onValueChange={(value) =>
                        handleSelectTrendKey(value as TrendMetricKey)
                      }
                    >
                      <SelectTrigger
                        aria-label={t("indicator_sparkline_metric")}
                        className="h-8 w-[200px] bg-white text-xs"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {TREND_METRIC_KEYS.map((key) => (
                          <SelectItem key={key} value={key} className="text-xs">
                            {t(METRIC_LABEL_KEYS[key])}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <IndicatorSparkline
                    facilityId={facilityId}
                    metricKey={selectedTrendKey}
                    status={selectedTrendStatus}
                    hasSnapshots={latestDate !== null}
                    eager
                  />

                  <p className="text-[11px] text-gray-500">
                    {t("indicator_trend_click_hint")}
                  </p>
                </div>
              )}

              {/* Grouped 11-Indicator Sections */}
              {INDICATOR_GROUPS.map((group) => {
                const GroupIcon = GROUP_ICONS[group.id];
                return (
                  <section key={group.id} className="space-y-2.5">
                    <div className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-gray-600 uppercase">
                      <GroupIcon className="text-primary-600 size-3.5 shrink-0" />
                      <h3>{t(group.labelKey)}</h3>
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {group.keys.map((key) => {
                        const parsed = parsedByKey[key];
                        const statusMeta = TRAFFIC_LIGHT_META[parsed.status];
                        const trendSelectable = isTrendMetricKey(key);
                        const isSelectedTrend =
                          trendSelectable && selectedTrendKey === key;

                        const cardHeader = (
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-xs font-medium text-gray-700">
                              {t(METRIC_LABEL_KEYS[key])}
                            </span>
                            <span
                              className={cn(
                                "inline-flex shrink-0 items-center gap-1 text-[11px] font-medium",
                                statusMeta.textClass,
                              )}
                            >
                              <span
                                aria-hidden="true"
                                className={cn(
                                  "size-2 rounded-full",
                                  statusMeta.dotClass,
                                )}
                              />
                              {t(statusMeta.labelKey)}
                            </span>
                          </div>
                        );

                        const showGenericPartialNotice =
                          parsed.hasData &&
                          parsed.isPartial &&
                          parsed.key !== "stockout_risk" &&
                          parsed.key !== "expiry_risk";

                        const cardBody = (
                          <>
                            <MetricDetailBody parsed={parsed} />
                            {showGenericPartialNotice && (
                              <p className="mt-1.5 flex items-center gap-1 text-[11px] font-medium text-amber-700">
                                <AlertTriangle className="size-3 shrink-0" />
                                <span>
                                  {t("indicator_partial_data_notice")}
                                </span>
                              </p>
                            )}
                          </>
                        );

                        if (trendSelectable) {
                          return (
                            <button
                              key={key}
                              type="button"
                              onClick={() => handleSelectTrendKey(key)}
                              aria-pressed={isSelectedTrend}
                              className={cn(
                                "w-full rounded-xl border p-3 text-left transition-all",
                                isSelectedTrend
                                  ? "border-primary-400 bg-primary-50/30 ring-primary-400/30 ring-2"
                                  : "border-gray-200 bg-white hover:border-gray-300 hover:bg-gray-50/50",
                              )}
                            >
                              {cardHeader}
                              {cardBody}
                            </button>
                          );
                        }

                        return (
                          <div
                            key={key}
                            className="rounded-xl border border-gray-200 bg-white p-3 sm:col-span-2"
                          >
                            {cardHeader}
                            {cardBody}
                          </div>
                        );
                      })}
                    </div>
                  </section>
                );
              })}
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
