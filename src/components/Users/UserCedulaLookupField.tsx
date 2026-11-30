import { useMutation } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Search, UserCheck } from "lucide-react";
import { useState } from "react";
import { UseFormReturn } from "react-hook-form";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

import mutate from "@/Utils/request/mutate";
import userApi, {
  UserCedulaLookupRequest,
  UserCedulaLookupResponse,
} from "@/types/user/userApi";

interface UserCedulaLookupFieldProps {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  form: UseFormReturn<any>;
}

export function UserCedulaLookupField({ form }: UserCedulaLookupFieldProps) {
  const [nacionalidad, setNacionalidad] = useState<"V" | "E">("V");
  const [cedulaDigits, setCedulaDigits] = useState("");

  const lookupMutation = useMutation<
    UserCedulaLookupResponse,
    Error,
    UserCedulaLookupRequest
  >({
    mutationFn: (body) => mutate(userApi.cedulaLookup)(body),
    onSuccess: (res) => {
      form.setValue("cedula", res.normalized_cedula, {
        shouldDirty: true,
        shouldValidate: true,
      });

      if (res.lookup_status === "found_external" && res.prefill) {
        form.setValue("first_name", res.prefill.first_name, {
          shouldDirty: true,
          shouldValidate: true,
        });
        form.setValue("last_name", res.prefill.last_name, {
          shouldDirty: true,
          shouldValidate: true,
        });
        if (!form.getValues("username")) {
          form.setValue(
            "username",
            `${res.nacionalidad.toLowerCase()}${res.cedula_number}`,
            { shouldDirty: true, shouldValidate: true },
          );
        }
        toast.success("Identidad verificada en el padrón nacional");
      } else if (
        res.lookup_status === "found_local" ||
        res.lookup_status === "found_deleted_local"
      ) {
        toast.warning(res.message);
      } else {
        toast.error(res.message);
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
    form.setValue("cedula", digits ? `${nat}-${digits}` : "", {
      shouldDirty: true,
      shouldValidate: true,
    });
  };

  const result = lookupMutation.data;

  return (
    <div className="rounded-md border border-blue-100 bg-blue-50/40 p-4 space-y-3">
      <div>
        <label className="text-sm font-semibold text-gray-900">
          Cédula de Identidad <span className="text-red-500">*</span>
        </label>
        <p className="text-xs text-gray-500">
          Verificación obligatoria contra el padrón nacional para médicos y personal de salud.
        </p>
      </div>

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
                    form.setValue("cedula", `${nat}-${cedulaDigits}`, {
                      shouldDirty: true,
                      shouldValidate: true,
                    });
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
          {lookupMutation.isPending ? "Verificando..." : "Consultar Padrón"}
        </Button>
      </div>

      {result && result.lookup_status === "found_local" && result.existing_user && (
        <div className="rounded-md border border-amber-300 bg-amber-50 p-3 flex items-start gap-2.5">
          <UserCheck className="size-5 text-amber-700 shrink-0 mt-0.5" />
          <div className="text-sm">
            <p className="font-semibold text-amber-900">
              Usuario ya registrado: {result.existing_user.first_name}{" "}
              {result.existing_user.last_name} (@{result.existing_user.username})
            </p>
            <p className="text-amber-800 text-xs">
              Cédula {result.normalized_cedula}
              {result.existing_user.mpps_code
                ? ` · MPPS ${result.existing_user.mpps_code}`
                : ""}
            </p>
          </div>
        </div>
      )}

      {result && result.lookup_status === "found_external" && (
        <div className="rounded-md border border-green-200 bg-green-50 p-3 flex items-start gap-2.5">
          <CheckCircle2 className="size-5 text-green-700 shrink-0 mt-0.5" />
          <div className="text-sm space-y-0.5">
            <div className="flex items-center gap-2">
              <Badge variant="primary">Identidad Verificada</Badge>
              <span className="font-medium text-green-900">
                {result.normalized_cedula}
              </span>
            </div>
            <p className="text-xs text-green-800">
              Nombres y apellidos autocompletados desde el padrón nacional.
            </p>
          </div>
        </div>
      )}

      {result &&
        (result.lookup_status === "not_found" ||
          result.lookup_status === "found_deleted_local" ||
          result.lookup_status === "external_unavailable") && (
          <div className="rounded-md border border-red-200 bg-red-50 p-3 flex items-start gap-2.5">
            <AlertTriangle className="size-4 text-red-700 shrink-0 mt-0.5" />
            <p className="text-xs text-red-800">{result.message}</p>
          </div>
        )}
    </div>
  );
}
