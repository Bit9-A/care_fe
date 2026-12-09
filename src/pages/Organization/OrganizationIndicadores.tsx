import {
  AlertTriangle,
  ArrowDownWideNarrow,
  ArrowUpAZ,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { useQueryParams } from "raviger";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { cn } from "@/lib/utils";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";

import { useIndicatorRollup, useIndicatorSummary } from "@/hooks/useIndicators";
import {
  FacilityIndicatorSortBy,
  formatRollupKpiValue,
  groupSummaryByFacility,
  HEADLINE_METRIC_KEYS,
  RollupKpiKey,
  sortFacilityIndicatorCards,
  TRAFFIC_LIGHT_META,
  TRAFFIC_LIGHT_ORDER,
  TrafficLightStatus,
} from "@/types/indicators/thresholds";

import EntityBadge from "./components/EntityBadge";
import { IndicatorFacilityCard } from "./components/IndicatorFacilityCard";
import { IndicatorFacilityDetailSheet } from "./components/IndicatorFacilityDetailSheet";
import {
  SPARKLINE_METRIC_KEYS,
  SparklineMetricKey,
} from "./components/IndicatorSparkline";
import OrganizationLayout from "./components/OrganizationLayout";

const PAGE_SIZE = 24;

interface Props {
  id: string;
  navOrganizationId?: string;
}

type SeverityFilter = "all" | TrafficLightStatus;

const ROLLUP_KPI_LABEL_KEYS: Record<RollupKpiKey, string> = {
  occupancy_current: "indicator_metric_occupancy_current",
  stockout_risk: "indicator_metric_stockout_risk",
  encounters_day: "indicator_metric_encounters_day",
  token_noshow_rate: "indicator_metric_token_noshow_rate",
};

const SPARKLINE_METRIC_LABEL_KEYS: Record<SparklineMetricKey, string> = {
  occupancy_current: "indicator_metric_occupancy_current",
  encounters_day: "indicator_metric_encounters_day",
  stockout_risk: "indicator_metric_stockout_risk",
  token_noshow_rate: "indicator_metric_token_noshow_rate",
};

interface RollupKpiCardProps {
  orgId: string;
  metricKey: RollupKpiKey;
}

function RollupKpiCard({ orgId, metricKey }: RollupKpiCardProps) {
  const { t } = useTranslation();
  const { data, isLoading, isError, refetch } = useIndicatorRollup({
    org: orgId,
    key: metricKey,
  });

  if (isLoading) {
    return (
      <Card>
        <CardContent className="space-y-2 p-4">
          <Skeleton className="h-3.5 w-28" />
          <Skeleton className="h-7 w-20" />
          <Skeleton className="h-3 w-32" />
        </CardContent>
      </Card>
    );
  }

  if (isError) {
    return (
      <Card className="border-red-200/80">
        <CardContent className="flex flex-col justify-between gap-2 p-4">
          <span className="text-xs font-medium text-gray-500">
            {t(ROLLUP_KPI_LABEL_KEYS[metricKey])}
          </span>
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-medium text-red-600">
              <AlertTriangle className="size-3.5 shrink-0" />
              {t("indicator_kpi_error")}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => refetch()}
              className="h-7 px-2 text-xs"
            >
              <RefreshCw className="size-3" />
              {t("indicator_retry")}
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  const formatted = formatRollupKpiValue(metricKey, data);
  const meta = TRAFFIC_LIGHT_META[formatted.status];

  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-gray-500">
            {t(ROLLUP_KPI_LABEL_KEYS[metricKey])}
          </span>
          <span
            aria-label={t(meta.labelKey)}
            className={cn("size-2.5 shrink-0 rounded-full", meta.dotClass)}
          />
        </div>
        <div className="mt-2 flex items-baseline gap-2">
          {formatted.primary !== null ? (
            <>
              <span className="text-2xl font-bold text-gray-900 tabular-nums">
                {formatted.primary}
              </span>
              {formatted.secondary && (
                <span className="text-xs font-medium text-gray-500 tabular-nums">
                  {formatted.secondary}
                </span>
              )}
            </>
          ) : (
            <span className="text-base font-medium text-gray-400">
              {t("indicator_no_data")}
            </span>
          )}
        </div>
        <p className="mt-1 text-[11px] text-gray-500">
          {t("indicator_reporting_facilities", {
            reporting: formatted.reporting,
            total: formatted.total,
          })}
        </p>
      </CardContent>
    </Card>
  );
}

function OrganizationIndicadoresContent({ id }: { id: string }) {
  const { t } = useTranslation();
  const [qParams, setQueryParams] = useQueryParams();
  const highlightedFacilityId =
    typeof qParams.facility === "string" && qParams.facility.trim()
      ? qParams.facility.trim()
      : null;

  const [searchTerm, setSearchTerm] = useState("");
  const [severityFilter, setSeverityFilter] = useState<SeverityFilter>("all");
  const [sortBy, setSortBy] = useState<FacilityIndicatorSortBy>("severity");
  const [sparklineMetric, setSparklineMetric] =
    useState<SparklineMetricKey>("occupancy_current");
  const [pageSelection, setPageSelection] = useState<{
    filterKey: string;
    page: number;
  } | null>(null);
  const [hasInteractedWithFilters, setHasInteractedWithFilters] =
    useState(false);
  const [detailFacility, setDetailFacility] = useState<{
    id: string;
    name: string;
    geoOrgName: string | null;
  } | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);

  const cardRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const scrolledForIdRef = useRef<string | null>(null);

  const {
    data: summary,
    isLoading,
    isError,
    refetch,
  } = useIndicatorSummary(
    { org: id, keys: [...HEADLINE_METRIC_KEYS] },
    { enabled: Boolean(id) },
  );

  const allCards = useMemo(
    () =>
      summary
        ? groupSummaryByFacility(summary, sortBy, HEADLINE_METRIC_KEYS)
        : [],
    [summary, sortBy],
  );

  const hasHighlightedFacility = useMemo(
    () =>
      Boolean(
        highlightedFacilityId &&
        allCards.some((card) => card.facility === highlightedFacilityId),
      ),
    [allCards, highlightedFacilityId],
  );

  const severityCounts = useMemo(() => {
    const counts: Record<SeverityFilter, number> = {
      all: allCards.length,
      red: 0,
      yellow: 0,
      green: 0,
      gray: 0,
    };
    for (const card of allCards) {
      counts[card.worstStatus] += 1;
    }
    return counts;
  }, [allCards]);

  const filteredCards = useMemo(() => {
    const normalizedSearch = searchTerm.trim().toLowerCase();
    const matching = allCards.filter((card) => {
      if (severityFilter !== "all" && card.worstStatus !== severityFilter) {
        return false;
      }
      if (
        normalizedSearch &&
        !card.facility_name.toLowerCase().includes(normalizedSearch)
      ) {
        return false;
      }
      return true;
    });
    return sortFacilityIndicatorCards(matching, sortBy);
  }, [allCards, searchTerm, severityFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredCards.length / PAGE_SIZE));
  const filterKey = `${searchTerm}|${severityFilter}|${sortBy}|${highlightedFacilityId ?? ""}`;

  const defaultPage = useMemo(() => {
    if (!highlightedFacilityId || hasInteractedWithFilters) {
      return 1;
    }
    const idx = filteredCards.findIndex(
      (card) => card.facility === highlightedFacilityId,
    );
    if (idx === -1) {
      return 1;
    }
    return Math.floor(idx / PAGE_SIZE) + 1;
  }, [filteredCards, hasInteractedWithFilters, highlightedFacilityId]);

  const rawPage =
    pageSelection && pageSelection.filterKey === filterKey
      ? pageSelection.page
      : defaultPage;
  const currentPage = Math.min(Math.max(1, rawPage), totalPages);

  const paginatedCards = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredCards.slice(start, start + PAGE_SIZE);
  }, [currentPage, filteredCards]);

  useEffect(() => {
    if (!highlightedFacilityId) {
      scrolledForIdRef.current = null;
      return;
    }
    if (isLoading || scrolledForIdRef.current === highlightedFacilityId) {
      return;
    }
    const node = cardRefs.current.get(highlightedFacilityId);
    if (node) {
      scrolledForIdRef.current = highlightedFacilityId;
      node.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [highlightedFacilityId, isLoading, paginatedCards]);

  const handleSearchChange = (value: string) => {
    setSearchTerm(value);
    setHasInteractedWithFilters(true);
    setPageSelection(null);
  };

  const handleSeverityChange = (next: SeverityFilter) => {
    setSeverityFilter(next);
    setHasInteractedWithFilters(true);
    setPageSelection(null);
  };

  const handleSortChange = (next: FacilityIndicatorSortBy) => {
    setSortBy(next);
    setHasInteractedWithFilters(true);
    setPageSelection(null);
  };

  const handlePageChange = (nextPage: number) => {
    setPageSelection({
      filterKey,
      page: Math.min(Math.max(1, nextPage), totalPages),
    });
  };

  const clearHighlight = () => {
    const rest = { ...qParams };
    delete rest.facility;
    setQueryParams(rest, { overwrite: true, replace: true });
  };

  const resetFilters = () => {
    setSearchTerm("");
    setSeverityFilter("all");
    setHasInteractedWithFilters(true);
    setPageSelection(null);
  };

  const hasActiveFilters =
    searchTerm.trim().length > 0 || severityFilter !== "all";

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <EntityBadge
              title={t("indicators")}
              count={isError ? 0 : (summary?.facilities_count ?? 0)}
              isFetching={isLoading}
              customTranslation="facility_count"
            />
            {summary?.as_of && (
              <Badge
                variant="outline"
                className="rounded-full bg-gray-50 text-xs font-medium text-gray-600"
              >
                {t("indicator_as_of", { date: summary.as_of })}
              </Badge>
            )}
          </div>
          <p className="text-xs text-gray-600">{t("indicator_subtitle")}</p>
        </div>
      </div>

      {/* ASIC Rollup KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <RollupKpiCard orgId={id} metricKey="occupancy_current" />
        <RollupKpiCard orgId={id} metricKey="stockout_risk" />
        <RollupKpiCard orgId={id} metricKey="encounters_day" />
        <RollupKpiCard orgId={id} metricKey="token_noshow_rate" />
      </div>

      {/* Highlighted Drill-Down Banner (only when facility exists in org) */}
      {hasHighlightedFacility && (
        <div className="border-primary-200 bg-primary-50/70 text-primary-900 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-xs">
          <span>{t("indicator_selected_facility_notice")}</span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={clearHighlight}
            className="text-primary-800 hover:bg-primary-100 h-7 gap-1 px-2 text-xs"
          >
            <X className="size-3.5" />
            {t("indicator_clear_highlight")}
          </Button>
        </div>
      )}

      {/* Filter & Controls Bar */}
      <div className="flex flex-col gap-3 rounded-xl border border-gray-200 bg-white p-3.5 shadow-xs">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative w-full lg:max-w-sm">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-gray-400" />
            <Input
              value={searchTerm}
              onChange={(event) => handleSearchChange(event.target.value)}
              placeholder={t("search_by_facility_name")}
              className="pl-9"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Sort Toggle */}
            <div
              role="group"
              aria-label={t("indicator_sort_by")}
              className="inline-flex items-center rounded-lg border border-gray-200 bg-gray-100/80 p-0.5"
            >
              <button
                type="button"
                onClick={() => handleSortChange("severity")}
                aria-pressed={sortBy === "severity"}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-all",
                  sortBy === "severity"
                    ? "text-primary-700 bg-white shadow-xs"
                    : "text-gray-600 hover:text-gray-900",
                )}
              >
                <ArrowDownWideNarrow className="size-3.5" />
                {t("indicator_sort_severity")}
              </button>
              <button
                type="button"
                onClick={() => handleSortChange("name")}
                aria-pressed={sortBy === "name"}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-all",
                  sortBy === "name"
                    ? "text-primary-700 bg-white shadow-xs"
                    : "text-gray-600 hover:text-gray-900",
                )}
              >
                <ArrowUpAZ className="size-3.5" />
                {t("indicator_sort_name")}
              </button>
            </div>

            {/* Sparkline Metric Selector */}
            <Select
              value={sparklineMetric}
              onValueChange={(value) =>
                setSparklineMetric(value as SparklineMetricKey)
              }
            >
              <SelectTrigger
                aria-label={t("indicator_sparkline_metric")}
                className="h-8 w-[200px] text-xs"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SPARKLINE_METRIC_KEYS.map((key) => (
                  <SelectItem key={key} value={key} className="text-xs">
                    {t(SPARKLINE_METRIC_LABEL_KEYS[key])}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Severity Filter Pills */}
        <div
          role="group"
          aria-label={t("indicator_filter_severity")}
          className="flex flex-wrap items-center gap-1.5"
        >
          <button
            type="button"
            onClick={() => handleSeverityChange("all")}
            aria-pressed={severityFilter === "all"}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors",
              severityFilter === "all"
                ? "border-primary-500 bg-primary-50 text-primary-700"
                : "border-gray-200 bg-white text-gray-600 hover:bg-gray-50",
            )}
          >
            <span>{t("all")}</span>
            <span className="tabular-nums opacity-75">
              {severityCounts.all}
            </span>
          </button>

          {TRAFFIC_LIGHT_ORDER.map((status) => {
            const meta = TRAFFIC_LIGHT_META[status];
            const isActive = severityFilter === status;
            return (
              <button
                key={status}
                type="button"
                onClick={() => handleSeverityChange(status)}
                aria-pressed={isActive}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                  isActive
                    ? meta.badgeClass
                    : "border-gray-200 bg-white text-gray-600 hover:bg-gray-50",
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn("size-2 rounded-full", meta.dotClass)}
                />
                <span>{t(meta.labelKey)}</span>
                <span className="tabular-nums opacity-75">
                  {severityCounts[status]}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Grid: Loading / Error / Empty / Cards */}
      {isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <Card key={index}>
              <CardContent className="space-y-4 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1.5">
                    <Skeleton className="h-4 w-40" />
                    <Skeleton className="h-3 w-24" />
                  </div>
                  <Skeleton className="h-5 w-16 rounded-full" />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Skeleton className="h-14 rounded-lg" />
                  <Skeleton className="h-14 rounded-lg" />
                  <Skeleton className="h-14 rounded-lg" />
                  <Skeleton className="h-14 rounded-lg" />
                </div>
                <Skeleton className="h-14 w-full rounded-lg" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : isError ? (
        <div
          role="alert"
          className="flex min-h-[280px] flex-col items-center justify-center rounded-2xl border border-red-200/80 bg-white p-8 text-center shadow-xs"
        >
          <div className="mb-3 flex size-12 items-center justify-center rounded-full bg-red-50 text-red-600">
            <AlertTriangle className="size-6" />
          </div>
          <h3 className="text-base font-semibold text-gray-900">
            {t("indicator_error_title")}
          </h3>
          <p className="mt-1 max-w-md text-xs text-gray-600">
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
      ) : filteredCards.length === 0 ? (
        <EmptyState
          icon={<BarChart3 className="text-primary size-6" />}
          title={
            hasActiveFilters
              ? t("indicator_empty_title")
              : t("no_facilities_found")
          }
          description={
            hasActiveFilters
              ? t("indicator_empty_description")
              : t("indicator_no_facilities_description")
          }
          action={
            hasActiveFilters ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={resetFilters}
              >
                {t("clear_filters")}
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {paginatedCards.map((card) => (
              <IndicatorFacilityCard
                key={card.facility}
                card={card}
                sparklineMetric={sparklineMetric}
                isHighlighted={highlightedFacilityId === card.facility}
                cardRef={(el) => {
                  if (el) {
                    cardRefs.current.set(card.facility, el);
                  } else {
                    cardRefs.current.delete(card.facility);
                  }
                }}
                onViewAllIndicators={() => {
                  setDetailFacility({
                    id: card.facility,
                    name: card.facility_name,
                    geoOrgName: card.geo_organization_name,
                  });
                  setIsDetailOpen(true);
                }}
              />
            ))}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-gray-200 pt-3">
              <span className="text-xs text-gray-600 tabular-nums">
                {t("indicator_pagination_info", {
                  page: currentPage,
                  totalPages,
                })}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={currentPage <= 1}
                  onClick={() => handlePageChange(currentPage - 1)}
                  className="gap-1 text-xs"
                >
                  <ChevronLeft className="size-3.5" />
                  {t("previous")}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={currentPage >= totalPages}
                  onClick={() => handlePageChange(currentPage + 1)}
                  className="gap-1 text-xs"
                >
                  {t("next")}
                  <ChevronRight className="size-3.5" />
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      <IndicatorFacilityDetailSheet
        open={isDetailOpen && detailFacility !== null}
        onOpenChange={setIsDetailOpen}
        facilityId={detailFacility?.id ?? null}
        facilityName={detailFacility?.name ?? ""}
        geoOrganizationName={detailFacility?.geoOrgName ?? null}
      />
    </div>
  );
}

export default function OrganizationIndicadores({
  id,
  navOrganizationId,
}: Props) {
  if (!id) {
    return null;
  }

  return (
    <OrganizationLayout id={id} navOrganizationId={navOrganizationId}>
      {() => <OrganizationIndicadoresContent key={id} id={id} />}
    </OrganizationLayout>
  );
}
