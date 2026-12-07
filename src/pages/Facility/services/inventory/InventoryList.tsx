import careConfig from "@careConfig";
import { useQuery } from "@tanstack/react-query";
import { PackagePlus, TriangleAlertIcon } from "lucide-react";
import { Link } from "raviger";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { cn } from "@/lib/utils";

import CareIcon from "@/CAREUI/icons/CareIcon";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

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

import useFilters from "@/hooks/useFilters";

import { isLessThan, round } from "@/Utils/decimal";
import { getExpiryBadgeVariant, getExpiryStatus } from "@/Utils/inventory";
import query from "@/Utils/request/query";
import { dateQueryString, parseValidISO } from "@/Utils/utils";
import { MonetaryDisplay } from "@/components/ui/monetary-display";
import MultiFilter from "@/components/ui/multi-filter/MultiFilter";
import {
  inventoryStatusFilter,
  productExpirationDateFilter,
} from "@/components/ui/multi-filter/filterConfigs";
import { FilterDateRange } from "@/components/ui/multi-filter/utils/Utils";
import useMultiFilterState from "@/components/ui/multi-filter/utils/useMultiFilterState";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { MonetaryComponentType } from "@/types/base/monetaryComponent/monetaryComponent";
import { INVENTORY_STATUS_COLORS } from "@/types/inventory/product/inventory";
import inventoryApi from "@/types/inventory/product/inventoryApi";
import {
  ProductKnowledgeBase,
  ProductKnowledgeType,
} from "@/types/inventory/productKnowledge/productKnowledge";
import { InventoryRowActions } from "./InventoryActionsDialog";
import { ProductKnowledgeSelect } from "./ProductKnowledgeSelect";
import { QuickReceiveDialog } from "./QuickReceiveDialog";

const UNIT_LABELS_ES: Record<string, [string, string]> = {
  tablets: ["tableta", "tabletas"],
  tablet: ["tableta", "tabletas"],
  count: ["unidad", "unidades"],
  gram: ["g", "g"],
  milligram: ["mg", "mg"],
  microgram: ["mcg", "mcg"],
  milliliter: ["mL", "mL"],
  drop: ["gota", "gotas"],
  "international unit": ["UI", "UI"],
};

const formatUnitEs = (display?: string, qty = 2) => {
  if (!display) return "";
  const pair = UNIT_LABELS_ES[display.toLowerCase()];
  if (!pair) return display;
  return qty === 1 ? pair[0] : pair[1];
};

const QUARANTINE_REASON_LABELS: Record<string, string> = {
  recalled: "Alerta MPPS / Retiro",
  expired: "Lote vencido",
  damaged: "Empaque / Cadena de frío",
  investigation: "En revisión de calidad",
};

const ROTATION_BADGE: Record<string, { label: string; className: string }> = {
  high: {
    label: "Alta rot.",
    className: "bg-red-50 text-red-700 border-red-200",
  },
  medium: {
    label: "Media rot.",
    className: "bg-blue-50 text-blue-700 border-blue-200",
  },
  low: {
    label: "Baja rot.",
    className: "bg-slate-100 text-slate-600 border-slate-200",
  },
};

const DEFAULT_MIN_STOCK = 10;

const SORT_OPTIONS = {
  net_content: "sort_by_lowest_net_content",
  "-net_content": "sort_by_highest_net_content",
  product__expiration_date: "sort_by_earliest_expiry",
  "-product__expiration_date": "sort_by_latest_expiry",
} as const;

