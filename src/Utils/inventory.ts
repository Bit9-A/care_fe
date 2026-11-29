import {
  addMonths,
  endOfMonth,
  formatDate,
  isAfter,
  isBefore,
  startOfDay,
  startOfMonth,
} from "date-fns";

import { Badge } from "@/components/ui/badge";
import { InventoryRead } from "@/types/inventory/product/inventory";
import { ProductKnowledgeType } from "@/types/inventory/productKnowledge/productKnowledge";
import careConfig from "@careConfig";

export type ExpiryStatus = "expired" | "expiring_soon" | "valid";

/**
 * Gets the expiry status of a product based on its expiration date
 * @param expirationDate - The expiration date string
 * @returns ExpiryStatus - "expired", "expiring_soon", or "valid"
 */
export function getExpiryStatus(
  expirationDate: string | undefined,
  productType?: ProductKnowledgeType | string,
): ExpiryStatus {
  if (!expirationDate) {
    return productType === ProductKnowledgeType.medication
      ? "expired"
      : "valid";
  }

  const expiryDate = new Date(expirationDate);
  const today = new Date();
  const todayStart = startOfDay(today);
  const expiryMonthOffset = careConfig.inventory.expiryMonthOffset;

  // Vencido si la fecha es anterior al día calendario actual (alineado con backend)
  if (isBefore(expiryDate, todayStart)) return "expired";

  // Próximo a vencer si cae dentro del margen de meses configurado
  if (expiryMonthOffset !== null) {
    const referenceMonthEnd = endOfMonth(addMonths(today, expiryMonthOffset));
    if (!isAfter(expiryDate, referenceMonthEnd)) return "expiring_soon";
  }

  return "valid";
}

/**
 * Gets the expiration date range of products considered "expired" by
 * {@link getExpiryStatus}.
 */
export function getExpiredDateRange() {
  return { to: startOfDay(new Date()) };
}

/**
 * Gets the expiration date range of products considered "expiring_soon"
 */
export function getExpiringSoonDateRange(expiryMonthOffset: number) {
  const today = new Date();
  return {
    from: startOfMonth(addMonths(today, 1)),
    to: endOfMonth(addMonths(today, expiryMonthOffset)),
  };
}

/**
 * Checks if a product is restricted based on its expiration date (only "expired")
 * @param expirationDate - The expiration date string
 * @returns boolean - true if the product is expired
 */
export function isProductRestrictedFromDispensing(
  expirationDate: string | undefined,
  productType?: ProductKnowledgeType | string,
): boolean {
  return getExpiryStatus(expirationDate, productType) === "expired";
}

/**
 * Checks if a lot is valid for selection (not expired; expiring soon remains allowed with warning)
 * @param inventory - The inventory record
 * @returns boolean - true if the lot is valid for selection
 */
export function isLotAllowedForDispensing(inventory: InventoryRead) {
  return !isProductRestrictedFromDispensing(
    inventory.product.expiration_date,
    inventory.product.product_knowledge.product_type,
  );
}

/**
 * Gets the badge variant for displaying expiry status
 * @param expirationDate - The expiration date string
 * @param productType - Optional product type to enforce expiry on medications
 * @returns Badge variant - "destructive" for expired, "yellow" for expiring soon, "green" for valid
 */
export function getExpiryBadgeVariant(
  expirationDate: string | undefined,
  productType?: ProductKnowledgeType | string,
): React.ComponentProps<typeof Badge>["variant"] {
  const status = getExpiryStatus(expirationDate, productType);
  if (status === "expired") return "destructive";
  if (status === "expiring_soon") return "yellow";
  return "green";
}

/**
 * Formats the expiry date of a lot
 * @param inventory - The inventory object
 * @returns The formatted expiry date
 */
export function formatLotExpiry(inventory: InventoryRead) {
  return inventory.product.expiration_date
    ? formatDate(inventory.product.expiration_date, "MM/yyyy")
    : "-";
}
