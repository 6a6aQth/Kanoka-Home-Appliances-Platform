import { and, asc, desc, eq } from "drizzle-orm";
import { createDb } from "@/lib/db";
import { orderItems, orderStatusEvents, orders, products, users, warrantyRegistrations } from "@/lib/db/schema";
import { parseOrderKey } from "@/lib/order-number";
import { isUuid } from "@/lib/uuid";
import {
  WARRANTY_COLLECTION_DATE_MISSING,
  WARRANTY_ELIGIBLE_STATUS,
  isCoverOpenStatus,
  WARRANTY_NOT_READY_MESSAGE,
  calendarDateInZone,
  warrantyCover,
} from "@/lib/warranty-policy";

export { WARRANTY_ELIGIBLE_STATUS, WARRANTY_NOT_READY_MESSAGE };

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
  orderNumber: string;
  serialNumber: string;
  deliveryDate: string;
  registeredAt: string;
  product: { id: string; name: string } | null;
};

export type AdminWarrantyRow = WarrantyRegistrationDto & {
  customer: { name: string; email: string };
};

export type AccountWarrantyRow = {
  id: string;
  serialNumber: string;
  orderNumber: string;
  collectionDate: string;
  coverEnd: string;
  daysRemaining: number;
  expired: boolean;
  product: { id: string; name: string } | null;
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

function asDateString(value: string | Date): string {
  if (typeof value === "string") return value.slice(0, 10);
  return value.toISOString().slice(0, 10);
}

function assertReadyForCollection(status: string) {
  if (!isCoverOpenStatus(status)) {
    throw new WarrantyError(WARRANTY_NOT_READY_MESSAGE, 400);
  }
}

function orderKeyFrom(input: { orderId?: unknown; orderNumber?: unknown }): string {
  if (typeof input.orderNumber === "string" && input.orderNumber.trim()) {
    return input.orderNumber;
  }
  if (typeof input.orderId === "string") return input.orderId;
  return "";
}

async function resolveOwnedOrder(userId: string, orderKey: string) {
  const db = createDb();
  const key = orderKey.trim();
  if (!key) {
    throw new WarrantyError("orderNumber is required", 400);
  }

  const parsed = parseOrderKey(key);
  if (!parsed) {
    throw new WarrantyError("Use the order number from your confirmation (for example KAH00001).", 400);
  }

  const [row] =
    parsed.kind === "uuid"
      ? await db.select().from(orders).where(eq(orders.id, parsed.value)).limit(1)
      : await db.select().from(orders).where(eq(orders.orderNumber, parsed.value)).limit(1);
  if (!row) throw new WarrantyError("Order not found", 404);
  if (row.userId !== userId) {
    throw new WarrantyError("This order is not on your account.", 403);
  }
  return row;
}

async function collectionDateForOrder(orderId: string): Promise<string> {
  const db = createDb();
  const [event] = await db
    .select({ occurredAt: orderStatusEvents.occurredAt })
    .from(orderStatusEvents)
    .where(
      and(eq(orderStatusEvents.orderId, orderId), eq(orderStatusEvents.status, WARRANTY_ELIGIBLE_STATUS))
    )
    .orderBy(asc(orderStatusEvents.occurredAt))
    .limit(1);
  if (!event) {
    throw new WarrantyError(WARRANTY_COLLECTION_DATE_MISSING, 400);
  }
  return calendarDateInZone(event.occurredAt);
}

export async function registerWarranty(
  userId: string,
  input: {
    orderId?: unknown;
    orderNumber?: unknown;
    serialNumber?: unknown;
    productId?: unknown;
  }
): Promise<WarrantyRegistrationDto> {
  const orderKey = orderKeyFrom(input);
  const serialNumber = normalizeSerial(input.serialNumber);

  const order = await resolveOwnedOrder(userId, orderKey);
  assertReadyForCollection(order.status);
  const deliveryDate = await collectionDateForOrder(order.id);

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

  let product: { id: string; name: string } | null = null;
  if (productId) {
    const [named] = await db
      .select({ name: products.name })
      .from(products)
      .where(eq(products.id, productId))
      .limit(1);
    product = { id: productId, name: named?.name ?? "Product" };
  }

  try {
    const [inserted] = await db
      .insert(warrantyRegistrations)
      .values({
        userId,
        orderId: order.id,
        productId: productId || null,
        serialNumber,
        deliveryDate,
      })
      .returning();

    return {
      id: inserted.id,
      orderId: inserted.orderId,
      orderNumber: order.orderNumber,
      serialNumber: inserted.serialNumber,
      deliveryDate: asDateString(inserted.deliveryDate),
      registeredAt: inserted.registeredAt.toISOString(),
      product,
    };
  } catch (err) {
    if (uniqueViolation(err)) {
      throw new WarrantyError("This serial is already registered on that order.", 409);
    }
    throw err;
  }
}

type WarrantyUnit = { productId: string; serialNumber: string };

function parseUnits(raw: unknown): WarrantyUnit[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new WarrantyError("Choose at least one product and enter its serial number.", 400);
  }
  return raw.map((entry) => {
    if (!entry || typeof entry !== "object") {
      throw new WarrantyError("Each product needs a serial number.", 400);
    }
    const rec = entry as { productId?: unknown; serialNumber?: unknown };
    const productId = typeof rec.productId === "string" ? rec.productId.trim() : "";
    if (!isUuid(productId)) {
      throw new WarrantyError("Each product must be on this order.", 400);
    }
    return { productId, serialNumber: normalizeSerial(rec.serialNumber) };
  });
}

