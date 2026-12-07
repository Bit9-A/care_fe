import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, PackagePlus, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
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
import { cn } from "@/lib/utils";

import mutate from "@/Utils/request/mutate";
import { ProductKnowledgeSelect } from "@/pages/Facility/services/inventory/ProductKnowledgeSelect";
import inventoryApi, {
  QuickReceiveItemRequest,
  QuickReceiveResponse,
} from "@/types/inventory/product/inventoryApi";
import {
  ProductKnowledgeBase,
  ProductKnowledgeType,
} from "@/types/inventory/productKnowledge/productKnowledge";

const SUPPLIER_PRESETS = [
  "SEFAR",
  "Corposalud",
  "MPPS",
  "Donación",
  "Carga Inicial",
];

const PRODUCT_TYPE_LABELS: Record<ProductKnowledgeType, string> = {
  [ProductKnowledgeType.medication]: "Medicamento",
  [ProductKnowledgeType.consumable]: "Insumo médico",
  [ProductKnowledgeType.nutritional_product]: "Nutricional",
};

const UNIT_ES: Record<string, string> = {
  tablets: "tabletas",
  tablet: "tableta",
  count: "unidades",
  unit: "unidad",
  capsule: "cápsula",
  capsules: "cápsulas",
  vial: "vial",
  ampoule: "ampolla",
  bottle: "frasco",
  sachet: "sobre",
  roll: "rollo",
};

function getUnitEs(raw?: string | null): string {
  if (!raw) return "unidades";
  const key = raw.toLowerCase();
  return UNIT_ES[key] || raw;
}

interface QuickReceiveLine {
  id: string;
  productKnowledge?: ProductKnowledgeBase;
  entryMode: "units" | "packs";
  quantity: string;
  packQuantity: string;
  packSize: string;
  lotNumber: string;
  expirationDate: string;
  noExpiry: boolean;
}

const createEmptyLine = (): QuickReceiveLine => ({
  id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  productKnowledge: undefined,
  entryMode: "units",
  quantity: "",
  packQuantity: "1",
  packSize: "",
  lotNumber: "",
  expirationDate: "",
  noExpiry: false,
});

interface QuickReceiveDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  facilityId: string;
  locationId: string;
  onSuccess?: () => void;
}

