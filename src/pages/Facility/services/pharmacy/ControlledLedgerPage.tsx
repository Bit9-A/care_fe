import careConfig from "@careConfig";
import { useQuery } from "@tanstack/react-query";
import { Download, ShieldAlert } from "lucide-react";
import { useState } from "react";

import Page from "@/components/Common/Page";
import { TableSkeleton } from "@/components/Common/SkeletonLoading";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/Common/Table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import inventoryApi from "@/types/inventory/product/inventoryApi";
import query from "@/Utils/request/query";
import { makeHeaders } from "@/Utils/request/utils";

interface ControlledLedgerPageProps {
  facilityId: string;
  locationId: string;
}

export function ControlledLedgerPage({
  facilityId,
  locationId,
}: ControlledLedgerPageProps) {
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const { data, isLoading } = useQuery({
    queryKey: ["controlled_ledger", facilityId, locationId, dateFrom, dateTo],
    queryFn: query(inventoryApi.controlledLedger, {
      pathParams: { facilityId },
      queryParams: {
        location: locationId,
        ...(dateFrom ? { date_from: dateFrom } : {}),
        ...(dateTo ? { date_to: dateTo } : {}),
      },
    }),
  });

  const handleExportCsv = async () => {
    const params = new URLSearchParams({
      location: locationId,
      export: "csv",
    });
    if (dateFrom) params.set("date_from", dateFrom);
    if (dateTo) params.set("date_to", dateTo);

    const url = `${careConfig.apiUrl}/api/v1/facility/${facilityId}/controlled_ledger/?${params.toString()}`;
    const res = await fetch(url, { headers: makeHeaders(false) });
    if (!res.ok) return;
    const blob = await res.blob();
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "libro_psicotropicos_mpps.csv";
    link.click();
    URL.revokeObjectURL(link.href);
  };

  return (
    <Page
      title="Libro de Psicotrópicos y Estupefacientes (MPPS)"
      options={
        <Button variant="outline" onClick={handleExportCsv}>
          <Download className="size-4 mr-2" />
          Exportar CSV (MPPS)
        </Button>
      }
    >
      <div className="space-y-6">
        {data?.stock_summary && data.stock_summary.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {data.stock_summary.map((item) => (
              <div
                key={item.product_knowledge_id}
                className="rounded-lg border border-purple-200 bg-purple-50/50 p-3"
              >
                <div className="text-xs font-medium text-purple-700 uppercase">
                  {item.control_type}
                </div>
                <div className="font-semibold text-gray-900 mt-0.5">
                  {item.medication_name}
                </div>
                <div className="text-lg font-bold text-purple-900 mt-1">
                  Saldo actual: {Number(item.total_stock)}
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-end gap-4 rounded-lg border bg-white p-4">
          <div className="space-y-1">
            <Label className="text-xs">Desde</Label>
            <Input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Hasta</Label>
            <Input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
            />
          </div>
          {(dateFrom || dateTo) && (
            <Button
              variant="ghost"
              onClick={() => {
                setDateFrom("");
                setDateTo("");
              }}
            >
              Limpiar fechas
            </Button>
          )}
        </div>

        {isLoading ? (
          <TableSkeleton count={5} />
        ) : !data?.entries?.length ? (
          <EmptyState
            icon={<ShieldAlert className="text-purple-600 size-6" />}
            title="Sin movimientos controlados"
            description="Aún no se han dispensado medicamentos psicotrópicos o estupefacientes en esta ubicación."
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Fecha</TableHead>
                <TableHead>Récipe Retenido</TableHead>
                <TableHead>Medicamento / Lote</TableHead>
                <TableHead>Cant.</TableHead>
                <TableHead>Paciente</TableHead>
                <TableHead>Quien Retira</TableHead>
                <TableHead>Médico Prescriptor (MPPS)</TableHead>
                <TableHead>Despachado Por</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.entries.map((entry) => (
                <TableRow key={entry.id}>
                  <TableCell className="whitespace-nowrap text-xs">
                    {new Date(entry.created_date).toLocaleString()}
                  </TableCell>
                  <TableCell className="font-mono font-semibold">
                    {entry.retained_prescription_number}
                  </TableCell>
                  <TableCell>
                    <div className="font-medium">{entry.medication_name}</div>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <Badge variant="purple" className="text-[10px]">
                        {entry.control_type}
                      </Badge>
                      {entry.lot_number && (
                        <span className="text-xs text-gray-500">
                          Lote: {entry.lot_number}
                        </span>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="font-semibold">
                    {entry.quantity}
                  </TableCell>
                  <TableCell>{entry.patient_name}</TableCell>
                  <TableCell>
                    <div>{entry.recipient_name}</div>
                    <div className="text-xs text-gray-500 font-mono">
                      {entry.recipient_cedula}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div>{entry.prescriber_name}</div>
                    <div className="text-xs text-gray-500">
                      MPPS: {entry.prescriber_mpps || "S/N"}
                    </div>
                  </TableCell>
                  <TableCell>{entry.dispensed_by || "-"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>
    </Page>
  );
}
