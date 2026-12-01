import { startOfDay } from "date-fns";

/**
 * Gets the expiration date threshold for dispensing products. Products with an
 * expiration date from today onwards are allowed to be dispensed, while products
 * expiring soon remain visible with warning badges under FEFO.
 */
export const getExpirationDateThresholdForDispensing = () => {
  return startOfDay(new Date());
};
