import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  AlertTriangle,
  Info,
  Layers,
  List,
  Map as MapIcon,
  MapPin,
  MapPinOff,
  RefreshCw,
} from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { cn } from "@/lib/utils";

import { Button } from "@/components/ui/button";

import SearchInput from "@/components/Common/SearchInput";

import useBreakpoints from "@/hooks/useBreakpoints";
import useFilters, { FilterState } from "@/hooks/useFilters";
import { useIndicatorSummary } from "@/hooks/useIndicators";

import {
  FACILITY_FILTER_PARAMS,
  facilityFilterBadges,
} from "@/pages/Facility/components/facilityFilterBadges";
import { FacilityFiltersBar } from "@/pages/Facility/components/FacilityFiltersBar";
import facilityApi from "@/types/facility/facilityApi";
import {
  groupSummaryByFacility,
  HEADLINE_METRIC_KEYS,
  TrafficLightStatus,
} from "@/types/indicators/thresholds";
import organizationApi from "@/types/organization/organizationApi";
import query from "@/Utils/request/query";

import { deriveAsicScope } from "./components/asicScope";
import EntityBadge from "./components/EntityBadge";
import { GeoSaludFacilityDetail } from "./components/GeoSaludFacilityDetail";
import { GeoSaludFacilityList } from "./components/GeoSaludFacilityList";
import { GeoSaludMap } from "./components/GeoSaludMap";
import {
  abortableDelay,
  computeViewportForFacilities,
  enrichFacilityForGeoSalud,
  FACILITY_FOCUS_ZOOM,
  GeoSaludColorMode,
  GeoSaludFacilityItem,
  isLocatedFacility,
  LocationFilterStatus,
  MapViewport,
  VENEZUELA_CENTER,
  VENEZUELA_DEFAULT_ZOOM,
} from "./components/geoSaludUtils";
import OrganizationLayout from "./components/OrganizationLayout";

const MAX_FACILITY_PAGES = 10;

interface Props {
  id: string;
  navOrganizationId?: string;
}

type MobileViewMode = "map" | "list";

interface KeyedViewport extends MapViewport {
  key: string;
}

interface FacilitySelection {
  id: string;
  filterSignature: string;
  detailOpen: boolean;
}

