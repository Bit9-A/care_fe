import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import CareIcon from "@/CAREUI/icons/CareIcon";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { MultiSelect } from "@/components/ui/multi-select";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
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
  SheetTrigger,
} from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";

import useBreakpoints from "@/hooks/useBreakpoints";
import { FilterState } from "@/hooks/useFilters";

import query from "@/Utils/request/query";
import {
  CLASSIFIED_FACILITY_TYPE_IDS,
  FACILITY_CLASSIFICATIONS,
  FACILITY_FEATURE_TYPES,
  FACILITY_TYPES,
} from "@/types/facility/facility";
import facilityApi from "@/types/facility/facilityApi";
import publicFacilityApi from "@/types/facility/publicFacilityApi";
import organizationApi from "@/types/organization/organizationApi";
import specialtyApi from "@/types/specialty/specialtyApi";

/**
 * Multi-value filters travel as a single comma-separated value (`1,3`). The
 * request layer turns arrays into repeated keys (`?features=1&features=3`),
 * which the API does not parse.
 */
const parseList = (value: string | undefined) =>
  (value ?? "").split(",").filter(Boolean);

const joinList = (values: number[] | string[]) =>
  values.length ? values.join(",") : undefined;

/**
 * `FacilityFeature` in care/care/facility/models/facility.py only defines ids
 * 1-6. `FACILITY_FEATURE_TYPES` carries 16 entries because the catalog is also
 * used elsewhere, so offering them all would send values the API can never
 * match. Keep the option list pinned to the backend enum; do not "fix" this by
 * mirroring the frontend catalog.
 */
const API_SUPPORTED_FEATURE_IDS = new Set([1, 2, 3, 4, 5, 6]);

const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6];

/**
 * Radix `Select` rejects an empty `SelectItem` value, so "no type selected"
 * needs a sentinel option. Picking it emits `facility_type: undefined`.
 */
const ANY_FACILITY_TYPE = "__all__";

/**
 * Narrows a static catalog to the ids the `filter_options` endpoint reports as
 * present in the current scope.
 *
 * - `available` is `undefined` while the request is loading or after it failed:
 *   the full catalog is returned so the panel never blocks on the network.
 * - An empty array is a real answer ("nothing in this scope has that dimension
 *   yet") and produces an empty list, which is why it is not treated as
 *   "unknown".
 * - Ids that are currently selected are always kept, so a bookmarked URL or a
 *   value that disappeared from the data still renders a label instead of a
 *   blank control.
 */
const narrowToAvailable = <T extends { id: number }>(
  catalog: T[],
  available: number[] | undefined,
  selectedIds: number[] = [],
): T[] => {
  if (!available) return catalog;
  const availableIds = new Set(available);
  const selected = new Set(selectedIds);
  return catalog.filter(
    (entry) => availableIds.has(entry.id) || selected.has(entry.id),
  );
};

/** `parseList` returns strings; numeric catalogs need numbers. */
const toNumbers = (values: string[]) =>
  values.map(Number).filter((value) => !Number.isNaN(value));

interface FacilityFiltersBarProps {
  /** Joined classification ids, e.g. `1,3` (Tipo I-IV). */
  classification?: string;
  /** Joined feature ids, e.g. `1,5` (AND semantics). */
  features?: string;
  /** Joined specialty external ids (UUIDs, OR semantics). */
  specialties?: string;
  /** Joined ASIC organization external ids (UUIDs, OR semantics). */
  asics?: string;
  /** `true` only while the "open now" filter is active. */
  openNow?: string;
  /** Joined ISO weekdays, e.g. `0,5`. */
  openDays?: string;
  /** Selected facility type id, as stored in the URL. */
  facilityType?: string;
  /**
   * Renders the facility type selector inside the panel. Off by default: on
   * `FacilitiesPage` the type is owned by `OrganizationFilter`, whose local
   * state would desync if this bar cleared the param.
   */
  showFacilityType?: boolean;
  /**
   * Renders the ASIC selector inside the panel. Off by default: the public
   * `/nearby_facilities` page must not expose it, and its parent scope is only
   * meaningful on the organization pages.
   */
  showAsic?: boolean;
  /**
   * Organization whose `govt` children populate the ASIC options, derived by
   * the page via `deriveAsicScope`. Without it there is no ASIC layer for the
   * route, so the group renders nothing at all.
   */
  asicParentId?: string;
  /**
   * Which `filter_options` endpoint describes the available values. The public
   * page must use the public route; authenticated pages use the facility route.
   */
  optionsSource?: "public" | "organization";
  /** Scope of the option lists. Omitted means "everything this user can see". */
  organizationId?: string;
  onChange: (filter: FilterState) => void;
}

