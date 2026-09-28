import { desc, eq, inArray, sql } from "drizzle-orm";
import { addDays } from "@/lib/deposit";
import { createDb } from "@/lib/db";
import { deliveryStations, orderItems, orders, payments, products, users } from "@/lib/db/schema";
import {
  isCanonicalStage,
  type CanonicalStage,
  type OrderDetail,
  type OrderStatus,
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
  customer?: { name: string; email: string }
): OrderSummary {
  return {
    id: order.id,
    status: asStatus(order.status),
    totalMwk: order.totalMwk,
    depositMwk: order.depositMwk,
    balanceMwk: order.balanceMwk,
    district: order.district,
    itemCount,
    createdAt: order.createdAt.toISOString(),
    estimatedReadyAt: order.estimatedReadyAt ? order.estimatedReadyAt.toISOString() : null,
    collectionImageUrl: order.collectionImageUrl,
    customer,
  };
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
  const counts = await itemCountsByOrderId(rows.map((r) => r.order.id));
  return rows.map((r) =>
    toSummary(r.order, counts.get(r.order.id) ?? 0, { name: r.customerName, email: r.customerEmail })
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
  const counts = await itemCountsByOrderId(rows.map((r) => r.order.id));
  return rows.map((r) =>
    toSummary(r.order, counts.get(r.order.id) ?? 0, { name: r.customerName, email: r.customerEmail })
  );
}

export async function getOrderDetail(id: string): Promise<(OrderDetail & { userId: string }) | null> {
  const db = createDb();
  const [row] = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
  if (!row) return null;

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

  return {
    userId: row.userId,
    ...toSummary(row, itemCount, customer ? { name: customer.name, email: customer.email } : undefined),
    shippedAt: row.shippedAt ? row.shippedAt.toISOString() : null,
    balancePaid,
    pendingChargeId,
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
      leadTime: station.leadTime,
      phone: station.phone,
    },
  };
}

export type StagePatch = {
  status?: CanonicalStage;
  estimatedReadyAt?: string | null;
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

export async function patchOrderStage(id: string, input: StagePatch): Promise<OrderDetail> {
  const current = await getOrderDetail(id);
  if (!current) {
    throw new OrderError("Order not found", 404);
  }

  const nextStatus = input.status ?? current.status;
  if (!isCanonicalStage(nextStatus)) {
    throw new OrderError("Choose one of the eight import stages", 400);
  }
  if (!input.status && input.estimatedReadyAt == null && input.collectionImageUrl == null) {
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
  if (enteringArrival) {
    shippedAt = shippedAt ?? new Date();
    estimatedReadyAt = input.estimatedReadyAt ? parseReadyAt(input.estimatedReadyAt) : addDays(shippedAt, 3);
  } else if (input.estimatedReadyAt) {
    estimatedReadyAt = parseReadyAt(input.estimatedReadyAt);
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
    .where(eq(orders.id, id));

  const updated = await getOrderDetail(id);
  if (!updated) {
    throw new OrderError("Order not found", 404);
  }
  const { userId, ...detail } = updated;
  void userId;
  return detail;
}