function OrganizationGeoSaludContent({
  id,
  navOrganizationId,
}: {
  id: string;
  navOrganizationId?: string;
}) {
  const { t } = useTranslation();
  const isDesktop = useBreakpoints({ default: false, lg: true });

  const { qParams, FilterBadges, removeFilters, updateQuery } = useFilters({
    limit: 0,
    disableCache: true,
  });

  const [locationFilter, setLocationFilter] =
    useState<LocationFilterStatus>("all");
  const [colorMode, setColorMode] = useState<GeoSaludColorMode>("category");
  const [mobileView, setMobileView] = useState<MobileViewMode>("map");
  const [selection, setSelection] = useState<FacilitySelection | null>(null);
  const [mapSize, setMapSize] = useState<{ width: number; height: number }>({
    width: 800,
    height: 600,
  });
  const [manualViewport, setManualViewport] = useState<KeyedViewport | null>(
    null,
  );

  /**
   * Shares `OrganizationLayout`'s cache key, so this is a cache hit rather than
   * a second request; the layout's render-prop does not expose the org object.
   * It carries exactly what the ASIC derivation needs: `level_cache` and
   * `parent.id` (external ids).
   */
  const { data: routeOrg } = useQuery({
    queryKey: ["organization", id],
    queryFn: query(organizationApi.get, { pathParams: { id } }),
    enabled: !!id,
  });

  // Destructured so `filterQueryParams` keeps primitive dependencies instead of
  // a new object identity on every render.
  const {
    organization: asicOrganization,
    asicParentId,
    asics: effectiveAsics,
  } = deriveAsicScope(routeOrg, id, qParams.asics);

  const filterQueryParams = useMemo(
    () => ({
      organization: asicOrganization,
      ...(qParams.name && { name: qParams.name }),
      ...(qParams.facility_type && { facility_type: qParams.facility_type }),
      ...(qParams.classification && {
        classification: qParams.classification,
      }),
      ...(qParams.features && { features: qParams.features }),
      ...(qParams.specialties && { specialties: qParams.specialties }),
      ...(effectiveAsics && { asics: effectiveAsics }),
      ...(qParams.open_now === "true" && { open_now: "true" }),
      ...(qParams.open_days && { open_days: qParams.open_days }),
    }),
    [
      asicOrganization,
      effectiveAsics,
      qParams.name,
      qParams.facility_type,
      qParams.classification,
      qParams.features,
      qParams.specialties,
      qParams.open_now,
      qParams.open_days,
    ],
  );

  const {
    data: facilities,
    isLoading,
    isFetching,
    isError,
    refetch,
  } = useQuery({
    queryKey: ["organizationGeoSaludFacilities", id, filterQueryParams],
    queryFn: async ({ signal }) => {
      if (filterQueryParams.name) {
        await abortableDelay(300, signal);
      }
      return query.paginated(facilityApi.list, {
        maxPages: MAX_FACILITY_PAGES,
        queryParams: filterQueryParams,
      })({ signal });
    },
    placeholderData: (previousData, previousQuery) =>
      previousQuery?.queryKey[1] === id ? previousData : undefined,
    enabled: !!id,
  });

  const trimmedAsics = effectiveAsics?.trim() || undefined;

  const {
    data: indicatorSummary,
    isFetching: isFetchingIndicators,
    isError: isIndicatorsError,
    refetch: refetchIndicators,
  } = useIndicatorSummary(
    {
      org: asicOrganization,
      asics: trimmedAsics,
      keys: [...HEADLINE_METRIC_KEYS],
    },
    { enabled: colorMode === "metrics" && Boolean(asicOrganization) },
  );

  const facilityStatusMap = useMemo(() => {
    const map = new Map<string, TrafficLightStatus>();
    if (!indicatorSummary) {
      return map;
    }
    const grouped = groupSummaryByFacility(
      indicatorSummary,
      "severity",
      HEADLINE_METRIC_KEYS,
    );
    for (const card of grouped) {
      map.set(card.facility, card.worstStatus);
    }
    return map;
  }, [indicatorSummary]);

  const allItems = useMemo(
    () => (facilities?.results ?? []).map(enrichFacilityForGeoSalud),
    [facilities?.results],
  );

  const locatedItems = useMemo(
    () => allItems.filter(isLocatedFacility),
    [allItems],
  );

  const unlocatedCount = allItems.length - locatedItems.length;
  const totalServerCount = facilities?.count ?? allItems.length;
  const isTruncated =
    !isLoading && !isError && totalServerCount > allItems.length;

  const listItems = useMemo(() => {
    if (locationFilter === "located") {
      return locatedItems;
    }
    if (locationFilter === "unlocated") {
      return allItems.filter((item) => item.coords === null);
    }
    return allItems;
  }, [allItems, locatedItems, locationFilter]);

  const filterSignature = useMemo(
    () => JSON.stringify(filterQueryParams),
    [filterQueryParams],
  );

  const activeSelection =
    selection && selection.filterSignature === filterSignature
      ? selection
      : null;

  const selectedFacilityId = activeSelection?.id ?? null;

  const selectedItem = useMemo(
    () =>
      selectedFacilityId
        ? (listItems.find((item) => item.facility.id === selectedFacilityId) ??
          null)
        : null,
    [listItems, selectedFacilityId],
  );

  const activeDetailItem = activeSelection?.detailOpen ? selectedItem : null;

  // Key representing the current dataset so viewport auto-fits whenever org/filters/data change
  const autoViewportKey = useMemo(() => {
    const idsSignature = locatedItems.map((item) => item.facility.id).join(",");
    return `${id}|${filterSignature}|${idsSignature}`;
  }, [id, filterSignature, locatedItems]);

  const computedAutoViewport = useMemo(
    () =>
      computeViewportForFacilities(locatedItems, mapSize.width, mapSize.height),
    [locatedItems, mapSize.width, mapSize.height],
  );

  const activeViewport: MapViewport =
    manualViewport && manualViewport.key === autoViewportKey
      ? { center: manualViewport.center, zoom: manualViewport.zoom }
      : computedAutoViewport;

  const handleFilterChange = useCallback(
    (filter: FilterState) => {
      setSelection(null);
      updateQuery(filter);
    },
    [updateQuery],
  );

  const handleClearAllFilters = useCallback(() => {
    setSelection(null);
    removeFilters(FACILITY_FILTER_PARAMS);
  }, [removeFilters]);

  const handleLocationFilterChange = useCallback(
    (nextStatus: LocationFilterStatus) => {
      setLocationFilter(nextStatus);
      if (selectedFacilityId) {
        const current = allItems.find(
          (item) => item.facility.id === selectedFacilityId,
        );
        const staysVisible =
          current &&
          (nextStatus === "all" ||
            (nextStatus === "located" && current.coords !== null) ||
            (nextStatus === "unlocated" && current.coords === null));
        if (!staysVisible) {
          setSelection(null);
        }
      }
    },
    [allItems, selectedFacilityId],
  );

  const handleViewportChange = useCallback(
    (next: MapViewport) => {
      setManualViewport({
        key: autoViewportKey,
        center: next.center,
        zoom: next.zoom,
      });
    },
    [autoViewportKey],
  );

  const handleContainerResize = useCallback((width: number, height: number) => {
    setMapSize((prev) =>
      prev.width === width && prev.height === height ? prev : { width, height },
    );
  }, []);

  const handleSelectFacility = useCallback(
    (item: GeoSaludFacilityItem) => {
      setSelection({
        id: item.facility.id,
        filterSignature,
        detailOpen: true,
      });
      if (item.coords) {
        setManualViewport({
          key: autoViewportKey,
          center: [item.coords.lat, item.coords.lng],
          zoom: FACILITY_FOCUS_ZOOM,
        });
      }
    },
    [autoViewportKey, filterSignature],
  );

  const handleFocusOnMap = useCallback(
    (item: GeoSaludFacilityItem) => {
      if (!item.coords) return;
      setSelection({
        id: item.facility.id,
        filterSignature,
        detailOpen: isDesktop,
      });
      setManualViewport({
        key: autoViewportKey,
        center: [item.coords.lat, item.coords.lng],
        zoom: FACILITY_FOCUS_ZOOM,
      });
      setMobileView("map");
    },
    [autoViewportKey, filterSignature, isDesktop],
  );

  const handleCloseDetail = useCallback(() => {
    if (isDesktop) {
      setSelection(null);
    } else {
      setSelection((prev) => (prev ? { ...prev, detailOpen: false } : null));
    }
  }, [isDesktop]);

  const handleClearSelection = useCallback(() => {
    setSelection(null);
  }, []);

  const handleFitResults = useCallback(() => {
    setManualViewport(null);
  }, []);

  const handleCenterVenezuela = useCallback(() => {
    setManualViewport({
      key: autoViewportKey,
      center: VENEZUELA_CENTER,
      zoom: VENEZUELA_DEFAULT_ZOOM,
    });
  }, [autoViewportKey]);

  const locationOptions: {
    id: LocationFilterStatus;
    label: string;
    count: number;
  }[] = [
    {
      id: "all",
      label: t("geosalud_filter_all"),
      count: allItems.length,
    },
    {
      id: "located",
      label: t("geosalud_filter_located"),
      count: locatedItems.length,
    },
    {
      id: "unlocated",
      label: t("geosalud_filter_unlocated"),
      count: unlocatedCount,
    },
  ];

  return (
    <div className="space-y-4">
      {/* Header & Stats Strip */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-x-2">
            <EntityBadge
              title={t("geosalud")}
              count={isError ? 0 : totalServerCount}
              isFetching={isLoading}
              customTranslation="facility_count"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-gray-600">
            <span>{t("geosalud_subtitle")}</span>
            {!isLoading && !isError && (
              <>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 font-medium text-emerald-700 ring-1 ring-emerald-200/80 ring-inset">
                  <MapPin className="size-3" />
                  {t("geosalud_located_summary", {
                    count: locatedItems.length,
                  })}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 font-medium text-amber-700 ring-1 ring-amber-200/80 ring-inset">
                  <MapPinOff className="size-3" />
                  {t("geosalud_unlocated_summary", {
                    count: unlocatedCount,
                  })}
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Coloring Mode Segmented Toggle */}
          <div
            role="group"
            aria-label={t("geosalud_color_mode")}
            className="inline-flex items-center rounded-xl border border-gray-200 bg-gray-100/80 p-1"
          >
            <button
              type="button"
              onClick={() => setColorMode("category")}
              aria-pressed={colorMode === "category"}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-all",
                colorMode === "category"
                  ? "text-primary-700 bg-white shadow-xs"
                  : "text-gray-600 hover:text-gray-900",
              )}
            >
              <Layers className="size-3.5" />
              {t("geosalud_mode_category")}
            </button>
            <button
              type="button"
              onClick={() => setColorMode("metrics")}
              aria-pressed={colorMode === "metrics"}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-all",
                colorMode === "metrics"
                  ? "text-primary-700 bg-white shadow-xs"
                  : "text-gray-600 hover:text-gray-900",
              )}
            >
              <Activity className="size-3.5" />
              {t("geosalud_mode_metrics")}
            </button>
          </div>

          {/* Location Status Segmented Filter */}
          <div
            role="group"
            aria-label={t("geosalud_location_filter")}
            className="inline-flex items-center rounded-xl border border-gray-200 bg-gray-100/80 p-1"
          >
            {locationOptions.map((option) => {
              const isActive = locationFilter === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => handleLocationFilterChange(option.id)}
                  aria-pressed={isActive}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-all",
                    isActive
                      ? "text-primary-700 bg-white shadow-xs"
                      : "text-gray-600 hover:text-gray-900",
                  )}
                >
                  <span>{option.label}</span>
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-0.5 text-[11px] tabular-nums",
                      isActive
                        ? "bg-primary-50 text-primary-700"
                        : "bg-gray-200/80 text-gray-600",
                    )}
                  >
                    {option.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Mobile Map / List Toggle */}
          <div
            role="group"
            aria-label={t("geosalud_view_mode")}
            className="inline-flex items-center rounded-xl border border-gray-200 bg-gray-100/80 p-1 lg:hidden"
          >
            <button
              type="button"
              onClick={() => setMobileView("map")}
              aria-pressed={mobileView === "map"}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-all",
                mobileView === "map"
                  ? "text-primary-700 bg-white shadow-xs"
                  : "text-gray-600 hover:text-gray-900",
              )}
            >
              <MapIcon className="size-3.5" />
              {t("map")}
            </button>
            <button
              type="button"
              onClick={() => setMobileView("list")}
              aria-pressed={mobileView === "list"}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-all",
                mobileView === "list"
                  ? "text-primary-700 bg-white shadow-xs"
                  : "text-gray-600 hover:text-gray-900",
              )}
            >
              <List className="size-3.5" />
              {t("list")}
            </button>
          </div>
        </div>
      </div>

      {/* Filter Surface */}
      <div className="rounded-2xl border border-gray-200 bg-white p-3.5 shadow-xs">
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <SearchInput
              options={[
                {
                  key: "name",
                  type: "text",
                  placeholder: t("search_by_facility_name"),
                  value: qParams.name || "",
                  display: t("name"),
                },
              ]}
              onSearch={(key, value) =>
                handleFilterChange({
                  [key]: value || undefined,
                })
              }
              className="w-full max-w-sm"
            />
            <FacilityFiltersBar
              showFacilityType
              showAsic
              optionsSource="organization"
              organizationId={asicOrganization}
              asicParentId={asicParentId}
              facilityType={qParams.facility_type}
              classification={qParams.classification}
              features={qParams.features}
              specialties={qParams.specialties}
              asics={qParams.asics}
              openNow={qParams.open_now}
              openDays={qParams.open_days}
              onChange={handleFilterChange}
            />
          </div>
          <FilterBadges
            badges={(utils) => facilityFilterBadges(utils, qParams, t)}
            onClearAll={handleClearAllFilters}
          />
        </div>
      </div>

      {/* Truncated Results Notice */}
      {isTruncated && (
        <div
          role="status"
          className="border-primary-200 bg-primary-50/70 text-primary-900 flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs"
        >
          <Info className="text-primary-600 size-4 shrink-0" />
          <span>
            {t("geosalud_truncated_notice", {
              shown: allItems.length,
              total: totalServerCount,
            })}
          </span>
        </div>
      )}

      {/* Non-blocking Indicators Error Banner */}
      {colorMode === "metrics" && isIndicatorsError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200/80 bg-red-50/70 px-3.5 py-2 text-xs text-red-800"
        >
          <span className="flex items-center gap-2">
            <AlertTriangle className="size-4 shrink-0 text-red-600" />
            {t("geosalud_indicators_error")}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => refetchIndicators()}
            className="h-7 gap-1 border-red-200 bg-white px-2.5 text-xs text-red-700 hover:bg-red-50"
          >
            <RefreshCw className="size-3" />
            {t("geosalud_retry")}
          </Button>
        </div>
      )}

      {/* Error State or Responsive Split-View Workspace */}
      {isError ? (
        <div
          role="alert"
          className="flex min-h-[380px] flex-col items-center justify-center rounded-2xl border border-red-200/80 bg-white p-8 text-center shadow-sm"
        >
          <div className="mb-3 flex size-12 items-center justify-center rounded-full bg-red-50 text-red-600">
            <AlertTriangle className="size-6" />
          </div>
          <h3 className="font-display text-base font-semibold text-gray-900">
            {t("geosalud_error_title")}
          </h3>
          <p className="mt-1 max-w-md text-xs text-gray-600">
            {t("geosalud_error_description")}
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            className="mt-4 gap-1.5"
          >
            <RefreshCw className="size-3.5" />
            {t("geosalud_retry")}
          </Button>
        </div>
      ) : (
        <div className="flex h-[calc(100vh-300px)] max-h-[820px] min-h-[540px] flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm lg:flex-row">
          <GeoSaludFacilityList
            items={listItems}
            selectedFacilityId={selectedItem?.facility.id ?? null}
            onSelectFacility={handleSelectFacility}
            isLoading={isLoading}
            locationFilter={locationFilter}
            onResetLocationFilter={() => handleLocationFilterChange("all")}
            colorMode={colorMode}
            facilityStatusMap={facilityStatusMap}
            className={cn(mobileView === "list" ? "flex" : "hidden lg:flex")}
          />

          <GeoSaludMap
            locatedItems={locatedItems}
            totalCount={allItems.length}
            selectedFacilityId={selectedItem?.facility.id ?? null}
            hasDetailCardOpen={activeDetailItem !== null}
            viewport={activeViewport}
            onViewportChange={handleViewportChange}
            onSelectFacility={handleSelectFacility}
            onClearSelection={handleClearSelection}
            onFitResults={handleFitResults}
            onCenterVenezuela={handleCenterVenezuela}
            onContainerResize={handleContainerResize}
            isLoading={isLoading}
            isFetching={
              isFetching || (colorMode === "metrics" && isFetchingIndicators)
            }
            colorMode={colorMode}
            facilityStatusMap={facilityStatusMap}
            className={cn(mobileView === "map" ? "flex" : "hidden lg:flex")}
          >
            <GeoSaludFacilityDetail
              item={activeDetailItem}
              organizationId={id}
              navOrganizationId={navOrganizationId}
              onClose={handleCloseDetail}
              onFocusOnMap={handleFocusOnMap}
            />
          </GeoSaludMap>
        </div>
      )}
    </div>
  );
}

export default function OrganizationGeoSalud({ id, navOrganizationId }: Props) {
  if (!id) {
    return null;
  }

  return (
    <OrganizationLayout id={id} navOrganizationId={navOrganizationId}>
      {() => (
        <OrganizationGeoSaludContent
          key={id}
          id={id}
          navOrganizationId={navOrganizationId}
        />
      )}
    </OrganizationLayout>
  );
}
