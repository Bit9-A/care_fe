import {
  Building2,
  Check,
  ChevronDown,
  ChevronUp,
  Compass,
  FlaskConical,
  HeartPulse,
  Hospital,
  Layers,
  Loader2,
  MapPin,
  MapPinOff,
  Maximize2,
  Minus,
  Plus,
  Stethoscope,
} from "lucide-react";
import { Overlay, Map as PigeonMap } from "pigeon-maps";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { cn } from "@/lib/utils";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import useBreakpoints from "@/hooks/useBreakpoints";

import {
  TRAFFIC_LIGHT_META,
  TRAFFIC_LIGHT_ORDER,
  TrafficLightStatus,
} from "@/types/indicators/thresholds";

import {
  clusterFacilities,
  FACILITY_CATEGORY_META,
  FACILITY_CATEGORY_ORDER,
  FacilityCategoryId,
  GeoSaludColorMode,
  GeoSaludFacilityItem,
  getMarkerVisualMeta,
  LocatedGeoSaludFacility,
  MAP_STYLE_OPTIONS,
  MAP_TILE_PROVIDERS,
  MapStyleId,
  MapViewport,
  MAX_MAP_ZOOM,
  MIN_MAP_ZOOM,
} from "./geoSaludUtils";

interface CategoryPinIconProps {
  categoryId: FacilityCategoryId;
  className?: string;
}

function CategoryPinIcon({ categoryId, className }: CategoryPinIconProps) {
  switch (categoryId) {
    case "hospital":
      return <Hospital className={className} />;
    case "ambulatory":
      return <Stethoscope className={className} />;
    case "integral_care":
      return <HeartPulse className={className} />;
    case "clinic":
      return <Building2 className={className} />;
    case "diagnostics_pharmacy":
      return <FlaskConical className={className} />;
    default:
      return <MapPin className={className} />;
  }
}

interface GeoSaludMapProps {
  locatedItems: LocatedGeoSaludFacility[];
  totalCount: number;
  selectedFacilityId: string | null;
  hasDetailCardOpen: boolean;
  viewport: MapViewport;
  onViewportChange: (viewport: MapViewport) => void;
  onSelectFacility: (item: GeoSaludFacilityItem) => void;
  onClearSelection: () => void;
  onFitResults: () => void;
  onCenterVenezuela: () => void;
  onContainerResize: (width: number, height: number) => void;
  isLoading: boolean;
  isFetching: boolean;
  colorMode?: GeoSaludColorMode;
  facilityStatusMap?: Map<string, TrafficLightStatus>;
  children?: React.ReactNode;
  className?: string;
}

