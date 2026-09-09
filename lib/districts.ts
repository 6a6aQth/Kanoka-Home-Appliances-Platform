import type { District } from "@/lib/types";

export const DISTRICTS: District[] = ["Lilongwe", "Blantyre", "Mzuzu", "Zomba", "Mangochi"];

export function isDistrict(value: string): value is District {
  return (DISTRICTS as string[]).includes(value);
}
