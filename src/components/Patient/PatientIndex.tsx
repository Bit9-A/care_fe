import { useQuery } from "@tanstack/react-query";
import { ChevronDown, Search, X } from "lucide-react";
import { navigate, useQueryParams } from "raviger";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { formatPhoneNumberIntl } from "react-phone-number-input";
import { toast } from "sonner";

import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

import SearchInput from "@/components/Common/SearchInput";

import { getPermissions } from "@/common/Permissions";

import CareIcon from "@/CAREUI/icons/CareIcon";
import { PLUGIN_Component } from "@/PluginEngine";
import { ShortcutBadge } from "@/Utils/keyboardShortcutComponents";
import mutate from "@/Utils/request/mutate";
import query from "@/Utils/request/query";
import { TableSkeleton } from "@/components/Common/SkeletonLoading";
import { usePermissions } from "@/context/PermissionContext";
import { useShortcuts, useShortcutSubContext } from "@/context/ShortcutContext";
import { cn } from "@/lib/utils";
import useCurrentFacility from "@/pages/Facility/utils/useCurrentFacility";
import encounterApi from "@/types/emr/encounter/encounterApi";
import {
  getPartialId,
  PartialPatientModel,
  PatientListRead,
  PatientRead,
} from "@/types/emr/patient/patient";
import patientApi from "@/types/emr/patient/patientApi";
import { PatientIdentifierConfig } from "@/types/patient/patientIdentifierConfig/patientIdentifierConfig";
import careConfig from "@careConfig";
import { TFunction } from "i18next";

const SEARCH_MODE_IDENTIFIER = "identifier" as const;
const SEARCH_MODE_ENCOUNTER = "encounter" as const;
const ENCOUNTER_SEARCH_PATIENT_NAME = "name" as const;
const ENCOUNTER_SEARCH_EXTERNAL_IDENTIFIER = "external_identifier" as const;
// Pseudo-identificador: no es un PatientIdentifierConfig, se resuelve contra
// `GET /api/v1/patient/?name=` para encontrar pacientes sin encuentros previos.
const SEARCH_BY_NAME_KEY = "__patient_name__" as const;
const VE_CEDULA_SYSTEM = "system.care.ohc.network/ve-cedula";

type PatientSearchMode =
  typeof SEARCH_MODE_IDENTIFIER | typeof SEARCH_MODE_ENCOUNTER;
type EncounterSearchKey =
  | typeof ENCOUNTER_SEARCH_PATIENT_NAME
  | typeof ENCOUNTER_SEARCH_EXTERNAL_IDENTIFIER;

