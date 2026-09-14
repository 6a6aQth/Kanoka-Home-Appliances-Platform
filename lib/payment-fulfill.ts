import { eq } from "drizzle-orm";
import { neon } from "@neondatabase/serverless";
import { createDb } from "@/lib/db";
import { requireDatabaseUrl } from "@/lib/db/env";
import { orders } from "@/lib/db/schema";
import { LOW_STOCK_THRESHOLD } from "@/lib/stock";
import {
  isPaychanguFailedStatus,
  isPaychanguSuccessStatus,
  type PaychanguVerifyData,
} from "@/lib/paychangu";

export class PaymentFulfillError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
    this.name = "PaymentFulfillError";
  }
}

export type FulfillResult = {
  orderId: string;
  outcome: "processing" | "payment_failed" | "pending" | "already";
};

function sqlClient() {
  return neon(requireDatabaseUrl());
}

export async function fulfillFromVerifiedPayment(
  verified: PaychanguVerifyData
): Promise<FulfillResult> {
  const orderId = verified.tx_ref;
  const db = createDb();
  const [order] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
  if (!order) {
    throw new PaymentFulfillError("Order not found", 404);
  }

  const paychanguRef = verified.reference || verified.tx_ref;

  if (isPaychanguSuccessStatus(verified.status)) {
    if (verified.currency && verified.currency.toUpperCase() !== "MWK") {
      throw new PaymentFulfillError("Unexpected payment currency", 409);
    }
    if (Number.isFinite(verified.amount) && verified.amount > 0 && Math.round(verified.amount) !== order.totalMwk) {
      throw new PaymentFulfillError("Payment amount does not match order total", 409);
    }
    return applySuccess(order.id, order.status, paychanguRef);
  }

  if (isPaychanguFailedStatus(verified.status)) {
    return applyFailure(order.id, order.status, paychanguRef);
  }

  return { orderId: order.id, outcome: "pending" };
}

async function applySuccess(
  orderId: string,
  currentStatus: string,
  paychanguRef: string
): Promise<FulfillResult> {
  if (currentStatus === "processing" || currentStatus === "dispatched" || currentStatus === "delivered") {
    return { orderId, outcome: "already" };
  }

  const sql = sqlClient();
  // One statement so neon-http autocommit still applies status, payment, stock, and cart together.
  const rows = await sql`
    WITH ord AS (
      UPDATE orders
      SET status = 'processing'
      WHERE id = ${orderId}
        AND status IN ('awaiting_payment', 'payment_failed')
      RETURNING id, user_id
    ),
    pay AS (
      INSERT INTO payment (order_id, paychangu_ref, status, confirmed_at)
      SELECT id, ${paychanguRef}, 'completed', now() FROM ord
      ON CONFLICT (order_id) DO UPDATE
        SET paychangu_ref = EXCLUDED.paychangu_ref,
            status = 'completed',
            confirmed_at = now()
      RETURNING order_id
    ),
    stock AS (
      UPDATE product p
      SET
        stock_count = GREATEST(0, p.stock_count - i.quantity),
        stock_status = CASE
          WHEN GREATEST(0, p.stock_count - i.quantity) > ${LOW_STOCK_THRESHOLD} THEN 'In Stock'::stock_status
          WHEN GREATEST(0, p.stock_count - i.quantity) > 0 THEN 'Low Stock'::stock_status
          WHEN p.is_preorder THEN 'Pre-Order'::stock_status
          ELSE 'Out of Stock'::stock_status
        END
      FROM order_item i
      INNER JOIN ord ON ord.id = i.order_id
      WHERE p.id = i.product_id
      RETURNING p.id
    ),
    cleared AS (
      DELETE FROM cart_item
      WHERE user_id IN (SELECT user_id FROM ord)
      RETURNING id
    )
    SELECT id FROM ord
  `;

  if (rows.length === 0) {
    return { orderId, outcome: "already" };
  }
  return { orderId, outcome: "processing" };
}

async function applyFailure(
  orderId: string,
  currentStatus: string,
  paychanguRef: string
): Promise<FulfillResult> {
  if (currentStatus !== "awaiting_payment") {
    return { orderId, outcome: "already" };
  }

  const sql = sqlClient();
  const rows = await sql`
    WITH ord AS (
      UPDATE orders
      SET status = 'payment_failed'
      WHERE id = ${orderId} AND status = 'awaiting_payment'
      RETURNING id
    ),
    pay AS (
      INSERT INTO payment (order_id, paychangu_ref, status, confirmed_at)
      SELECT id, ${paychanguRef}, 'failed', now() FROM ord
      ON CONFLICT (order_id) DO UPDATE
        SET paychangu_ref = EXCLUDED.paychangu_ref,
            status = 'failed',
            confirmed_at = now()
      RETURNING order_id
    )
    SELECT id FROM ord
  `;

  if (rows.length === 0) {
    return { orderId, outcome: "already" };
  }
  return { orderId, outcome: "payment_failed" };
}