export async function registerWarrantySelection(
  userId: string,
  input: {
    orderId?: unknown;
    orderNumber?: unknown;
    wholeOrder?: unknown;
    items?: unknown;
  }
): Promise<WarrantyRegistrationDto[]> {
  const orderKey = orderKeyFrom(input);
  const wholeOrder = input.wholeOrder === true;
  const items = parseUnits(input.items);
  const order = await resolveOwnedOrder(userId, orderKey);
  assertReadyForCollection(order.status);
  const deliveryDate = await collectionDateForOrder(order.id);

  const db = createDb();
  const lines = await db
    .select({
      productId: orderItems.productId,
      quantity: orderItems.quantity,
      name: products.name,
    })
    .from(orderItems)
    .innerJoin(products, eq(orderItems.productId, products.id))
    .where(eq(orderItems.orderId, order.id));

  const qtyByProduct = new Map<string, number>();
  const nameByProduct = new Map<string, string>();
  for (const line of lines) {
    qtyByProduct.set(line.productId, (qtyByProduct.get(line.productId) ?? 0) + line.quantity);
    nameByProduct.set(line.productId, line.name);
  }
  if (qtyByProduct.size === 0) {
    throw new WarrantyError("This order has no products to register.", 400);
  }

  const serials = new Set<string>();
  const submitted = new Map<string, number>();
  for (const item of items) {
    if (serials.has(item.serialNumber)) {
      throw new WarrantyError("Each appliance needs its own serial number.", 400);
    }
    serials.add(item.serialNumber);
    if (!qtyByProduct.has(item.productId)) {
      throw new WarrantyError("That product is not on this order.", 400);
    }
    submitted.set(item.productId, (submitted.get(item.productId) ?? 0) + 1);
  }

  for (const [productId, count] of submitted) {
    const allowed = qtyByProduct.get(productId) ?? 0;
    if (count > allowed) {
      throw new WarrantyError("That product appears more times than it does on the order.", 400);
    }
  }

  if (wholeOrder) {
    for (const [productId, qty] of qtyByProduct) {
      if ((submitted.get(productId) ?? 0) !== qty) {
        throw new WarrantyError("Enter a serial number for every appliance on this order.", 400);
      }
    }
  }

  const existing = await db
    .select({
      productId: warrantyRegistrations.productId,
      serialNumber: warrantyRegistrations.serialNumber,
    })
    .from(warrantyRegistrations)
    .where(eq(warrantyRegistrations.orderId, order.id));

  const usedSerials = new Set(existing.map((row) => row.serialNumber));
  for (const item of items) {
    if (usedSerials.has(item.serialNumber)) {
      throw new WarrantyError("This serial is already registered on that order.", 409);
    }
  }

  const alreadyByProduct = new Map<string, number>();
  for (const row of existing) {
    if (!row.productId) continue;
    alreadyByProduct.set(row.productId, (alreadyByProduct.get(row.productId) ?? 0) + 1);
  }
  for (const [productId, count] of submitted) {
    const allowed = qtyByProduct.get(productId) ?? 0;
    if ((alreadyByProduct.get(productId) ?? 0) + count > allowed) {
      throw new WarrantyError("One of these products is already registered on that order.", 409);
    }
  }

  try {
    const inserted = await db
      .insert(warrantyRegistrations)
      .values(
        items.map((item) => ({
          userId,
          orderId: order.id,
          productId: item.productId,
          serialNumber: item.serialNumber,
          deliveryDate,
        }))
      )
      .returning();

    return inserted.map((row) => ({
      id: row.id,
      orderId: row.orderId,
      orderNumber: order.orderNumber,
      serialNumber: row.serialNumber,
      deliveryDate: asDateString(row.deliveryDate),
      registeredAt: row.registeredAt.toISOString(),
      product: row.productId
        ? { id: row.productId, name: nameByProduct.get(row.productId) ?? "Product" }
        : null,
    }));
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
      orderNumber: orders.orderNumber,
      productId: warrantyRegistrations.productId,
      productName: products.name,
      serialNumber: warrantyRegistrations.serialNumber,
      deliveryDate: warrantyRegistrations.deliveryDate,
      registeredAt: warrantyRegistrations.registeredAt,
      customerName: users.name,
      customerEmail: users.email,
    })
    .from(warrantyRegistrations)
    .innerJoin(users, eq(warrantyRegistrations.userId, users.id))
    .innerJoin(orders, eq(warrantyRegistrations.orderId, orders.id))
    .leftJoin(products, eq(warrantyRegistrations.productId, products.id))
    .orderBy(desc(warrantyRegistrations.registeredAt));

  return rows.map((row) => ({
    id: row.id,
    orderId: row.orderId,
    orderNumber: row.orderNumber,
    serialNumber: row.serialNumber,
    deliveryDate: asDateString(row.deliveryDate),
    registeredAt: row.registeredAt.toISOString(),
    product: row.productId ? { id: row.productId, name: row.productName ?? "Product" } : null,
    customer: { name: row.customerName, email: row.customerEmail },
  }));
}