export function QuickReceiveDialog({
  open,
  onOpenChange,
  facilityId,
  locationId,
  onSuccess,
}: QuickReceiveDialogProps) {
  const queryClient = useQueryClient();
  const [lines, setLines] = useState<QuickReceiveLine[]>([createEmptyLine()]);
  const [supplierName, setSupplierName] = useState<string>("");
  const [note, setNote] = useState<string>("");

  const resetForm = () => {
    setLines([createEmptyLine()]);
    setSupplierName("");
    setNote("");
  };

  const updateLine = (id: string, patch: Partial<QuickReceiveLine>) => {
    setLines((prev) =>
      prev.map((line) => (line.id === id ? { ...line, ...patch } : line)),
    );
  };

  const removeLine = (id: string) => {
    setLines((prev) => (prev.length > 1 ? prev.filter((l) => l.id !== id) : prev));
  };

  const { mutate: submitQuickReceive, isPending } = useMutation({
    mutationFn: mutate(inventoryApi.quickReceive, {
      pathParams: { facilityId },
    }),
    onSuccess: (res: QuickReceiveResponse) => {
      toast.success(
        `Ingreso registrado: ${res.items_count} ${res.items_count === 1 ? "producto cargado" : "productos cargados"} en existencias.`,
      );
      queryClient.invalidateQueries({
        queryKey: ["inventory", facilityId],
      });
      queryClient.invalidateQueries({
        queryKey: ["inventoryItems", facilityId],
      });
      queryClient.invalidateQueries({
        queryKey: ["dispensableItems", facilityId],
      });
      queryClient.invalidateQueries({
        queryKey: ["expiredItems", facilityId],
      });
      queryClient.invalidateQueries({
        queryKey: ["controlled_ledger", facilityId],
      });
      queryClient.invalidateQueries({
        queryKey: ["products", facilityId],
      });
      queryClient.invalidateQueries({
        queryKey: ["deliveryOrders"],
      });
      resetForm();
      onOpenChange(false);
      onSuccess?.();
    },
  });

  const handleSubmit = () => {
    if (!supplierName.trim()) {
      toast.error("Selecciona o indica el origen / proveedor del ingreso.");
      return;
    }

    const todayStr = new Date().toISOString().slice(0, 10);
    const items: QuickReceiveItemRequest[] = [];

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const idx = i + 1;
      if (!line.productKnowledge) {
        toast.error(`Ítem #${idx}: selecciona un medicamento o insumo.`);
        return;
      }

      const isMedication =
        line.productKnowledge.product_type === ProductKnowledgeType.medication;

      if (isMedication) {
        if (!line.lotNumber.trim()) {
          toast.error(
            `Ítem #${idx} (${line.productKnowledge.name}): el lote es obligatorio para medicamentos.`,
          );
          return;
        }
        if (!line.expirationDate) {
          toast.error(
            `Ítem #${idx} (${line.productKnowledge.name}): la fecha de vencimiento es obligatoria para medicamentos.`,
          );
          return;
        }
      }

      if (!line.noExpiry && line.expirationDate && line.expirationDate < todayStr) {
        toast.error(
          `Ítem #${idx} (${line.productKnowledge.name}): la fecha de vencimiento ya pasó. Verifica la fecha.`,
        );
        return;
      }

      if (line.entryMode === "units") {
        const qty = Number(line.quantity);
        if (!Number.isInteger(qty) || qty <= 0) {
          toast.error(
            `Ítem #${idx} (${line.productKnowledge.name}): ingresa una cantidad entera mayor a 0.`,
          );
          return;
        }
        items.push({
          product_knowledge: line.productKnowledge.id,
          quantity: qty,
          lot_number: line.noExpiry ? null : line.lotNumber.trim() || null,
          expiration_date: line.noExpiry ? null : line.expirationDate || null,
        });
      } else {
        const packs = Number(line.packQuantity);
        const size = Number(line.packSize);
        if (
          !Number.isInteger(packs) ||
          packs < 1 ||
          !Number.isInteger(size) ||
          size < 1
        ) {
          toast.error(
            `Ítem #${idx} (${line.productKnowledge.name}): indica cajas y unidades por caja válidas.`,
          );
          return;
        }
        items.push({
          product_knowledge: line.productKnowledge.id,
          pack_quantity: packs,
          pack_size: size,
          lot_number: line.noExpiry ? null : line.lotNumber.trim() || null,
          expiration_date: line.noExpiry ? null : line.expirationDate || null,
        });
      }
    }

    submitQuickReceive({
      location: locationId,
      supplier_name: supplierName.trim() || null,
      note: note.trim() || null,
      items,
    });
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && isPending) return;
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <PackagePlus className="size-5 text-emerald-700" />
            Ingreso rápido de existencias
          </DialogTitle>
          <DialogDescription>
            Registra la entrada directa al inventario sin crear órdenes en
            borrador.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5 py-2">
          {/* Paso 1 y 2: Ítems */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                1. Productos y cantidades
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 gap-1 text-xs"
                onClick={() => setLines((prev) => [...prev, createEmptyLine()])}
              >
                <Plus className="size-3.5" />
                Agregar otro ítem
              </Button>
            </div>

            {lines.map((line, index) => {
              const pk = line.productKnowledge;
              const isMedication =
                pk?.product_type === ProductKnowledgeType.medication;
              const unitName = getUnitEs(pk?.base_unit?.display);
              const totalFromPacks =
                (Number(line.packQuantity) || 0) * (Number(line.packSize) || 0);

              return (
                <div
                  key={line.id}
                  className="rounded-lg border border-gray-200 bg-gray-50/60 p-3.5 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-gray-600">
                      Ítem #{index + 1}
                    </span>
                    {lines.length > 1 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label={`Eliminar ítem ${index + 1}`}
                        className="h-7 px-2 text-red-600 hover:text-red-700 hover:bg-red-50"
                        onClick={() => removeLine(line.id)}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs">
                      Buscar por nombre, concentración o código
                    </Label>
                    <ProductKnowledgeSelect
                      value={pk}
                      onChange={(selected) => {
                        const isNonMed =
                          selected &&
                          selected.product_type !==
                            ProductKnowledgeType.medication;
                        updateLine(line.id, {
                          productKnowledge: selected,
                          noExpiry: isNonMed ? line.noExpiry : false,
                        });
                      }}
                      placeholder="Ej: Omeprazol, 20 mg, A02-1 o Algodón..."
                      disableFavorites
                      className="w-full bg-white"
                    />
                  </div>

                  {pk && (
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <Badge variant="secondary" className="text-[11px]">
                        {PRODUCT_TYPE_LABELS[pk.product_type] || pk.product_type}
                      </Badge>
                      {pk.concentration && (
                        <Badge variant="outline" className="text-[11px]">
                          {pk.concentration}
                        </Badge>
                      )}
                      {(pk.presentation || pk.spec_value) && (
                        <Badge variant="outline" className="text-[11px]">
                          {pk.presentation || pk.spec_value}
                        </Badge>
                      )}
                      {(pk.alternate_identifier || pk.code?.code) && (
                        <span className="font-mono text-[11px] text-gray-500">
                          Cód: {pk.alternate_identifier || pk.code?.code}
                        </span>
                      )}
                    </div>
                  )}

                  {/* Modo de cantidad */}
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                    <div className="sm:col-span-5 space-y-1.5">
                      <Label className="text-xs">Modo de ingreso</Label>
                      <div className="grid grid-cols-2 gap-1 rounded-md bg-white p-1 border border-gray-200">
                        <button
                          type="button"
                          aria-pressed={line.entryMode === "units"}
                          onClick={() =>
                            updateLine(line.id, { entryMode: "units" })
                          }
                          className={cn(
                            "rounded px-2 py-1 text-xs font-medium transition-colors",
                            line.entryMode === "units"
                              ? "bg-emerald-600 text-white"
                              : "text-gray-600 hover:bg-gray-100",
                          )}
                        >
                          Unidades
                        </button>
                        <button
                          type="button"
                          aria-pressed={line.entryMode === "packs"}
                          onClick={() =>
                            updateLine(line.id, { entryMode: "packs" })
                          }
                          className={cn(
                            "rounded px-2 py-1 text-xs font-medium transition-colors",
                            line.entryMode === "packs"
                              ? "bg-emerald-600 text-white"
                              : "text-gray-600 hover:bg-gray-100",
                          )}
                        >
                          Por cajas
                        </button>
                      </div>
                    </div>

                    {line.entryMode === "units" ? (
                      <div className="sm:col-span-7 space-y-1.5">
                        <Label className="text-xs">
                          Cantidad total ({unitName}) *
                        </Label>
                        <Input
                          type="number"
                          min={1}
                          step="1"
                          placeholder="Ej: 100"
                          value={line.quantity}
                          onChange={(e) =>
                            updateLine(line.id, { quantity: e.target.value })
                          }
                          className="bg-white h-9"
                        />
                      </div>
                    ) : (
                      <>
                        <div className="sm:col-span-3 space-y-1.5">
                          <Label className="text-xs">Cajas / Bultos *</Label>
                          <Input
                            type="number"
                            min={1}
                            step="1"
                            placeholder="Ej: 5"
                            value={line.packQuantity}
                            onChange={(e) =>
                              updateLine(line.id, {
                                packQuantity: e.target.value,
                              })
                            }
                            className="bg-white h-9"
                          />
                        </div>
                        <div className="sm:col-span-4 space-y-1.5">
                          <Label className="text-xs">
                            Unid. por caja *{" "}
                            {totalFromPacks > 0 && (
                              <span className="text-emerald-700 font-semibold">
                                (= {totalFromPacks} {unitName})
                              </span>
                            )}
                          </Label>
                          <Input
                            type="number"
                            min={1}
                            step="1"
                            placeholder="Ej: 30"
                            value={line.packSize}
                            onChange={(e) =>
                              updateLine(line.id, { packSize: e.target.value })
                            }
                            className="bg-white h-9"
                          />
                        </div>
                      </>
                    )}
                  </div>

                  {/* Lote y Vencimiento */}
                  <div className="space-y-2">
                    {pk && !isMedication && (
                      <label className="inline-flex items-center gap-2 text-xs text-gray-600 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={line.noExpiry}
                          onChange={(e) =>
                            updateLine(line.id, {
                              noExpiry: e.target.checked,
                              ...(e.target.checked
                                ? { lotNumber: "", expirationDate: "" }
                                : {}),
                            })
                          }
                          className="rounded border-gray-300"
                        />
                        <span>Sin lote / No vence (aplica a insumos)</span>
                      </label>
                    )}

                    {!line.noExpiry && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                          <Label className="text-xs">
                            Número de lote{" "}
                            {isMedication ? (
                              <span className="text-red-500">*</span>
                            ) : (
                              <span className="text-gray-400">(opcional)</span>
                            )}
                          </Label>
                          <Input
                            placeholder="Ej: LOT-2026-A"
                            value={line.lotNumber}
                            onChange={(e) =>
                              updateLine(line.id, { lotNumber: e.target.value })
                            }
                            className="bg-white h-9 font-mono text-xs"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label className="text-xs">
                            Fecha de vencimiento{" "}
                            {isMedication ? (
                              <span className="text-red-500">*</span>
                            ) : (
                              <span className="text-gray-400">(opcional)</span>
                            )}
                          </Label>
                          <Input
                            type="date"
                            value={line.expirationDate}
                            onChange={(e) =>
                              updateLine(line.id, {
                                expirationDate: e.target.value,
                              })
                            }
                            className="bg-white h-9"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Paso 3: Origen / Proveedor */}
          <div className="space-y-2.5 border-t pt-4">
            <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">
              2. Origen / Proveedor
            </span>
            <div className="flex flex-wrap gap-1.5">
              {SUPPLIER_PRESETS.map((preset) => {
                const selected = supplierName === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setSupplierName(preset)}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                      selected
                        ? "border-emerald-600 bg-emerald-50 text-emerald-800"
                        : "border-gray-200 bg-white text-gray-700 hover:bg-gray-50",
                    )}
                  >
                    {selected && <Check className="size-3" />}
                    {preset}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Proveedor / Origen (editable)</Label>
                <Input
                  placeholder="Ej: SEFAR, Droguería, Donación..."
                  value={supplierName}
                  onChange={(e) => setSupplierName(e.target.value)}
                  className="h-9"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">
                  Guía / Nota de entrega{" "}
                  <span className="text-gray-400">(opcional)</span>
                </Label>
                <Input
                  placeholder="Ej: Guía #00451 / Carga inicial"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className="h-9"
                />
              </div>
            </div>
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isPending}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            variant="primary"
            onClick={handleSubmit}
            disabled={isPending}
          >
            {isPending ? "Registrando..." : "Registrar ingreso"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
