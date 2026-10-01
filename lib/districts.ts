import type { District } from "@/lib/types";

export const DISTRICTS: District[] = ["Lilongwe", "Blantyre", "Mzuzu", "Mangochi"];

/** Shown on /delivery and as the short cart note. No MWK amount. */
export const COLLECTION_FEE_NOTE =
  "Collection at these stations has no delivery fee. Delivery to a specific address can be arranged — fees vary by location and are confirmed with Kanoka.";

export function isDistrict(value: string): value is District {
  return (DISTRICTS as string[]).includes(value);
}
