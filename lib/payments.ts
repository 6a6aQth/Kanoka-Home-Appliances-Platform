/**
 * lib/payments.ts
 *
 * Kanoka-adapted payment logic built on the Direct Charge IV guide.
 * This is the single settlement path: status route, webhook, and admin sweep all
 * call `settle`. Nothing else decides what a Paychangu status check means.
 *
 * Key Kanoka adaptations vs. the generic guide:
 *   - Amount comes from `orders.deposit_mwk`, never the browser.
 *   - On success: order moves to `deposit_paid` + `deposit_paid_at` + stock decrement.
 *   - On failed: order moves to `payment_failed` (only from submitted/payment_failed,
 *     and only if no completed deposit exists).
 *   - Expired/cancelled: payment marked `expired`, order unchanged — customer retries.
 *   - Payable statuses `confirmed`/`cancelled`/`refund` from the guide map to Kanoka
 *     order stages; we do not add those words to the orders table.
 */

import { neon } from "@neondatabase/serverless";
import { requireDatabaseUrl } from "@/lib/db/env";
import {
  getChargeStatus,
  getOperatorRefId,
  holdMinutes,
  initiateBankTransfer,
  initiateMobileMoney,
  InitiateOutcome,
  isBank,
  isMwk,
  Method,
  newChargeId,
  parseMalawiNumber,
  TRACK_HOURS,
} from "@/lib/paychangu-direct";
import { splitPersonName } from "@/lib/person-name";
import { LOW_STOCK_THRESHOLD } from "@/lib/stock";
import { revalidateCatalogue } from "@/lib/revalidate-catalogue";

const sql = () => neon(requireDatabaseUrl());

/** Log to stderr and to any configured alerting channel. */
export function alertOps(message: string) {
  console.error("[payments]", message);
}

export const GENERIC_START_ERROR =
  "We couldn't start your payment. Please try again in a moment.";

// ======================= START =======================

export interface StartInput {
  /** UUID of the `orders` row. */
  orderId: string;
  userId: string;
  channel: "mobile" | "bank";
  mobile?: string; // mobile money only
  email?: string;
  firstName?: string;
  lastName?: string;
}

export type StartResult =
  | {
      ok: true;
      chargeId: string;
      method: Method;
      expiresAt: string;
      account?: { bank: string; name: string; number: string };
    }
  | { ok: false; message: string };

