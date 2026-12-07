import {
  ArrowUpRight,
  Clock,
  Compass,
  LocateFixed,
  MapPin,
  MapPinOff,
  Phone,
  Stethoscope,
  X,
} from "lucide-react";
import { Link } from "raviger";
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

import { Avatar } from "@/components/Common/Avatar";
import { FacilityMapsLink } from "@/components/Facility/FacilityMapLink";
import { FacilityWorkingHoursDisplay } from "@/components/Facility/FacilityWorkingHoursDisplay";

import useBreakpoints from "@/hooks/useBreakpoints";

import { FeatureBadge } from "@/pages/Facility/Utils";

import { GeoSaludFacilityItem } from "./geoSaludUtils";
import { OrganizationResponsibleSummary } from "./OrganizationResponsibleSummary";

const MAX_VISIBLE_SPECIALTIES = 6;

interface GeoSaludFacilityDetailProps {
  item: GeoSaludFacilityItem | null;
  onClose: () => void;
  onFocusOnMap: (item: GeoSaludFacilityItem) => void;
}

interface DetailBodyProps {
  item: GeoSaludFacilityItem;
  onClose: () => void;
  onFocusOnMap: (item: GeoSaludFacilityItem) => void;
}

function GeoSaludFacilityDetailBody({
  item,
  onClose,
  onFocusOnMap,
}: DetailBodyProps) {
  const { t } = useTranslation();
  const { facility, coords, category, geoPath } = item;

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

export function GeoSaludFacilityDetail({
  item,
  onClose,
  onFocusOnMap,
}: GeoSaludFacilityDetailProps) {
  const { t } = useTranslation();
  const isDesktop = useBreakpoints({ default: false, lg: true });

  if (!item) {
    return null;
  }

  if (isDesktop) {
    return (
      <div
        role="region"
        aria-label={t("geosalud_facility_details")}
        className="pointer-events-auto absolute top-3 left-3 z-30 flex max-h-[calc(100%-24px)] w-[min(355px,calc(100%-72px))] flex-col overflow-hidden rounded-2xl border border-gray-200/90 bg-white/95 shadow-xl backdrop-blur-md xl:w-[min(375px,calc(100%-72px))]"
      >
        <GeoSaludFacilityDetailBody
          item={item}
          onClose={onClose}
          onFocusOnMap={onFocusOnMap}
        />
      </div>
    );
  }

  return (
    <Sheet open={!!item} onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        side="bottom"
        className="flex max-h-[85vh] flex-col gap-0 overflow-hidden rounded-t-2xl p-0 [&>button:first-of-type]:hidden"
      >
        <SheetHeader className="sr-only">
          <SheetTitle>{item.facility.name}</SheetTitle>
          <SheetDescription>{t("geosalud_facility_details")}</SheetDescription>
        </SheetHeader>
        <GeoSaludFacilityDetailBody
          item={item}
          onClose={onClose}
          onFocusOnMap={onFocusOnMap}
        />
      </SheetContent>
    </Sheet>
  );
}
