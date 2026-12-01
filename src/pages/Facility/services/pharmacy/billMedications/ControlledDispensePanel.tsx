import { useQuery } from "@tanstack/react-query";
import { ShieldAlert } from "lucide-react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import facilityApi from "@/types/facility/facilityApi";
import query from "@/Utils/request/query";

export interface ControlledMetadata {
  retained_prescription_number: string;
  recipient_name: string;
  recipient_cedula_prefix: "V" | "E";
  recipient_cedula_number: string;
  prescriber: string;
}

interface ControlledDispensePanelProps {
  facilityId: string;
  value: ControlledMetadata;
  onChange: (next: ControlledMetadata) => void;
}

export function ControlledDispensePanel({
  facilityId,
  value,
  onChange,
}: ControlledDispensePanelProps) {
  const { data: usersData } = useQuery({
    queryKey: ["facility_users_controlled", facilityId],
    queryFn: query(facilityApi.getUsers, {
      pathParams: { facilityId },
      queryParams: { limit: 100 },
    }),
  });

  const users = usersData?.results ?? [];

  return (
    <div className="my-4 rounded-lg border border-purple-300 bg-purple-50/70 p-4 space-y-4">
      <div className="flex items-center gap-2 text-purple-900 font-semibold">
        <ShieldAlert className="size-5 text-purple-700" />
        <span>
          Control Sanitario MPPS — Medicamento Psicotrópico / Estupefaciente
        </span>
      </div>
      <p className="text-xs text-purple-800">
        Obligatorio para el Libro Oficial MPPS. Verifique el récipe retenido,
        el médico prescriptor y la cédula de quien retira.
      </p>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <Label>Nro. de Récipe Retenido *</Label>
          <Input
            value={value.retained_prescription_number}
            onChange={(e) =>
              onChange({
                ...value,
                retained_prescription_number: e.target.value,
              })
            }
            placeholder="Ej: REC-2026-00145"
          />
        </div>

        <div className="space-y-1.5">
          <Label>Médico Prescriptor (con MPPS) *</Label>
          <Select
            value={value.prescriber}
            onValueChange={(prescriber) => onChange({ ...value, prescriber })}
          >
            <SelectTrigger className="bg-white">
              <SelectValue placeholder="Seleccione el médico prescriptor..." />
            </SelectTrigger>
            <SelectContent>
              {users.map((u) => (
                <SelectItem key={u.id} value={u.id}>
                  {`${u.first_name || ""} ${u.last_name || ""}`.trim() ||
                    u.username}{" "}
                  {u.mpps_code ? `— MPPS: ${u.mpps_code}` : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label>Nombre de quien retira *</Label>
          <Input
            value={value.recipient_name}
            onChange={(e) =>
              onChange({ ...value, recipient_name: e.target.value })
            }
            placeholder="Nombre y apellido de quien retira"
          />
        </div>

        <div className="space-y-1.5">
          <Label>Cédula de quien retira *</Label>
          <div className="flex gap-2">
            <Select
              value={value.recipient_cedula_prefix}
              onValueChange={(v) =>
                onChange({
                  ...value,
                  recipient_cedula_prefix: v as "V" | "E",
                })
              }
            >
              <SelectTrigger className="w-20 bg-white">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="V">V-</SelectItem>
                <SelectItem value="E">E-</SelectItem>
              </SelectContent>
            </Select>
            <Input
              value={value.recipient_cedula_number}
              onChange={(e) =>
                onChange({
                  ...value,
                  recipient_cedula_number: e.target.value.replace(/\D/g, ""),
                })
              }
              placeholder="Ej: 18456789"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