export async function startPayment(input: StartInput): Promise<StartResult> {
  const db = sql();

  // 1. Load the order — must be submitted or payment_failed and owned by this user.
  const [order] = await db`
    SELECT id, order_number, status, deposit_mwk, payment_expires_at,
           u.name AS customer_name, u.email AS customer_email
    FROM orders
    JOIN users u ON u.id = orders.user_id
    WHERE orders.id = ${input.orderId}
      AND orders.user_id = ${input.userId}`;

  if (!order) return { ok: false, message: "Order not found." };
  if (order.status !== "submitted" && order.status !== "payment_failed") {
    return { ok: false, message: "This order is no longer open for payment." };
  }

  const amount = Number(order.deposit_mwk);
  if (!amount || amount <= 0) {
    alertOps(`Order ${order.id} has no deposit_mwk`);
    return { ok: false, message: GENERIC_START_ERROR };
  }

  // 2. No completed deposit?
  const [completedDeposit] = await db`
    SELECT id FROM payment WHERE order_id = ${order.id} AND status = 'success' LIMIT 1`;
  if (completedDeposit) {
    return { ok: false, message: "The deposit is already paid." };
  }

  // 3. At most one open (pending, not past its window) deposit per order.
  const [openPayment] = await db`
    SELECT id FROM payment
    WHERE order_id = ${order.id}
      AND status = 'pending'
      AND created_at > now() - make_interval(hours => ${TRACK_HOURS})
    LIMIT 1`;
  if (openPayment) {
    // Check if the window has expired — if so, let them start a new one.
    const [orderRow] = await db`
      SELECT payment_expires_at FROM orders WHERE id = ${order.id}`;
    const expiresAt = orderRow?.payment_expires_at
      ? new Date(orderRow.payment_expires_at)
      : null;
    if (expiresAt && expiresAt > new Date()) {
      return {
        ok: false,
        message: "A payment is already in progress for this order.",
      };
    }
    // Window has passed — expire the old payment and proceed.
    await db`
      UPDATE payment SET status = 'expired'
      WHERE id = ${openPayment.id} AND status = 'pending'`;
  }

  // 4. Resolve method and phone.
  let method: Method = "bank_transfer";
  let local: string | null = null;
  let operatorRefId: string | null = null;

  if (input.channel === "mobile") {
    const phone = input.mobile ? parseMalawiNumber(input.mobile) : null;
    if (!phone) return { ok: false, message: "Enter a valid Airtel or TNM number." };
    method = phone.method;
    local = phone.local;
    operatorRefId = await getOperatorRefId(phone.network);
    if (!operatorRefId) {
      alertOps("Mobile money operator list unavailable");
      return { ok: false, message: GENERIC_START_ERROR };
    }
  }

  // 5. Save the payment row BEFORE calling Paychangu.
  const holdSeconds = holdMinutes(method) * 60;

  let chargeId = "";
  for (let attempt = 0; attempt < 3 && !chargeId; attempt++) {
    const id = newChargeId(method);
    const rows = await db`
      INSERT INTO payment (id, order_id, order_number, customer_name, method, mobile)
      VALUES (${id}, ${order.id}, ${order.order_number}, ${order.customer_name ?? null}, ${method}, ${local})
      ON CONFLICT DO NOTHING
      RETURNING id`;
    if (rows.length) {
      chargeId = id;
    }
    // On conflict (rare collision): loop and generate another.
  }
  if (!chargeId) return { ok: false, message: GENERIC_START_ERROR };

  // Provisional deadline, reset when Paychangu accepts.
  await db`
    UPDATE orders
    SET payment_expires_at = now() + make_interval(secs => ${holdSeconds + 30})
    WHERE id = ${order.id}`;

  // 6. Start the charge with Paychangu.
  const customerInfo = {
    email: input.email ?? order.customer_email ?? undefined,
    firstName: input.firstName,
    lastName: input.lastName,
  };

  const initiate = (): Promise<InitiateOutcome> =>
    isBank(method)
      ? initiateBankTransfer({
          chargeId,
          amount,
          mobile: input.mobile,
          ...customerInfo,
        })
      : initiateMobileMoney({
          chargeId,
          mobileLocal: local!,
          operatorRefId: operatorRefId!,
          amount,
          ...customerInfo,
        });

  let res = await initiate();
  // Retry once on rate limit.
  if (res.outcome === "rate_limited") {
    await new Promise((r) => setTimeout(r, 3000));
    res = await initiate();
  }

  // On timeout/5xx for mobile: check a couple of times — the prompt may have gone out.
  if (res.outcome === "unknown" && !isBank(method)) {
    for (let i = 0; i < 2; i++) {
      await new Promise((r) => setTimeout(r, 4000));
      const s = await getChargeStatus(method, chargeId);
      if (s.ok) {
        res = { outcome: "accepted", refId: null, traceId: null };
        break;
      }
      if (s.kind === "not_found") break; // never created
    }
  }
  // Bank: if the response was lost, the account number was lost with it. Treat as failed.

  // 7. Apply the initiate result.
  if (res.outcome === "accepted") {
    const ids = JSON.stringify({ ref: res.refId, trace: res.traceId });
    const bank = res.account ? JSON.stringify(res.account) : null;
    await db`
      UPDATE payment
      SET ids = ${ids}::jsonb, bank_details = ${bank}::jsonb
      WHERE id = ${chargeId}`;
    // Start the customer's real countdown.
    await db`
      UPDATE orders
      SET payment_expires_at = now() + make_interval(secs => ${holdSeconds})
      WHERE id = ${order.id}`;
    const [b] = await db`SELECT payment_expires_at FROM orders WHERE id = ${order.id}`;
    return {
      ok: true,
      chargeId,
      method,
      expiresAt: new Date(b.payment_expires_at).toISOString(),
      account: res.account,
    };
  }

  // Any other outcome: log real reason, show customer a generic one.
  await db`
    UPDATE payment SET status = 'failed', note = ${res.message} WHERE id = ${chargeId}`;
  alertOps(`Could not start ${chargeId} (${res.outcome}): ${res.message}`);
  return { ok: false, message: GENERIC_START_ERROR };
}

// ======================= SETTLE =======================
// The only place that decides what a Paychangu status check means.
// Customer polling, the admin sweep, and the webhook all call this.

