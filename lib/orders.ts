import { del } from "@vercel/blob";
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
  paymentStatusEvents,
  products,
  reviews,
  users,
  warrantyRegistrations,
} from "@/lib/db/schema";
import { parseOrderKey } from "@/lib/order-number";
import {
  CANONICAL_STAGES,
  isCanonicalStage,
  isPaymentClearedForStages,
  showsArrivalEstimate,
  stageIndex,
  type BalanceProof,
  type BalanceProofStatus,
  type CanonicalStage,
  type OrderDeliveryStation,
  type OrderDetail,
  type OrderLinePreview,
  type OrderPayment,
  type OrderStatus,
  type OrderStatusEventSource,
  type OrderSummary,
  type PaymentStatus,
  type PaymentStatusEvent,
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
  deliveryStation: OrderDeliveryStation | null = null,
  paymentInfo?: { status: PaymentStatus | null; method: string | null }
): OrderSummary {
  const status = asStatus(order.status);
  return {
    id: order.id,
    orderNumber: order.orderNumber,
    status,
    paymentStatus: paymentInfo?.status ?? null,
    paymentMethod: paymentInfo?.method ?? null,
    totalMwk: order.totalMwk,
    depositMwk: order.depositMwk,
    balanceMwk: order.balanceMwk,
    district: order.district,
    itemCount,
    createdAt: order.createdAt.toISOString(),
    estimatedReadyAt:
      showsArrivalEstimate(status) && order.estimatedReadyAt ? order.estimatedReadyAt.toISOString() : null,
    collectionImageUrl: order.collectionImageUrl,
    popDeclineNote: order.popDeclineNote,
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

async function paymentInfoByOrderId(
  orderIds: string[]
): Promise<Map<string, { status: PaymentStatus | null; method: string | null }>> {
  const map = new Map<string, { status: PaymentStatus | null; method: string | null }>();
  if (orderIds.length === 0) return map;
  const db = createDb();
  const rows = await db
    .select({
      orderId: payments.orderId,
      status: payments.status,
      method: payments.method,
    })
    .from(payments)
    .where(inArray(payments.orderId, orderIds))
    .orderBy(desc(payments.createdAt));
  for (const row of rows) {
    if (!map.has(row.orderId)) {
      map.set(row.orderId, {
        status: row.status as PaymentStatus,
        method: row.method,
      });
    }
  }
  return map;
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
      unitPriceMwk: orderItems.unitPriceMwk,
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
      unitPriceMwk: row.unitPriceMwk,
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
  message?: string | null,
  occurredAt?: Date
): Promise<void> {
  const db = createDb();
  await db.insert(orderStatusEvents).values({
    orderId,
    status,
    source,
    ...(message !== undefined ? { message } : {}),
    ...(occurredAt ? { occurredAt } : {}),
  });
}

/**
 * Forward moves stamp every skipped canonical stage with the same time as the stage just reached.
 * Stages that already have a timestamp keep it, except the destination, which matches this update.
 */
export async function recordStageSpan(
  orderId: string,
  fromStatus: OrderStatus,
  toStatus: CanonicalStage,
  source: OrderStatusEventSource,
  message?: string | null
): Promise<void> {
  if (!isCanonicalStage(fromStatus)) {
    await recordOrderStatusEvent(orderId, toStatus, source, message);
    return;
  }
  const db = createDb();
  const existing = await db
    .select({ status: orderStatusEvents.status })
    .from(orderStatusEvents)
    .where(eq(orderStatusEvents.orderId, orderId));
  const have = new Set(existing.map((row) => row.status));
  const occurredAt = new Date();
  const start = stageIndex(fromStatus) + 1;
  const end = stageIndex(toStatus);
  const rows: {
    orderId: string;
    status: CanonicalStage;
    source: OrderStatusEventSource;
    message: string | null;
    occurredAt: Date;
  }[] = [];
  for (let index = start; index <= end; index += 1) {
    const status = CANONICAL_STAGES[index];
    if (!status || have.has(status)) continue;
    rows.push({
      orderId,
      status,
      source,
      message: status === toStatus ? (message ?? null) : null,
      occurredAt,
    });
  }
  if (have.has(toStatus)) {
    await db
      .update(orderStatusEvents)
      .set({ occurredAt, ...(message !== undefined ? { message: message ?? null } : {}) })
      .where(and(eq(orderStatusEvents.orderId, orderId), eq(orderStatusEvents.status, toStatus)));
  }
  if (rows.length > 0) {
    await db.insert(orderStatusEvents).values(rows);
  }
}

function blobToken() {
  return process.env["BLOB_READ_WRITE_TOKEN"]?.trim().replace(/^["']|["']$/g, "") ?? "";
}

async function deleteBlob(url: string | null | undefined): Promise<void> {
  const token = blobToken();
  if (!token || !url || !url.startsWith("https://")) return;
  try {
    await del(url, { token });
  } catch (err) {
    console.error("blob delete failed", err instanceof Error ? err.name : "error");
  }
}

function declineAlert(note: string | null): string {
  return note
    ? `Your proof of payment was declined. ${note} Please upload another.`
    : "Your proof of payment was declined. Please upload another.";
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
  const [counts, previews, proofs, paymentInfos] = await Promise.all([
    itemCountsByOrderId(ids),
    previewsByOrderId(ids),
    latestProofByOrderId(ids),
    paymentInfoByOrderId(ids),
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
      stationFromRow({ ...r, district: r.order.district }),
      paymentInfos.get(r.order.id)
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
  const [counts, previews, proofs, paymentInfos] = await Promise.all([
    itemCountsByOrderId(ids),
    previewsByOrderId(ids),
    latestProofByOrderId(ids),
    paymentInfoByOrderId(ids),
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
      stationFromRow({ ...r, district: r.order.district }),
      paymentInfos.get(r.order.id)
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
      id: payments.id,
      method: payments.method,
      mobile: payments.mobile,
      status: payments.status,
      ids: payments.ids,
      bankDetails: payments.bankDetails,
      feeMwk: payments.feeMwk,
      note: payments.note,
      createdAt: payments.createdAt,
    })
    .from(payments)
    .where(eq(payments.orderId, id));

  const latestProof = await latestProofForOrder(id);
  const balancePaid = latestProof?.status === "approved";
  const pendingChargeId =
    row.status === "order_pending" || row.status === "submitted" || row.status === "payment_failed"
      ? (payRows
          .filter((pay) => pay.status === "pending")
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0]?.id ?? null)
      : null;

  const paymentEventRows = await db
    .select({
      id: paymentStatusEvents.id,
      paymentId: paymentStatusEvents.paymentId,
      previousStatus: paymentStatusEvents.previousStatus,
      newStatus: paymentStatusEvents.newStatus,
      source: paymentStatusEvents.source,
      changedByName: paymentStatusEvents.changedByName,
      note: paymentStatusEvents.note,
      occurredAt: paymentStatusEvents.occurredAt,
    })
    .from(paymentStatusEvents)
    .where(eq(paymentStatusEvents.orderId, id))
    .orderBy(desc(paymentStatusEvents.occurredAt));

  const latestPay = payRows[0];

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
      customer ? { name: customer.name, email: customer.email } : undefined,
      stationFromRow({
        stationId: station.id,
        stationDistrict: station.district,
        stationAddress: station.address,
        stationMapsUrl: station.mapsUrl,
        stationPhone: station.phone,
        district: row.district,
      }),
      latestPay ? { status: latestPay.status as PaymentStatus, method: latestPay.method } : undefined
    ),
    shippedAt: row.shippedAt ? row.shippedAt.toISOString() : null,
    balancePaid,
    pendingChargeId,
    latestProof,
    payments: payRows.map((pay) => ({
      id: pay.id,
      method: pay.method,
      mobile: pay.mobile,
      status: pay.status,
      feeMwk: pay.feeMwk,
      note: pay.note,
      ids: pay.ids as OrderPayment["ids"],
      bankDetails: pay.bankDetails as OrderPayment["bankDetails"],
      createdAt: pay.createdAt.toISOString(),
    })),
    paymentEvents: paymentEventRows.map(
      (evt): PaymentStatusEvent => ({
        id: evt.id,
        paymentId: evt.paymentId,
        previousStatus: evt.previousStatus,
        newStatus: evt.newStatus,
        source: evt.source,
        changedByName: evt.changedByName,
        note: evt.note,
        occurredAt: evt.occurredAt.toISOString(),
      })
    ),
    events: eventRows
      .map((event) => ({
        status: asStatus(event.status),
        message: event.message,
        occurredAt: event.occurredAt.toISOString(),
        source: event.source,
      }))
      .sort((a, b) => {
        const time = new Date(a.occurredAt).getTime() - new Date(b.occurredAt).getTime();
        if (time !== 0) return time;
        return stageIndex(a.status) - stageIndex(b.status);
      }),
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
  clearCollectionImage?: boolean;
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
  if (input.status && !isPaymentClearedForStages(current.paymentStatus)) {
    throw new OrderError("Deposit payment must be Success or Settled before advancing order stages", 409);
  }
  if (input.status && current.status === "review") {
    throw new OrderError("Confirm the deposit payment from manual review before advancing order stages", 409);
  }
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
    input.collectionImageUrl == null &&
    !input.clearCollectionImage
  ) {
    throw new OrderError("Nothing to update", 400);
  }
  if (
    input.status === "ready_for_collection" ||
    (input.intent === "update" && input.status === "awaiting_collection")
  ) {
    const proof = await latestProofForOrder(current.id);
    if (proof?.status !== "approved") {
      throw new OrderError("Approve the proof of payment before this stage", 409);
    }
  }
  if (input.intent === "update" && input.status === "collected" && current.status !== "ready_for_collection") {
    throw new OrderError("Collected follows ready for collection", 409);
  }

  const image = input.collectionImageUrl?.trim();
  if (image && !isHttpsUrl(image)) {
    throw new OrderError("Pickup photo must be an https URL", 400);
  }
  let collectionImageUrl = current.collectionImageUrl;
  if (input.clearCollectionImage) {
    await deleteBlob(current.collectionImageUrl);
    collectionImageUrl = null;
  } else if (image) {
    collectionImageUrl = image;
  }
  if (
    !input.clearCollectionImage &&
    (nextStatus === "ready_for_collection" || nextStatus === "collected") &&
    !collectionImageUrl
  ) {
    throw new OrderError("Ready for collection needs a pickup photo", 409);
  }

  let shippedAt = current.shippedAt ? new Date(current.shippedAt) : null;
  let estimatedReadyAt = current.estimatedReadyAt ? new Date(current.estimatedReadyAt) : null;
  const enteringArrival = input.status === "estimated_arrival" && current.status !== "estimated_arrival";
  const skippingPastArrival =
    Boolean(input.status) &&
    stageIndex(current.status) < stageIndex("estimated_arrival") &&
    stageIndex(nextStatus) > stageIndex("estimated_arrival");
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
  } else if (skippingPastArrival && !estimatedReadyAt) {
    shippedAt = shippedAt ?? new Date();
    estimatedReadyAt = readyAtForWindow(shippedAt, windowDays ?? 4);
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
  if (statusChanging && isCanonicalStage(nextStatus)) {
    const forward = stageIndex(nextStatus) > stageIndex(current.status);
    if (forward) {
      await recordStageSpan(
        current.id,
        current.status,
        nextStatus,
        "admin",
        input.intent === "edit" ? (message ?? null) : null
      );
    } else {
      await recordOrderStatusEvent(current.id, nextStatus, "admin", input.intent === "edit" ? (message ?? null) : null);
    }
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
  const latest = await latestProofForOrder(order.id);
  const canUpload =
    (order.status === "awaiting_balance" || order.status === "review_pop") &&
    latest?.status !== "pending" &&
    latest?.status !== "approved";
  if (!canUpload) {
    throw new OrderError("Upload a proof of payment once the order is awaiting the balance.", 409);
  }
  if (!isHttpsUrl(imageUrl)) {
    throw new OrderError("Proof image must be an https URL", 400);
  }
  const db = createDb();
  await db.delete(balanceProofs).where(and(eq(balanceProofs.orderId, order.id), eq(balanceProofs.status, "declined")));
  const [row] = await db
    .insert(balanceProofs)
    .values({ orderId: order.id, imageUrl, status: "pending" })
    .returning();
  if (!row) {
    throw new OrderError("Could not store the proof of payment", 500);
  }
  if (order.status === "awaiting_balance") {
    await db.update(orders).set({ status: "review_pop", popDeclineNote: null }).where(eq(orders.id, order.id));
    await recordStageSpan(order.id, order.status, "review_pop", "customer");
  } else {
    await db.update(orders).set({ popDeclineNote: null }).where(eq(orders.id, order.id));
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
  if (status === "declined") {
    await deleteBlob(latest.imageUrl);
    await db.delete(balanceProofs).where(eq(balanceProofs.id, latest.id));
    const alert = declineAlert(note);
    if (order.status !== "review_pop") {
      await db.update(orders).set({ status: "review_pop", popDeclineNote: alert }).where(eq(orders.id, order.id));
      await recordStageSpan(order.id, order.status, "review_pop", "admin", alert);
    } else {
      await db.update(orders).set({ popDeclineNote: alert }).where(eq(orders.id, order.id));
      await writeCurrentStageMessage(order.id, "review_pop", alert);
    }
    return {
      id: latest.id,
      imageUrl: "",
      status: "declined",
      note: alert,
      reviewedAt: new Date().toISOString(),
      createdAt: latest.createdAt,
    };
  }
  const [row] = await db
    .update(balanceProofs)
    .set({ status: "approved", note, reviewedAt: new Date() })
    .where(eq(balanceProofs.id, latest.id))
    .returning();
  if (!row) {
    throw new OrderError("This order has no proof of payment to review.", 409);
  }
  const approval = note ? `Proof of payment approved. ${note}` : "Proof of payment approved.";
  if (stageIndex(order.status) < stageIndex("awaiting_collection")) {
    await db
      .update(orders)
      .set({ status: "awaiting_collection", popDeclineNote: null })
      .where(eq(orders.id, order.id));
    await recordStageSpan(order.id, order.status, "awaiting_collection", "admin", approval);
  } else {
    await db.update(orders).set({ popDeclineNote: null }).where(eq(orders.id, order.id));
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
