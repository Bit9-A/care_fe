import { HttpMethod, PaginatedResponse, Type } from "@/Utils/request/types";
import { InventoryRead } from "@/types/inventory/product/inventory";

export interface QuarantineRequest {
  reason: string;
  note?: string | null;
}

export interface ReleaseQuarantineRequest {
  note?: string | null;
}

export interface InventoryWriteOffRequest {
  inventory_item: string;
  quantity: number | string;
  condition: "expired" | "broken" | "lost" | "recalled" | "damaged";
  note?: string | null;
}

export interface ControlledLedgerEntry {
  id: string;
  created_date: string;
  retained_prescription_number: string;
  medication_name: string;
  medication_id: string;
  control_type: string;
  lot_number: string;
  quantity: string;
  location_name: string;
  patient_name: string;
  patient_id: string;
  recipient_name: string;
  recipient_cedula: string;
  prescriber_name: string;
  prescriber_mpps: string;
  prescriber_cedula: string;
  dispensed_by: string;
}

export interface ControlledStockSummary {
  product_knowledge_id: string;
  medication_name: string;
  control_type: string;
  total_stock: string;
}

export interface ControlledLedgerResponse {
  entries: ControlledLedgerEntry[];
  stock_summary: ControlledStockSummary[];
}

export default {
  list: {
    path: "/api/v1/facility/{facilityId}/location/{locationId}/product/",
    method: HttpMethod.GET,
    TRes: Type<PaginatedResponse<InventoryRead>>(),
  },
  quarantine: {
    path: "/api/v1/facility/{facilityId}/location/{locationId}/product/{inventoryItemId}/quarantine/",
    method: HttpMethod.POST,
    TBody: Type<QuarantineRequest>(),
    TRes: Type<InventoryRead>(),
  },
  releaseQuarantine: {
    path: "/api/v1/facility/{facilityId}/location/{locationId}/product/{inventoryItemId}/release_quarantine/",
    method: HttpMethod.POST,
    TBody: Type<ReleaseQuarantineRequest>(),
    TRes: Type<InventoryRead>(),
  },
  writeOff: {
    path: "/api/v1/facility/{facilityId}/inventory/write_off/",
    method: HttpMethod.POST,
    TBody: Type<InventoryWriteOffRequest>(),
    TRes: Type<{
      delivery_order_id: string;
      supply_delivery_id: string;
      inventory_item: InventoryRead;
    }>(),
  },
  controlledLedger: {
    path: "/api/v1/facility/{facilityId}/controlled_ledger/",
    method: HttpMethod.GET,
    TRes: Type<ControlledLedgerResponse>(),
  },
} as const;
