import type { Bundle, DeliveryStation, Product } from "@/lib/types";

/** Prototype figure; not a schema field. SDD has no shipping-fee column (4.6). */
export const DELIVERY_ESTIMATE_MWK = 25_000;

export type ProductCartLine = {
  id: string;
  kind: "product";
  product: Product;
  qty: number;
  unitPriceMwk: number;
};

export type BundleCartLine = {
  id: string;
  kind: "bundle";
  bundle: Bundle;
  products: Product[];
  qty: number;
  unitPriceMwk: number;
  listPriceMwk: number;
};

export type CartLine = ProductCartLine | BundleCartLine;

export type CartPayload = {
  lines: CartLine[];
  subtotal: number;
  itemCount: number;
  deliveryStation: DeliveryStation | null;
  deliveryEstimateMwk: number;
};