export default function PatientIndex({ facilityId }: { facilityId: string }) {
  useShortcutSubContext("patient:search:-global");
  const [yearOfBirth, setYearOfBirth] = useState("");
  const [selectedPatient, setSelectedPatient] = useState<
    PartialPatientModel | PatientRead | null
  >(null);
  const [actionOnVerify, setActionOnVerify] = useState<
    "schedule" | "create_encounter" | undefined
  >(undefined);
  const shortcuts = useShortcuts();
  const [qParams] = useQueryParams();
  const [verificationOpen, setVerificationOpen] = useState(false);
  const { t } = useTranslation();
  const { hasPermission } = usePermissions();

  const { facility } = useCurrentFacility();

  // Combine instance and facility identifier configs
  const allIdentifierConfigs = useMemo(
    () => [
      ...(facility?.patient_instance_identifier_configs || []),
      ...(facility?.patient_facility_identifier_configs || []),
    ],
    [
      facility?.patient_instance_identifier_configs,
      facility?.patient_facility_identifier_configs,
    ],
  );

  const { canCreatePatient } = getPermissions(
    hasPermission,
    facility?.permissions ?? [],
  );

  // Track identifier search state
  const [searchMode, setSearchMode] = useState<PatientSearchMode>(
    SEARCH_MODE_IDENTIFIER,
  );
  const [cedulaNat, setCedulaNat] = useState<"V" | "E">("V");
  const [identifierSearch, setIdentifierSearch] = useState<{
    config?: string;
    value?: string;
  }>({});
  const [encounterSearch, setEncounterSearch] = useState<{
    key?: EncounterSearchKey;
    value?: string;
  }>({});

  const selectedIdentifierConfig = useMemo(() => {
    // La búsqueda por nombre no es un identificador: no debe heredar el
    // fallback a cédula ni el campo especial de cédula.
    if (identifierSearch.config === SEARCH_BY_NAME_KEY) return undefined;
    return (
      allIdentifierConfigs.find((c) => c.id === identifierSearch.config) ||
      allIdentifierConfigs.find((c) => c.config.system === VE_CEDULA_SYSTEM)
    );
  }, [allIdentifierConfigs, identifierSearch.config]);
  const isCedulaSelected =
    selectedIdentifierConfig?.config.system === VE_CEDULA_SYSTEM;
  const isNameSearch = identifierSearch.config === SEARCH_BY_NAME_KEY;

  const normalizedSearchValue = useMemo(() => {
    const raw = identifierSearch.value?.trim() || "";
    if (!raw || !isCedulaSelected) return raw;
    if (/^[VEve]-?\d{5,9}$/.test(raw)) {
      const nat = raw[0].toUpperCase();
      const digits = raw.replace(/\D/g, "");
      return `${nat}-${digits}`;
    }
    const digits = raw.replace(/\D/g, "");
    return digits ? `${cedulaNat}-${digits}` : raw;
  }, [identifierSearch.value, isCedulaSelected, cedulaNat]);

  const cedulaDigits = useMemo(() => {
    if (!isCedulaSelected) return "";
    return (identifierSearch.value || "").replace(/\D/g, "");
  }, [isCedulaSelected, identifierSearch.value]);

  const handleSearch = useCallback((key: string, value: string) => {
    setIdentifierSearch({ config: key, value });
  }, []);

  const handleEncounterSearch = useCallback((key: string, value: string) => {
    setEncounterSearch({ key: key as EncounterSearchKey, value });
  }, []);

  const { data: identifierSearchList, isFetching: isFetchingIdentifierSearch } =
    useQuery({
      queryKey: [
        "patient-search",
        facilityId,
        identifierSearch.config,
        normalizedSearchValue,
      ],
      queryFn: query.debounced(patientApi.search, {
        body: {
          config: identifierSearch.config,
          value: normalizedSearchValue,
          page_size: 20,
        },
      }),
      enabled: !!(
        !isNameSearch &&
        identifierSearch.config &&
        normalizedSearchValue
      ),
    });

  const nameSearchValue = (identifierSearch.value || "").trim();

  const { data: nameSearchList, isFetching: isFetchingNameSearch } = useQuery({
    queryKey: ["patient-name-search", facilityId, nameSearchValue],
    queryFn: query.debounced(patientApi.list, {
      queryParams: { name: nameSearchValue, limit: 20, offset: 0 },
    }),
    enabled: isNameSearch && !!nameSearchValue,
  });

  // Ambas búsquedas comparten la tabla de resultados del bloque de identificadores.
  const patientList = isNameSearch
    ? nameSearchList
      ? { partial: false, results: nameSearchList.results }
      : undefined
    : identifierSearchList;
  const isFetching = isNameSearch
    ? isFetchingNameSearch
    : isFetchingIdentifierSearch;

  const { data: cedulaLookup, isFetching: isFetchingCedulaLookup } = useQuery({
    queryKey: ["patient-cedula-lookup", cedulaNat, cedulaDigits],
    queryFn: () =>
      mutate(patientApi.cedulaLookup, { silent: true })({
        nacionalidad: cedulaNat,
        cedula: cedulaDigits,
      }),
    enabled:
      searchMode === SEARCH_MODE_IDENTIFIER &&
      canCreatePatient &&
      isCedulaSelected &&
      cedulaDigits.length >= 5 &&
      cedulaDigits.length <= 9 &&
      !isFetching &&
      !!patientList &&
      patientList.results.length === 0,
    retry: false,
    staleTime: 5 * 60 * 1000,
  });

  const resolvedPrefill =
    cedulaLookup?.lookup_status === "found_external" &&
    cedulaLookup.prefill?.name
      ? {
          name: cedulaLookup.prefill.name,
          date_of_birth: cedulaLookup.prefill.date_of_birth,
        }
      : undefined;

  const resolvedIdentifierSearch = {
    config: identifierSearch.config || selectedIdentifierConfig?.id,
    value:
      (cedulaLookup?.lookup_status === "found_external"
        ? cedulaLookup.normalized_cedula
        : undefined) || normalizedSearchValue,
  };

  const { data: encounterList, isFetching: isFetchingEncounters } = useQuery({
    queryKey: ["patient-encounter-search", facilityId, encounterSearch],
    queryFn: query.debounced(encounterApi.list, {
      queryParams: {
        facility: facilityId,
        limit: 20,
        offset: 0,
        name:
          encounterSearch.key === ENCOUNTER_SEARCH_PATIENT_NAME
            ? encounterSearch.value
            : undefined,
        external_identifier:
          encounterSearch.key === ENCOUNTER_SEARCH_EXTERNAL_IDENTIFIER
            ? encounterSearch.value
            : undefined,
      },
    }),
    enabled:
      searchMode === SEARCH_MODE_ENCOUNTER &&
      !!(encounterSearch.key && encounterSearch.value),
  });

  const navigateToVerify = (
    patient: PartialPatientModel | PatientListRead | PatientRead,
    yearOfBirth?: string,
    action?: "schedule" | "create_encounter",
  ) => {
    navigate(`/facility/${facilityId}/patients/home`, {
      query: {
        // La búsqueda por nombre no es un identificador: no se arrastra al query.
        ...(isNameSearch
          ? {}
          : { config: identifierSearch.config, value: identifierSearch.value }),
        phone_number: patient.phone_number,
        year_of_birth:
          yearOfBirth ||
          (patient as PatientRead).year_of_birth?.toString() ||
          "",
        partial_id: getPartialId(patient),
        ...(action ? { action } : {}),
      },
    });
  };

  const handlePatientSelect = (index: number) => {
    const patient = patientList?.results[index];
    if (!patient) {
      return;
    }
    if (patientList?.partial) {
      setSelectedPatient(patient);
      setVerificationOpen(true);
      setYearOfBirth("");
      setActionOnVerify(undefined);
    } else {
      navigateToVerify(patient);
    }
  };

  const handleScheduleAppointment = (index: number) => {
    const patient = patientList?.results[index];
    if (!patient) {
      return;
    }
    if (patientList?.partial) {
      setSelectedPatient(patient);
      setVerificationOpen(true);
      setYearOfBirth("");
      setActionOnVerify("schedule");
    } else {
      navigateToVerify(patient, undefined, "schedule");
    }
  };

  const handleCreateEncounter = (index: number) => {
    const patient = patientList?.results[index];
    if (!patient) {
      return;
    }
    if (patientList?.partial) {
      setSelectedPatient(patient);
      setVerificationOpen(true);
      setYearOfBirth("");
      setActionOnVerify("create_encounter");
    } else {
      navigateToVerify(patient, undefined, "create_encounter");
    }
  };

  const handleVerify = () => {
    if (!selectedPatient || yearOfBirth.length !== 4) {
      toast.error(t("valid_year_of_birth"));
      return;
    }
    navigateToVerify(selectedPatient, yearOfBirth, actionOnVerify);
  };

  useEffect(() => {
    shortcuts.setIgnoreInputFields(true);
    return () => shortcuts.setIgnoreInputFields(false);
  }, [shortcuts]);

  useEffect(() => {
    if (!facility) {
      return;
    }

    const phoneNumberConfig = getPhoneNumberConfig(allIdentifierConfigs);

    if (qParams.phone_number && phoneNumberConfig) {
      setIdentifierSearch({
        config: phoneNumberConfig.id,
        value: qParams.phone_number,
      });
    }
  }, [qParams.phone_number, facility, allIdentifierConfigs]);

  return (
    <div>
      <div className="container max-w-5xl mx-auto py-6">
        {canCreatePatient && (
          <div className="flex max-md:flex-col justify-center md:justify-end gap-4">
            <PLUGIN_Component
              __name="PatientSearchActions"
              facilityId={facilityId}
              className={cn(
                buttonVariants({ variant: "primary_gradient" }),
                "w-full",
              )}
            />
            <AddPatientButton
              facilityId={facilityId}
              identifierConfigs={allIdentifierConfigs}
              identifierSearch={resolvedIdentifierSearch}
              prefill={resolvedPrefill}
            />
          </div>
        )}
        <div className="space-y-6 mt-6">
          <div className="text-center space-y-2">
            <h1 className="text-3xl font-bold tracking-tight">
              {t("search_patients")}
            </h1>
            <p className="text-gray-500">
              {canCreatePatient
                ? t("search_patient_page_text")
                : t("search_only_patient_page_text")}
            </p>
          </div>

          <div>
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <Tabs
                  value={searchMode}
                  onValueChange={(value) =>
                    setSearchMode(value as PatientSearchMode)
                  }
                >
                  <TabsList className="w-full sm:w-auto">
                    <TabsTrigger
                      value={SEARCH_MODE_IDENTIFIER}
                      className="flex-1 sm:flex-none"
                    >
                      {t("patient_identifiers")}
                    </TabsTrigger>
                    <TabsTrigger
                      value={SEARCH_MODE_ENCOUNTER}
                      className="flex-1 sm:flex-none"
                    >
                      {t("encounters")}
                    </TabsTrigger>
                  </TabsList>
                </Tabs>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      navigate(`/facility/${facilityId}/encounters/patients/all`)
                    }
                  >
                    {t("all_encounters")}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      navigate(`/facility/${facilityId}/encounters/locations`)
                    }
                  >
                    {t("locations")}
                  </Button>
                </div>
              </div>

              {searchMode === SEARCH_MODE_IDENTIFIER && (
                <div className="space-y-3">
                  {/* Search type pills separated above the input */}
                  <div className="flex flex-wrap gap-2">
                    {getSearchOptions(
                      t,
                      identifierSearch,
                      allIdentifierConfigs,
                    ).map((option) => {
                      const active =
                        (identifierSearch.config ||
                          selectedIdentifierConfig?.id) === option.key;
                      return (
                        <Button
                          key={option.key}
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setIdentifierSearch({
                              config: option.key,
                              value: "",
                            });
                          }}
                          className={cn(
                            active
                              ? "bg-primary-100 text-primary-700 hover:bg-primary-200 border-primary-400"
                              : "bg-white text-gray-700 hover:bg-gray-100",
                          )}
                        >
                          {t(option.display)}
                        </Button>
                      );
                    })}
                  </div>

                  {/* Single aligned row: separated [V | E] + [Cedula input] */}
                  {isCedulaSelected ? (
                    <div className="flex items-center gap-2">
                      <div
                        role="group"
                        aria-label="Nacionalidad"
                        className="inline-flex h-10 shrink-0 items-center rounded-md border border-gray-300 bg-white p-0.5 shadow-xs"
                      >
                        {(["V", "E"] as const).map((nat) => (
                          <button
                            key={nat}
                            type="button"
                            onClick={() => setCedulaNat(nat)}
                            className={cn(
                              "h-full px-3 rounded-sm text-sm font-semibold transition-colors",
                              cedulaNat === nat
                                ? "bg-primary-600 text-white"
                                : "text-gray-600 hover:bg-gray-100",
                            )}
                          >
                            {nat}-
                          </button>
                        ))}
                      </div>

                      <div className="relative flex-1">
                        <Search className="size-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <Input
                          type="text"
                          inputMode="numeric"
                          autoFocus
                          placeholder={t("cedula_number")}
                          value={cedulaDigits}
                          onChange={(e) => {
                            const raw = e.target.value.trim().toUpperCase();
                            if (raw.startsWith("E")) {
                              setCedulaNat("E");
                            } else if (raw.startsWith("V")) {
                              setCedulaNat("V");
                            }
                            const digits = raw.replace(/\D/g, "").slice(0, 9);
                            const targetConfig =
                              identifierSearch.config ||
                              selectedIdentifierConfig?.id;
                            if (targetConfig) {
                              handleSearch(targetConfig, digits);
                            }
                          }}
                          className="h-10 pl-9 pr-9 bg-white"
                        />
                        {cedulaDigits.length > 0 && (
                          <button
                            type="button"
                            aria-label={t("clear_search")}
                            onClick={() => {
                              const targetConfig =
                                identifierSearch.config ||
                                selectedIdentifierConfig?.id;
                              if (targetConfig) {
                                handleSearch(targetConfig, "");
                              }
                            }}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                          >
                            <X className="size-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  ) : (
                    <SearchInput
                      key={`single-${selectedIdentifierConfig?.id || "default"}`}
                      options={getSearchOptions(
                        t,
                        identifierSearch,
                        allIdentifierConfigs,
                      ).filter(
                        (opt) =>
                          opt.key ===
                          (identifierSearch.config ||
                            selectedIdentifierConfig?.id),
                      )}
                      onSearch={handleSearch}
                      className="w-full"
                      autoFocus
                      hideSearchButton
                    />
                  )}
                </div>
              )}

              {searchMode === SEARCH_MODE_ENCOUNTER && (
                <SearchInput
                  key={SEARCH_MODE_ENCOUNTER}
                  options={getEncounterSearchOptions(t, encounterSearch)}
                  onSearch={handleEncounterSearch}
                  className="w-full"
                  autoFocus
                  hideSearchButton
                />
              )}

              <div className="min-h-[200px]" id="patient-search-results">
                {searchMode === SEARCH_MODE_IDENTIFIER &&
                  !!identifierSearch.config &&
                  !!identifierSearch.value && (
                    <>
                      {isFetching || !patientList || isFetchingCedulaLookup ? (
                        <TableSkeleton count={5} />
                      ) : !patientList.results.length && resolvedPrefill ? (
                        <div className="rounded-lg border border-gray-200">
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead className="w-[340px]">
                                  {t("patient_name")}
                                </TableHead>
                                <TableHead>
                                  {selectedIdentifierConfig?.config.display ||
                                    t("cedula_identity")}
                                </TableHead>
                                {canCreatePatient && (
                                  <TableHead className="w-[260px] text-right">
                                    {t("actions")}
                                  </TableHead>
                                )}
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              <TableRow
                                className={
                                  canCreatePatient
                                    ? "cursor-pointer"
                                    : undefined
                                }
                                onClick={
                                  canCreatePatient
                                    ? () =>
                                        navigate(
                                          `/facility/${facilityId}/patient/create`,
                                          {
                                            query: {
                                              cedula:
                                                resolvedIdentifierSearch.value,
                                              name: resolvedPrefill.name,
                                              ...(resolvedPrefill.date_of_birth
                                                ? {
                                                    date_of_birth:
                                                      resolvedPrefill.date_of_birth,
                                                  }
                                                : {}),
                                            },
                                          },
                                        )
                                    : undefined
                                }
                              >
                                <TableCell className="font-medium">
                                  {resolvedPrefill.name}
                                  <p className="text-xs text-gray-500">
                                    {t("no_record_in_this_center")}
                                  </p>
                                </TableCell>
                                <TableCell className="text-gray-700">
                                  {resolvedIdentifierSearch.value}
                                </TableCell>
                                {canCreatePatient && (
                                  <TableCell
                                    className="text-right"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <div className="flex justify-end">
                                      <AddPatientButton
                                        facilityId={facilityId}
                                        outline
                                        identifierConfigs={allIdentifierConfigs}
                                        identifierSearch={
                                          resolvedIdentifierSearch
                                        }
                                        prefill={resolvedPrefill}
                                      />
                                    </div>
                                  </TableCell>
                                )}
                              </TableRow>
                            </TableBody>
                          </Table>
                        </div>
                      ) : !patientList.results.length ? (
                        <div>
                          <div className="flex flex-col items-center justify-center py-10 text-center">
                            <h3 className="text-lg font-semibold">
                              {t("no_patient_record_found")}
                            </h3>
                            <p className="text-sm text-gray-500 mb-6">
                              {isNameSearch
                                ? t("no_patient_found_by_name")
                                : t("no_patient_record_text", {
                                    text: getSearchOptions(
                                      t,
                                      identifierSearch,
                                      allIdentifierConfigs,
                                    ).find(
                                      (opt) =>
                                        opt.key === identifierSearch.config,
                                    )?.display,
                                  })}
                            </p>
                            <AddPatientButton
                              facilityId={facilityId}
                              outline
                              identifierConfigs={allIdentifierConfigs}
                              identifierSearch={resolvedIdentifierSearch}
                            />
                          </div>
                        </div>
                      ) : (
                        <div className="rounded-lg border border-gray-200">
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead className="w-[300px]">
                                  {t("patient_name")}
                                </TableHead>
                                <TableHead>{t("phone_number")}</TableHead>
                                <TableHead>{t("gender")}</TableHead>
                                <TableHead className="w-[220px]">
                                  {t("actions")}
                                </TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {patientList.results.map((patient, index) => (
                                <TableRow
                                  key={patient.id}
                                  className="cursor-pointer"
                                  onClick={() => handlePatientSelect(index)}
                                >
                                  <TableCell className="font-medium">
                                    {patient.name}
                                    {!patientList?.partial && (
                                      <p className="text-xs text-gray-500 text-wrap line-clamp-2">
                                        {"address" in patient &&
                                          patient.address}
                                      </p>
                                    )}
                                  </TableCell>
                                  <TableCell>
                                    {formatPhoneNumberIntl(
                                      patient.phone_number,
                                    )}
                                  </TableCell>
                                  <TableCell>
                                    {patient.gender
                                      ? t(`GENDER__${patient.gender}`)
                                      : ""}
                                  </TableCell>
                                  <TableCell>
                                    <div
                                      className="flex"
                                      onClick={(e) => e.stopPropagation()}
                                    >
                                      <Button
                                        variant="outline"
                                        onClick={(event) => {
                                          event.stopPropagation();
                                          handleScheduleAppointment(index);
                                        }}
                                        className="flex-1 rounded-r-none border-r-0"
                                      >
                                        {t("schedule_appointment")}
                                      </Button>
                                      <DropdownMenu>
                                        <DropdownMenuTrigger asChild>
                                          <Button
                                            variant="outline"
                                            size="icon"
                                            onClick={(event) => {
                                              event.stopPropagation();
                                            }}
                                            className="rounded-l-none"
                                          >
                                            <ChevronDown className="size-4" />
                                          </Button>
                                        </DropdownMenuTrigger>
                                        <DropdownMenuContent align="end">
                                          <DropdownMenuItem
                                            onSelect={(event) => {
                                              event.preventDefault();
                                              event.stopPropagation();
                                              handleScheduleAppointment(index);
                                            }}
                                          >
                                            {t("schedule_appointment")}
                                          </DropdownMenuItem>
                                          <DropdownMenuItem
                                            onSelect={(event) => {
                                              event.preventDefault();
                                              event.stopPropagation();
                                              handleCreateEncounter(index);
                                            }}
                                          >
                                            {t("create_encounter")}
                                          </DropdownMenuItem>
                                          <DropdownMenuItem
                                            onSelect={(event) => {
                                              event.preventDefault();
                                              event.stopPropagation();
                                              handlePatientSelect(index);
                                            }}
                                          >
                                            {t("patient_home")}
                                          </DropdownMenuItem>
                                        </DropdownMenuContent>
                                      </DropdownMenu>
                                    </div>
                                  </TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </div>
                      )}
                    </>
                  )}
                {searchMode === SEARCH_MODE_ENCOUNTER &&
                  !!encounterSearch.key &&
                  !!encounterSearch.value && (
                    <>
                      {isFetchingEncounters || !encounterList ? (
                        <TableSkeleton count={5} />
                      ) : !encounterList.results.length ? (
                        <div>
                          <div className="flex flex-col items-center justify-center py-10 text-center">
                            <h3 className="text-lg font-semibold">
                              {t("no_patient_record_found")}
                            </h3>
                            <p className="text-sm text-gray-500 mb-6">
                              {t("no_encounters_found_description")}
                            </p>
                          </div>
                        </div>
                      ) : (
                        <div className="rounded-lg border border-gray-200">
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead className="w-[300px]">
                                  {t("patient_name")}
                                </TableHead>
                                <TableHead>{t("phone_number")}</TableHead>
                                <TableHead>{t("gender")}</TableHead>
                                <TableHead className="w-[220px]">
                                  {t("actions")}
                                </TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {encounterList.results.map((encounter) => (
                                <TableRow
                                  key={encounter.id}
                                  className="cursor-pointer"
                                  onClick={() =>
                                    navigateToVerify(encounter.patient)
                                  }
                                >
                                  <TableCell>
                                    <p className="font-medium text-wrap">
                                      {encounter.patient.name}
                                      {encounter.external_identifier && (
                                        <span className="text-gray-700">
                                          {" "}
                                          ({encounter.external_identifier})
                                        </span>
                                      )}
                                    </p>
                                    <p className="text-xs text-gray-500 text-wrap line-clamp-2">
                                      {encounter.patient.address}
                                    </p>
                                  </TableCell>
                                  <TableCell>
                                    {formatPhoneNumberIntl(
                                      encounter.patient.phone_number,
                                    )}
                                  </TableCell>
                                  <TableCell>
                                    {encounter.patient.gender
                                      ? t(`GENDER__${encounter.patient.gender}`)
                                      : ""}
                                  </TableCell>
                                  <TableCell>
                                    <div
                                      className="flex"
                                      onClick={(e) => e.stopPropagation()}
                                    >
                                      <Button
                                        variant="outline"
                                        onClick={(event) => {
                                          event.stopPropagation();
                                          navigateToVerify(
                                            encounter.patient,
                                            undefined,
                                            "schedule",
                                          );
                                        }}
                                        className="flex-1 rounded-r-none border-r-0"
                                      >
                                        {t("schedule_appointment")}
                                      </Button>
                                      <DropdownMenu>
                                        <DropdownMenuTrigger asChild>
                                          <Button
                                            variant="outline"
                                            size="icon"
                                            onClick={(event) => {
                                              event.stopPropagation();
                                            }}
                                            className="rounded-l-none"
                                          >
                                            <ChevronDown className="size-4" />
                                          </Button>
                                        </DropdownMenuTrigger>
                                        <DropdownMenuContent align="end">
                                          <DropdownMenuItem
                                            onSelect={(event) => {
                                              event.preventDefault();
                                              event.stopPropagation();
                                              navigateToVerify(
                                                encounter.patient,
                                                undefined,
                                                "schedule",
                                              );
                                            }}
                                          >
                                            {t("schedule_appointment")}
                                          </DropdownMenuItem>
                                          <DropdownMenuItem
                                            onSelect={(event) => {
                                              event.preventDefault();
                                              event.stopPropagation();
                                              navigateToVerify(
                                                encounter.patient,
                                                undefined,
                                                "create_encounter",
                                              );
                                            }}
                                          >
                                            {t("create_encounter")}
                                          </DropdownMenuItem>
                                          <DropdownMenuItem
                                            onSelect={(event) => {
                                              event.preventDefault();
                                              event.stopPropagation();
                                              navigateToVerify(
                                                encounter.patient,
                                              );
                                            }}
                                          >
                                            {t("patient_home")}
                                          </DropdownMenuItem>
                                        </DropdownMenuContent>
                                      </DropdownMenu>
                                    </div>
                                  </TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </div>
                      )}
                    </>
                  )}
              </div>
            </div>
          </div>
        </div>
      </div>

      <Dialog open={verificationOpen} onOpenChange={setVerificationOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("verify_patient_identity")}</DialogTitle>
            <DialogDescription>
              {t("patient_birth_year_for_identity")}
            </DialogDescription>
          </DialogHeader>
          <div className="py-4">
            <Input
              type="text"
              inputMode="numeric"
              placeholder={`${t("year_of_birth")} (YYYY)`}
              value={yearOfBirth}
              onChange={(e) => {
                const value = e.target.value;
                if (/^\d{0,4}$/.test(value)) {
                  setYearOfBirth(value);
                }
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleVerify();
                }
              }}
              autoFocus
            />
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setVerificationOpen(false)}
            >
              {t("cancel")}
            </Button>
            <Button onClick={handleVerify}>{t("verify")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

const getSearchOptions = (
  t: TFunction,
  searchIdentifier: { config?: string; value?: string },
  configs: PatientIdentifierConfig[],
) => {
  const filtered = configs.filter(
    ({ config }) => !config.system?.includes("patient-name"),
  );
  const toOption = (c: PatientIdentifierConfig) => ({
    key: c.id,
    type:
      c.config.system === careConfig.phoneNumberConfigSystem
        ? ("phone" as const)
        : ("text" as const),
    placeholder: t("search_by_identifier", { name: c.config.display }),
    value:
      searchIdentifier.config === c.id ? (searchIdentifier.value ?? "") : "",
    display: c.config.display,
  });

  // Cédula de Identidad first, then name, then phone number, then the rest.
  return [
    ...filtered
      .filter(({ config }) => config.system === VE_CEDULA_SYSTEM)
      .map(toOption),
    {
      key: SEARCH_BY_NAME_KEY,
      type: "text" as const,
      placeholder: t("search_by_patient_name"),
      value:
        searchIdentifier.config === SEARCH_BY_NAME_KEY
          ? (searchIdentifier.value ?? "")
          : "",
      display: t("patient_name"),
    },
    ...filtered
      .filter(
        ({ config }) =>
          config.auto_maintained &&
          config.system === careConfig.phoneNumberConfigSystem,
      )
      .map(toOption),
    ...filtered
      .filter(
        ({ config }) =>
          config.auto_maintained &&
          config.system !== careConfig.phoneNumberConfigSystem,
      )
      .map(toOption),
    ...filtered
      .filter(
        (c) =>
          !c.config.auto_maintained && c.config.system !== VE_CEDULA_SYSTEM,
      )
      .map(toOption),
  ];
};

const getEncounterSearchOptions = (
  t: TFunction,
  search: { key?: EncounterSearchKey; value?: string },
) => [
  {
    key: ENCOUNTER_SEARCH_PATIENT_NAME,
    type: "text" as const,
    placeholder: t("search_by_patient_name"),
    value:
      search.key === ENCOUNTER_SEARCH_PATIENT_NAME ? (search.value ?? "") : "",
    display: "patient_name",
  },
  {
    key: ENCOUNTER_SEARCH_EXTERNAL_IDENTIFIER,
    type: "text" as const,
    placeholder: t("search_by_external_id"),
    value:
      search.key === ENCOUNTER_SEARCH_EXTERNAL_IDENTIFIER
        ? (search.value ?? "")
        : "",
    display: "external_id",
  },
];

const getPhoneNumberConfig = (identifierConfigs: PatientIdentifierConfig[]) => {
  return identifierConfigs.find(
    (c) => c.config.system === careConfig.phoneNumberConfigSystem,
  );
};

const getPhoneNumberFromIdentifierSearch = (
  identifierConfigs: PatientIdentifierConfig[],
  identifierSearch: { config?: string; value?: string },
) => {
  const phoneNumberConfig = getPhoneNumberConfig(identifierConfigs);

  if (phoneNumberConfig && identifierSearch.config === phoneNumberConfig.id) {
    return identifierSearch.value;
  }

  return undefined;
};

function AddPatientButton({
  facilityId,
  outline,
  identifierConfigs,
  identifierSearch,
  prefill,
}: {
  facilityId: string;
  outline?: boolean;
  identifierConfigs: PatientIdentifierConfig[];
  identifierSearch?: { config?: string; value?: string };
  prefill?: { name?: string; date_of_birth?: string | null };
}) {
  const { t } = useTranslation();

  const phoneNumber =
    identifierSearch &&
    getPhoneNumberFromIdentifierSearch(identifierConfigs, identifierSearch);

  const cedulaConfig = identifierConfigs.find(
    (c) => c.config.system === "system.care.ohc.network/ve-cedula",
  );
  const cedulaValue =
    cedulaConfig &&
    identifierSearch?.config === cedulaConfig.id &&
    identifierSearch.value
      ? identifierSearch.value
      : undefined;

  const queryParams = {
    ...(phoneNumber ? { phone_number: phoneNumber } : {}),
    ...(cedulaValue ? { cedula: cedulaValue } : {}),
    ...(prefill?.name ? { name: prefill.name } : {}),
    ...(prefill?.date_of_birth ? { date_of_birth: prefill.date_of_birth } : {}),
  };

  return (
    <Button
      variant={outline ? "outline" : "primary_gradient"}
      className="gap-3 group"
      onClick={() =>
        navigate(`/facility/${facilityId}/patient/create`, {
          query: Object.keys(queryParams).length > 0 ? queryParams : undefined,
        })
      }
      data-shortcut-id="submit-action"
    >
      <CareIcon icon="l-plus" className="size-4" />
      {t("add_new_patient")}
      <ShortcutBadge actionId="submit-action" className="bg-white" />
    </Button>
  );
}
