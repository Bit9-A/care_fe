import { useMutation } from "@tanstack/react-query";
import { Search, UserCheck } from "lucide-react";
import { navigate, useQueryParams } from "raviger";
import { useEffect, useRef, useState } from "react";
import { UseFormReturn } from "react-hook-form";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

import mutate from "@/Utils/request/mutate";
import useCurrentFacility from "@/pages/Facility/utils/useCurrentFacility";
import patientApi, {
  CedulaLookupRequest,
  CedulaLookupResponse,
} from "@/types/emr/patient/patientApi";

const CEDULA_SYSTEM = "system.care.ohc.network/ve-cedula";

interface CedulaLookupCardProps {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  form: UseFormReturn<any>;
  facilityId: string;
}

export function CedulaLookupCard({ form, facilityId }: CedulaLookupCardProps) {
  const { facility } = useCurrentFacility();
  const [qParams] = useQueryParams();
  const [nacionalidad, setNacionalidad] = useState<"V" | "E">("V");
  const [cedulaDigits, setCedulaDigits] = useState("");
  const [sinCedula, setSinCedula] = useState(false);
  const sinCedulaRef = useRef(false);
  const initializedFromParamsRef = useRef(false);

  const setIdentifierValue = (value: string) => {
    if (!facility) return;
    const reqConfigs = facility.patient_instance_identifier_configs.filter(
      (c) =>
        !c.config.auto_maintained &&
        !c.config.default_value &&
        c.config.required,
    );
    const reqIdx = reqConfigs.findIndex(
      (c) => c.config.system === CEDULA_SYSTEM,
    );
    if (reqIdx >= 0) {
      form.setValue(
        `required_identifiers.${reqIdx}.config`,
        reqConfigs[reqIdx].id,
      );
      form.setValue(`required_identifiers.${reqIdx}.value`, value, {
        shouldDirty: true,
        shouldValidate: true,
      });
      return;
    }

    const optConfigs = facility.patient_instance_identifier_configs.filter(
      (c) =>
        !c.config.auto_maintained &&
        !c.config.default_value &&
        !c.config.required,
    );
    const optIdx = optConfigs.findIndex(
      (c) => c.config.system === CEDULA_SYSTEM,
    );
    if (optIdx >= 0) {
      form.setValue(
        `optional_identifiers.${optIdx}.config`,
        optConfigs[optIdx].id,
      );
      form.setValue(`optional_identifiers.${optIdx}.value`, value, {
        shouldDirty: true,
      });
    }
  };

  const lookupMutation = useMutation<
    CedulaLookupResponse,
    Error,
    CedulaLookupRequest
  >({
    mutationFn: (body) => mutate(patientApi.cedulaLookup)(body),
    onSuccess: (res) => {
      if (sinCedulaRef.current) return;

      if (res.normalized_cedula) {
        setIdentifierValue(res.normalized_cedula);
      }

      if (res.lookup_status === "found_external" && res.prefill) {
        if (res.prefill.name) {
          form.setValue("name", res.prefill.name, {
            shouldDirty: true,
            shouldValidate: true,
          });
        }
        if (res.prefill.date_of_birth) {
          form.setValue("age_or_dob", "dob", { shouldDirty: true });
          form.setValue("date_of_birth", res.prefill.date_of_birth, {
            shouldDirty: true,
          });
        }
      } else if (res.lookup_status === "found_local") {
        toast.warning("Este paciente ya se encuentra registrado en el sistema");
      }
    },
    onError: (err: Error) => {
      toast.error(err.message || "No se pudo validar la cédula");
    },
  });

  useEffect(() => {
    if (!facility || initializedFromParamsRef.current) return;
    if (!qParams.cedula && !qParams.name && !qParams.date_of_birth) return;

    initializedFromParamsRef.current = true;

    let digits = "";
    let nat: "V" | "E" = "V";
    if (qParams.cedula) {
      const raw = String(qParams.cedula).trim().toUpperCase();
      nat = raw.startsWith("E") ? "E" : "V";
      digits = raw.replace(/\D/g, "").slice(0, 9);
      if (digits) {
        setNacionalidad(nat);
        setCedulaDigits(digits);
        setIdentifierValue(`${nat}-${digits}`);
      }
    }

    if (qParams.name) {
      form.setValue("name", String(qParams.name), {
        shouldDirty: true,
        shouldValidate: true,
      });
    }

    if (qParams.date_of_birth) {
      form.setValue("age_or_dob", "dob", { shouldDirty: true });
      form.setValue("date_of_birth", String(qParams.date_of_birth), {
        shouldDirty: true,
      });
    }

    if (!qParams.name && digits.length >= 5 && digits.length <= 9) {
      lookupMutation.mutate({ nacionalidad: nat, cedula: digits });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [facility, qParams.cedula, qParams.name, qParams.date_of_birth]);

  const handleLookup = () => {
    const clean = cedulaDigits.replace(/\D/g, "");
    if (clean.length < 5 || clean.length > 9) {
      toast.error("Ingrese entre 5 y 9 dígitos para la cédula");
      return;
    }
    lookupMutation.mutate({ nacionalidad, cedula: clean });
  };

  const syncDigits = (nat: "V" | "E", digits: string) => {
    const bounded = digits.slice(0, 9);
    setCedulaDigits(bounded);
    setIdentifierValue(bounded ? `${nat}-${bounded}` : "");
  };

  const result = lookupMutation.data;

  return (
    <div className="space-y-2">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <label className="text-sm font-medium text-gray-900">
          Cédula de Identidad
        </label>

        <label className="flex items-center gap-2 text-sm text-gray-600 cursor-pointer select-none">
          <Checkbox
            checked={sinCedula}
            onCheckedChange={(checked) => {
              const next = !!checked;
              sinCedulaRef.current = next;
              setSinCedula(next);
              if (next) {
                setCedulaDigits("");
                setIdentifierValue("");
                lookupMutation.reset();
              }
            }}
          />
          <span>Menor sin cédula / Indocumentado</span>
        </label>
      </div>

      {!sinCedula && (
        <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
          <div className="flex flex-1 items-center gap-2">
            <div
              role="group"
              aria-label="Nacionalidad"
              className="inline-flex h-9 shrink-0 items-center rounded-md border border-gray-200 bg-white p-0.5"
            >
              {(["V", "E"] as const).map((nat) => (
                <button
                  key={nat}
                  type="button"
                  onClick={() => {
                    setNacionalidad(nat);
                    if (cedulaDigits) {
                      setIdentifierValue(`${nat}-${cedulaDigits}`);
                    }
                  }}
                  className={cn(
                    "h-full px-3 rounded-sm text-sm font-medium transition-colors",
                    nacionalidad === nat
                      ? "bg-primary-600 text-white"
                      : "text-gray-600 hover:bg-gray-100",
                  )}
                >
                  {nat}-
                </button>
              ))}
            </div>

            <Input
              type="text"
              inputMode="numeric"
              placeholder="Número de cédula"
              value={cedulaDigits}
              onChange={(e) => {
                const raw = e.target.value.trim().toUpperCase();
                let nextNat = nacionalidad;
                if (raw.startsWith("E")) {
                  nextNat = "E";
                  setNacionalidad("E");
                } else if (raw.startsWith("V")) {
                  nextNat = "V";
                  setNacionalidad("V");
                }
                syncDigits(nextNat, raw.replace(/\D/g, ""));
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleLookup();
                }
              }}
              className="flex-1"
            />
          </div>

          <Button
            type="button"
            variant="outline"
            onClick={handleLookup}
            disabled={lookupMutation.isPending}
            className="gap-1.5"
          >
            <Search className="size-4" />
            {lookupMutation.isPending ? "Buscando..." : "Buscar"}
          </Button>
        </div>
      )}

      {result &&
        result.lookup_status === "found_local" &&
        result.existing_patient && (
          <div className="rounded-md border border-gray-200 bg-gray-50 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <UserCheck className="size-4 text-gray-700 shrink-0 mt-0.5" />
              <div className="text-sm">
                <p className="font-medium text-gray-900">
                  Paciente ya registrado: {result.existing_patient.name}
                </p>
                <p className="text-gray-600 text-xs">
                  {result.normalized_cedula}
                  {result.existing_patient.year_of_birth
                    ? ` · Año nac: ${result.existing_patient.year_of_birth}`
                    : ""}
                </p>
              </div>
            </div>
            {result.existing_patient.can_open_directly &&
              result.existing_patient.id && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    navigate(`/facility/${facilityId}/patients/home`, {
                      query: {
                        config: result.identifier.config_id || "",
                        value: result.normalized_cedula,
                        year_of_birth:
                          result.existing_patient?.year_of_birth?.toString() ||
                          "",
                        partial_id: result.existing_patient?.partial_id || "",
                      },
                    })
                  }
                >
                  Abrir ficha
                </Button>
              )}
          </div>
        )}
    </div>
  );
}