export async function listAccountWarranties(userId: string): Promise<AccountWarrantyRow[]> {
  const db = createDb();
  const rows = await db
    .select({
      id: warrantyRegistrations.id,
      serialNumber: warrantyRegistrations.serialNumber,
      deliveryDate: warrantyRegistrations.deliveryDate,
      orderNumber: orders.orderNumber,
      productId: warrantyRegistrations.productId,
      productName: products.name,
    })
    .from(warrantyRegistrations)
    .innerJoin(orders, eq(warrantyRegistrations.orderId, orders.id))
    .leftJoin(products, eq(warrantyRegistrations.productId, products.id))
    .where(eq(warrantyRegistrations.userId, userId))
    .orderBy(desc(warrantyRegistrations.registeredAt));

  const today = calendarDateInZone(new Date());
  return rows.map((row) => {
    const collectionDate = asDateString(row.deliveryDate);
    const cover = warrantyCover(collectionDate, today);
    return {
      id: row.id,
      serialNumber: row.serialNumber,
      orderNumber: row.orderNumber,
      collectionDate,
      coverEnd: cover.coverEnd,
      daysRemaining: cover.daysRemaining,
      expired: cover.expired,
      product: row.productId ? { id: row.productId, name: row.productName ?? "Product" } : null,
    };
  });
}
