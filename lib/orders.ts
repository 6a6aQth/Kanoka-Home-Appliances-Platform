import { desc, eq, inArray, sql } from "drizzle-orm";
import { createDb } from "@/lib/db";
import { deliveryStations, orderItems, orders, products, users } from "@/lib/db/schema";
import {
  FULFILMENT_NEXT,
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
  return rows.map((r) => ({
    id: r.order.id,
    status: asStatus(r.order.status),
    totalMwk: r.order.totalMwk,
    district: r.order.district,
    itemCount: counts.get(r.order.id) ?? 0,
    createdAt: r.order.createdAt.toISOString(),
    customer: { name: r.customerName, email: r.customerEmail },
  }));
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
  return rows.map((r) => ({
    id: r.order.id,
    status: asStatus(r.order.status),
    totalMwk: r.order.totalMwk,
    district: r.order.district,
    itemCount: counts.get(r.order.id) ?? 0,
    createdAt: r.order.createdAt.toISOString(),
    customer: { name: r.customerName, email: r.customerEmail },
  }));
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

  return {
    userId: row.userId,
    id: row.id,
    status: asStatus(row.status),
    totalMwk: row.totalMwk,
    district: row.district,
    itemCount,
    createdAt: row.createdAt.toISOString(),
    customer: customer ? { name: customer.name, email: customer.email } : undefined,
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

export async function patchOrderFulfilment(id: string, requested: OrderStatus): Promise<OrderDetail> {
  const current = await getOrderDetail(id);
  if (!current) {
    throw new OrderError("Order not found", 404);
  }

  // Webhook (5.4) owns awaiting_payment → processing | payment_failed.
  // Admin may only advance processing → dispatched → delivered, one step, no reverse.
  const allowed = FULFILMENT_NEXT[current.status];
  if (!allowed || allowed !== requested) {
    throw new OrderError(
      `Cannot change status from ${current.status} to ${requested}. Allowed next step: ${allowed ?? "none"}.`,
      409
    );
  }

  const db = createDb();
  await db.update(orders).set({ status: requested }).where(eq(orders.id, id));
  const updated = await getOrderDetail(id);
  if (!updated) {
    throw new OrderError("Order not found", 404);
  }
  const { userId, ...detail } = updated;
  void userId;
  return detail;
}
