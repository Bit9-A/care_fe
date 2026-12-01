import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArchiveX,
  Eye,
  MoreVertical,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { navigate } from "raviger";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
  unitLabel?: string;
}

export function InventoryRowActions({
  facilityId,
  locationId,
  inventory,
  unitLabel = "unidades",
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

  const maxQty = Number(inventory.net_content || 0);
  const parsedQty = Number(writeOffQty);
  const isWriteOffValid =
    !Number.isNaN(parsedQty) && parsedQty >= 1 && parsedQty <= maxQty;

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
      toast.success("Lote bloqueado en cuarentena.");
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
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="size-8"
            aria-label="Acciones del lote"
          >
            <MoreVertical className="size-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuItem
            onSelect={() =>
              navigate(
                `/facility/${facilityId}/settings/product/${inventory.product.id}`,
              )
            }
          >
            <Eye className="size-4 mr-2 text-gray-500" />
            Ver detalle del lote
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          {inventory.status === "quarantined" ? (
            <DropdownMenuItem onSelect={() => setMode("release")}>
              <ShieldCheck className="size-4 mr-2 text-emerald-600" />
              Desbloquear lote (Liberar)
            </DropdownMenuItem>
          ) : inventory.status === "active" ? (
            <DropdownMenuItem onSelect={() => setMode("quarantine")}>
              <ShieldAlert className="size-4 mr-2 text-amber-600" />
              Bloquear lote (Cuarentena)
            </DropdownMenuItem>
          ) : null}
          {maxQty > 0 && (
            <DropdownMenuItem
              className="text-red-600 focus:text-red-600"
              onSelect={() => {
                setWriteOffQty("1");
                setMode("write_off");
              }}
            >
              <ArchiveX className="size-4 mr-2" />
              Registrar baja / merma
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={mode !== null} onOpenChange={(o) => !o && setMode(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {mode === "quarantine" && "Bloquear lote (Cuarentena)"}
              {mode === "release" && "Desbloquear lote de cuarentena"}
              {mode === "write_off" && "Registrar baja / merma de inventario"}
            </DialogTitle>
            <DialogDescription>
              {inventory.product.product_knowledge.name} — Lote:{" "}
              {inventory.product.batch?.lot_number || "S/N"} (Existencia:{" "}
              {Number.isInteger(maxQty) ? maxQty : maxQty.toFixed(2)}{" "}
              {unitLabel})
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            {mode === "quarantine" && (
              <div className="space-y-2">
                <Label>Motivo de bloqueo (cuarentena)</Label>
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
                  <div className="flex items-center justify-between">
                    <Label>Cantidad a dar de baja ({unitLabel})</Label>
                    <Button
                      type="button"
                      variant="link"
                      size="sm"
                      className="h-auto p-0 text-xs"
                      onClick={() =>
                        setWriteOffQty(
                          String(
                            Number.isInteger(maxQty)
                              ? maxQty
                              : Math.floor(maxQty),
                          ),
                        )
                      }
                    >
                      Todo el lote ({Number.isInteger(maxQty) ? maxQty : maxQty})
                    </Button>
                  </div>
                  <Input
                    type="number"
                    min={1}
                    max={maxQty}
                    value={writeOffQty}
                    onChange={(e) => setWriteOffQty(e.target.value)}
                  />
                  {!isWriteOffValid && (
                    <p className="text-xs text-red-600">
                      Ingrese una cantidad entre 1 y {maxQty}.
                    </p>
                  )}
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
              disabled={
                isPending || (mode === "write_off" && !isWriteOffValid)
              }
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
    </>
  );
}