export async function settle(paymentId: string): Promise<void> {
  const db = sql();
  const [p] = await db`
    SELECT p.id, p.method, p.status AS pay_status,
           o.id AS order_id, o.status AS order_status,
           o.payment_expires_at, o.deposit_mwk
    FROM payment p
    JOIN orders o ON o.id = p.order_id
    WHERE p.id = ${paymentId}`;

  if (!p) return;
  if (p.pay_status !== "pending" && p.pay_status !== "expired") return; // already final

  const s = await getChargeStatus(p.method as Method, p.id);

  // An error never changes state.
  if (!s.ok) {
    await db`
      UPDATE payment
      SET note = ${`HTTP ${s.http}: ${s.message || s.kind}`}
      WHERE id = ${p.id}`;
    if (s.kind === "auth") {
      alertOps(
        "Paychangu rejected the secret key. Every payment looks unpaid until this is fixed."
      );
    }
    return;
  }

  await db`UPDATE payment SET last_verified_at = now(), note = NULL WHERE id = ${p.id}`;

  if (s.state === "unknown") {
    alertOps(`Unrecognised status for ${p.id}: ${JSON.stringify(s.raw)}`);
    return; // treated as pending
  }

  if (s.state === "pending") {
    // Expire only after a confirmed "pending", so an outage never expires a paid order.
    if (
      p.pay_status === "pending" &&
      p.payment_expires_at &&
      new Date(p.payment_expires_at) <= new Date()
    ) {
      await db`
        UPDATE payment SET status = 'expired'
        WHERE id = ${p.id} AND status = 'pending'`;
    }
    return;
  }

  if (s.state === "failed") {
    // Fail the payment. Move order to payment_failed only if it's currently
    // submitted (or already payment_failed) and has no completed deposit.
    await db`
      WITH hit AS (
        UPDATE payment
        SET status = 'failed',
            note = ${s.lastLog ?? null},
            finalized_at = ${s.lastLogAt ?? null}
        WHERE id = ${p.id} AND status IN ('pending', 'expired')
        RETURNING order_id
      ),
      ord AS (
        UPDATE orders
        SET status = 'payment_failed'
        FROM hit
        WHERE orders.id = hit.order_id
          AND orders.status IN ('submitted', 'payment_failed')
          AND NOT EXISTS (
            SELECT 1 FROM payment
            WHERE order_id = hit.order_id AND status = 'success'
          )
        RETURNING orders.id
      ),
      evt AS (
        INSERT INTO order_status_event (order_id, status, source)
        SELECT ord.id, 'payment_failed', 'payment' FROM ord
        RETURNING id
      )
      SELECT 1`;
    return;
  }

  // ---- success ----
  const expected = Number(p.deposit_mwk);
  if (!isMwk(s.amount !== null ? "MWK" : null) || s.amount !== expected) {
    // Amount mismatch or unexpected currency → review.
    const detail = `Expected ${expected} MWK, got ${s.amount}`;
    await db`
      UPDATE payment
      SET status = 'review',
          note = ${detail},
          finalized_at = ${s.completedAt ?? null}
      WHERE id = ${p.id} AND status IN ('pending', 'expired')`;
    alertOps(`Amount problem on ${p.id}: ${detail}`);
    return;
  }

  // Build payer bank_details update for paid bank transfers.
  const payerDetails =
    s.payerBank || s.payerAccountName || s.payerAccountNumber
      ? JSON.stringify({
          payer_bank: s.payerBank,
          payer_account_name: s.payerAccountName,
          payer_account_number: s.payerAccountNumber,
        })
      : null;

  // One atomic statement: only the caller that flips the payment also moves the order.
  // Success from submitted/payment_failed → deposit_paid + stock decrement.
  // Success after the order is already past deposit_paid → recorded only.
  const done = await db`
    WITH won AS (
      UPDATE payment
      SET status = 'success',
          finalized_at = ${s.completedAt ?? null},
          fee_mwk = ${s.feeMwk ?? null},
          ids = COALESCE(ids, '{}'::jsonb) || jsonb_build_object('receipt', ${s.receipt}::text),
          bank_details = CASE
            WHEN ${payerDetails}::jsonb IS NOT NULL
            THEN COALESCE(bank_details, '{}'::jsonb) || ${payerDetails}::jsonb
            ELSE bank_details
          END
      WHERE id = ${p.id} AND status IN ('pending', 'expired')
      RETURNING order_id
    ),
    ord AS (
      UPDATE orders
      SET status = 'deposit_paid',
          deposit_paid_at = now()
      FROM won
      WHERE orders.id = won.order_id
        AND orders.status IN ('submitted', 'payment_failed')
      RETURNING orders.id
    ),
    stock AS (
      UPDATE product p
      SET stock_count = GREATEST(0, p.stock_count - i.quantity),
          stock_status = CASE
            WHEN GREATEST(0, p.stock_count - i.quantity) > ${LOW_STOCK_THRESHOLD}
              THEN 'In Stock'::stock_status
            WHEN GREATEST(0, p.stock_count - i.quantity) > 0
              THEN 'Low Stock'::stock_status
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
      SELECT ord.id, 'deposit_paid', 'payment' FROM ord
      RETURNING id
    )
    SELECT ord.id FROM ord`;

  if (done.length > 0) {
    revalidateCatalogue();
  } else {
    // Order was already past deposit_paid — late success, record only, alert.
    alertOps(
      `Late deposit success on ${p.id} (order ${p.order_id} already past deposit_paid). Refund may be needed.`
    );
  }
}

