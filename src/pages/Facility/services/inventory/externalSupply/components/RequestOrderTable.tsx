import { useQueryClient } from "@tanstack/react-query";
import { Eye } from "lucide-react";
import { navigate } from "raviger";
import { useTranslation } from "react-i18next";

import { formatDateTime, formatName } from "@/Utils/utils";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/Common/Table";
import TagAssignmentSheet from "@/components/Tags/TagAssignmentSheet";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

import { TableSkeleton } from "@/components/Common/SkeletonLoading";

import CareIcon from "@/CAREUI/icons/CareIcon";
import { getInventoryBasePath } from "@/pages/Facility/services/inventory/externalSupply/utils/inventoryUtils";
import {
  REQUEST_ORDER_PRIORITY_COLORS,
  REQUEST_ORDER_STATUS_COLORS,
  RequestOrderRetrieve,
} from "@/types/inventory/requestOrder/requestOrder";

interface Props {
  requests: RequestOrderRetrieve[];
  isLoading: boolean;
  facilityId: string;
  locationId: string;
  internal: boolean;
  isRequester: boolean;
}

export default function RequestOrderTable({
  requests,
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

  if (requests.length === 0) {
    return (
      <EmptyState
        title={t("no_orders_found")}
        description={t("no_orders_found_description")}
        icon={<CareIcon icon="l-box" className="text-primary size-6" />}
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
          <TableHead className="py-2 px-2.5">{t("priority")}</TableHead>
          <TableHead className="py-2 px-2.5">
            {t("tags", { count: 2 })}
          </TableHead>
          <TableHead className="py-2 px-2.5">{t("created_by")}</TableHead>
          <TableHead className="py-2 px-2.5">{t("actions")}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {requests.map((request: RequestOrderRetrieve) => (
          <TableRow key={request.id}>
            <TableCell
              className="py-2 px-2.5 font-medium max-w-[180px] truncate"
              title={request.name}
            >
              {request.name}
            </TableCell>
            <TableCell
              className="py-2 px-2.5 max-w-[140px] truncate"
              title={request.supplier?.name || request.origin?.name}
            >
              {request.supplier?.name || request.origin?.name}
            </TableCell>
            <TableCell
              className="py-2 px-2.5 max-w-[120px] truncate"
              title={request.destination.name}
            >
              {request.destination.name}
            </TableCell>
            <TableCell className="py-2 px-2.5 whitespace-nowrap">
              <Badge
                variant={REQUEST_ORDER_STATUS_COLORS[request.status]}
                className="text-xs"
              >
                {t(request.status)}
              </Badge>
            </TableCell>
            <TableCell className="py-2 px-2.5 whitespace-nowrap">
              <Badge
                variant={REQUEST_ORDER_PRIORITY_COLORS[request.priority]}
                className="text-xs"
              >
                {t(request.priority)}
              </Badge>
            </TableCell>
            <TableCell className="py-2 px-2.5 max-w-[130px]">
              <TagAssignmentSheet
                entityType="request_order"
                entityId={request.id}
                facilityId={facilityId}
                currentTags={request.tags ?? []}
                onUpdate={() => {
                  queryClient.invalidateQueries({
                    queryKey: ["requestOrders", locationId, internal],
                  });
                }}
              />
            </TableCell>
            <TableCell className="py-2 px-2.5 whitespace-nowrap">
              <div className="flex flex-col text-xs">
                <span className="font-medium truncate max-w-[110px]">
                  {formatName(request.created_by)}
                </span>
                <span className="text-[11px] text-gray-500">
                  {formatDateTime(request.created_date)}
                </span>
              </div>
            </TableCell>
            <TableCell className="py-2 px-2.5 whitespace-nowrap">
              <Button
                variant="outline"
                size="sm"
                className="h-7 px-2 text-xs shadow-sm font-medium text-gray-950"
                onClick={() =>
                  navigate(
                    getInventoryBasePath(
                      facilityId,
                      locationId,
                      internal,
                      true,
                      isRequester,
                      `${request.id}`,
                    ),
                  )
                }
              >
                <Eye className="size-3.5 mr-1" />
                {t("see_details")}
              </Button>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
