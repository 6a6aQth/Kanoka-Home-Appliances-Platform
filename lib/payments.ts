/**
 * lib/payments.ts
 *
 * Kanoka Direct Charge X payment engine (SDD v1.7 / Docs/Direct Charge X.md).
 * Single settlement path: status poll, webhook nudge, traffic sweep, and
 * Level 2 daily cron all call `settle`.
 *
 * Key invariants:
 *   - 1:1 ORDER–PAYMENT (`UNIQUE (order_id)` on `payment`). Resuming the same
 *     payable is excluded; failed/expired retries start a new order.
 *   - Amount comes from `orders.deposit_mwk` (25% of total), snapshotted in
 *     `payment.amount`, never from the browser.
 *   - Customer name & email come from the logged-in `users` account.
 *   - Late verified successes move the order to `review` (`lateSuccess: "review"`).
 *   - Failed payments are final (`failedPayments: "final"`) -> `payment_failed`.
 *   - Alerts are disabled (`OPTIONS.alerts`).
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
import { OPTIONS, pageCheckGapMs } from "@/lib/payments-config";
import { splitPersonName } from "@/lib/person-name";
import { LOW_STOCK_THRESHOLD } from "@/lib/stock";
import { revalidateCatalogue } from "@/lib/revalidate-catalogue";

const sql = () => neon(requireDatabaseUrl());

export function alertOps(message: string) {
  if (OPTIONS.alerts.console) {
    console.error("[payments]", message);
  }
}

export const GENERIC_START_ERROR =
  "We couldn't start your payment. Please try again in a moment.";

type BankAccountInfo = { bank: string; name: string; number: string };

function extractOursAccount(bankDetails: unknown): BankAccountInfo | null {
  if (!bankDetails || typeof bankDetails !== "object") return null;
  const obj = bankDetails as Record<string, unknown>;
  const ours =
    obj.ours && typeof obj.ours === "object"
      ? (obj.ours as Record<string, unknown>)
      : obj;
  if (
    typeof ours.bank === "string" &&
    typeof ours.name === "string" &&
    typeof ours.number === "string"
  ) {
    return { bank: ours.bank, name: ours.name, number: ours.number };
  }
  return null;
}

// ======================= START =======================

export interface StartInput {
  orderId: string;
  userId: string;
  channel: "mobile" | "bank";
  mobile?: string;
}

export type StartResult =
  | {
      ok: true;
      chargeId: string;
      orderNumber: string;
      method: Method;
      expiresAt: string;
      account?: BankAccountInfo;
    }
  | { ok: false; message: string };

export async function startPayment(input: StartInput): Promise<StartResult> {
  const db = sql();

  // 1. Load order + logged-in customer's name & email.
  const [order] = await db`
    SELECT orders.id, orders.order_number, orders.status, orders.deposit_mwk,
           u.name AS customer_name, u.email AS customer_email
    FROM orders
    JOIN users u ON u.id = orders.user_id
    WHERE orders.id = ${input.orderId}
      AND orders.user_id = ${input.userId}`;

  if (!order) return { ok: false, message: "Order not found." };
  if (order.status !== "submitted") {
    return { ok: false, message: "This order is no longer open for payment." };
  }

  const amount = Number(order.deposit_mwk);
  if (!amount || amount <= 0) {
    alertOps(`Order ${order.id} has no deposit_mwk`);
    return { ok: false, message: GENERIC_START_ERROR };
  }

  const customerEmail =
    typeof order.customer_email === "string" ? order.customer_email.trim() : "";
  const customerName =
    typeof order.customer_name === "string" ? order.customer_name.trim() : "";
  if (!customerEmail || !customerName) {
    return {
      ok: false,
      message: "Your account needs a name and email address before paying.",
    };
  }
  const nameParts = splitPersonName(customerName, customerEmail);

  // 2. Enforce 1:1 ORDER–PAYMENT (resuming the same payable is excluded).
  const [existingPayment] = await db`
    SELECT id FROM payment WHERE order_id = ${order.id} LIMIT 1`;
  if (existingPayment) {
    return {
      ok: false,
      message:
        "A payment has already been initiated for this order. Please place a new order to try again.",
    };
  }

  // 3. Resolve method and phone.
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

  // 4. Save the payment row BEFORE calling Paychangu (amount snapshotted).
  const holdSeconds = holdMinutes(method) * 60;

  let chargeId = "";
  for (let attempt = 0; attempt < 3 && !chargeId; attempt++) {
    const id = newChargeId(method);
    try {
      const rows = await db`
        INSERT INTO payment (id, order_id, order_number, customer_name, method, mobile, amount)
        VALUES (${id}, ${order.id}, ${order.order_number}, ${customerName}, ${method}, ${local}, ${amount})
        ON CONFLICT (id) DO NOTHING
        RETURNING id`;
      if (rows.length) {
        chargeId = id;
      }
    } catch {
      // Unique order_id race condition — another request already started this order.
      return {
        ok: false,
        message:
          "A payment has already been initiated for this order. Please place a new order to try again.",
      };
    }
  }
  if (!chargeId) return { ok: false, message: GENERIC_START_ERROR };

  // Provisional deadline, reset when Paychangu accepts.
  await db`
    UPDATE orders
    SET payment_expires_at = now() + make_interval(secs => ${holdSeconds + 30})
    WHERE id = ${order.id}`;

  // 5. Start the charge with Paychangu.
  const customerInfo = {
    email: customerEmail,
    firstName: nameParts.first_name,
    lastName: nameParts.last_name,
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
  if (res.outcome === "rate_limited") {
    await new Promise((r) => setTimeout(r, 3000));
    res = await initiate();
  }

  if (res.outcome === "unknown" && !isBank(method)) {
    for (let i = 0; i < 2; i++) {
      await new Promise((r) => setTimeout(r, 4000));
      const s = await getChargeStatus(method, chargeId);
      if (s.ok) {
        res = { outcome: "accepted", refId: null, traceId: null };
        break;
      }
      if (s.kind === "not_found") break;
    }
  }

  // 6. Apply the initiate result.
  if (res.outcome === "accepted") {
    const ids = JSON.stringify({ ref: res.refId, trace: res.traceId });
    const bank = res.account ? JSON.stringify({ ours: res.account }) : null;
    await db`
      UPDATE payment
      SET ids = ${ids}::jsonb, bank_details = ${bank}::jsonb
      WHERE id = ${chargeId}`;
    await db`
      UPDATE orders
      SET payment_expires_at = now() + make_interval(secs => ${holdSeconds})
      WHERE id = ${order.id}`;
    const [b] = await db`SELECT payment_expires_at FROM orders WHERE id = ${order.id}`;
    return {
      ok: true,
      chargeId,
      orderNumber: String(order.order_number),
      method,
      expiresAt: new Date(b.payment_expires_at).toISOString(),
      account: res.account,
    };
  }

  // Unknown/timeout after retries: keep as expired (money may still arrive) and fail order or leave for review?
  // Per Direct Charge X: rejection -> failed; timeout/5xx -> expired.
  if (res.outcome === "unknown") {
    await db`
      UPDATE payment SET status = 'expired', note = ${res.message} WHERE id = ${chargeId}`;
  } else {
    await db`
      WITH hit AS (
        UPDATE payment SET status = 'failed', note = ${res.message}
        WHERE id = ${chargeId}
        RETURNING order_id
      ),
      ord AS (
        UPDATE orders SET status = 'payment_failed'
        FROM hit
        WHERE orders.id = hit.order_id AND orders.status = 'submitted'
        RETURNING orders.id
      )
      INSERT INTO order_status_event (order_id, status, source)
      SELECT id, 'payment_failed', 'payment' FROM ord`;
  }
  alertOps(`Could not start ${chargeId} (${res.outcome}): ${res.message}`);
  return { ok: false, message: GENERIC_START_ERROR };
}

// ======================= SETTLE =======================

export async function settle(paymentId: string): Promise<void> {
  const db = sql();
  const [p] = await db`
    SELECT p.id, p.method, p.status AS pay_status, p.amount,
           o.id AS order_id, o.status AS order_status,
           o.payment_expires_at, o.deposit_mwk
    FROM payment p
    JOIN orders o ON o.id = p.order_id
    WHERE p.id = ${paymentId}`;

  if (!p) return;
  if (p.pay_status !== "pending" && p.pay_status !== "expired") return; // failedPayments: "final"

  const s = await getChargeStatus(p.method as Method, p.id);

  if (!s.ok) {
    await db`
      UPDATE payment
      SET note = ${`HTTP ${s.http}: ${s.message || s.kind}`}
      WHERE id = ${p.id}`;
    if (s.kind === "auth") {
      alertOps("Paychangu rejected the secret key.");
    }
    return;
  }

  await db`UPDATE payment SET last_verified_at = now(), note = NULL WHERE id = ${p.id}`;

  if (s.state === "unknown") {
    alertOps(`Unrecognised status for ${p.id}: ${JSON.stringify(s.raw)}`);
    return;
  }

  if (s.state === "pending") {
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
    await db`
      WITH hit AS (
        UPDATE payment
        SET status = 'failed',
            note = ${s.lastLog ?? null},
            fee_mwk = COALESCE(${s.feeMwk ?? null}, fee_mwk),
            finalized_at = ${s.lastLogAt ?? null}
        WHERE id = ${p.id} AND status IN ('pending', 'expired')
        RETURNING order_id
      ),
      ord AS (
        UPDATE orders
        SET status = 'payment_failed'
        FROM hit
        WHERE orders.id = hit.order_id
          AND orders.status = 'submitted'
        RETURNING orders.id
      )
      INSERT INTO order_status_event (order_id, status, source)
      SELECT ord.id, 'payment_failed', 'payment' FROM ord`;
    return;
  }

  // ---- success ----
  const expected = Number(p.amount ?? p.deposit_mwk);
  const currentDeposit = Number(p.deposit_mwk);
  if (!isMwk(s.currency) || s.amount !== expected || expected !== currentDeposit) {
    const detail = `Expected ${expected} MWK (order ${currentDeposit}), got ${s.amount} ${s.currency ?? ""}`.trim();
    await db`
      WITH hit AS (
        UPDATE payment
        SET status = 'review',
            note = ${detail},
            fee_mwk = COALESCE(${s.feeMwk ?? null}, fee_mwk),
            finalized_at = ${s.completedAt ?? null}
        WHERE id = ${p.id} AND status IN ('pending', 'expired')
        RETURNING order_id
      ),
      ord AS (
        UPDATE orders
        SET status = 'review'
        FROM hit
        WHERE orders.id = hit.order_id
          AND orders.status IN ('submitted', 'payment_failed')
        RETURNING orders.id
      )
      INSERT INTO order_status_event (order_id, status, message, source)
      SELECT ord.id, 'review', ${detail}, 'payment' FROM ord`;
    alertOps(`Amount/currency problem on ${p.id}: ${detail}`);
    return;
  }

  const payerDetails =
    s.payerBank || s.payerAccountName || s.payerAccountNumber
      ? JSON.stringify({
          payer: {
            bank: s.payerBank,
            name: s.payerAccountName,
            number: s.payerAccountNumber,
          },
        })
      : null;

  // Determine on-time vs late (window + 30s grace, and order must still be submitted and payment pending).
  const completedMs = s.completedAt ? new Date(s.completedAt).getTime() : Date.now();
  const expiresMs = p.payment_expires_at ? new Date(p.payment_expires_at).getTime() : null;
  const withinWindow = expiresMs === null || completedMs <= expiresMs + 30_000;
  const isOnTime = withinWindow && p.pay_status === "pending" && p.order_status === "submitted";

  if (isOnTime) {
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
          AND orders.status = 'submitted'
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
    }
    return;
  }

  // Late success (lateSuccess: "review"): record payment as success and send order to manual review
  // if it hasn't already moved past deposit_paid.
  await db`
    WITH won AS (
      UPDATE payment
      SET status = 'success',
          finalized_at = ${s.completedAt ?? null},
          fee_mwk = ${s.feeMwk ?? null},
          note = COALESCE(note, 'Late successful payment — sent for manual review'),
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
      SET status = 'review'
      FROM won
      WHERE orders.id = won.order_id
        AND orders.status IN ('submitted', 'payment_failed')
      RETURNING orders.id
    )
    INSERT INTO order_status_event (order_id, status, message, source)
    SELECT ord.id, 'review', 'Late successful payment received — awaiting staff review', 'payment' FROM ord`;
}

// ======================= CANCEL =======================

export async function cancelPayment(
  paymentId: string,
  userId: string
): Promise<"cancelled" | "already_paid" | "review" | "not_open" | "forbidden"> {
  const db = sql();

  const [p] = await db`
    SELECT p.id, p.status, o.user_id, o.status AS order_status
    FROM payment p
    JOIN orders o ON o.id = p.order_id
    WHERE p.id = ${paymentId}`;

  if (!p) return "not_open";
  if (p.user_id !== userId) return "forbidden";
  if (p.status !== "pending") {
    if (p.status === "success") {
      return p.order_status === "review" ? "review" : "already_paid";
    }
    return "not_open";
  }

  await settle(paymentId);

  const [after] = await db`
    SELECT p.status, o.status AS order_status
    FROM payment p
    JOIN orders o ON o.id = p.order_id
    WHERE p.id = ${paymentId}`;
  if (after?.status === "success") {
    return after.order_status === "review" ? "review" : "already_paid";
  }

  await db`
    UPDATE payment SET status = 'expired'
    WHERE id = ${paymentId} AND status = 'pending'`;

  return "cancelled";
}

// ======================= BACKGROUND SWEEP =======================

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

export type PaymentView = {
  chargeId: string;
  orderNumber: string;
  method: Method;
  status: string; // pending | expired | success | failed | review
  orderStatus: string;
  expiresAt: string | null;
  account: BankAccountInfo | null;
  amount: number;
};

export async function getPaymentView(
  chargeId: string,
  userId: string
): Promise<PaymentView | null> {
  const db = sql();

  const load = async () => {
    const rows = await db`
      SELECT p.id, p.order_number, p.method, p.status AS pay_status,
             p.last_verified_at, p.bank_details, p.amount,
             o.status AS order_status, o.payment_expires_at,
             o.deposit_mwk, o.user_id
      FROM payment p
      JOIN orders o ON o.id = p.order_id
      WHERE p.id = ${chargeId}`;
    return rows[0] ?? null;
  };

  let v = await load();
  if (!v) return null;
  if (v.user_id !== userId) return null;

  const gapMs = pageCheckGapMs();
  if (gapMs !== null) {
    const stale =
      !v.last_verified_at ||
      Date.now() - new Date(v.last_verified_at).getTime() > gapMs;
    if (stale && ["pending", "expired"].includes(v.pay_status)) {
      await settle(v.id);
      v = await load();
    }
  }

  if (!v) return null;

  const bankDetails =
    isBank(v.method as Method) && v.pay_status === "pending"
      ? extractOursAccount(v.bank_details)
      : null;

  return {
    chargeId: v.id,
    orderNumber: String(v.order_number),
    method: v.method as Method,
    status: v.pay_status,
    orderStatus: v.order_status,
    expiresAt: v.payment_expires_at
      ? new Date(v.payment_expires_at).toISOString()
      : null,
    account: bankDetails,
    amount: Number(v.amount ?? v.deposit_mwk),
  };
}
