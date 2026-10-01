import { isUuid } from "@/lib/uuid";

const ORDER_NUMBER = /^KAH[0-9]{5}$/i;

export function normalizeOrderNumber(value: string): string | null {
  const trimmed = value.trim().toUpperCase();
  if (!ORDER_NUMBER.test(trimmed)) return null;
  return trimmed;
}

export function isOrderNumber(value: string): boolean {
  return normalizeOrderNumber(value) !== null;
}

export type OrderKey =
  | { kind: "uuid"; value: string }
  | { kind: "number"; value: string };

export function parseOrderKey(raw: string): OrderKey | null {
  const key = raw.trim();
  if (!key) return null;
  if (isUuid(key)) return { kind: "uuid", value: key };
  const orderNumber = normalizeOrderNumber(key);
  if (orderNumber) return { kind: "number", value: orderNumber };
  return null;
}
