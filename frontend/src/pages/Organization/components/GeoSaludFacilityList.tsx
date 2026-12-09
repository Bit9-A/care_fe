import { MapPin, MapPinOff, Stethoscope } from "lucide-react";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";

import { cn } from "@/lib/utils";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

import { TrafficLightStatus } from "@/types/indicators/thresholds";

import {
  GeoSaludColorMode,
  GeoSaludFacilityItem,
  getMarkerVisualMeta,
  LocationFilterStatus,
} from "./geoSaludUtils";

interface GeoSaludFacilityListProps {
  items: GeoSaludFacilityItem[];
  selectedFacilityId: string | null;
  onSelectFacility: (item: GeoSaludFacilityItem) => void;
  isLoading: boolean;
  locationFilter: LocationFilterStatus;
  onResetLocationFilter: () => void;
  colorMode?: GeoSaludColorMode;
  facilityStatusMap?: Map<string, TrafficLightStatus>;
  className?: string;
}

export function GeoSaludFacilityList({
  items,
  selectedFacilityId,
  onSelectFacility,
  isLoading,
  locationFilter,
  onResetLocationFilter,
  colorMode = "category",
  facilityStatusMap,
  className,
}: GeoSaludFacilityListProps) {
  const { t } = useTranslation();
  const itemRefs = useRef<Map<string, HTMLButtonElement>>(new Map());

  useEffect(() => {
    if (!selectedFacilityId) return;
    const node = itemRefs.current.get(selectedFacilityId);
    if (node) {
      node.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [selectedFacilityId]);

  return (
    <aside
      className={cn(
        "flex h-full w-full flex-col bg-gray-50/50 lg:w-[370px] lg:shrink-0 lg:border-r lg:border-gray-200 xl:w-[400px]",
        className,
      )}
    >
      <div className="flex items-center justify-between border-b border-gray-200/80 bg-white px-4 py-3">
        <span className="text-xs font-semibold tracking-wide text-gray-500 uppercase">
          {isLoading
            ? t("loading")
            : t("geosalud_showing_count", { count: items.length })}
        </span>
      </div>

      <div className="flex-1 overflow-y-auto p-3">
        {isLoading ? (
          <div className="space-y-2.5">
            {Array.from({ length: 6 }).map((_, index) => (
              <div
                key={index}
                className="rounded-xl border border-gray-200 bg-white p-3.5"
              >
                <div className="flex items-start gap-2.5">
                  <Skeleton className="mt-1 size-2.5 shrink-0 rounded-full" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-4 w-3/4" />
                    <Skeleton className="h-3 w-1/2" />
                    <div className="flex gap-2 pt-1">
                      <Skeleton className="h-5 w-16 rounded-full" />
                      <Skeleton className="h-5 w-20 rounded-full" />
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="flex h-full min-h-[260px] flex-col items-center justify-center rounded-xl border border-dashed border-gray-200 bg-white/80 px-6 py-10 text-center">
            <div className="bg-primary-50 text-primary-600 mb-3 flex size-11 items-center justify-center rounded-full">
              <MapPinOff className="size-5" />
            </div>
            <p className="font-display text-sm font-semibold text-gray-900">
              {t("no_facilities_found")}
            </p>
            <p className="mt-1 max-w-[260px] text-xs text-gray-500">
              {t("geosalud_empty_results_description")}
            </p>
            {locationFilter !== "all" && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-4"
                onClick={onResetLocationFilter}
              >
                {t("geosalud_show_all_facilities")}
              </Button>
            )}
          </div>
        ) : (
          <div className="space-y-2">
            {items.map((item) => {
              const { facility, coords, geoPath } = item;
              const isSelected = selectedFacilityId === facility.id;
              const stripeVisual = getMarkerVisualMeta(
                item,
                colorMode,
                facilityStatusMap?.get(facility.id),
              );
              const specialtiesCount = facility.specialties?.length ?? 0;
              const addressSummary = [facility.address?.trim(), geoPath]
                .filter(Boolean)
                .join(" · ");

              return (
                <button
                  key={facility.id}
                  ref={(el) => {
                    if (el) {
                      itemRefs.current.set(facility.id, el);
                    } else {
                      itemRefs.current.delete(facility.id);
                    }
                  }}
                  type="button"
                  onClick={() => onSelectFacility(item)}
                  aria-pressed={isSelected}
                  className={cn(
                    "group focus-visible:ring-primary-500 relative flex w-full overflow-hidden rounded-xl border bg-white text-left transition-all duration-150 focus-visible:ring-2 focus-visible:outline-hidden",
                    isSelected
                      ? "border-primary-500 bg-primary-50/45 ring-primary-500/20 shadow-sm ring-2"
                      : "hover:border-primary-300 border-gray-200/90 hover:bg-white hover:shadow-xs",
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "w-1 shrink-0 transition-opacity",
                      stripeVisual.bgClass,
                      isSelected
                        ? "opacity-100"
                        : "opacity-75 group-hover:opacity-100",
                    )}
                  />

                  <div className="min-w-0 flex-1 space-y-2 p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <h3 className="font-display group-hover:text-primary-700 line-clamp-1 text-sm font-semibold text-gray-900">
                          {facility.name}
                        </h3>
                        <p className="mt-0.5 line-clamp-1 text-xs font-medium text-gray-600">
                          {facility.facility_type}
                        </p>
                      </div>

                      <span
                        className={cn(
                          "inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium",
                          coords
                            ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/80 ring-inset"
                            : "bg-amber-50 text-amber-700 ring-1 ring-amber-200/80 ring-inset",
                        )}
                      >
                        <span
                          aria-hidden="true"
                          className={cn(
                            "size-1.5 rounded-full",
                            coords ? "bg-emerald-500" : "bg-amber-500",
                          )}
                        />
                        {coords
                          ? t("geosalud_located_status")
                          : t("geosalud_unlocated_status")}
                      </span>
                    </div>

                    {addressSummary && (
                      <div className="flex items-start gap-1.5 text-xs text-gray-500">
                        <MapPin className="mt-0.5 size-3.5 shrink-0 text-gray-400" />
                        <span className="line-clamp-1">{addressSummary}</span>
                      </div>
                    )}

                    {(facility.classification || specialtiesCount > 0) && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        {facility.classification && (
                          <Badge
                            variant="secondary"
                            className="rounded-md bg-gray-100 px-1.5 py-0 text-[11px] font-medium text-gray-700"
                          >
                            {facility.classification}
                          </Badge>
                        )}
                        {specialtiesCount > 0 && (
                          <span className="bg-primary-50/70 text-primary-700 inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium">
                            <Stethoscope className="size-3" />
                            {t("geosalud_specialties_count", {
                              count: specialtiesCount,
                            })}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </aside>
  );
}
