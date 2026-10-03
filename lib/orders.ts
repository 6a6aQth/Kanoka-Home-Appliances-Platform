import { desc, eq, inArray, sql } from "drizzle-orm";
import { addDays } from "@/lib/deposit";
import { createDb } from "@/lib/db";
import {
  deliveryStations,
  orderItems,
  orderStatusEvents,
  orders,
  payments,
  products,
  reviews,
  users,
  warrantyRegistrations,
} from "@/lib/db/schema";
import { parseOrderKey } from "@/lib/order-number";
import {
  isCanonicalStage,
  showsArrivalEstimate,
  type CanonicalStage,
  type OrderDetail,
  type OrderLinePreview,
  type OrderStatus,
  type OrderStatusEventSource,
  type OrderSummary,
} from "@/lib/order-types";

export class OrderError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
    this.name = "OrderError";
  }
}

async function itemCountsByOrderId(orderIds: string[]): Promise<Map<string, number>> {
  const map = new Map<string, number>();
  if (orderIds.length === 0) return map;
  const db = createDb();
  const rows = await db
    .select({
      orderId: orderItems.orderId,
      itemCount: sql<number>`coalesce(sum(${orderItems.quantity}), 0)::int`,
    })
    .from(orderItems)
    .where(inArray(orderItems.orderId, orderIds))
    .groupBy(orderItems.orderId);
  for (const row of rows) {
    map.set(row.orderId, Number(row.itemCount));
  }
  return map;
}

function asStatus(value: string): OrderStatus {
  return value as OrderStatus;
}

function toSummary(
  order: typeof orders.$inferSelect,
  itemCount: number,
  previews: OrderLinePreview[] = [],
  customer?: { name: string; email: string }
): OrderSummary {
  const status = asStatus(order.status);
  return {
    id: order.id,
    orderNumber: order.orderNumber,
    status,
    totalMwk: order.totalMwk,
    depositMwk: order.depositMwk,
    balanceMwk: order.balanceMwk,
    district: order.district,
    itemCount,
    createdAt: order.createdAt.toISOString(),
    estimatedReadyAt:
      showsArrivalEstimate(status) && order.estimatedReadyAt ? order.estimatedReadyAt.toISOString() : null,
    collectionImageUrl: order.collectionImageUrl,
    previews,
    customer,
  };
}

async function previewsByOrderId(orderIds: string[]): Promise<Map<string, OrderLinePreview[]>> {
  const map = new Map<string, OrderLinePreview[]>();
  if (orderIds.length === 0) return map;
  const db = createDb();
  const rows = await db
    .select({
      orderId: orderItems.orderId,
      name: products.name,
      quantity: orderItems.quantity,
      imageUrl: products.imageUrl,
    })
    .from(orderItems)
    .innerJoin(products, eq(orderItems.productId, products.id))
    .where(inArray(orderItems.orderId, orderIds));
  for (const row of rows) {
    const list = map.get(row.orderId) ?? [];
    list.push({
      name: row.name,
      quantity: row.quantity,
      imageUrl: row.imageUrl,
    });
    map.set(row.orderId, list);
  }
  return map;
}

export async function recordOrderStatusEvent(
  orderId: string,
  status: OrderStatus,
  source: OrderStatusEventSource
): Promise<void> {
  const db = createDb();
  await db.insert(orderStatusEvents).values({ orderId, status, source });
}

export async function getOrderRowByKey(raw: string): Promise<typeof orders.$inferSelect | null> {
  const parsed = parseOrderKey(raw);
  if (!parsed) return null;
  const db = createDb();
  const [row] =
    parsed.kind === "uuid"
      ? await db.select().from(orders).where(eq(orders.id, parsed.value)).limit(1)
      : await db.select().from(orders).where(eq(orders.orderNumber, parsed.value)).limit(1);
  return row ?? null;
}

export async function listOrdersForUser(userId: string): Promise<OrderSummary[]> {
  const db = createDb();
  const rows = await db
    .select({
      order: orders,
      customerName: users.name,
      customerEmail: users.email,
    })
    .from(orders)
    .innerJoin(users, eq(orders.userId, users.id))
    .where(eq(orders.userId, userId))
    .orderBy(desc(orders.createdAt));
  const ids = rows.map((r) => r.order.id);
  const [counts, previews] = await Promise.all([itemCountsByOrderId(ids), previewsByOrderId(ids)]);
  return rows.map((r) =>
    toSummary(r.order, counts.get(r.order.id) ?? 0, previews.get(r.order.id) ?? [], {
      name: r.customerName,
      email: r.customerEmail,
    })
  );
}

