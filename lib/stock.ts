import type { StockStatus } from "./types";

/** SDD v1.1 proposed default, matching the prototype's implicit threshold. */
export const LOW_STOCK_THRESHOLD = 4;

/**
 * Single derivation for PRODUCT.stock_status.
 * Precedence (SDD Pre-Order Handling): In Stock → Low Stock → Pre-Order → Out of Stock.
 */
export function deriveStockStatus(stockCount: number, isPreorder: boolean): StockStatus {
  if (stockCount > LOW_STOCK_THRESHOLD) return "In Stock";
  if (stockCount > 0) return "Low Stock";
  if (isPreorder) return "Pre-Order";
  return "Out of Stock";
}
