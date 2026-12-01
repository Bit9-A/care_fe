import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArchiveX, ShieldAlert, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { InventoryRead } from "@/types/inventory/product/inventory";
import inventoryApi, {
  InventoryWriteOffRequest,
} from "@/types/inventory/product/inventoryApi";
import mutate from "@/Utils/request/mutate";

interface InventoryActionsProps {
  facilityId: string;
  locationId: string;
  inventory: InventoryRead;
}

export function InventoryRowActions({
  facilityId,
  locationId,
  inventory,
}: InventoryActionsProps) {
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<
    "quarantine" | "release" | "write_off" | null
  >(null);

  const [quarantineReason, setQuarantineReason] = useState("recalled");
  const [note, setNote] = useState("");
  const [writeOffQty, setWriteOffQty] = useState("1");
  const [writeOffCondition, setWriteOffCondition] =
    useState<InventoryWriteOffRequest["condition"]>("expired");

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["inventory"] });
  };

  const quarantineMutation = useMutation({
    mutationFn: mutate(inventoryApi.quarantine, {
      pathParams: {
        facilityId,
        locationId,
        inventoryItemId: inventory.id,
      },
    }),
    onSuccess: () => {
      toast.success("Lote puesto en cuarentena.");
      setMode(null);
      setNote("");
      invalidate();
    },
  });

  const releaseMutation = useMutation({
    mutationFn: mutate(inventoryApi.releaseQuarantine, {
      pathParams: {
        facilityId,
        locationId,
        inventoryItemId: inventory.id,
      },
    }),
    onSuccess: () => {
      toast.success("Cuarentena liberada. El lote vuelve a estar disponible.");
      setMode(null);
      setNote("");
      invalidate();
    },
  });

  const writeOffMutation = useMutation({
    mutationFn: mutate(inventoryApi.writeOff, {
      pathParams: { facilityId },
    }),
    onSuccess: () => {
      toast.success("Baja / merma registrada correctamente.");
      setMode(null);
      setNote("");
      invalidate();
    },
  });

  const isPending =
    quarantineMutation.isPending ||
    releaseMutation.isPending ||
    writeOffMutation.isPending;

  return (
    <div className="flex items-center gap-1 whitespace-nowrap">
      {inventory.status === "quarantined" ? (
        <Button
          variant="outline"
          size="sm"
          className="h-7 px-2 text-xs"
          onClick={() => setMode("release")}
          title="Liberar cuarentena"
        >
          <ShieldCheck className="size-3.5 mr-1 text-emerald-600" />
          Liberar
        </Button>
      ) : inventory.status === "active" ? (
        <Button
          variant="outline"
          size="sm"
          className="h-7 px-2 text-xs"
          onClick={() => setMode("quarantine")}
          title="Enviar lote a cuarentena"
        >
          <ShieldAlert className="size-3.5 mr-1 text-amber-600" />
          Cuarentena
        </Button>
      ) : null}

      {Number(inventory.net_content) > 0 && (
        <Button
          variant="outline"
          size="sm"
          className="h-7 px-2 text-xs"
          onClick={() => {
            setWriteOffQty("1");
            setMode("write_off");
          }}
          title="Registrar baja o merma"
        >
          <ArchiveX className="size-3.5 mr-1 text-red-600" />
          Baja
        </Button>
      )}

      <Dialog open={mode !== null} onOpenChange={(o) => !o && setMode(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {mode === "quarantine" && "Enviar lote a cuarentena"}
              {mode === "release" && "Liberar lote de cuarentena"}
              {mode === "write_off" && "Registrar baja / merma de inventario"}
            </DialogTitle>
            <DialogDescription>
              {inventory.product.product_knowledge.name} — Lote:{" "}
              {inventory.product.batch?.lot_number || "S/N"} (Existencia:{" "}
              {inventory.net_content})
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            {mode === "quarantine" && (
              <div className="space-y-2">
                <Label>Motivo de cuarentena</Label>
                <Select
                  value={quarantineReason}
                  onValueChange={setQuarantineReason}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="recalled">
                      Alerta sanitaria / Retiro MPPS
                    </SelectItem>
                    <SelectItem value="expired">Lote vencido</SelectItem>
                    <SelectItem value="damaged">
                      Empaque o cadena de frío comprometida
                    </SelectItem>
                    <SelectItem value="investigation">
                      En revisión de calidad
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}

            {mode === "write_off" && (
              <>
                <div className="space-y-2">
                  <Label>Cantidad a dar de baja</Label>
                  <Input
                    type="number"
                    min={1}
                    max={Number(inventory.net_content)}
                    value={writeOffQty}
                    onChange={(e) => setWriteOffQty(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Motivo de baja / merma</Label>
                  <Select
                    value={writeOffCondition}
                    onValueChange={(v) =>
                      setWriteOffCondition(
                        v as InventoryWriteOffRequest["condition"],
                      )
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="expired">Vencido</SelectItem>
                      <SelectItem value="broken">Rotura / Deterioro</SelectItem>
                      <SelectItem value="damaged">Dañado</SelectItem>
                      <SelectItem value="lost">Extravío / Merma</SelectItem>
                      <SelectItem value="recalled">
                        Retirado por autoridad sanitaria
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </>
            )}

            <div className="space-y-2">
              <Label>Observación / Acta</Label>
              <Textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Detalle opcional para auditoría..."
              />
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setMode(null)}
              disabled={isPending}
            >
              Cancelar
            </Button>
            <Button
              variant={mode === "release" ? "primary" : "destructive"}
              disabled={isPending}
              onClick={() => {
                if (mode === "quarantine") {
                  quarantineMutation.mutate({
                    reason: quarantineReason,
                    note: note || undefined,
                  });
                } else if (mode === "release") {
                  releaseMutation.mutate({ note: note || undefined });
                } else if (mode === "write_off") {
                  writeOffMutation.mutate({
                    inventory_item: inventory.id,
                    quantity: writeOffQty,
                    condition: writeOffCondition,
                    note: note || undefined,
                  });
                }
              }}
            >
              Confirmar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
