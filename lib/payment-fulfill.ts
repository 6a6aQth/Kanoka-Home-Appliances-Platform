import { eq } from "drizzle-orm";
import { neon } from "@neondatabase/serverless";
import { createDb } from "@/lib/db";
import { requireDatabaseUrl } from "@/lib/db/env";
import { orders, payments } from "@/lib/db/schema";
import { verifyDirectCharge } from "@/lib/paychangu-direct";
import { revalidateCatalogue } from "@/lib/revalidate-catalogue";
import { LOW_STOCK_THRESHOLD } from "@/lib/stock";

export class PaymentFulfillError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
    this.name = "PaymentFulfillError";
  }
}

export type PaymentKind = "deposit" | "balance";

export type FulfillResult = {
  orderId: string;
  outcome: "deposit_paid" | "payment_failed" | "balance_recorded" | "pending" | "already" | "refused";
  kind: PaymentKind;
  /** What the storefront poll should render. `refused` is not a stored payment status. */
  clientStatus: "pending" | "success" | "failed" | "refused";
};

function sqlClient() {
  return neon(requireDatabaseUrl());
}

function clientStatusFor(status: string): FulfillResult["clientStatus"] {
  if (status === "completed") return "success";
  if (status === "failed") return "failed";
  return "pending";
}

/**
 * Verify a charge with Paychangu, then apply deposit stage rules.
 * A legacy `kind = balance` row is recorded only. It does not move the order or approve a proof.
 * The order is loaded from the PAYMENT row. The charge id is not decoded.
 * The initialize response must not be passed here.
 */
export async function fulfillVerifiedCharge(chargeId: string): Promise<FulfillResult> {
  const db = createDb();
  const [payment] = await db.select().from(payments).where(eq(payments.paychanguRef, chargeId)).limit(1);
  if (!payment) {
    throw new PaymentFulfillError("Payment not found", 404);
  }

  const [order] = await db.select().from(orders).where(eq(orders.id, payment.orderId)).limit(1);
  if (!order) {
    throw new PaymentFulfillError("Order not found", 404);
  }

  if (payment.status === "completed") {
    return { orderId: order.id, outcome: "already", kind: payment.kind, clientStatus: "success" };
  }

  const verified = await verifyDirectCharge(chargeId);
  const remote = verified.status.trim().toLowerCase();

  if (remote === "pending") {
    return { orderId: order.id, outcome: "pending", kind: payment.kind, clientStatus: "pending" };
  }

  if (remote === "success") {
    const expected = payment.kind === "deposit" ? order.depositMwk : order.balanceMwk;
    const currency = verified.currency.trim().toUpperCase();
    const kwacha = currency === "MWK" || currency === "MK";
    if (!kwacha || verified.amount !== expected) {
      console.error("Paychangu success refused", {
        chargeId,
        kind: payment.kind,
        currency: verified.currency,
        amount: verified.amount,
        expected,
        raw: verified.raw,
      });
      return { orderId: order.id, outcome: "refused", kind: payment.kind, clientStatus: "refused" };
    }
    if (payment.kind === "deposit") {
      return applyDepositSuccess(order.id, order.status, chargeId);
    }
    return applyBalance(order.id, chargeId, "completed");
  }

  console.error("Paychangu charge not successful", {
    chargeId,
    status: verified.status,
    raw: verified.raw,
  });

  if (payment.kind === "deposit") {
    return applyDepositFailure(order.id, order.status, chargeId);
  }
  return applyBalance(order.id, chargeId, "failed");
}

async function applyDepositSuccess(
  orderId: string,
  currentStatus: string,
  paychanguRef: string
): Promise<FulfillResult> {
  if (currentStatus !== "submitted" && currentStatus !== "payment_failed") {
    await markPayment(paychanguRef, "completed");
    return { orderId, outcome: "already", kind: "deposit", clientStatus: "success" };
  }

  const sql = sqlClient();
  const rows = await sql`
    WITH ord AS (
      UPDATE orders
      SET status = 'deposit_paid'
      WHERE id = ${orderId}
        AND status IN ('submitted', 'payment_failed')
      RETURNING id
    ),
    pay AS (
      UPDATE payment
      SET status = 'completed',
          confirmed_at = now()
      WHERE paychangu_ref = ${paychanguRef}
        AND status <> 'completed'
        AND EXISTS (SELECT 1 FROM ord)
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
    evt AS (
      INSERT INTO order_status_event (order_id, status, source)
      SELECT id, 'deposit_paid'::order_status, 'payment'::order_status_event_source FROM ord
      RETURNING id
    )
    SELECT id FROM ord
  `;

  if (rows.length === 0) {
    await markPayment(paychanguRef, "completed");
    return { orderId, outcome: "already", kind: "deposit", clientStatus: "success" };
  }
  revalidateCatalogue();
  return { orderId, outcome: "deposit_paid", kind: "deposit", clientStatus: "success" };
}

async function applyDepositFailure(
  orderId: string,
  currentStatus: string,
  paychanguRef: string
): Promise<FulfillResult> {
  const sql = sqlClient();
  if (currentStatus === "submitted") {
    await sql`
      WITH ord AS (
        UPDATE orders
        SET status = 'payment_failed'
        WHERE id = ${orderId}
          AND status = 'submitted'
          AND NOT EXISTS (
            SELECT 1 FROM payment
            WHERE order_id = ${orderId}
              AND kind = 'deposit'
              AND status = 'completed'
          )
        RETURNING id
      ),
      pay AS (
        UPDATE payment
        SET status = 'failed',
            confirmed_at = now()
        WHERE paychangu_ref = ${paychanguRef}
          AND status <> 'completed'
        RETURNING id
      ),
      evt AS (
        INSERT INTO order_status_event (order_id, status, source)
        SELECT id, 'payment_failed'::order_status, 'payment'::order_status_event_source FROM ord
        RETURNING id
      )
      SELECT id FROM pay
    `;
    return { orderId, outcome: "payment_failed", kind: "deposit", clientStatus: "failed" };
  }

  const kept = await markPayment(paychanguRef, "failed");
  if (kept === "completed_kept") {
    return { orderId, outcome: "already", kind: "deposit", clientStatus: "success" };
  }
  return { orderId, outcome: "already", kind: "deposit", clientStatus: "failed" };
}

async function applyBalance(
  orderId: string,
  paychanguRef: string,
  status: "completed" | "failed"
): Promise<FulfillResult> {
  const kept = await markPayment(paychanguRef, status);
  if (kept === "completed_kept") {
    return { orderId, outcome: "already", kind: "balance", clientStatus: "success" };
  }
  return {
    orderId,
    outcome: "balance_recorded",
    kind: "balance",
    clientStatus: clientStatusFor(status),
  };
}

async function markPayment(
  paychanguRef: string,
  status: "completed" | "failed"
): Promise<"updated" | "completed_kept"> {
  const sql = sqlClient();
  const rows = await sql`
    UPDATE payment
    SET status = ${status},
        confirmed_at = now()
    WHERE paychangu_ref = ${paychanguRef}
      AND status <> 'completed'
    RETURNING id
  `;
  return rows.length > 0 ? "updated" : "completed_kept";
}
