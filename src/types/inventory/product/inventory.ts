import { ProductRead } from "@/types/inventory/product/product";
import { LocationRead } from "@/types/location/location";

export const InventoryStatusOptions = [
  "active",
  "inactive",
  "entered_in_error",
  "quarantined",
] as const;

export type InventoryStatus = (typeof InventoryStatusOptions)[number];

export const INVENTORY_STATUS_COLORS = {
  active: "primary",
  inactive: "secondary",
  entered_in_error: "destructive",
  quarantined: "orange",
} as const satisfies Record<InventoryStatus, string>;

interface InventoryBase {
  status: InventoryStatus;
}

export type InventoryRotationLevel = "high" | "medium" | "low" | "no_data";

export interface InventoryItemAnalytics {
  window_days: number;
  total_dispensed: number;
  useful_stock: number;
  avg_daily_consumption: number;
  days_of_stock: number | null;
  estimated_stockout_date: string | null;
  expiry_risk_units: number;
  rotation_level: InventoryRotationLevel;
}

export interface InventoryRead extends InventoryBase {
  id: string;
  net_content: string;
  status_reason?: string | null;
  status_note?: string | null;
  product: ProductRead;
  location: LocationRead;
  analytics?: InventoryItemAnalytics | null;
}

export interface InventoryRetrieve extends InventoryRead {
  location: LocationRead;
}

export type InventoryWrite = InventoryBase;
