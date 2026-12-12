import { useQuery } from "@tanstack/react-query";
import { navigate } from "raviger";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import CareIcon from "@/CAREUI/icons/CareIcon";

import { Card } from "@/components/ui/card";
import { Markdown } from "@/components/ui/markdown";

import { Avatar } from "@/components/Common/Avatar";
import ContactLink from "@/components/Common/ContactLink";
import { LoginHeader } from "@/components/Common/LoginHeader";
import { CardGridSkeleton } from "@/components/Common/SkeletonLoading";
import { FacilityMapsLink } from "@/components/Facility/FacilityMapLink";
import { FacilityWorkingHoursDisplay } from "@/components/Facility/FacilityWorkingHoursDisplay";
import { Skeleton } from "@/components/ui/skeleton";

import query from "@/Utils/request/query";
import publicFacilityApi from "@/types/facility/publicFacilityApi";

import { cn } from "@/lib/utils";
import { storeUserInLocalStorage } from "@/types/scheduling/schedule";
import { goBack } from "@/Utils/utils";
import { Button } from "@/components/ui/button";
import { FeatureBadge } from "./Utils";

const SPECIALTIES = [
  "Pediatría",
  "Cardiología",
  "Obstetricia y Ginecología",
  "Traumatología",
  "Neurología",
  "Dermatología",
  "Oftalmología",
] as const;

interface Props {
  id: string;
}

