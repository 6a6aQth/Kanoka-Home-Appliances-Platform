import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { addDays } from "@/lib/deposit";
import { createDb } from "@/lib/db";
import {
  balanceProofs,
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
  stageIndex,
  type BalanceProof,
  type BalanceProofStatus,
  type CanonicalStage,
  type OrderDeliveryStation,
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

function toProof(row: typeof balanceProofs.$inferSelect): BalanceProof {
  return {
    id: row.id,
    imageUrl: row.imageUrl,
    status: row.status,
    note: row.note,
    reviewedAt: row.reviewedAt ? row.reviewedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

async function latestProofByOrderId(orderIds: string[]): Promise<Map<string, BalanceProof>> {
  const map = new Map<string, BalanceProof>();
  if (orderIds.length === 0) return map;
  const db = createDb();
  const rows = await db
    .select()
    .from(balanceProofs)
    .where(inArray(balanceProofs.orderId, orderIds))
    .orderBy(desc(balanceProofs.createdAt));
  for (const row of rows) {
    if (!map.has(row.orderId)) map.set(row.orderId, toProof(row));
  }
  return map;
}

export async function latestProofForOrder(orderId: string): Promise<BalanceProof | null> {
  const map = await latestProofByOrderId([orderId]);
  return map.get(orderId) ?? null;
}

function toSummary(
  order: typeof orders.$inferSelect,
  itemCount: number,
  previews: OrderLinePreview[] = [],
  latestProofStatus: BalanceProofStatus | null = null,
  customer?: { name: string; email: string },
  deliveryStation: OrderDeliveryStation | null = null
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
    latestProofStatus,
    previews,
    customer,
    deliveryStation,
  };
}

function stationFromRow(row: {
  stationId: string | null;
  stationDistrict: string | null;
  stationAddress: string | null;
  stationMapsUrl: string | null;
  stationPhone: string | null;
  district: string;
}): OrderDeliveryStation | null {
  if (!row.stationId) return null;
  return {
    id: row.stationId,
    district: row.stationDistrict ?? row.district,
    address: row.stationAddress ?? "",
    mapsUrl: row.stationMapsUrl ?? "",
    phone: row.stationPhone ?? "",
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
  source: OrderStatusEventSource,
  message?: string | null
): Promise<void> {
  const db = createDb();
  await db.insert(orderStatusEvents).values({
    orderId,
    status,
    source,
    ...(message !== undefined ? { message } : {}),
  });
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
      stationId: deliveryStations.id,
      stationDistrict: deliveryStations.district,
      stationAddress: deliveryStations.address,
      stationMapsUrl: deliveryStations.mapsUrl,
      stationPhone: deliveryStations.phone,
    })
    .from(orders)
    .innerJoin(users, eq(orders.userId, users.id))
    .leftJoin(deliveryStations, eq(orders.deliveryStationId, deliveryStations.id))
    .where(eq(orders.userId, userId))
    .orderBy(desc(orders.createdAt));
  const ids = rows.map((r) => r.order.id);
  const [counts, previews, proofs] = await Promise.all([
    itemCountsByOrderId(ids),
    previewsByOrderId(ids),
    latestProofByOrderId(ids),
  ]);
  return rows.map((r) =>
    toSummary(
      r.order,
      counts.get(r.order.id) ?? 0,
      previews.get(r.order.id) ?? [],
      proofs.get(r.order.id)?.status ?? null,
      {
        name: r.customerName,
        email: r.customerEmail,
      },
      stationFromRow({ ...r, district: r.order.district })
    )
  );
}

export async function listAllOrders(): Promise<OrderSummary[]> {
  const db = createDb();
  const rows = await db
    .select({
      order: orders,
      customerName: users.name,
      customerEmail: users.email,
      stationId: deliveryStations.id,
      stationDistrict: deliveryStations.district,
      stationAddress: deliveryStations.address,
      stationMapsUrl: deliveryStations.mapsUrl,
      stationPhone: deliveryStations.phone,
    })
    .from(orders)
    .innerJoin(users, eq(orders.userId, users.id))
    .leftJoin(deliveryStations, eq(orders.deliveryStationId, deliveryStations.id))
    .orderBy(desc(orders.createdAt));
  const ids = rows.map((r) => r.order.id);
  const [counts, previews, proofs] = await Promise.all([
    itemCountsByOrderId(ids),
    previewsByOrderId(ids),
    latestProofByOrderId(ids),
  ]);
  return rows.map((r) =>
    toSummary(
      r.order,
      counts.get(r.order.id) ?? 0,
      previews.get(r.order.id) ?? [],
      proofs.get(r.order.id)?.status ?? null,
      {
        name: r.customerName,
        email: r.customerEmail,
      },
      stationFromRow({ ...r, district: r.order.district })
    )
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
  const payableKind = row.status === "submitted" || row.status === "payment_failed" ? "deposit" : null;
  const pendingChargeId = payableKind
    ? (payRows
        .filter((pay) => pay.kind === payableKind && pay.status === "pending")
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0]?.paychanguRef ?? null)
    : null;

  const latestProof = await latestProofForOrder(id);

  const eventRows = await db
    .select({
      status: orderStatusEvents.status,
      message: orderStatusEvents.message,
      occurredAt: orderStatusEvents.occurredAt,
      source: orderStatusEvents.source,
    })
    .from(orderStatusEvents)
    .where(eq(orderStatusEvents.orderId, id))
    .orderBy(orderStatusEvents.occurredAt);

  return {
    userId: row.userId,
    ...toSummary(
      row,
      itemCount,
      [],
      latestProof?.status ?? null,
      customer ? { name: customer.name, email: customer.email } : undefined
    ),
    shippedAt: row.shippedAt ? row.shippedAt.toISOString() : null,
    balancePaid,
    pendingChargeId,
    latestProof,
    payments: payRows.map((pay) => ({
      kind: pay.kind,
      status: pay.status,
      paychanguRef: pay.paychanguRef,
      createdAt: pay.createdAt.toISOString(),
    })),
    events: eventRows.map((event) => ({
      status: asStatus(event.status),
      message: event.message,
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

export type StageIntent = "update" | "edit";

export type StagePatch = {
  intent: StageIntent;
  status?: CanonicalStage;
  message?: string | null;
  estimatedReadyAt?: string | null;
  arrivalWindowDays?: 3 | 4;
  collectionImageUrl?: string;
};

function parseStageMessage(value: string | null | undefined): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const trimmed = value.trim();
  if (trimmed.length > 1000) {
    throw new OrderError("Stage message must be 1000 characters or fewer", 400);
  }
  return trimmed.length > 0 ? trimmed : null;
}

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

async function writeCurrentStageMessage(orderId: string, status: OrderStatus, message: string | null): Promise<void> {
  const db = createDb();
  const [event] = await db
    .select()
    .from(orderStatusEvents)
    .where(and(eq(orderStatusEvents.orderId, orderId), eq(orderStatusEvents.status, status)))
    .orderBy(desc(orderStatusEvents.occurredAt))
    .limit(1);
  if (event) {
    await db.update(orderStatusEvents).set({ message }).where(eq(orderStatusEvents.id, event.id));
    return;
  }
  await db.insert(orderStatusEvents).values({ orderId, status, source: "admin", message });
}

export async function patchOrderStage(key: string, input: StagePatch): Promise<OrderDetail> {
  const current = await getOrderDetail(key);
  if (!current) {
    throw new OrderError("Order not found", 404);
  }
  if (input.intent !== "update" && input.intent !== "edit") {
    throw new OrderError("intent must be update or edit", 400);
  }

  const message = parseStageMessage(input.message);
  if (input.intent === "update" && message !== undefined) {
    throw new OrderError("A stage message is set with Edit", 400);
  }

  const nextStatus = input.status ?? current.status;
  if (!isCanonicalStage(nextStatus)) {
    throw new OrderError("Choose one of the fulfilment stages", 400);
  }
  if (input.intent === "update" && input.status && stageIndex(input.status) <= stageIndex(current.status)) {
    throw new OrderError("Update can only move to a later stage", 400);
  }
  if (
    !input.status &&
    message === undefined &&
    input.estimatedReadyAt == null &&
    input.arrivalWindowDays == null &&
    input.collectionImageUrl == null
  ) {
    throw new OrderError("Nothing to update", 400);
  }
  if (input.intent === "update" && input.status === "ready_for_collection") {
    const proof = await latestProofForOrder(current.id);
    if (proof?.status !== "approved") {
      throw new OrderError("Ready for collection needs an approved proof of payment", 409);
    }
  }
  if (input.intent === "update" && input.status === "collected" && current.status !== "ready_for_collection") {
    throw new OrderError("Collected follows ready for collection", 409);
  }

  const image = input.collectionImageUrl?.trim();
  if (image && !isHttpsUrl(image)) {
    throw new OrderError("Pickup photo must be an https URL", 400);
  }
  const collectionImageUrl = image || current.collectionImageUrl;
  if ((nextStatus === "ready_for_collection" || nextStatus === "collected") && !collectionImageUrl) {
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

  const statusChanging = Boolean(input.status && input.status !== current.status);
  if (statusChanging) {
    await recordOrderStatusEvent(current.id, nextStatus, "admin", input.intent === "edit" ? (message ?? null) : null);
  } else if (input.intent === "edit" && message !== undefined) {
    await writeCurrentStageMessage(current.id, asStatus(current.status), message);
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
  await db.delete(balanceProofs).where(eq(balanceProofs.orderId, current.id));
  await db.delete(orders).where(eq(orders.id, current.id));
}

export async function submitBalanceProof(userId: string, key: string, imageUrl: string): Promise<BalanceProof> {
  const order = await getOrderRowByKey(key);
  if (!order || order.userId !== userId) {
    throw new OrderError("Order not found", 404);
  }
  if (order.status !== "awaiting_balance") {
    throw new OrderError("Upload a proof of payment once the order is awaiting the balance.", 409);
  }
  if (!isHttpsUrl(imageUrl)) {
    throw new OrderError("Proof image must be an https URL", 400);
  }
  const latest = await latestProofForOrder(order.id);
  if (latest?.status === "pending") {
    throw new OrderError("A proof of payment is already waiting for review.", 409);
  }
  if (latest?.status === "approved") {
    throw new OrderError("This order already has an approved proof of payment.", 409);
  }
  const db = createDb();
  const [row] = await db
    .insert(balanceProofs)
    .values({ orderId: order.id, imageUrl, status: "pending" })
    .returning();
  if (!row) {
    throw new OrderError("Could not store the proof of payment", 500);
  }
  return toProof(row);
}

export async function reviewBalanceProof(
  key: string,
  status: "approved" | "declined",
  note: string | null
): Promise<BalanceProof> {
  const order = await getOrderRowByKey(key);
  if (!order) throw new OrderError("Order not found", 404);
  const latest = await latestProofForOrder(order.id);
  if (!latest) {
    throw new OrderError("This order has no proof of payment to review.", 409);
  }
  if (latest.status !== "pending") {
    throw new OrderError("This proof has already been reviewed.", 409);
  }
  if (note && note.length > 1000) {
    throw new OrderError("Note must be 1000 characters or fewer", 400);
  }
  const db = createDb();
  const [row] = await db
    .update(balanceProofs)
    .set({ status, note, reviewedAt: new Date() })
    .where(eq(balanceProofs.id, latest.id))
    .returning();
  if (!row) {
    throw new OrderError("This order has no proof of payment to review.", 409);
  }
  return toProof(row);
}

export async function markOrderCollected(userId: string, key: string): Promise<OrderDetail> {
  const order = await getOrderRowByKey(key);
  if (!order || order.userId !== userId) {
    throw new OrderError("Order not found", 404);
  }
  if (order.status !== "ready_for_collection") {
    throw new OrderError("You can mark this order collected once it is ready for collection.", 409);
  }
  const db = createDb();
  await db.update(orders).set({ status: "collected" }).where(eq(orders.id, order.id));
  await recordOrderStatusEvent(order.id, "collected", "customer");
  const updated = await getOrderDetail(order.id);
  if (!updated) throw new OrderError("Order not found", 404);
  const { userId: _owner, ...detail } = updated;
  void _owner;
  return detail;
}