// ======================= CANCEL =======================
// Cancel closes your side only — it cannot recall a PIN prompt or bank account.

export async function cancelPayment(
  paymentId: string,
  userId: string
): Promise<"cancelled" | "already_paid" | "not_open" | "forbidden"> {
  const db = sql();

  // Verify ownership.
  const [p] = await db`
    SELECT p.id, p.status, o.user_id
    FROM payment p
    JOIN orders o ON o.id = p.order_id
    WHERE p.id = ${paymentId}`;

  if (!p) return "not_open";
  if (p.user_id !== userId) return "forbidden";
  if (p.status !== "pending") return p.status === "success" ? "already_paid" : "not_open";

  // One last check — the customer may have approved a moment ago.
  await settle(paymentId);

  const [after] = await db`SELECT status FROM payment WHERE id = ${paymentId}`;
  if (after?.status === "success") return "already_paid";

  await db`
    UPDATE payment SET status = 'expired'
    WHERE id = ${paymentId} AND status = 'pending'`;

  return "cancelled";
}

// ======================= BACKGROUND SWEEP =======================
// Checks payments nobody is watching: closed tabs, expired windows, ignored prompts.

export async function reconcile(limit = 10): Promise<number> {
  const db = sql();
  const due = await db`
    SELECT id FROM payment
    WHERE status IN ('pending', 'expired')
      AND created_at > now() - make_interval(hours => ${TRACK_HOURS})
      AND (
        last_verified_at IS NULL
        OR last_verified_at < now() - CASE
          WHEN created_at > now() - interval '35 minutes' THEN interval '60 seconds'
          ELSE interval '15 minutes'
        END
      )
    ORDER BY last_verified_at NULLS FIRST
    LIMIT ${limit}`;

  for (let i = 0; i < due.length; i += 5) {
    await Promise.all(due.slice(i, i + 5).map((row) => settle(String(row.id))));
  }
  return due.length;
}

// ======================= STATUS VIEW =======================
// What the deposit screen polls every 5 seconds.

export type PaymentView = {
  chargeId: string;
  method: Method;
  status: string; // pending | expired | success | failed | review
  orderStatus: string;
  expiresAt: string | null;
  account: { bank: string; name: string; number: string } | null; // bank transfer only
  amount: number;
};

export async function getPaymentView(
  chargeId: string,
  userId: string
): Promise<PaymentView | null> {
  const db = sql();

  const load = async () => {
    const rows = await db`
      SELECT p.id, p.method, p.status AS pay_status,
             p.last_verified_at, p.bank_details,
             o.status AS order_status, o.payment_expires_at,
             o.deposit_mwk, o.user_id
      FROM payment p
      JOIN orders o ON o.id = p.order_id
      WHERE p.id = ${chargeId}`;
    return rows[0] ?? null;
  };

  let v = await load();
  if (!v) return null;
  if (v.user_id !== userId) return null; // ownership check

  // Never call Paychangu more than once per charge in any 4-second span.
  const stale =
    !v.last_verified_at ||
    Date.now() - new Date(v.last_verified_at).getTime() > 4000;
  if (stale && ["pending", "expired"].includes(v.pay_status)) {
    await settle(v.id);
    v = await load();
  }

  if (!v) return null;

  const bankDetails =
    v.bank_details && isBank(v.method as Method) && v.pay_status === "pending"
      ? (v.bank_details as { bank: string; name: string; number: string })
      : null;

  return {
    chargeId: v.id,
    method: v.method as Method,
    status: v.pay_status,
    orderStatus: v.order_status,
    expiresAt: v.payment_expires_at
      ? new Date(v.payment_expires_at).toISOString()
      : null,
    account: bankDetails,
    amount: Number(v.deposit_mwk),
  };
}