export function GeoSaludMap({
  locatedItems,
  totalCount,
  selectedFacilityId,
  hasDetailCardOpen,
  viewport,
  onViewportChange,
  onSelectFacility,
  onClearSelection,
  onFitResults,
  onCenterVenezuela,
  onContainerResize,
  isLoading,
  isFetching,
  colorMode = "category",
  facilityStatusMap,
  children,
  className,
}: GeoSaludMapProps) {
  const { t } = useTranslation();
  const isDesktop = useBreakpoints({ default: false, lg: true });
  const containerRef = useRef<HTMLDivElement>(null);
  const isAnimatingRef = useRef(false);
  const [mapStyle, setMapStyle] = useState<MapStyleId>("osm");
  const [activePinId, setActivePinId] = useState<string | null>(null);
  const [legendOverride, setLegendOverride] = useState<boolean | null>(null);

  const legendExpanded = legendOverride ?? isDesktop;

  useEffect(() => {
    const node = containerRef.current;
    if (!node) return;

    const updateSize = () => {
      const rect = node.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        onContainerResize(Math.round(rect.width), Math.round(rect.height));
      }
    };

    updateSize();

    if (typeof ResizeObserver === "undefined") {
      return;
    }

    const observer = new ResizeObserver(updateSize);
    observer.observe(node);
    return () => observer.disconnect();
  }, [onContainerResize]);

  const markers = useMemo(
    () => clusterFacilities(locatedItems, viewport.zoom),
    [locatedItems, viewport.zoom],
  );

  const legendEntries = useMemo(() => {
    if (colorMode === "metrics") {
      const counts = new Map<TrafficLightStatus, number>();
      for (const item of locatedItems) {
        const status = facilityStatusMap?.get(item.facility.id) ?? "gray";
        counts.set(status, (counts.get(status) ?? 0) + 1);
      }

      return TRAFFIC_LIGHT_ORDER.map((status) => ({
        id: status,
        bgClass: TRAFFIC_LIGHT_META[status].bgClass,
        labelKey: TRAFFIC_LIGHT_META[status].labelKey,
        count: counts.get(status) ?? 0,
      }));
    }

    const counts = new Map<FacilityCategoryId, number>();
    for (const item of locatedItems) {
      counts.set(item.category.id, (counts.get(item.category.id) ?? 0) + 1);
    }

    return FACILITY_CATEGORY_ORDER.filter((categoryId) =>
      counts.has(categoryId),
    ).map((categoryId) => ({
      id: categoryId,
      bgClass: FACILITY_CATEGORY_META[categoryId].bgClass,
      labelKey: FACILITY_CATEGORY_META[categoryId].labelKey,
      count: counts.get(categoryId) ?? 0,
    }));
  }, [colorMode, facilityStatusMap, locatedItems]);

  const currentStyleMeta =
    MAP_STYLE_OPTIONS.find((option) => option.id === mapStyle) ??
    MAP_STYLE_OPTIONS[0];

  const handleZoomIn = () => {
    onViewportChange({
      center: viewport.center,
      zoom: Math.min(MAX_MAP_ZOOM, Math.round(viewport.zoom) + 1),
    });
  };

  const handleZoomOut = () => {
    onViewportChange({
      center: viewport.center,
      zoom: Math.max(MIN_MAP_ZOOM, Math.round(viewport.zoom) - 1),
    });
  };

  return (
    <div
      ref={containerRef}
      className={cn(
        "relative flex-1 overflow-hidden bg-slate-100 select-none",
        className,
      )}
    >
      {/* Isolated stacking context so marker z-indices never paint above HUD controls */}
      <div className="relative z-0 isolate size-full">
        <PigeonMap
          center={viewport.center}
          zoom={viewport.zoom}
          minZoom={MIN_MAP_ZOOM}
          maxZoom={MAX_MAP_ZOOM}
          provider={MAP_TILE_PROVIDERS[mapStyle]}
          dprs={[1, 2]}
          attribution={false}
          animate
          onClick={onClearSelection}
          onAnimationStart={() => {
            isAnimatingRef.current = true;
          }}
          onAnimationStop={() => {
            isAnimatingRef.current = false;
          }}
          onBoundsChanged={({ center, zoom, initial }) => {
            if (initial || isAnimatingRef.current) return;
            const sameCenter =
              Math.abs(center[0] - viewport.center[0]) < 1e-6 &&
              Math.abs(center[1] - viewport.center[1]) < 1e-6;
            const sameZoom = Math.abs(zoom - viewport.zoom) < 1e-4;
            if (!sameCenter || !sameZoom) {
              onViewportChange({ center, zoom });
            }
          }}
        >
          {markers.map((marker) => {
            if (marker.type === "cluster") {
              const count = marker.items.length;
              const size = count >= 50 ? 52 : count >= 10 ? 46 : 42;
              const half = size / 2;

              return (
                <Overlay
                  key={marker.id}
                  anchor={marker.center}
                  offset={[half, half]}
                  className="pigeon-drag-block z-10"
                >
                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      onViewportChange({
                        center: marker.center,
                        zoom: Math.min(Math.round(viewport.zoom) + 2, 16),
                      });
                    }}
                    aria-label={t("geosalud_cluster_label", { count })}
                    style={{ width: size, height: size }}
                    className="group bg-primary-600 font-display ring-primary-500/25 hover:bg-primary-700 focus-visible:ring-primary-500 flex items-center justify-center rounded-full border-2 border-white text-sm font-bold text-white tabular-nums shadow-lg ring-4 transition-transform duration-150 hover:scale-110 focus-visible:outline-hidden"
                  >
                    {count}
                  </button>
                </Overlay>
              );
            }

            const { item, pixelOffset } = marker;
            const [dx, dy] = pixelOffset;
            const isSelected = selectedFacilityId === item.facility.id;
            const isHighlighted = activePinId === item.facility.id;
            const markerVisual = getMarkerVisualMeta(
              item,
              colorMode,
              facilityStatusMap?.get(item.facility.id),
            );

            return (
              <Overlay
                key={marker.id}
                anchor={[item.coords.lat, item.coords.lng]}
                offset={[20 - dx, 44 - dy]}
                className={cn(
                  "pigeon-drag-block",
                  isSelected ? "z-30" : isHighlighted ? "z-20" : "z-10",
                )}
              >
                <div className="relative flex flex-col items-center">
                  {(isSelected || isHighlighted) && (
                    <div className="pointer-events-none absolute -top-9 left-1/2 -translate-x-1/2 rounded-lg border border-gray-200/90 bg-white/95 px-2.5 py-1 text-xs font-semibold whitespace-nowrap text-gray-900 shadow-md backdrop-blur-md">
                      {item.facility.name}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      onSelectFacility(item);
                    }}
                    onMouseEnter={() => setActivePinId(item.facility.id)}
                    onMouseLeave={() =>
                      setActivePinId((prev) =>
                        prev === item.facility.id ? null : prev,
                      )
                    }
                    onFocus={() => setActivePinId(item.facility.id)}
                    onBlur={() =>
                      setActivePinId((prev) =>
                        prev === item.facility.id ? null : prev,
                      )
                    }
                    aria-label={item.facility.name}
                    aria-pressed={isSelected}
                    className={cn(
                      "group relative flex h-11 w-10 flex-col items-center justify-start transition-transform duration-150 focus-visible:outline-hidden",
                      isSelected ? "scale-115" : "hover:scale-110",
                    )}
                  >
                    {isSelected && (
                      <span
                        aria-hidden="true"
                        className={cn(
                          "absolute top-0.5 size-9 animate-ping rounded-full opacity-45",
                          markerVisual.bgClass,
                        )}
                      />
                    )}

                    <span
                      className={cn(
                        "group-focus-visible:ring-primary-500/60 relative flex size-9 items-center justify-center rounded-full border-2 border-white text-white shadow-md transition-shadow group-focus-visible:ring-4",
                        markerVisual.bgClass,
                        isSelected && cn("ring-4", markerVisual.pinRingClass),
                      )}
                    >
                      <CategoryPinIcon
                        categoryId={item.category.id}
                        className="size-4"
                      />
                    </span>

                    <span
                      aria-hidden="true"
                      className={cn(
                        "-mt-1.5 size-2.5 rotate-45 border-r-2 border-b-2 border-white shadow-xs",
                        markerVisual.bgClass,
                      )}
                    />
                  </button>
                </div>
              </Overlay>
            );
          })}
        </PigeonMap>
      </div>

      {/* Subtle Loading Pill while refetching */}
      {isFetching && (
        <div className="pointer-events-none absolute top-3 left-1/2 z-20 -translate-x-1/2">
          <div className="inline-flex items-center gap-2 rounded-full border border-gray-200/90 bg-white/90 px-3.5 py-1.5 text-xs font-medium text-gray-700 shadow-sm backdrop-blur-md">
            <Loader2 className="text-primary-600 size-3.5 animate-spin" />
            {t("geosalud_updating_map")}
          </div>
        </div>
      )}

      {/* Floating Glassmorphic Controls (Top-Right) */}
      <div className="pointer-events-auto absolute top-3 right-3 z-20 flex flex-col gap-2">
        <div className="flex flex-col overflow-hidden rounded-xl border border-gray-200/90 bg-white/90 shadow-md backdrop-blur-md">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={handleZoomIn}
            disabled={viewport.zoom >= MAX_MAP_ZOOM}
            aria-label={t("zoom_in")}
            title={t("zoom_in")}
            className="hover:bg-primary-50 hover:text-primary-700 size-9 rounded-none border-b border-gray-200/70 text-gray-700"
          >
            <Plus className="size-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={handleZoomOut}
            disabled={viewport.zoom <= MIN_MAP_ZOOM}
            aria-label={t("zoom_out")}
            title={t("zoom_out")}
            className="hover:bg-primary-50 hover:text-primary-700 size-9 rounded-none border-b border-gray-200/70 text-gray-700"
          >
            <Minus className="size-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onFitResults}
            disabled={locatedItems.length === 0}
            aria-label={t("geosalud_fit_results")}
            title={t("geosalud_fit_results")}
            className="hover:bg-primary-50 hover:text-primary-700 size-9 rounded-none border-b border-gray-200/70 text-gray-700"
          >
            <Maximize2 className="size-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onCenterVenezuela}
            aria-label={t("geosalud_center_venezuela")}
            title={t("geosalud_center_venezuela")}
            className="hover:bg-primary-50 hover:text-primary-700 size-9 rounded-none text-gray-700"
          >
            <Compass className="size-4" />
          </Button>
        </div>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={t("geosalud_map_style")}
              title={t("geosalud_map_style")}
              className="hover:bg-primary-50 hover:text-primary-700 size-9 rounded-xl border border-gray-200/90 bg-white/90 text-gray-700 shadow-md backdrop-blur-md"
            >
              <Layers className="size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-44">
            <DropdownMenuLabel className="text-xs text-gray-500">
              {t("geosalud_map_style")}
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            {MAP_STYLE_OPTIONS.map((option) => (
              <DropdownMenuItem
                key={option.id}
                onClick={() => setMapStyle(option.id)}
                className="flex items-center justify-between text-xs"
              >
                <span>{t(option.labelKey)}</span>
                {mapStyle === option.id && (
                  <Check className="text-primary-600 size-3.5" />
                )}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Empty Map Banner */}
      {!isLoading && locatedItems.length === 0 && (
        <div className="pointer-events-none absolute inset-x-4 top-1/2 z-10 flex -translate-y-1/2 justify-center">
          <div className="pointer-events-auto max-w-sm rounded-2xl border border-gray-200/90 bg-white/92 p-5 text-center shadow-lg backdrop-blur-md">
            <div className="mx-auto mb-2.5 flex size-10 items-center justify-center rounded-full bg-amber-50 text-amber-600">
              <MapPinOff className="size-5" />
            </div>
            <h3 className="font-display text-sm font-semibold text-gray-900">
              {totalCount === 0
                ? t("no_facilities_found")
                : t("geosalud_empty_map_title")}
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-gray-600">
              {totalCount === 0
                ? t("geosalud_empty_results_description")
                : t("geosalud_empty_map_description")}
            </p>
          </div>
        </div>
      )}

      {/* Floating Legend — docks above attribution on desktop when detail card is open */}
      {legendEntries.length > 0 && (
        <div
          className={cn(
            "pointer-events-auto absolute z-20 max-w-[240px] rounded-xl border border-gray-200/90 bg-white/90 shadow-md backdrop-blur-md transition-all",
            hasDetailCardOpen
              ? "bottom-3 left-3 lg:right-3 lg:bottom-11 lg:left-auto"
              : "bottom-3 left-3",
          )}
        >
          <button
            type="button"
            onClick={() => setLegendOverride(!legendExpanded)}
            aria-expanded={legendExpanded}
            className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-xs font-semibold text-gray-800"
          >
            <span>
              {colorMode === "metrics"
                ? t("geosalud_legend_metrics")
                : t("geosalud_legend")}
            </span>
            {legendExpanded ? (
              <ChevronDown className="size-3.5 text-gray-500" />
            ) : (
              <ChevronUp className="size-3.5 text-gray-500" />
            )}
          </button>

          {legendExpanded && (
            <div className="space-y-1.5 border-t border-gray-200/70 px-3 py-2">
              {legendEntries.map((entry) => (
                <div
                  key={entry.id}
                  className="flex items-center justify-between gap-3 text-[11px]"
                >
                  <span className="flex min-w-0 items-center gap-2 text-gray-700">
                    <span
                      aria-hidden="true"
                      className={cn(
                        "size-2.5 shrink-0 rounded-full",
                        entry.bgClass,
                      )}
                    />
                    <span className="truncate">{t(entry.labelKey)}</span>
                  </span>
                  <span className="shrink-0 font-semibold text-gray-500 tabular-nums">
                    {entry.count}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Attribution Pill (Bottom-Right) */}
      <div className="pointer-events-none absolute right-3 bottom-3 z-10">
        <div className="rounded-lg border border-gray-200/70 bg-white/85 px-2.5 py-1 text-[10px] font-medium text-gray-600 shadow-xs backdrop-blur-sm">
          {t(currentStyleMeta.attributionKey)}
        </div>
      </div>

      {/* Slot for Desktop Floating Detail Card */}
      {children}
    </div>
  );
}
