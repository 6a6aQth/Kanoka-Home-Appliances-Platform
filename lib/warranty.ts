import { and, desc, eq } from "drizzle-orm";
import { createDb } from "@/lib/db";
import { orderItems, orders, users, warrantyRegistrations } from "@/lib/db/schema";
import type { OrderStatus } from "@/lib/order-types";
import { isUuid } from "@/lib/uuid";

export const WARRANTY_ELIGIBLE_STATUSES = ["processing", "dispatched", "delivered"] as const;

const SERIAL_MAX = 64;

export class WarrantyError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
    this.name = "WarrantyError";
  }
}

export type WarrantyRegistrationDto = {
  id: string;
  orderId: string;
  serialNumber: string;
  deliveryDate: string;
  registeredAt: string;
};

export type AdminWarrantyRow = WarrantyRegistrationDto & {
  orderStatus: OrderStatus;
  customer: { name: string; email: string };
};

function uniqueViolation(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const code = "code" in err ? String((err as { code?: unknown }).code) : "";
  if (code === "23505") return true;
  const message = "message" in err ? String((err as { message?: unknown }).message) : "";
  return message.includes("warranty_order_serial") || message.includes("duplicate key");
}

function normalizeSerial(value: unknown): string {
  if (typeof value !== "string") {
    throw new WarrantyError("serialNumber is required", 400);
  }
  const serial = value.trim().toUpperCase();
  if (!serial) throw new WarrantyError("serialNumber is required", 400);
  if (serial.length > SERIAL_MAX) {
    throw new WarrantyError(`serialNumber must be ${SERIAL_MAX} characters or fewer`, 400);
  }
  return serial;
}

function parseDeliveryDate(value: unknown): string {
  if (typeof value !== "string") {
    throw new WarrantyError("deliveryDate is required (YYYY-MM-DD)", 400);
  }
  const trimmed = value.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) {
    throw new WarrantyError("deliveryDate must be YYYY-MM-DD", 400);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utc = Date.UTC(year, month - 1, day);
  const check = new Date(utc);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() + 1 !== month ||
    check.getUTCDate() !== day
  ) {
    throw new WarrantyError("deliveryDate is not a valid calendar date", 400);
  }
  const now = new Date();
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  if (utc > todayUtc) {
    throw new WarrantyError("deliveryDate cannot be in the future", 400);
  }
  return trimmed;
}

function asDateString(value: string | Date): string {
  if (typeof value === "string") return value.slice(0, 10);
  return value.toISOString().slice(0, 10);
}

function isEligibleStatus(status: string): boolean {
  return (WARRANTY_ELIGIBLE_STATUSES as readonly string[]).includes(status);
}

async function resolveOwnedOrder(userId: string, orderKey: string) {
  const db = createDb();
  const key = orderKey.trim();
  if (!key) {
    throw new WarrantyError("orderId is required", 400);
  }

  if (isUuid(key)) {
    const [row] = await db.select().from(orders).where(eq(orders.id, key)).limit(1);
    if (!row) throw new WarrantyError("Order not found", 404);
    if (row.userId !== userId) {
      throw new WarrantyError("This order is not on your account.", 403);
    }
    return row;
  }

  if (/^[0-9a-f]{8}$/i.test(key)) {
    const own = await db.select().from(orders).where(eq(orders.userId, userId));
    const prefix = key.toLowerCase();
    const matches = own.filter((o) => o.id.toLowerCase().startsWith(prefix));
    if (matches.length === 1) return matches[0];
    if (matches.length > 1) {
      throw new WarrantyError("Order number is ambiguous; use the full order id from your confirmation.", 400);
    }
    throw new WarrantyError("Order not found", 404);
  }

  throw new WarrantyError("Use the order id from your confirmation (full id or first 8 characters).", 400);
}

export async function registerWarranty(
  userId: string,
  input: { orderId?: unknown; serialNumber?: unknown; deliveryDate?: unknown; productId?: unknown }
): Promise<WarrantyRegistrationDto> {
  const orderKey = typeof input.orderId === "string" ? input.orderId : "";
  const serialNumber = normalizeSerial(input.serialNumber);
  const deliveryDate = parseDeliveryDate(input.deliveryDate);

  const order = await resolveOwnedOrder(userId, orderKey);
  if (!isEligibleStatus(order.status)) {
    throw new WarrantyError("Register warranty after the order is paid and in fulfilment.", 400);
  }

  const db = createDb();
  const productId = typeof input.productId === "string" ? input.productId.trim() : "";
  if (productId) {
    if (!isUuid(productId)) {
      throw new WarrantyError("productId must be a product id on this order", 400);
    }
    const [line] = await db
      .select({ productId: orderItems.productId })
      .from(orderItems)
      .where(and(eq(orderItems.orderId, order.id), eq(orderItems.productId, productId)))
      .limit(1);
    if (!line) {
      throw new WarrantyError("That product is not on this order.", 400);
    }
  }

  const [already] = await db
    .select({ id: warrantyRegistrations.id })
    .from(warrantyRegistrations)
    .where(
      and(eq(warrantyRegistrations.orderId, order.id), eq(warrantyRegistrations.serialNumber, serialNumber))
    )
    .limit(1);
  if (already) {
    throw new WarrantyError("This serial is already registered on that order.", 409);
  }

  try {
    const [inserted] = await db
      .insert(warrantyRegistrations)
      .values({
        userId,
        orderId: order.id,
        serialNumber,
        deliveryDate,
      })
      .returning();

    return {
      id: inserted.id,
      orderId: inserted.orderId,
      serialNumber: inserted.serialNumber,
      deliveryDate: asDateString(inserted.deliveryDate),
      registeredAt: inserted.registeredAt.toISOString(),
    };
  } catch (err) {
    if (uniqueViolation(err)) {
      throw new WarrantyError("This serial is already registered on that order.", 409);
    }
    throw err;
  }
}

export async function listWarrantyRegistrations(): Promise<AdminWarrantyRow[]> {
  const db = createDb();
  const rows = await db
    .select({
      id: warrantyRegistrations.id,
      orderId: warrantyRegistrations.orderId,
      serialNumber: warrantyRegistrations.serialNumber,
      deliveryDate: warrantyRegistrations.deliveryDate,
      registeredAt: warrantyRegistrations.registeredAt,
      orderStatus: orders.status,
      customerName: users.name,
      customerEmail: users.email,
    })
    .from(warrantyRegistrations)
    .innerJoin(users, eq(warrantyRegistrations.userId, users.id))
    .innerJoin(orders, eq(warrantyRegistrations.orderId, orders.id))
    .orderBy(desc(warrantyRegistrations.registeredAt));

  return rows.map((row) => ({
    id: row.id,
    orderId: row.orderId,
    serialNumber: row.serialNumber,
    deliveryDate: asDateString(row.deliveryDate),
    registeredAt: row.registeredAt.toISOString(),
    orderStatus: row.orderStatus as OrderStatus,
    customer: { name: row.customerName, email: row.customerEmail },
  }));
}
