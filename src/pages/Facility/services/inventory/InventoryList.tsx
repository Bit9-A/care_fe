import { useQuery } from "@tanstack/react-query";
import careConfig from "@careConfig";
import { Plus, TriangleAlertIcon } from "lucide-react";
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
import { ProductKnowledgeBase } from "@/types/inventory/productKnowledge/productKnowledge";
import { InventoryRowActions } from "./InventoryActionsDialog";
import { ProductKnowledgeSelect } from "./ProductKnowledgeSelect";

const UNIT_LABELS_ES: Record<string, string> = {
  tablets: "tabletas",
  tablet: "tabletas",
  count: "unidades",
  gram: "g",
  milligram: "mg",
  microgram: "mcg",
  milliliter: "mL",
  drop: "gotas",
  "international unit": "UI",
};

const formatUnitEs = (display?: string) =>
  display ? (UNIT_LABELS_ES[display.toLowerCase()] ?? display) : "";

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
        ordering: qParams.ordering,
      },
    }),
  });

  const isLowStockFilter = qParams.low_stock === "true";
  const newDeliveryUrl = `/facility/${facilityId}/locations/${locationId}/inventory/external/deliveries/incoming/new`;

  return (
    <Page
      title={careConfig.inventory.freePublicHealth ? "Existencias" : t("inventory")}
      options={
        <Button asChild variant="primary" size="sm" className="gap-1.5">
          <Link href={newDeliveryUrl} basePath="/">
            <Plus className="size-4" />
            Ingresar medicamentos
          </Link>
        </Button>
      }
    >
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
              <Button asChild variant="primary" size="sm" className="gap-1.5">
                <Link href={newDeliveryUrl} basePath="/">
                  <Plus className="size-4" />
                  Ingresar medicamentos
                </Link>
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
                  {t("status")}
                </TableHead>
                <TableHead className="py-2 px-3 whitespace-nowrap">
                  Lote / Vence
                </TableHead>
                {!careConfig.inventory.freePublicHealth && (
                  <TableHead className="py-2 px-3">{t("base_price")}</TableHead>
                )}
                <TableHead className="py-2 px-3 whitespace-nowrap">
                  {t("actions")}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data?.results?.map((inventory) => {
                const minStock =
                  inventory.product.product_knowledge.min_stock ??
                  DEFAULT_MIN_STOCK;
                const isLowStock = isLessThan(inventory.net_content, minStock);
                const qtyNum = Number(inventory.net_content);
                const qtyDisplay = Number.isInteger(qtyNum)
                  ? String(qtyNum)
                  : round(inventory.net_content);
                return (
                  <TableRow key={inventory.id}>
                    <TableCell className="py-2 px-3 font-medium">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Link
                          href={`/facility/${facilityId}/settings/product/${inventory.product.id}`}
                          basePath="/"
                          className="truncate max-w-[260px] hover:underline"
                          title={inventory.product.product_knowledge.name}
                        >
                          {inventory.product.product_knowledge.name}
                        </Link>
                        {(inventory.product.product_knowledge.is_controlled ||
                          inventory.product.product_knowledge.control_type) && (
                          <Badge
                            variant="purple"
                            className="text-[11px] px-1.5 py-0 whitespace-nowrap"
                          >
                            MPPS
                          </Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell
                      className={cn(
                        "py-2 px-3 font-medium whitespace-nowrap",
                        isLowStock && "text-yellow-600",
                      )}
                    >
                      <div className="flex items-center gap-1">
                        <span>{qtyDisplay}</span>
                        <span className="text-xs text-gray-600">
                          {formatUnitEs(
                            inventory.product.product_knowledge.base_unit
                              .display,
                          )}
                        </span>
                        {isLowStock && (
                          <Badge
                            variant="yellow"
                            className="text-[11px] px-1.5 py-0 whitespace-nowrap"
                          >
                            <TriangleAlertIcon className="size-3" />
                            {t("low_stock")}
                          </Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="py-2 px-3 whitespace-nowrap">
                      <Badge
                        variant={INVENTORY_STATUS_COLORS[inventory.status]}
                        className="text-xs"
                      >
                        {inventory.status === "quarantined"
                          ? "Cuarentena"
                          : t(inventory.status)}
                      </Badge>
                    </TableCell>
                    <TableCell className="py-2 px-3 whitespace-nowrap">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-mono text-gray-700">
                          {inventory.product.batch?.lot_number || "-"}
                        </span>
                        {inventory.product.expiration_date && (
                          <>
                            <span className="text-gray-400">·</span>
                            <span>
                              {new Date(
                                inventory.product.expiration_date,
                              ).toLocaleDateString()}
                            </span>
                            <ExpiryStatusBadge
                              expirationDate={inventory.product.expiration_date}
                            />
                          </>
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
                    <TableCell className="py-2 px-3 whitespace-nowrap">
                      <InventoryRowActions
                        facilityId={facilityId}
                        locationId={locationId}
                        inventory={inventory}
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