export async function listAllOrders(): Promise<OrderSummary[]> {
  const db = createDb();
  const rows = await db
    .select({
      order: orders,
      customerName: users.name,
      customerEmail: users.email,
    })
    .from(orders)
    .innerJoin(users, eq(orders.userId, users.id))
    .orderBy(desc(orders.createdAt));
  const ids = rows.map((r) => r.order.id);
  const [counts, previews] = await Promise.all([itemCountsByOrderId(ids), previewsByOrderId(ids)]);
  return rows.map((r) =>
    toSummary(r.order, counts.get(r.order.id) ?? 0, previews.get(r.order.id) ?? [], {
      name: r.customerName,
      email: r.customerEmail,
    })
  );
}

export async function getOrderDetail(key: string): Promise<(OrderDetail & { userId: string }) | null> {
  const row = await getOrderRowByKey(key);
  if (!row) return null;
  const id = row.id;

  const db = createDb();
  const [station] = await db
    .select()
    .from(deliveryStations)
    .where(eq(deliveryStations.id, row.deliveryStationId))
    .limit(1);
  if (!station) return null;

  const [customer] = await db.select().from(users).where(eq(users.id, row.userId)).limit(1);

  const lines = await db
    .select({
      productId: orderItems.productId,
      quantity: orderItems.quantity,
      unitPriceMwk: orderItems.unitPriceMwk,
      name: products.name,
      slug: products.slug,
    })
    .from(orderItems)
    .innerJoin(products, eq(orderItems.productId, products.id))
    .where(eq(orderItems.orderId, id));

  const itemCount = lines.reduce((sum, l) => sum + l.quantity, 0);
  const payRows = await db
    .select({
      kind: payments.kind,
      status: payments.status,
      paychanguRef: payments.paychanguRef,
      createdAt: payments.createdAt,
    })
    .from(payments)
    .where(eq(payments.orderId, id));
  const balancePaid = payRows.some((pay) => pay.kind === "balance" && pay.status === "completed");
  const payableKind =
    row.status === "awaiting_balance" ? "balance" : row.status === "submitted" || row.status === "payment_failed" ? "deposit" : null;
  const pendingChargeId = payableKind
    ? (payRows
        .filter((pay) => pay.kind === payableKind && pay.status === "pending")
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0]?.paychanguRef ?? null)
    : null;

  const eventRows = await db
    .select({
      status: orderStatusEvents.status,
      occurredAt: orderStatusEvents.occurredAt,
      source: orderStatusEvents.source,
    })
    .from(orderStatusEvents)
    .where(eq(orderStatusEvents.orderId, id))
    .orderBy(orderStatusEvents.occurredAt);

  return {
    userId: row.userId,
    ...toSummary(row, itemCount, [], customer ? { name: customer.name, email: customer.email } : undefined),
    shippedAt: row.shippedAt ? row.shippedAt.toISOString() : null,
    balancePaid,
    pendingChargeId,
    payments: payRows.map((pay) => ({
      kind: pay.kind,
      status: pay.status,
      paychanguRef: pay.paychanguRef,
      createdAt: pay.createdAt.toISOString(),
    })),
    events: eventRows.map((event) => ({
      status: asStatus(event.status),
      occurredAt: event.occurredAt.toISOString(),
      source: event.source,
    })),
    lines: lines.map((l) => ({
      productId: l.productId,
      name: l.name,
      slug: l.slug,
      quantity: l.quantity,
      unitPriceMwk: l.unitPriceMwk,
    })),
    deliveryStation: {
      id: station.id,
      district: station.district,
      address: station.address,
      mapsUrl: station.mapsUrl,
      phone: station.phone,
    },
  };
}

export type StagePatch = {
  status?: CanonicalStage;
  estimatedReadyAt?: string | null;
  arrivalWindowDays?: 3 | 4;
  collectionImageUrl?: string;
};

function parseReadyAt(value: string): Date {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new OrderError("estimatedReadyAt must be a valid date", 400);
  }
  return date;
}

function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