export function FacilityDetailsPage({ id }: Props) {
  const { t } = useTranslation();
  const { data: facilityResponse, isLoading } = useQuery({
    // Namespaced to avoid hydrating the admin edit form (["facility", id])
    // with this public minimal payload.
    queryKey: ["facility", "public", id],
    queryFn: query(publicFacilityApi.getAny, {
      pathParams: { id },
    }),
  });

  const { data: docResponse, error: docError } = useQuery({
    queryKey: [publicFacilityApi.listSchedulableUsers, id],
    queryFn: query(publicFacilityApi.listSchedulableUsers, {
      pathParams: { facilityId: id },
      silent: true,
    }),
  });

  if (docError) {
    toast.error(t("error_fetching_users_data"));
  }

  const users = docResponse?.results ?? [];
  const [kind, setKind] = useState<"general" | "especializacion" | null>(null);
  const [service, setService] = useState<string>("");

  const handleStartBooking = () => {
    if (!users.length || !service) return;
    // Pick a practitioner automatically without exposing names beforehand to avoid favoritism.
    const index = Math.floor(Math.random() * users.length);
    const assigned = users[index];
    storeUserInLocalStorage(assigned);
    navigate(
      `/facility/${id}/appointments/${assigned.id}/book-appointment`,
      {
        query: {
          service,
          auto: "1",
        },
      },
    );
  };

  const facility = facilityResponse;

  if (isLoading) {
    return (
      <div className="container mx-auto px-4 py-8">
        <Card className="overflow-hidden bg-white border border-gray-200">
          <div className="flex flex-col sm:flex-row m-6">
            <Skeleton className="size-64 shrink-0 rounded-lg" />
            <div className="px-4 space-y-2 flex-1">
              <Skeleton className="h-8 w-48" />
              <Skeleton className="h-6 w-64" />
            </div>
          </div>
        </Card>
        <div className="mt-6">
          <div className="grid grid-cols-1 gap-4 @xl:grid-cols-3 @4xl:grid-cols-4 @6xl:grid-cols-5 lg:grid-cols-2">
            <CardGridSkeleton count={6} />
          </div>
        </div>
      </div>
    );
  }

  if (!facility) {
    return (
      <div className="container mx-auto px-4 py-8">
        <Card className="p-8 text-center">
          <h2 className="text-xl font-semibold mb-4">
            {t("facility_not_found")}
          </h2>
          <Button
            variant="outline"
            className="border border-secondary-400"
            onClick={() => goBack("/facilities")}
          >
            {t("back_to_facilities")}
          </Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="flex justify-between items-center pb-4">
        <Button
          variant="outline"
          className="border border-secondary-400"
          onClick={() => goBack("/facilities")}
        >
          <CareIcon icon="l-arrow-left" className="size-4 mr-1" />
          <span className="text-sm underline">{t("back")}</span>
        </Button>
        <LoginHeader />
      </div>
      <Card className="overflow-hidden bg-white border border-gray-200">
        <div className="flex flex-col sm:flex-row  m-6">
          <div className="size-64 shrink-0 overflow-hidden rounded-lg">
            <Avatar
              imageUrl={facility.read_cover_image_url}
              name={facility.name || ""}
            />
          </div>

          <div className="px-4 space-y-2">
            <div className="space-y-2">
              <h1 className="text-3xl font-bold">{facility.name}</h1>
              <p className="text-lg text-gray-500">
                {[facility.address].filter(Boolean).join(", ")}
                {facility.latitude && facility.longitude && (
                  <FacilityMapsLink
                    latitude={facility.latitude}
                    longitude={facility.longitude}
                  />
                )}
              </p>
              {facility.email && (
                <p className="text-sm">
                  <ContactLink mailto={facility.email} />
                </p>
              )}
              <div className="space-y-1">
                <h2 className="text-sm font-semibold">{t("working_hours")}</h2>
                <FacilityWorkingHoursDisplay
                  workingHours={facility.working_hours ?? []}
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {facility.features?.map((featureId: number) => (
                <FeatureBadge key={featureId} featureId={featureId} />
              ))}
            </div>

            {facility.description && (
              <div className="mt-4">
                <Markdown content={facility.description} />
              </div>
            )}
          </div>
        </div>
      </Card>
      <div className="mt-6">
        {users.length > 0 ? (
          <Card className="border-slate-200 bg-white p-6 shadow-xs">
            <div className="space-y-1">
              <h2 className="text-xl font-bold text-slate-900">
                ¿Qué tipo de cita necesitás?
              </h2>
              <p className="text-sm text-slate-600">
                Elige el tema o servicio primero. El sistema asignará
                automáticamente un profesional disponible al confirmar tu turno.
              </p>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => {
                  setKind("general");
                  setService("Medicina General");
                }}
                className={cn(
                  "flex flex-col items-start rounded-xl border p-4 text-left transition-colors",
                  kind === "general"
                    ? "border-[#0079c2] bg-[#e8f6ff]"
                    : "border-slate-200 bg-white hover:border-[#0079c2]",
                )}
              >
                <span className="text-base font-bold text-slate-900">
                  Consulta general
                </span>
                <span className="mt-1 text-xs text-slate-600">
                  Medicina General · atención primaria y evaluación
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setKind("especializacion");
                  if (service === "Medicina General") setService("");
                }}
                className={cn(
                  "flex flex-col items-start rounded-xl border p-4 text-left transition-colors",
                  kind === "especializacion"
                    ? "border-[#0079c2] bg-[#e8f6ff]"
                    : "border-slate-200 bg-white hover:border-[#0079c2]",
                )}
              >
                <span className="text-base font-bold text-slate-900">
                  Especialización
                </span>
                <span className="mt-1 text-xs text-slate-600">
                  Pediatría, Cardiología, Ginecología, Traumatología y más
                </span>
              </button>
            </div>

            {kind === "especializacion" && (
              <div className="mt-5">
                <p className="mb-2.5 text-xs font-bold uppercase tracking-wide text-slate-500">
                  Seleccioná el servicio
                </p>
                <div className="flex flex-wrap gap-2">
                  {SPECIALTIES.map((item) => (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setService(item)}
                      className={cn(
                        "rounded-lg border px-3.5 py-2 text-sm font-medium transition-colors",
                        service === item
                          ? "border-[#0079c2] bg-[#0079c2] text-white"
                          : "border-slate-200 bg-slate-50 text-slate-700 hover:border-[#0079c2] hover:bg-[#e8f6ff]",
                      )}
                    >
                      {item}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-6 flex justify-end border-t border-slate-100 pt-4">
              <Button
                size="lg"
                disabled={!service}
                className="bg-[#0079c2] text-white hover:bg-[#0068a8] disabled:bg-slate-200 disabled:text-slate-500"
                onClick={handleStartBooking}
              >
                <span>Elegir fecha y horario</span>
                <CareIcon icon="l-arrow-right" className="ml-1.5 size-4" />
              </Button>
            </div>
          </Card>
        ) : (
          <div className="h-full space-y-2 rounded-lg bg-white p-7 shadow-sm">
            <div className="flex w-full items-center justify-center text-xl font-bold text-secondary-500">
              {t("no_users_found")}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
