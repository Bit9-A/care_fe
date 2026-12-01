import { Box, Eye } from "lucide-react";
import { navigate } from "raviger";
import { useTranslation } from "react-i18next";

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

import { TableSkeleton } from "@/components/Common/SkeletonLoading";

import TagAssignmentSheet from "@/components/Tags/TagAssignmentSheet";
import { getInventoryBasePath } from "@/pages/Facility/services/inventory/externalSupply/utils/inventoryUtils";
import {
  DELIVERY_ORDER_STATUS_COLORS,
  DeliveryOrderRetrieve,
} from "@/types/inventory/deliveryOrder/deliveryOrder";
import { formatDateTime, formatName } from "@/Utils/utils";
import { useQueryClient } from "@tanstack/react-query";

interface Props {
  deliveries: DeliveryOrderRetrieve[];
  isLoading: boolean;
  facilityId: string;
  locationId: string;
  internal: boolean;
  isRequester: boolean;
}

export default function DeliveryOrderTable({
  deliveries,
  isLoading,
  facilityId,
  locationId,
  internal,
  isRequester,
}: Props) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  if (isLoading) {
    return <TableSkeleton count={5} />;
  }

  if (deliveries.length === 0) {
    return (
      <EmptyState
        icon={<Box className="text-primary size-5" />}
        title={t("no_orders_found")}
        description={t("no_orders_found_description")}
      />
    );
  }

  return (
    <Table className="text-sm">
      <TableHeader>
        <TableRow>
          <TableHead className="py-2 px-2.5">{t("name")}</TableHead>
          <TableHead className="py-2 px-2.5">
            {internal ? t("origin") : t("supplier")}
          </TableHead>
          <TableHead className="py-2 px-2.5">{t("deliver_to")}</TableHead>
          <TableHead className="py-2 px-2.5">{t("status")}</TableHead>
          <TableHead className="py-2 px-2.5">
            {t("tags", { count: 2 })}
          </TableHead>
          <TableHead className="py-2 px-2.5">{t("created_by")}</TableHead>
          <TableHead className="py-2 px-2.5">{t("actions")}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {deliveries.map((delivery: DeliveryOrderRetrieve) => (
          <TableRow key={delivery.id}>
            <TableCell
              className="py-2 px-2.5 font-medium max-w-[200px] truncate"
              title={delivery.name}
            >
              {delivery.name}
            </TableCell>
            <TableCell
              className="py-2 px-2.5 max-w-[160px] truncate"
              title={delivery.supplier?.name || delivery.origin?.name}
            >
              {delivery.supplier?.name || delivery.origin?.name}
            </TableCell>
            <TableCell
              className="py-2 px-2.5 max-w-[130px] truncate"
              title={delivery.destination.name}
            >
              {delivery.destination.name}
            </TableCell>
            <TableCell className="py-2 px-2.5 whitespace-nowrap">
              <Badge
                variant={DELIVERY_ORDER_STATUS_COLORS[delivery.status]}
                className="text-xs"
              >
                {t(delivery.status)}
              </Badge>
            </TableCell>
            <TableCell className="py-2 px-2.5 max-w-[140px]">
              <TagAssignmentSheet
                entityType="delivery_order"
                entityId={delivery.id}
                facilityId={facilityId}
                currentTags={delivery.tags ?? []}
                onUpdate={() => {
                  queryClient.invalidateQueries({
                    queryKey: [
                      "deliveryOrders",
                      locationId,
                      internal,
                      ...(isRequester ? [isRequester] : []),
                    ],
                  });
                }}
              />
            </TableCell>
            <TableCell className="py-2 px-2.5 whitespace-nowrap">
              <div className="flex flex-col text-xs">
                <span className="font-medium truncate max-w-[120px]">
                  {formatName(delivery.created_by)}
                </span>
                <span className="text-[11px] text-gray-500">
                  {formatDateTime(delivery.created_date)}
                </span>
              </div>
            </TableCell>
            <TableCell className="py-2 px-2.5 whitespace-nowrap">
              <Button
                variant="outline"
                size="sm"
                className="h-7 px-2 text-xs"
                onClick={() =>
                  navigate(
                    getInventoryBasePath(
                      facilityId,
                      locationId,
                      internal,
                      false,
                      isRequester,
                      `${delivery.id}`,
                    ),
                  )
                }
              >
                <Eye className="size-3.5 mr-1" />
                {t("view_details")}
              </Button>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
