import {
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  Clock,
  Compass,
  LocateFixed,
  MapPin,
  MapPinOff,
  Phone,
  RefreshCw,
  Stethoscope,
  X,
} from "lucide-react";
import { Link } from "raviger";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { cn } from "@/lib/utils";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";

import { Avatar } from "@/components/Common/Avatar";
import { FacilityMapsLink } from "@/components/Facility/FacilityMapLink";
import { FacilityWorkingHoursDisplay } from "@/components/Facility/FacilityWorkingHoursDisplay";

import useBreakpoints from "@/hooks/useBreakpoints";
import { useIndicatorSummary } from "@/hooks/useIndicators";

import { FeatureBadge } from "@/pages/Facility/Utils";
import {
  HoursCoverageValue,
  IndicatorSummaryItem,
  METRIC_KEYS,
  MetricKey,
  OccupancyCurrentValue,
  StockoutRiskValue,
} from "@/types/indicators/indicators";
import {
  evaluateMetricTrafficLight,
  TRAFFIC_LIGHT_META,
} from "@/types/indicators/thresholds";

import { GeoSaludFacilityItem } from "./geoSaludUtils";
import { IndicatorFacilityDetailSheet } from "./IndicatorFacilityDetailSheet";
import { OrganizationResponsibleSummary } from "./OrganizationResponsibleSummary";

const MAX_VISIBLE_SPECIALTIES = 6;
const DETAIL_INDICATOR_KEYS: MetricKey[] = [
  "occupancy_current",
  "stockout_risk",
  "hours_coverage",
];

function isValidMetricEntry(
  entry: IndicatorSummaryItem | undefined,
): entry is IndicatorSummaryItem {
  return Boolean(
    entry &&
    entry.quality !== "no_data" &&
    entry.value &&
    typeof entry.value === "object" &&
    !("error" in entry.value),
  );
}

interface GeoSaludFacilityDetailProps {
  item: GeoSaludFacilityItem | null;
  organizationId?: string;
  navOrganizationId?: string;
  onClose: () => void;
  onFocusOnMap: (item: GeoSaludFacilityItem) => void;
}

interface DetailBodyProps {
  item: GeoSaludFacilityItem;
  indicatorsHref: string | null;
  onOpenAllIndicators: () => void;
  onClose: () => void;
  onFocusOnMap: (item: GeoSaludFacilityItem) => void;
}

