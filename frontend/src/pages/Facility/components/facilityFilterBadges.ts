import { TFunction } from "i18next";

import { FilterBadgeProps } from "@/hooks/useFilters";

import {
  FACILITY_CLASSIFICATIONS,
  FACILITY_FEATURE_TYPES,
  FACILITY_TYPES,
} from "@/types/facility/facility";

/**
 * Query params owned by the facility filter row, shared by every page that
 * renders `FacilityFiltersBar`. Clearing filters must not drop the page
 * context (e.g. `organization`), so it is deliberately absent here.
 */
export const FACILITY_FILTER_PARAMS = [
  "name",
  "facility_type",
  "classification",
  "features",
  "specialties",
  "asics",
  "open_now",
  "open_days",
];

/** The `badge`/`value` helpers `useFilters().FilterBadges` passes to `badges`. */
interface FacilityFilterBadgeUtils {
  badge(name: string, paramKey: FilterBadgeProps["paramKey"]): FilterBadgeProps;
  value(
    name: string,
    paramKey: FilterBadgeProps["paramKey"],
    value: string,
  ): FilterBadgeProps;
}

/** Query params as read from the URL; values are always strings. */
type FacilityFilterParams = Record<string, string | undefined>;

const splitFilter = (value: string | undefined) =>
  (value ?? "").split(",").filter(Boolean);

/**
 * Builds the filter badges for the facility list pages. Shared by
 * `FacilitiesPage` (public endpoint) and `OrganizationFacilities` (authenticated
 * endpoint) so both pages render and clear the same set of filters.
 */
export function facilityFilterBadges(
  utils: FacilityFilterBadgeUtils,
  qParams: FacilityFilterParams,
  t: TFunction,
): FilterBadgeProps[] {
  const { badge, value } = utils;

  const facilityTypeLabel =
    FACILITY_TYPES.find((type) => String(type.id) === qParams.facility_type)
      ?.text ?? "";

  const classificationLabel = splitFilter(qParams.classification)
    .map(
      (id) =>
        FACILITY_CLASSIFICATIONS.find(
          (classification) => String(classification.id) === id,
        )?.text,
    )
    .filter(Boolean)
    .join(", ");

  const featuresLabel = splitFilter(qParams.features)
    .map((id) => {
      const feature = FACILITY_FEATURE_TYPES.find(
        (feature) => String(feature.id) === id,
      );
      return feature
        ? t(feature.translationKey, { defaultValue: feature.name })
        : undefined;
    })
    .filter(Boolean)
    .join(", ");

  const openDaysLabel = splitFilter(qParams.open_days)
    .map((day) => t(`DAYS_OF_WEEK_SHORT__${day}`))
    .join(", ");

  return [
    badge("name", "name"),
    value("facility_type", "facility_type", facilityTypeLabel),
    value("facility_classification", "classification", classificationLabel),
    value("facility_characteristics", "features", featuresLabel),
    value(
      "specialties",
      "specialties",
      qParams.specialties
        ? t("specialties_selected", {
            count: splitFilter(qParams.specialties).length,
          })
        : "",
    ),
    value(
      "asics",
      "asics",
      qParams.asics
        ? t("asic_selected", { count: splitFilter(qParams.asics).length })
        : "",
    ),
    value("open_now", "open_now", qParams.open_now === "true" ? t("yes") : ""),
    value("open_days", "open_days", openDaysLabel),
  ];
}