interface InventoryListProps {
  facilityId: string;
  locationId: string;
}
export function InventoryList({ facilityId, locationId }: InventoryListProps) {
  const { t } = useTranslation();
  const { qParams, updateQuery, Pagination, resultsPerPage } = useFilters({
    limit: 14,
    disableCache: true,
  });

  // State to store the selected product knowledge object
  const [selectedProductKnowledge, setSelectedProductKnowledge] = useState<
    ProductKnowledgeBase | undefined
  >(undefined);

  // Clear selected product knowledge when query parameter is cleared
  useEffect(() => {
    if (!qParams.product_knowledge_id) {
      setSelectedProductKnowledge(undefined);
    }
  }, [qParams.product_knowledge_id]);

  const filters = useMemo(
    () => [
      inventoryStatusFilter(),
      productExpirationDateFilter(
        "product_expiration_date",
        t("expiration_date"),
      ),
    ],
    [t],
  );

  const onFilterUpdate = ({
    product_expiration_date,
    ...params
  }: Record<string, unknown>) => {
    const dateRange = product_expiration_date as FilterDateRange | null;
    updateQuery({
      ...params,
      product_expiration_date_after: dateRange?.from
        ? dateQueryString(dateRange.from)
        : undefined,
      product_expiration_date_before: dateRange?.to
        ? dateQueryString(dateRange.to)
        : undefined,
    });
  };

  const {
    selectedFilters,
    handleFilterChange,
    handleOperationChange,
    handleClearAll,
    handleClearFilter,
  } = useMultiFilterState(filters, onFilterUpdate, {
    ...qParams,
    product_expiration_date:
      qParams.product_expiration_date_after ||
      qParams.product_expiration_date_before
        ? {
            from: parseValidISO(qParams.product_expiration_date_after),
            to: parseValidISO(qParams.product_expiration_date_before),
          }
        : undefined,
  });

  const { data, isLoading } = useQuery({
    queryKey: ["inventory", facilityId, locationId, qParams],
    queryFn: query.debounced(inventoryApi.list, {
      pathParams: { facilityId, locationId },
      queryParams: {
        status: qParams.status,
        facility: facilityId,
        limit: resultsPerPage,
        offset: ((qParams.page || 1) - 1) * resultsPerPage,
        product_knowledge: qParams.product_knowledge_id,
        product_expiration_date_after: qParams.product_expiration_date_after,
        product_expiration_date_before: qParams.product_expiration_date_before,
        low_stock: qParams.low_stock === "true" ? true : undefined,
        product_type: qParams.product_type || undefined,
        rotation: qParams.rotation || undefined,
        rotation_window_days: qParams.rotation_window_days || "30",
        ordering: qParams.ordering,
      },
    }),
  });

  const [quickReceiveOpen, setQuickReceiveOpen] = useState(false);
  const isLowStockFilter = qParams.low_stock === "true";
  const activeProductType = qParams.product_type || "all";
  const rotationWindow = qParams.rotation_window_days || "30";
  const newDeliveryUrl = `/facility/${facilityId}/locations/${locationId}/inventory/external/deliveries/incoming/new`;

  return (
    <Page
      title={
        careConfig.inventory.freePublicHealth ? "Existencias" : t("inventory")
      }
      options={
        <div className="flex items-center gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href={newDeliveryUrl} basePath="/">
              Órdenes de entrega
            </Link>
          </Button>
          <Button
            type="button"
            variant="primary"
            size="sm"
            className="gap-1.5"
            onClick={() => setQuickReceiveOpen(true)}
          >
            <PackagePlus className="size-4" />
            Ingresar existencias
          </Button>
        </div>
      }
    >
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        {[
          { value: "all", label: "Todos" },
          { value: ProductKnowledgeType.medication, label: "Medicamentos" },
          { value: ProductKnowledgeType.consumable, label: "Insumos" },
          {
            value: ProductKnowledgeType.nutritional_product,
            label: "Nutricionales",
          },
        ].map((tab) => (
          <Button
            key={tab.value}
            type="button"
            variant={activeProductType === tab.value ? "default" : "outline"}
            size="sm"
            className="h-8 rounded-full px-3 text-xs"
            onClick={() =>
              updateQuery({
                product_type: tab.value === "all" ? undefined : tab.value,
                page: 1,
              })
            }
          >
            {tab.label}
          </Button>
        ))}
      </div>
      <div className="mt-3 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
        <div className="flex flex-col sm:flex-row items-start gap-2 w-full sm:w-auto">
          <ProductKnowledgeSelect
            value={selectedProductKnowledge}
            onChange={(productKnowledge: ProductKnowledgeBase | undefined) => {
              setSelectedProductKnowledge(productKnowledge);
              updateQuery({
                product_knowledge_id: productKnowledge?.id || undefined,
              });
            }}
            placeholder={t("search_product_knowledge")}
            disableFavorites
          />
          <MultiFilter
            selectedFilters={selectedFilters}
            onFilterChange={handleFilterChange}
            onOperationChange={handleOperationChange}
            onClearAll={handleClearAll}
            onClearFilter={handleClearFilter}
            placeholder={t("filters")}
            className="flex flex-row flex-wrap sm:items-center"
            triggerButtonClassName="self-start sm:self-center"
            clearAllButtonClassName="self-start"
            facilityId={facilityId}
          />
          <Button
            type="button"
            variant={isLowStockFilter ? "default" : "outline"}
            size="sm"
            onClick={() =>
              updateQuery({
                low_stock: isLowStockFilter ? undefined : "true",
              })
            }
            className={cn(
              "h-9 gap-1.5 whitespace-nowrap",
              isLowStockFilter &&
                "bg-yellow-500 hover:bg-yellow-600 text-slate-950 border-yellow-600",
            )}
          >
            <TriangleAlertIcon className="size-3.5" />
            <span>{t("low_stock_only")}</span>
          </Button>
          <Select
            value={qParams.rotation || "all"}
            onValueChange={(val) =>
              updateQuery({ rotation: val === "all" ? undefined : val })
            }
          >
            <SelectTrigger className="h-9 w-[145px] text-xs">
              <SelectValue placeholder="Rotación" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas rotaciones</SelectItem>
              <SelectItem value="high">Alta rotación</SelectItem>
              <SelectItem value="medium">Media rotación</SelectItem>
              <SelectItem value="low">Baja rotación</SelectItem>
            </SelectContent>
          </Select>
          <Select
            value={rotationWindow}
            onValueChange={(val) => updateQuery({ rotation_window_days: val })}
          >
            <SelectTrigger className="h-9 w-[105px] text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="30">Ciclo 30d</SelectItem>
              <SelectItem value="60">Ciclo 60d</SelectItem>
              <SelectItem value="90">Ciclo 90d</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="w-full sm:w-fit">
          <Select
            value={qParams.ordering || ""}
            onValueChange={(ordering) => updateQuery({ ordering })}
          >
            <SelectTrigger className="w-full border-gray-400 text-gray-950 rounded-sm">
              <SelectValue placeholder={t("sort_by")} />
            </SelectTrigger>
            <SelectContent align="end">
              {Object.entries(SORT_OPTIONS).map(([ordering, label]) => (
                <SelectItem key={ordering} value={ordering}>
                  {t(label)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="mt-3">
        {isLoading ? (
          <div className="rounded-md border">
            <TableSkeleton count={10} />
          </div>
        ) : !data?.results?.length ? (
          <EmptyState
            icon={<CareIcon icon="l-box" className="text-primary size-6" />}
            title={t("no_inventory")}
            description={t("no_inventory_description")}
            action={
              <Button
                type="button"
                variant="primary"
                size="sm"
                className="gap-1.5"
                onClick={() => setQuickReceiveOpen(true)}
              >
                <PackagePlus className="size-4" />
                Ingresar existencias
              </Button>
            }
          />
        ) : (
          <Table className="text-sm">
            <TableHeader>
              <TableRow>
                <TableHead className="py-2 px-3">{t("product")}</TableHead>
                <TableHead className="py-2 px-3 whitespace-nowrap">
                  Existencia
                </TableHead>
                <TableHead className="py-2 px-3 whitespace-nowrap">
                  Vencimiento / Lote
                </TableHead>
                <TableHead className="py-2 px-3 whitespace-nowrap">
                  {t("status")}
                </TableHead>
                {!careConfig.inventory.freePublicHealth && (
                  <TableHead className="py-2 px-3">{t("base_price")}</TableHead>
                )}
                <TableHead className="py-2 px-3 text-right whitespace-nowrap w-12">
                  <span className="sr-only">{t("actions")}</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data?.results?.map((inventory) => {
                const pk = inventory.product.product_knowledge;
                const minStock = pk.min_stock ?? DEFAULT_MIN_STOCK;
                const qtyNum = Number(inventory.net_content || 0);
                const isOutOfStock = qtyNum <= 0;
                const isLowStock =
                  !isOutOfStock && isLessThan(inventory.net_content, minStock);
                const qtyDisplay = Number.isInteger(qtyNum)
                  ? String(qtyNum)
                  : round(inventory.net_content);
                const unitLabel = formatUnitEs(pk.base_unit.display, qtyNum);
                const dosageForm = pk.definitional?.dosage_form?.display;
                const pkSubtitle = [
                  pk.concentration,
                  pk.presentation || pk.spec_value || dosageForm,
                  pk.alternate_identifier || pk.code?.code,
                ]
                  .filter(Boolean)
                  .join(" · ");
                const analytics = inventory.analytics;
                const rotBadge = analytics
                  ? ROTATION_BADGE[analytics.rotation_level]
                  : undefined;
                const stockPct = Math.min(
                  100,
                  Math.round(
                    (qtyNum / Math.max(1, Number(minStock) * 2)) * 100,
                  ),
                );
                const expiryStatus = inventory.product.expiration_date
                  ? getExpiryStatus(inventory.product.expiration_date)
                  : null;
                const rowAccent =
                  isOutOfStock || expiryStatus === "expired"
                    ? "border-l-2 border-l-red-500"
                    : inventory.status === "quarantined" ||
                        isLowStock ||
                        expiryStatus === "expiring_soon"
                      ? "border-l-2 border-l-amber-400"
                      : "";

                const rotTooltip = analytics
                  ? [
                      `Ventana: ${analytics.window_days} días`,
                      `Consumo: ${analytics.avg_daily_consumption}/día`,
                      analytics.days_of_stock !== null
                        ? `Cobertura: ~${analytics.days_of_stock} días${analytics.estimated_stockout_date ? ` (hasta ${analytics.estimated_stockout_date})` : ""}`
                        : "Sin salidas recientes",
                      analytics.expiry_risk_units > 0
                        ? `Riesgo de vencimiento: ~${analytics.expiry_risk_units} ${unitLabel}`
                        : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")
                  : undefined;

                return (
                  <TableRow key={inventory.id} className={rowAccent}>
                    <TableCell className="py-2 px-3">
                      <div className="flex flex-col gap-0.5 min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <Link
                            href={`/facility/${facilityId}/settings/product/${inventory.product.id}`}
                            basePath="/"
                            className="font-medium text-gray-900 truncate max-w-[270px] hover:underline"
                            title={pk.name}
                          >
                            {pk.name}
                          </Link>
                          {(pk.is_controlled || pk.control_type) && (
                            <Badge
                              variant="purple"
                              className="text-[10px] px-1.5 py-0 whitespace-nowrap"
                            >
                              MPPS
                            </Badge>
                          )}
                        </div>
                        {pkSubtitle && (
                          <span
                            className="text-xs text-gray-500 truncate max-w-[290px]"
                            title={pkSubtitle}
                          >
                            {pkSubtitle}
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="py-2 px-3 whitespace-nowrap">
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center gap-1.5 tabular-nums">
                          <span
                            className={cn(
                              "font-semibold",
                              isOutOfStock
                                ? "text-red-600"
                                : isLowStock
                                  ? "text-amber-700"
                                  : "text-gray-900",
                            )}
                          >
                            {qtyDisplay}
                          </span>
                          <span className="text-xs text-gray-600">
                            {unitLabel}
                          </span>
                          {isOutOfStock && (
                            <Badge
                              variant="destructive"
                              className="text-[10px] px-1.5 py-0"
                            >
                              Agotado
                            </Badge>
                          )}
                          {isLowStock && (
                            <Badge
                              variant="yellow"
                              className="text-[10px] px-1.5 py-0"
                            >
                              Bajo
                            </Badge>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 w-16 rounded-full bg-gray-100 overflow-hidden">
                            <div
                              className={cn(
                                "h-full rounded-full",
                                isOutOfStock
                                  ? "bg-red-500"
                                  : isLowStock
                                    ? "bg-amber-500"
                                    : "bg-emerald-500",
                              )}
                              style={{ width: `${stockPct}%` }}
                            />
                          </div>
                          <span className="text-[11px] text-gray-500 tabular-nums">
                            Mín: {minStock}
                          </span>
                          {rotBadge && (
                            <span
                              title={rotTooltip}
                              className={cn(
                                "text-[10px] px-1.5 py-0 rounded border font-medium cursor-help",
                                rotBadge.className,
                              )}
                            >
                              {rotBadge.label}
                            </span>
                          )}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="py-2 px-3 whitespace-nowrap">
                      <div className="flex flex-col gap-0.5">
                        <div className="flex items-center gap-1.5 text-xs">
                          {inventory.product.expiration_date ? (
                            <>
                              <span className="font-medium text-gray-800 tabular-nums">
                                {new Date(
                                  inventory.product.expiration_date,
                                ).toLocaleDateString("es-VE")}
                              </span>
                              <ExpiryStatusBadge
                                expirationDate={
                                  inventory.product.expiration_date
                                }
                              />
                            </>
                          ) : (
                            <span className="text-gray-400">
                              {pk.product_type ===
                              ProductKnowledgeType.medication
                                ? "Sin fecha"
                                : "No aplica"}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px] text-gray-500">
                          <span className="font-mono">
                            Lote: {inventory.product.batch?.lot_number || "-"}
                          </span>
                          {analytics && analytics.expiry_risk_units > 0 && (
                            <span
                              className="text-amber-700 font-medium"
                              title={`Proyección: ~${analytics.expiry_risk_units} ${unitLabel} podrían vencer sin consumirse al ritmo actual`}
                            >
                              · Riesgo: {analytics.expiry_risk_units}
                            </span>
                          )}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="py-2 px-3 whitespace-nowrap">
                      <div className="flex flex-col gap-0.5">
                        <Badge
                          variant={INVENTORY_STATUS_COLORS[inventory.status]}
                          className="text-xs w-fit"
                        >
                          {inventory.status === "quarantined"
                            ? "Cuarentena"
                            : inventory.status === "active"
                              ? "Disponible"
                              : t(inventory.status)}
                        </Badge>
                        {inventory.status === "quarantined" &&
                          inventory.status_reason && (
                            <span
                              className="text-[11px] text-amber-700 truncate max-w-[140px]"
                              title={
                                inventory.status_note ||
                                QUARANTINE_REASON_LABELS[
                                  inventory.status_reason
                                ] ||
                                inventory.status_reason
                              }
                            >
                              {QUARANTINE_REASON_LABELS[
                                inventory.status_reason
                              ] || inventory.status_reason}
                            </span>
                          )}
                      </div>
                    </TableCell>
                    {!careConfig.inventory.freePublicHealth && (
                      <TableCell className="py-2 px-3 whitespace-nowrap">
                        {inventory.product.charge_item_definition && (
                          <MonetaryDisplay
                            amount={
                              inventory.product.charge_item_definition.price_components.find(
                                (c) =>
                                  c.monetary_component_type ===
                                  MonetaryComponentType.base,
                              )?.amount
                            }
                          />
                        )}
                      </TableCell>
                    )}
                    <TableCell className="py-2 px-3 text-right whitespace-nowrap">
                      <InventoryRowActions
                        facilityId={facilityId}
                        locationId={locationId}
                        inventory={inventory}
                        unitLabel={unitLabel}
                      />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </div>

      <div className="mt-8 flex justify-center">
        <Pagination totalCount={data?.count || 0} />
      </div>

      <QuickReceiveDialog
        open={quickReceiveOpen}
        onOpenChange={setQuickReceiveOpen}
        facilityId={facilityId}
        locationId={locationId}
      />
    </Page>
  );
}

function ExpiryStatusBadge({ expirationDate }: { expirationDate: string }) {
  const { t } = useTranslation();
  const status = getExpiryStatus(expirationDate);

  if (status === "valid") return null;

  return (
    <Badge
      variant={getExpiryBadgeVariant(expirationDate)}
      className="whitespace-nowrap"
    >
      <TriangleAlertIcon className="size-3.5" />
      {t(status)}
    </Badge>
  );
}