function GeoSaludFacilityDetailBody({
  item,
  indicatorsHref,
  onOpenAllIndicators,
  onClose,
  onFocusOnMap,
}: DetailBodyProps) {
  const { t } = useTranslation();
  const { facility, coords, category, geoPath } = item;

  const {
    data: indicatorSummary,
    isLoading: isLoadingIndicators,
    isError: isIndicatorsError,
    refetch: refetchIndicators,
  } = useIndicatorSummary(
    {
      facility: facility.id,
      keys: DETAIL_INDICATOR_KEYS,
    },
    { enabled: Boolean(facility.id) },
  );

  const metricsByKey = useMemo(() => {
    const map = new Map<MetricKey, IndicatorSummaryItem>();
    for (const entry of indicatorSummary?.results ?? []) {
      map.set(entry.key, entry);
    }
    return map;
  }, [indicatorSummary?.results]);

  const latestSnapshotDate = useMemo(() => {
    let latest: string | null = null;
    for (const entry of indicatorSummary?.results ?? []) {
      if (entry.date && (!latest || entry.date > latest)) {
        latest = entry.date;
      }
    }
    return latest;
  }, [indicatorSummary?.results]);

  const occupancyEntry = metricsByKey.get("occupancy_current");
  const stockoutEntry = metricsByKey.get("stockout_risk");
  const hoursEntry = metricsByKey.get("hours_coverage");

  const occupancyStatus = occupancyEntry
    ? evaluateMetricTrafficLight(
        "occupancy_current",
        occupancyEntry.value,
        occupancyEntry.quality,
      )
    : "gray";
  const stockoutStatus = stockoutEntry
    ? evaluateMetricTrafficLight(
        "stockout_risk",
        stockoutEntry.value,
        stockoutEntry.quality,
      )
    : "gray";
  const hoursStatus = hoursEntry
    ? evaluateMetricTrafficLight(
        "hours_coverage",
        hoursEntry.value,
        hoursEntry.quality,
      )
    : "gray";

  const occupancyDisplay = (() => {
    if (!isValidMetricEntry(occupancyEntry)) {
      return null;
    }
    const val = occupancyEntry.value as unknown as OccupancyCurrentValue;
    if (typeof val.rate !== "number" || !Number.isFinite(val.rate)) {
      return null;
    }
    return `${Math.round(val.rate * 100)}%`;
  })();

  const stockoutDisplay = (() => {
    if (!isValidMetricEntry(stockoutEntry)) {
      return null;
    }
    const val = stockoutEntry.value as unknown as StockoutRiskValue;
    if (
      typeof val.at_risk_count !== "number" ||
      !Number.isFinite(val.at_risk_count)
    ) {
      return null;
    }
    return String(val.at_risk_count);
  })();

  const hoursDisplay = (() => {
    if (!isValidMetricEntry(hoursEntry)) {
      return null;
    }
    const val = hoursEntry.value as unknown as HoursCoverageValue;
    if (
      val.is_24_hours ||
      (typeof val.hours_on_date === "number" &&
        Number.isFinite(val.hours_on_date) &&
        val.hours_on_date >= 24)
    ) {
      return t("indicator_24h");
    }
    if (
      typeof val.hours_on_date !== "number" ||
      !Number.isFinite(val.hours_on_date)
    ) {
      return null;
    }
    return t("indicator_hours_today_value", {
      hours: Math.round(val.hours_on_date),
    });
  })();

  const features = facility.features ?? [];
  const specialties = facility.specialties ?? [];
  const visibleSpecialties = specialties.slice(0, MAX_VISIBLE_SPECIALTIES);
  const hiddenSpecialtiesCount = Math.max(
    0,
    specialties.length - MAX_VISIBLE_SPECIALTIES,
  );
  const workingHours = facility.working_hours ?? [];

  return (
    <div className="flex max-h-full flex-col overflow-hidden">
      {/* Cover / Institutional Header */}
      <div className="from-primary-700 via-primary-600 relative h-28 shrink-0 overflow-hidden bg-linear-to-br to-sky-500">
        {facility.read_cover_image_url ? (
          <>
            <img
              src={facility.read_cover_image_url}
              alt={facility.name}
              className="size-full object-cover"
            />
            <div className="absolute inset-0 bg-linear-to-t from-slate-950/70 via-slate-950/20 to-transparent" />
          </>
        ) : (
          <div className="flex size-full items-center justify-center bg-[radial-gradient(circle_at_25%_20%,rgba(255,255,255,0.22),transparent_55%)]">
            <Avatar
              name={facility.name}
              className="size-14 border-2 border-white/80 shadow-md"
            />
          </div>
        )}

        <div className="absolute right-12 bottom-2.5 left-3 flex items-center gap-1.5">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/30 bg-white/90 px-2.5 py-0.5 text-[11px] font-medium text-gray-800 shadow-xs backdrop-blur-md">
            <span
              aria-hidden="true"
              className={cn("size-2 rounded-full", category.bgClass)}
            />
            {t(category.labelKey)}
          </span>
        </div>

        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onClose}
          aria-label={t("close")}
          className="absolute top-2.5 right-2.5 size-8 rounded-full bg-white/90 text-gray-700 shadow-xs backdrop-blur-md hover:bg-white hover:text-gray-950"
        >
          <X className="size-4" />
        </Button>
      </div>

      {/* Scrollable Content */}
      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        <div>
          <h3 className="font-display text-base leading-snug font-bold text-gray-900">
            {facility.name}
          </h3>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-medium text-gray-600">
              {facility.facility_type}
            </span>
            {facility.classification && (
              <Badge
                variant="secondary"
                className="bg-primary-50 text-primary-700 rounded-md px-1.5 py-0 text-[11px] font-medium"
              >
                {facility.classification}
              </Badge>
            )}
          </div>
        </div>

        {/* Management Indicators Strip */}
        <div className="space-y-2 rounded-xl border border-gray-200/80 bg-gray-50/80 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-gray-500 uppercase">
              <BarChart3 className="text-primary-600 size-3.5" />
              <span>{t("geosalud_indicators_strip_title")}</span>
              {latestSnapshotDate && (
                <span className="font-normal tracking-normal text-gray-400 normal-case">
                  {t("indicator_as_of", { date: latestSnapshotDate })}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onOpenAllIndicators}
                className="text-primary-700 hover:text-primary-800 inline-flex items-center gap-0.5 text-[11px] font-semibold hover:underline"
              >
                {t("indicator_view_all_count", { count: METRIC_KEYS.length })}
              </button>
              {indicatorsHref && (
                <Link
                  href={indicatorsHref}
                  className="text-primary-700 inline-flex items-center gap-0.5 text-[11px] font-semibold hover:underline"
                >
                  {t("indicator_view_full_metrics")}
                  <ArrowUpRight className="size-3" />
                </Link>
              )}
            </div>
          </div>

          {isLoadingIndicators ? (
            <div className="grid grid-cols-3 gap-2">
              <Skeleton className="h-12 rounded-lg" />
              <Skeleton className="h-12 rounded-lg" />
              <Skeleton className="h-12 rounded-lg" />
            </div>
          ) : isIndicatorsError ? (
            <div
              role="alert"
              className="flex items-center justify-between gap-2 rounded-lg border border-red-200/80 bg-red-50/60 px-2.5 py-2 text-[11px] text-red-700"
            >
              <span className="flex items-center gap-1.5">
                <AlertTriangle className="size-3.5 shrink-0" />
                {t("indicator_strip_error")}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => refetchIndicators()}
                className="h-6 gap-1 px-2 text-[11px] text-red-700 hover:bg-red-100"
              >
                <RefreshCw className="size-3" />
                {t("geosalud_retry")}
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-lg border border-gray-200/70 bg-white p-2">
                <div className="flex items-center justify-between gap-1">
                  <span className="truncate text-[10px] font-medium text-gray-500">
                    {t("indicator_metric_occupancy_current")}
                  </span>
                  <span
                    aria-label={t(TRAFFIC_LIGHT_META[occupancyStatus].labelKey)}
                    className={cn(
                      "size-2 shrink-0 rounded-full",
                      TRAFFIC_LIGHT_META[occupancyStatus].dotClass,
                    )}
                  />
                </div>
                <div className="mt-1 text-xs font-semibold tabular-nums">
                  {occupancyDisplay !== null ? (
                    <span className="text-gray-900">{occupancyDisplay}</span>
                  ) : (
                    <span className="font-medium text-gray-400">
                      {t("indicator_no_data")}
                    </span>
                  )}
                </div>
              </div>

              <div className="rounded-lg border border-gray-200/70 bg-white p-2">
                <div className="flex items-center justify-between gap-1">
                  <span className="truncate text-[10px] font-medium text-gray-500">
                    {t("indicator_metric_stockout_risk")}
                  </span>
                  <span
                    aria-label={t(TRAFFIC_LIGHT_META[stockoutStatus].labelKey)}
                    className={cn(
                      "size-2 shrink-0 rounded-full",
                      TRAFFIC_LIGHT_META[stockoutStatus].dotClass,
                    )}
                  />
                </div>
                <div className="mt-1 text-xs font-semibold tabular-nums">
                  {stockoutDisplay !== null ? (
                    <span className="text-gray-900">{stockoutDisplay}</span>
                  ) : (
                    <span className="font-medium text-gray-400">
                      {t("indicator_no_data")}
                    </span>
                  )}
                </div>
              </div>

              <div className="rounded-lg border border-gray-200/70 bg-white p-2">
                <div className="flex items-center justify-between gap-1">
                  <span className="truncate text-[10px] font-medium text-gray-500">
                    {t("indicator_metric_hours_today")}
                  </span>
                  <span
                    aria-label={t(TRAFFIC_LIGHT_META[hoursStatus].labelKey)}
                    className={cn(
                      "size-2 shrink-0 rounded-full",
                      TRAFFIC_LIGHT_META[hoursStatus].dotClass,
                    )}
                  />
                </div>
                <div className="mt-1 text-xs font-semibold tabular-nums">
                  {hoursDisplay !== null ? (
                    <span className="text-gray-900">{hoursDisplay}</span>
                  ) : (
                    <span className="font-medium text-gray-400">
                      {t("indicator_no_data")}
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Address & Geographic Hierarchy */}
        {(facility.address || geoPath) && (
          <div className="space-y-1">
            <div className="text-[11px] font-semibold tracking-wide text-gray-400 uppercase">
              {t("address")}
            </div>
            <div className="flex items-start gap-2 text-xs leading-relaxed text-gray-700">
              <MapPin className="text-primary-600 mt-0.5 size-3.5 shrink-0" />
              <div className="space-y-0.5">
                {facility.address && <p>{facility.address}</p>}
                {geoPath && <p className="text-gray-500">{geoPath}</p>}
              </div>
            </div>
          </div>
        )}

        {/* Coordinates or Missing Coordinates Notice */}
        {coords ? (
          <div className="rounded-xl border border-gray-200/80 bg-gray-50/80 p-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-gray-500 uppercase">
                <Compass className="text-primary-600 size-3.5" />
                {t("geosalud_coordinates")}
              </div>
              <div className="text-xs">
                <FacilityMapsLink
                  latitude={String(coords.lat)}
                  longitude={String(coords.lng)}
                />
              </div>
            </div>
            <p className="mt-1 font-mono text-xs text-gray-700">
              {`${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}`}
            </p>
          </div>
        ) : (
          <div className="rounded-xl border border-amber-200/90 bg-amber-50/80 p-3">
            <div className="flex items-start gap-2.5">
              <MapPinOff className="mt-0.5 size-4 shrink-0 text-amber-600" />
              <div className="min-w-0 flex-1 space-y-1">
                <p className="text-xs font-semibold text-amber-900">
                  {t("geosalud_no_coordinates_title")}
                </p>
                <p className="text-xs text-amber-800/90">
                  {t("geosalud_no_coordinates_description")}
                </p>
                <Link
                  href={`/facility/${facility.id}/settings/general`}
                  className="inline-flex items-center gap-1 pt-0.5 text-xs font-semibold text-amber-900 underline-offset-2 hover:underline"
                >
                  {t("geosalud_configure_location")}
                  <ArrowUpRight className="size-3" />
                </Link>
              </div>
            </div>
          </div>
        )}

        {/* Phone Number */}
        {facility.phone_number && (
          <div className="space-y-1">
            <div className="text-[11px] font-semibold tracking-wide text-gray-400 uppercase">
              {t("phone_number")}
            </div>
            <a
              href={`tel:${facility.phone_number}`}
              className="hover:text-primary-700 inline-flex items-center gap-2 text-xs font-medium text-gray-800 hover:underline"
            >
              <Phone className="text-primary-600 size-3.5" />
              {facility.phone_number}
            </a>
          </div>
        )}

        {/* Responsible Person */}
        {facility.responsible && (
          <OrganizationResponsibleSummary
            responsible={facility.responsible}
            variant="compact"
          />
        )}

        {/* Characteristics / Features */}
        {features.length > 0 && (
          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold tracking-wide text-gray-400 uppercase">
              {t("facility_characteristics")}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {features.map((featureId) => (
                <FeatureBadge key={featureId} featureId={featureId} />
              ))}
            </div>
          </div>
        )}

        {/* Specialties */}
        {specialties.length > 0 && (
          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-gray-400 uppercase">
              <Stethoscope className="size-3" />
              {t("specialties")}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {visibleSpecialties.map((specialty) => (
                <Badge
                  key={specialty.id}
                  variant="secondary"
                  className="rounded-md bg-gray-100 px-2 py-0.5 text-[11px] font-normal text-gray-700"
                >
                  {specialty.name}
                </Badge>
              ))}
              {hiddenSpecialtiesCount > 0 && (
                <Badge
                  variant="outline"
                  className="text-primary-700 rounded-md px-2 py-0.5 text-[11px] font-medium"
                >
                  {t("geosalud_more_specialties", {
                    count: hiddenSpecialtiesCount,
                  })}
                </Badge>
              )}
            </div>
          </div>
        )}

        {/* Working Hours */}
        {workingHours.length > 0 && (
          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-gray-400 uppercase">
              <Clock className="size-3" />
              {t("working_hours")}
            </div>
            <div className="rounded-xl border border-gray-200/80 bg-gray-50/70 p-3">
              <FacilityWorkingHoursDisplay
                workingHours={workingHours}
                className="gap-x-4 text-xs"
              />
            </div>
          </div>
        )}
      </div>

      {/* Footer Actions */}
      <div className="flex shrink-0 items-center justify-end gap-2 border-t border-gray-200/80 bg-gray-50/90 px-4 py-3">
        {coords && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onFocusOnMap(item)}
            className="gap-1.5"
          >
            <LocateFixed className="size-3.5" />
            {t("geosalud_focus_on_map")}
          </Button>
        )}
        <Button variant="primary" size="sm" asChild className="gap-1.5">
          <Link href={`/facility/${facility.id}/settings/general`}>
            {t("view_facility")}
            <ArrowUpRight className="size-3.5" />
          </Link>
        </Button>
      </div>
    </div>
  );
}

