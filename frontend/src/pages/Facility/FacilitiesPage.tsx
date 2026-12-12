import careConfig from "@careConfig";
import { useQuery } from "@tanstack/react-query";
import { Link } from "raviger";
import { useTranslation } from "react-i18next";

import { Card } from "@/components/ui/card";

import { LoginHeader } from "@/components/Common/LoginHeader";
import SearchInput from "@/components/Common/SearchInput";
import { CardGridSkeleton } from "@/components/Common/SkeletonLoading";

import useFilters from "@/hooks/useFilters";

import { RESULTS_PER_PAGE_LIMIT } from "@/common/constants";

import OrganizationFilter from "@/pages/Organization/components/OrganizationFilter";
import publicFacilityApi from "@/types/facility/publicFacilityApi";
import query from "@/Utils/request/query";

import { FacilityCard } from "./components/FacilityCard";
import {
  FACILITY_FILTER_PARAMS,
  facilityFilterBadges,
} from "./components/facilityFilterBadges";
import { FacilityFiltersBar } from "./components/FacilityFiltersBar";

export function FacilitiesPage() {
  const { mainLogo } = careConfig;
  const { qParams, updateQuery, FilterBadges, removeFilters, Pagination } =
    useFilters({
      limit: RESULTS_PER_PAGE_LIMIT,
    });

  const { t } = useTranslation();

  const organizationId =
    qParams.organization &&
    qParams.organization !== "undefined" &&
    qParams.organization !== "null"
      ? qParams.organization
      : undefined;

  const { data: facilitiesResponse, isLoading } = useQuery({
    queryKey: ["facilities", { ...qParams, organization: organizationId }],
    queryFn: query.debounced(publicFacilityApi.getAll, {
      queryParams: {
        name: qParams.name,
        ...(qParams.facility_type && { facility_type: qParams.facility_type }),
        ...(organizationId && {
          organization: organizationId,
        }),
        ...(qParams.classification && {
          classification: qParams.classification,
        }),
        ...(qParams.features && { features: qParams.features }),
        ...(qParams.specialties && { specialties: qParams.specialties }),
        has_specialties: "true",
        ...(qParams.open_now === "true" && { open_now: "true" }),
        ...(qParams.open_days && { open_days: qParams.open_days }),
        page: qParams.page || 1,
        limit: RESULTS_PER_PAGE_LIMIT,
        offset: ((qParams.page || 1) - 1) * RESULTS_PER_PAGE_LIMIT,
      },
    }),
  });

  return (
    <div className="container px-4 py-8 mx-auto">
      <div className="flex items-start justify-between w-full">
        <Link href="/" className="">
          <img
            src={mainLogo?.dark}
            alt={t("care_logo_alt")}
            className="w-auto h-12"
          />
        </Link>
        <LoginHeader />
      </div>

      <div className="mt-6">
        <h1 className="text-2xl font-bold text-slate-900">
          Elige tu centro de salud
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Busca directamente por nombre o filtra por ubicación y especialidad.
        </p>
      </div>

      <div className="flex flex-col items-start justify-between gap-4 mt-4 xl:flex-row">
        <SearchInput
          id="facility-search"
          options={[
            {
              key: "name",
              type: "text",
              placeholder: t("search_by_facility_name"),
              value: qParams.name || "",
              display: t("name"),
            },
          ]}
          className="w-full xl:max-w-sm"
          onSearch={(key, value) => updateQuery({ name: value })}
        />
        <OrganizationFilter
          skipLevels={[]}
          selected={organizationId}
          onChange={(filter) => updateQuery(filter)}
          className="flex flex-row w-full"
        />
      </div>

      <div className="flex flex-col gap-3 mt-4">
        <FacilityFiltersBar
          optionsSource="public"
          organizationId={qParams.organization}
          facilityType={qParams.facility_type}
          classification={qParams.classification}
          features={qParams.features}
          specialties={qParams.specialties}
          openNow={qParams.open_now}
          openDays={qParams.open_days}
          onChange={updateQuery}
        />
        <FilterBadges
          badges={(utils) => facilityFilterBadges(utils, qParams, t)}
          onClearAll={() => removeFilters(FACILITY_FILTER_PARAMS)}
        />
      </div>

      <div className="flex flex-col w-full gap-4 mt-4">
        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
            <CardGridSkeleton count={6} />
          </div>
        ) : !facilitiesResponse?.results.length ? (
          <Card className="p-6">
            <div className="text-lg font-medium text-gray-500">
              {t("no_facilities_found")}
            </div>
          </Card>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 3xl:grid-cols-3">
              {facilitiesResponse.results.map((facility) => (
                <FacilityCard key={facility.id} facility={facility} />
              ))}
            </div>

            <div className="flex items-center justify-center w-full">
              <Pagination totalCount={facilitiesResponse.count} />
            </div>
          </>
        )}
      </div>
    </div>
  );
}