export function FacilityFiltersBar({
  classification,
  features,
  specialties,
  asics,
  openNow,
  openDays,
  facilityType,
  showFacilityType = false,
  showAsic = false,
  asicParentId,
  optionsSource = "public",
  organizationId,
  onChange,
}: FacilityFiltersBarProps) {
  const { t } = useTranslation();
  const isMobile = useBreakpoints({ default: true, md: false });
  const [open, setOpen] = useState(false);

  const classificationIds = useMemo(
    () => parseList(classification),
    [classification],
  );
  const featureIds = useMemo(() => parseList(features), [features]);
  const specialtyIds = useMemo(() => parseList(specialties), [specialties]);
  const asicIds = useMemo(() => parseList(asics), [asics]);
  const openDayValues = useMemo(
    () =>
      parseList(openDays)
        .map(Number)
        .filter((day) => !Number.isNaN(day)),
    [openDays],
  );

  const facilityTypeId = facilityType ? Number(facilityType) : undefined;
  const classificationApplicable =
    facilityTypeId !== undefined &&
    CLASSIFIED_FACILITY_TYPE_IDS.has(facilityTypeId);

  // Kept in a ref so the cleanup effect below does not depend on the callback
  // identity: `updateQuery` is recreated on every render of the page.
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  });

  useEffect(() => {
    if (classificationApplicable || !parseList(classification).length) return;
    // A type without classification makes the filter meaningless, so drop a
    // selection left over from a previously selected type.
    onChangeRef.current({ classification: undefined });
  }, [classification, classificationApplicable]);

  /**
   * Which values actually exist in the current scope. Only `organization` and
   * `asics` are sent: these lists describe the scope, so passing the other
   * active filters would make options disappear as the user narrows the
   * search. `organization` here is the value the page derives for its list
   * query, and `asics` keeps the counts aligned with what is visible once a
   * selection narrows the scope.
   */
  const { data: filterOptions } = useQuery({
    queryKey: ["facility-filter-options", optionsSource, organizationId, asics],
    queryFn: query(
      optionsSource === "organization"
        ? facilityApi.filterOptions
        : publicFacilityApi.filterOptions,
      {
        queryParams: { organization: organizationId, asics },
        // Optional enrichment: it falls back to the full catalog, so a failure
        // here must not surface an error toast.
        silent: true,
      },
    ),
  });

  const facilityTypeOptions = useMemo(
    () =>
      narrowToAvailable(
        FACILITY_TYPES,
        filterOptions?.facility_types,
        facilityTypeId === undefined ? [] : [facilityTypeId],
      ),
    [filterOptions, facilityTypeId],
  );

  const classificationOptions = useMemo(
    () =>
      narrowToAvailable(
        FACILITY_CLASSIFICATIONS,
        filterOptions?.classifications,
        toNumbers(classificationIds),
      ),
    [filterOptions, classificationIds],
  );

  const featureOptions = useMemo(
    () =>
      narrowToAvailable(
        FACILITY_FEATURE_TYPES.filter((feature) =>
          API_SUPPORTED_FEATURE_IDS.has(feature.id),
        ),
        filterOptions?.features,
        toNumbers(featureIds),
      ).map((feature) => ({
        value: feature.id.toString(),
        label: t(feature.translationKey, { defaultValue: feature.name }),
        icon: feature.icon,
      })),
    [filterOptions, featureIds, t],
  );

  /**
   * Names come from the specialty catalog so a selected value always has a
   * readable label; availability comes from `filter_options` so the list only
   * offers specialties that some facility in scope actually has. While that
   * request is in flight (or after it fails) the full catalog is used, matching
   * the other groups.
   */
  const { data: specialtyCatalog } = useQuery({
    queryKey: ["specialties", "active", "all"],
    queryFn: query.paginated(specialtyApi.list, {
      pageSize: 200,
      queryParams: { is_active: true },
    }),
  });

  const specialtyLabelById = useMemo(() => {
    const labels = new Map(
      (specialtyCatalog?.results ?? []).map((specialty) => [
        specialty.id,
        specialty.name,
      ]),
    );
    // A facility can reference a specialty the active-only catalog filters out;
    // the options payload still carries its name.
    for (const specialty of filterOptions?.specialties ?? []) {
      if (!labels.has(specialty.id)) labels.set(specialty.id, specialty.name);
    }
    return labels;
  }, [specialtyCatalog, filterOptions]);

  const specialtyOptions = useMemo(() => {
    const availableIds = filterOptions
      ? new Set(filterOptions.specialties.map((specialty) => specialty.id))
      : undefined;

    const fromCatalog = (specialtyCatalog?.results ?? [])
      .filter((specialty) => !availableIds || availableIds.has(specialty.id))
      .map((specialty) => ({ label: specialty.name, value: specialty.id }));

    // A selection can outlive the data (bookmarked URL, facility edited): keep
    // it visible instead of blanking the control.
    const known = new Set(fromCatalog.map((option) => option.value));
    const missingSelection = specialtyIds
      .filter((id) => !known.has(id))
      .map((id) => ({ label: specialtyLabelById.get(id) ?? id, value: id }));

    return [...fromCatalog, ...missingSelection];
  }, [filterOptions, specialtyCatalog, specialtyIds, specialtyLabelById]);

  /**
   * Only "nothing to offer and nothing selected" deserves the empty message;
   * an unavailable payload already falls back to the full catalog above.
   */
  const specialtiesUnavailable =
    specialtyOptions.length === 0 && specialtyIds.length === 0;

  /**
   * ASIC options are the `govt` children of the derived parent. `org_type`
   * must be sent explicitly: the public organization endpoint does not filter
   * by type and would otherwise mix in `role`/`product_supplier` children. An
   * empty `parent` is rewritten server-side into `parent__isnull` (a query for
   * root organizations), so the request is disabled until the page provides a
   * real parent id.
   */
  const { data: asicOrganizations } = useQuery({
    queryKey: ["asic-organizations", asicParentId],
    queryFn: query(organizationApi.getPublicOrganizations, {
      queryParams: { parent: asicParentId, org_type: "govt", limit: 200 },
    }),
    enabled: showAsic && !!asicParentId,
  });

  const asicOptions = useMemo(() => {
    // `org.id` is the external_id, the same value the `asics` param carries.
    // Names are only labels here; keys are always ids.
    const children = (asicOrganizations?.results ?? []).map((organization) => ({
      label: organization.name,
      value: organization.id,
    }));

    // A selection can outlive the data (bookmarked URL, org re-parented): keep
    // it visible instead of blanking the control.
    const known = new Set(children.map((option) => option.value));
    const missingSelection = asicIds
      .filter((id) => !known.has(id))
      .map((id) => ({ label: id, value: id }));

    return [...children, ...missingSelection];
  }, [asicOrganizations, asicIds]);

  /**
   * The one state `no_asic_available` describes under the group's render gate:
   * the parent loaded with no `govt` children, yet a stale selection keeps the
   * control visible (its chips fall back to raw ids). While the request is in
   * flight the payload is `undefined`, not "unavailable".
   */
  const asicsUnavailable =
    asicOrganizations !== undefined &&
    (asicOrganizations.results?.length ?? 0) === 0;

  const currentValues: Record<string, string | undefined> = {
    facility_type: facilityType || undefined,
    classification: classification || undefined,
    features: features || undefined,
    specialties: specialties || undefined,
    asics: asics || undefined,
    open_now: openNow || undefined,
    open_days: openDays || undefined,
  };

  const emit = (filter: FilterState) => {
    // `MultiSelect` re-emits its current selection when it closes. Writing the
    // same value again would only reset pagination, so skip unchanged groups.
    const changed = Object.entries(filter).some(
      ([key, value]) => (currentValues[key] ?? "") !== String(value ?? ""),
    );
    if (changed) onChange(filter);
  };

  const activeCount =
    (showFacilityType && facilityTypeId !== undefined ? 1 : 0) +
    (classificationIds.length ? 1 : 0) +
    (featureIds.length ? 1 : 0) +
    (specialtyIds.length ? 1 : 0) +
    (showAsic && asicIds.length ? 1 : 0) +
    (openNow === "true" ? 1 : 0) +
    (openDayValues.length ? 1 : 0);

  const toggleDay = (day: number) => {
    const next = openDayValues.includes(day)
      ? openDayValues.filter((value) => value !== day)
      : [...openDayValues, day].sort((a, b) => a - b);
    emit({ open_days: joinList(next) });
  };

  const clearFilters = () => {
    const cleared: FilterState = {
      classification: undefined,
      features: undefined,
      specialties: undefined,
      open_now: undefined,
      open_days: undefined,
    };
    // Only the mode that renders the type selector owns that param. Clearing it
    // elsewhere would desync `OrganizationFilter`'s local state.
    if (showFacilityType) cleared.facility_type = undefined;
    // Same ownership rule for the ASIC group: the public page never carries
    // the param through this panel, so it must never clear it either.
    if (showAsic) cleared.asics = undefined;
    emit(cleared);
  };

  const facilityTypeFilter = showFacilityType ? (
    <div className="space-y-2">
      <div className="text-sm font-medium text-gray-900">
        {t("facility_type")}
      </div>
      <Select
        value={facilityType ?? ANY_FACILITY_TYPE}
        onValueChange={(value) =>
          emit({
            facility_type:
              value === ANY_FACILITY_TYPE ? undefined : Number(value),
          })
        }
      >
        <SelectTrigger className="w-full" aria-label={t("facility_type")}>
          <SelectValue placeholder={t("select_facility_type")} />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ANY_FACILITY_TYPE}>{t("all_types")}</SelectItem>
          {facilityTypeOptions.map((type) => (
            <SelectItem key={type.id} value={type.id.toString()}>
              {type.text}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  ) : null;

  const panel = (
    <div className="flex flex-col gap-5">
      {facilityTypeFilter}

      <div className="space-y-2">
        <div className="text-sm font-medium text-gray-900">
          {t("facility_classification")}
        </div>
        <MultiSelect
          options={classificationOptions.map((classification) => ({
            value: classification.id.toString(),
            label: classification.text,
          }))}
          value={classificationIds}
          onValueChange={(values) => emit({ classification: joinList(values) })}
          placeholder={t("select_facility_classification")}
          selectionSummary={t("options_selected", {
            count: classificationIds.length,
          })}
          disabled={!classificationApplicable}
        />
        {!classificationApplicable && (
          <p className="text-xs text-gray-500">
            {t("facility_classification_unavailable")}
          </p>
        )}
      </div>

      <div className="space-y-2">
        <div className="text-sm font-medium text-gray-900">
          {t("facility_characteristics")}
        </div>
        <MultiSelect
          options={featureOptions}
          value={featureIds}
          onValueChange={(values) => emit({ features: joinList(values) })}
          placeholder={t("select_facility_feature")}
          selectionSummary={t("features_selected", {
            count: featureIds.length,
          })}
        />
      </div>

      <div className="space-y-2">
        <div className="text-sm font-medium text-gray-900">
          {t("specialties")}
        </div>
        <MultiSelect
          options={specialtyOptions}
          value={specialtyIds}
          onValueChange={(values) => emit({ specialties: joinList(values) })}
          placeholder={
            specialtiesUnavailable
              ? t("no_specialties_available")
              : t("select_specialties")
          }
          selectionSummary={t("specialties_selected", {
            count: specialtyIds.length,
          })}
          translationBasekey="specialties"
        />
      </div>

      {showAsic && asicParentId && asicOptions.length > 0 && (
        <div className="space-y-2">
          <div className="text-sm font-medium text-gray-900">{t("asic")}</div>
          <MultiSelect
            options={asicOptions}
            value={asicIds}
            onValueChange={(values) => emit({ asics: joinList(values) })}
            placeholder={
              asicsUnavailable ? t("no_asic_available") : t("select_asic")
            }
            selectionSummary={t("asic_selected", {
              count: asicIds.length,
            })}
            translationBasekey="asic"
          />
        </div>
      )}

      <div className="space-y-2">
        <div className="text-sm font-medium text-gray-900">
          {t("working_hours")}
        </div>
        <div className="flex items-center justify-between gap-3 rounded-md border border-gray-200 p-3">
          <Label htmlFor="facility-open-now" className="text-sm font-normal">
            {t("open_now")}
          </Label>
          <Switch
            id="facility-open-now"
            checked={openNow === "true"}
            onCheckedChange={(checked) =>
              emit({ open_now: checked ? "true" : undefined })
            }
          />
        </div>
        <div className="space-y-2">
          <div className="text-sm text-gray-700">{t("open_days")}</div>
          <div className="grid grid-cols-7 gap-1">
            {WEEKDAYS.map((day) => {
              const isSelected = openDayValues.includes(day);
              return (
                <Button
                  key={day}
                  type="button"
                  size="xs"
                  variant={isSelected ? "primary" : "outline"}
                  aria-pressed={isSelected}
                  aria-label={t(`DAYS_OF_WEEK__${day}`)}
                  className="px-1"
                  onClick={() => toggleDay(day)}
                >
                  {t(`DAYS_OF_WEEK_SHORT__${day}`)}
                </Button>
              );
            })}
          </div>
        </div>
        <p className="text-xs text-gray-500">
          {t("open_now_excludes_missing_hours")}
        </p>
      </div>

      <div className="flex justify-end border-t border-gray-200 pt-3">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={clearFilters}
          disabled={activeCount === 0}
        >
          <CareIcon icon="l-times" className="size-4" />
          {t("clear_filters")}
        </Button>
      </div>
    </div>
  );

  const trigger = (
    <Button variant="outline" className="gap-2">
      <CareIcon icon="l-filter" className="size-4" />
      {t("filters")}
      {activeCount > 0 && (
        <Badge variant="primary" size="xs" className="ml-1">
          {activeCount}
        </Badge>
      )}
    </Button>
  );

  if (isMobile) {
    return (
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger asChild>{trigger}</SheetTrigger>
        <SheetContent
          side="right"
          className="w-full overflow-y-auto sm:max-w-md"
        >
          <SheetHeader>
            <SheetTitle>{t("filters")}</SheetTitle>
            <SheetDescription>
              {t("facility_filters_description")}
            </SheetDescription>
          </SheetHeader>
          <div className="mt-4">{panel}</div>
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <Popover open={open} onOpenChange={setOpen} modal>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent
        align="start"
        className="max-h-[70vh] w-80 overflow-y-auto p-4"
        onInteractOutside={(event) => {
          // Every MultiSelect opens its own popover, which is portaled outside
          // this panel. Radix would read an interaction there as "outside" and
          // close the panel in the middle of a selection.
          if (
            event.target instanceof Element &&
            event.target.closest("[data-slot='popover-content']")
          ) {
            event.preventDefault();
          }
        }}
      >
        <div className="space-y-1 pb-3">
          <div className="text-sm font-semibold text-gray-900">
            {t("filters")}
          </div>
          <p className="text-xs text-gray-500">
            {t("facility_filters_description")}
          </p>
        </div>
        {panel}
      </PopoverContent>
    </Popover>
  );
}