interface GeoSaludFacilityDetailInnerProps {
  item: GeoSaludFacilityItem;
  organizationId?: string;
  navOrganizationId?: string;
  onClose: () => void;
  onFocusOnMap: (item: GeoSaludFacilityItem) => void;
}

function GeoSaludFacilityDetailInner({
  item,
  organizationId,
  navOrganizationId,
  onClose,
  onFocusOnMap,
}: GeoSaludFacilityDetailInnerProps) {
  const { t } = useTranslation();
  const isDesktop = useBreakpoints({ default: false, lg: true });
  const [isAllIndicatorsOpen, setIsAllIndicatorsOpen] = useState(false);

  const facility = item.facility;
  const targetOrgId = facility.geo_organization?.id ?? organizationId;
  const indicatorsHref = targetOrgId
    ? targetOrgId === organizationId && navOrganizationId
      ? `/organization/${navOrganizationId}/children/${targetOrgId}/indicadores?facility=${facility.id}`
      : `/organization/${targetOrgId}/indicadores?facility=${facility.id}`
    : null;

  const detailSheet = (
    <IndicatorFacilityDetailSheet
      open={isAllIndicatorsOpen}
      onOpenChange={setIsAllIndicatorsOpen}
      facilityId={facility.id}
      facilityName={facility.name}
      geoOrganizationName={facility.geo_organization?.name ?? null}
      dashboardHref={indicatorsHref}
    />
  );

  if (isDesktop) {
    return (
      <>
        <div
          role="region"
          aria-label={t("geosalud_facility_details")}
          className="pointer-events-auto absolute top-3 left-3 z-30 flex max-h-[calc(100%-24px)] w-[min(355px,calc(100%-72px))] flex-col overflow-hidden rounded-2xl border border-gray-200/90 bg-white/95 shadow-xl backdrop-blur-md xl:w-[min(375px,calc(100%-72px))]"
        >
          <GeoSaludFacilityDetailBody
            item={item}
            indicatorsHref={indicatorsHref}
            onOpenAllIndicators={() => setIsAllIndicatorsOpen(true)}
            onClose={onClose}
            onFocusOnMap={onFocusOnMap}
          />
        </div>
        {detailSheet}
      </>
    );
  }

  return (
    <>
      <Sheet
        open={!isAllIndicatorsOpen}
        onOpenChange={(open) => {
          if (!open && !isAllIndicatorsOpen) {
            onClose();
          }
        }}
      >
        <SheetContent
          side="bottom"
          className="flex max-h-[85vh] flex-col gap-0 overflow-hidden rounded-t-2xl p-0 [&>button:first-of-type]:hidden"
        >
          <SheetHeader className="sr-only">
            <SheetTitle>{facility.name}</SheetTitle>
            <SheetDescription>
              {t("geosalud_facility_details")}
            </SheetDescription>
          </SheetHeader>
          <GeoSaludFacilityDetailBody
            item={item}
            indicatorsHref={indicatorsHref}
            onOpenAllIndicators={() => setIsAllIndicatorsOpen(true)}
            onClose={onClose}
            onFocusOnMap={onFocusOnMap}
          />
        </SheetContent>
      </Sheet>
      {detailSheet}
    </>
  );
}

export function GeoSaludFacilityDetail({
  item,
  organizationId,
  navOrganizationId,
  onClose,
  onFocusOnMap,
}: GeoSaludFacilityDetailProps) {
  if (!item) {
    return null;
  }

  return (
    <GeoSaludFacilityDetailInner
      key={item.facility.id}
      item={item}
      organizationId={organizationId}
      navOrganizationId={navOrganizationId}
      onClose={onClose}
      onFocusOnMap={onFocusOnMap}
    />
  );
}
