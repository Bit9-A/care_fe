import { useMutation } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Search, UserCheck } from "lucide-react";
import { navigate, useQueryParams } from "raviger";
import { useEffect, useState } from "react";
import { UseFormReturn } from "react-hook-form";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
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

  const setIdentifierValue = (value: string) => {
    if (!facility) return;
    const reqIdx = facility.patient_instance_identifier_configs
      .filter((c) => !c.config.auto_maintained && c.config.required)
      .findIndex((c) => c.config.system === CEDULA_SYSTEM);
    if (reqIdx >= 0) {
      form.setValue(`required_identifiers.${reqIdx}.value`, value, {
        shouldDirty: true,
        shouldValidate: true,
      });
      return;
    }

    const optIdx = facility.patient_instance_identifier_configs
      .filter((c) => !c.config.auto_maintained && !c.config.required)
      .findIndex((c) => c.config.system === CEDULA_SYSTEM);
    if (optIdx >= 0) {
      form.setValue(`optional_identifiers.${optIdx}.value`, value, {
        shouldDirty: true,
      });
    }
  };

  useEffect(() => {
    if (!facility) return;
    if (qParams.cedula) {
      const raw = String(qParams.cedula).trim().toUpperCase();
      const nat = raw.startsWith("E") ? "E" : "V";
      const digits = raw.replace(/\D/g, "");
      if (digits) {
        setNacionalidad(nat);
        setCedulaDigits(digits);
        setIdentifierValue(`${nat}-${digits}`);
      }
    }
    if (qParams.name && !form.getValues("name")) {
      form.setValue("name", String(qParams.name), {
        shouldDirty: true,
        shouldValidate: true,
      });
    }
    if (qParams.dob && !form.getValues("date_of_birth")) {
      form.setValue("age_or_dob", "dob", { shouldDirty: true });
      form.setValue("date_of_birth", String(qParams.dob), {
        shouldDirty: true,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [facility, qParams.cedula, qParams.name, qParams.dob]);

  const lookupMutation = useMutation<
    CedulaLookupResponse,
    Error,
    CedulaLookupRequest
  >({
    mutationFn: (body) => mutate(patientApi.cedulaLookup)(body),
    onSuccess: (res) => {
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
        toast.success("Datos encontrados en el padrón nacional");
      } else if (res.lookup_status === "found_local") {
        toast.warning("Este paciente ya se encuentra registrado en el sistema");
      } else {
        toast.info(res.message);
      }
    },
    onError: (err: Error) => {
      toast.error(err.message || "No se pudo consultar la cédula");
    },
  });

  const handleLookup = () => {
    const clean = cedulaDigits.replace(/\D/g, "");
    if (clean.length < 5 || clean.length > 9) {
      toast.error("Ingrese entre 5 y 9 dígitos para la cédula");
      return;
    }
    lookupMutation.mutate({ nacionalidad, cedula: clean });
  };

  const syncDigits = (nat: "V" | "E", digits: string) => {
    setCedulaDigits(digits);
    setIdentifierValue(digits ? `${nat}-${digits}` : "");
  };

  const result = lookupMutation.data;

  return (
    <div className="rounded-md border border-blue-100 bg-blue-50/40 p-4 space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <label className="text-sm font-semibold text-gray-900">
            Cédula de Identidad
          </label>
          <p className="text-xs text-gray-500">
            Consulta el padrón nacional para autocompletar nombres y evitar duplicados.
          </p>
        </div>

        <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer select-none">
          <Checkbox
            checked={sinCedula}
            onCheckedChange={(checked) => {
              const next = !!checked;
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
              className="inline-flex h-10 shrink-0 items-center rounded-md border border-gray-300 bg-white p-0.5 shadow-xs"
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
                    "h-full px-3 rounded-sm text-sm font-semibold transition-colors",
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
              placeholder="Ej: 31060856"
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
              className="h-10 flex-1 bg-white"
              maxLength={9}
            />
          </div>

          <Button
            type="button"
            variant="outline"
            onClick={handleLookup}
            disabled={lookupMutation.isPending}
            className="h-10 gap-1.5 bg-white"
          >
            <Search className="size-4" />
            {lookupMutation.isPending ? "Consultando..." : "Consultar Padrón"}
          </Button>
        </div>
      )}

      {result && result.lookup_status === "found_local" && result.existing_patient && (
        <div className="rounded-md border border-amber-300 bg-amber-50 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <UserCheck className="size-5 text-amber-700 shrink-0 mt-0.5" />
            <div className="text-sm">
              <p className="font-semibold text-amber-900">
                Paciente ya registrado: {result.existing_patient.name}
              </p>
              <p className="text-amber-800 text-xs">
                Cédula {result.normalized_cedula}
                {result.existing_patient.year_of_birth
                  ? ` · Año nac: ${result.existing_patient.year_of_birth}`
                  : ""}
                {result.existing_patient.phone_number_masked
                  ? ` · Tel: ${result.existing_patient.phone_number_masked}`
                  : ""}
              </p>
            </div>
          </div>
          {result.existing_patient.can_open_directly &&
            result.existing_patient.id && (
              <Button
                type="button"
                size="sm"
                onClick={() =>
                  navigate(`/facility/${facilityId}/patients/home`, {
                    query: {
                      config: result.identifier.config_id || "",
                      value: result.normalized_cedula,
                      year_of_birth:
                        result.existing_patient?.year_of_birth?.toString() || "",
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

      {result && result.lookup_status === "found_external" && (
        <div className="rounded-md border border-green-200 bg-green-50 p-3 flex items-start gap-2.5">
          <CheckCircle2 className="size-5 text-green-700 shrink-0 mt-0.5" />
          <div className="text-sm space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <Badge variant="primary">Verificado en Padrón</Badge>
              <span className="font-medium text-green-900">
                {result.normalized_cedula}
              </span>
            </div>
            <p className="text-xs text-green-800">
              Nombres autocompletados. Complete{" "}
              <strong>fecha de nacimiento, sexo, teléfono y dirección</strong>.
            </p>
          </div>
        </div>
      )}

      {result &&
        (result.lookup_status === "not_found" ||
          result.lookup_status === "external_unavailable") && (
          <div className="rounded-md border border-gray-200 bg-white p-3 flex items-start gap-2.5">
            <AlertTriangle className="size-4 text-gray-600 shrink-0 mt-0.5" />
            <p className="text-xs text-gray-700">
              {result.message} Puede continuar llenando el formulario manualmente.
            </p>
          </div>
        )}
    </div>
  );
}