function daysBetween(from: Date, to: Date): number {
  return Math.round((to.getTime() - from.getTime()) / (24 * 60 * 60 * 1000));
}

function readyAtForWindow(shippedAt: Date, days: 3 | 4): Date {
  return addDays(shippedAt, days);
}

function parseArrivalWindowDays(value: unknown): 3 | 4 | undefined {
  if (value === 3 || value === 4) return value;
  if (value === "3" || value === "4") return Number(value) as 3 | 4;
  return undefined;
}

export { parseArrivalWindowDays };

export async function patchOrderStage(key: string, input: StagePatch): Promise<OrderDetail> {
  const current = await getOrderDetail(key);
  if (!current) {
    throw new OrderError("Order not found", 404);
  }

  const nextStatus = input.status ?? current.status;
  if (!isCanonicalStage(nextStatus)) {
    throw new OrderError("Choose one of the eight import stages", 400);
  }
  if (!input.status && input.estimatedReadyAt == null && input.arrivalWindowDays == null && input.collectionImageUrl == null) {
    throw new OrderError("Nothing to update", 400);
  }

  const image = input.collectionImageUrl?.trim();
  if (image && !isHttpsUrl(image)) {
    throw new OrderError("Pickup photo must be an https URL", 400);
  }
  const collectionImageUrl = image || current.collectionImageUrl;
  if (nextStatus === "ready_for_collection" && !collectionImageUrl) {
    throw new OrderError("Ready for collection needs a pickup photo", 409);
  }

  let shippedAt = current.shippedAt ? new Date(current.shippedAt) : null;
  let estimatedReadyAt = current.estimatedReadyAt ? new Date(current.estimatedReadyAt) : null;
  const enteringArrival = input.status === "estimated_arrival" && current.status !== "estimated_arrival";
  const windowDays = input.arrivalWindowDays;

  if (enteringArrival) {
    shippedAt = shippedAt ?? new Date();
    if (windowDays) {
      estimatedReadyAt = readyAtForWindow(shippedAt, windowDays);
    } else if (input.estimatedReadyAt) {
      const parsed = parseReadyAt(input.estimatedReadyAt);
      const days = daysBetween(shippedAt, parsed);
      if (days !== 3 && days !== 4) {
        throw new OrderError("Arrival estimate must be 3 or 4 days after ship date", 400);
      }
      estimatedReadyAt = readyAtForWindow(shippedAt, days);
    } else {
      estimatedReadyAt = readyAtForWindow(shippedAt, 4);
    }
  } else if (windowDays) {
    if (!shippedAt) {
      throw new OrderError("Set estimated arrival before choosing a 3 or 4 day window", 400);
    }
    estimatedReadyAt = readyAtForWindow(shippedAt, windowDays);
  } else if (input.estimatedReadyAt) {
    if (!shippedAt) {
      throw new OrderError("Set estimated arrival before choosing a ready date", 400);
    }
    const parsed = parseReadyAt(input.estimatedReadyAt);
    const days = daysBetween(shippedAt, parsed);
    if (days !== 3 && days !== 4) {
      throw new OrderError("Arrival estimate must be 3 or 4 days after ship date", 400);
    }
    estimatedReadyAt = readyAtForWindow(shippedAt, days);
  }

  const db = createDb();
  await db
    .update(orders)
    .set({
      status: nextStatus,
      shippedAt,
      estimatedReadyAt,
      collectionImageUrl,
    })
    .where(eq(orders.id, current.id));

  if (input.status && input.status !== current.status) {
    await recordOrderStatusEvent(current.id, nextStatus, "admin");
  }

  const updated = await getOrderDetail(current.id);
  if (!updated) {
    throw new OrderError("Order not found", 404);
  }
  const { userId, ...detail } = updated;
  void userId;
  return detail;
}

export async function deleteOrder(raw: string): Promise<void> {
  const current = await getOrderRowByKey(raw);
  if (!current) throw new OrderError("Order not found", 404);
  const db = createDb();
  await db.delete(warrantyRegistrations).where(eq(warrantyRegistrations.orderId, current.id));
  await db.update(reviews).set({ orderId: null }).where(eq(reviews.orderId, current.id));
  await db.delete(payments).where(eq(payments.orderId, current.id));
  await db.delete(orders).where(eq(orders.id, current.id));
}
