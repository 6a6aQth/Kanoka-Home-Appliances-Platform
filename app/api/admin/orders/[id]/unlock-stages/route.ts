import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { neon } from "@neondatabase/serverless";
import { isAdminGuard, requireAdmin } from "@/lib/auth/require-admin";
import { requireDatabaseUrl } from "@/lib/db/env";
import { getOrderRowByKey } from "@/lib/orders";
import { revalidateCatalogue } from "@/lib/revalidate-catalogue";
import { LOW_STOCK_THRESHOLD } from "@/lib/stock";

export const dynamic = "force-dynamic";

type RouteCtx = { params: { id: string } };

const PRE_DEPOSIT_STATUSES = new Set([
  "order_pending",
  "submitted",
  "payment_failed",
  "review",
]);

/**
 * Admin-only one-way action in Edit Order mode to unlock order stages by setting
 * the deposit payment status to `settled` (with `method = 'manual'`), advancing
 * pre-deposit orders to `deposit_paid` with an optional timestamp, and deducting
 * product stock once (guarded by `!order.depositPaidAt`).
 */
export async function POST(request: Request, { params }: RouteCtx) {
  const adminCheck = await requireAdmin();
  if (!isAdminGuard(adminCheck)) return adminCheck;

  const order = await getOrderRowByKey(params.id);
  if (!order) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }

  let body: { settled?: unknown; note?: unknown; depositPaidAt?: unknown } = {};
  try {
    body = (await request.json()) as {
      settled?: unknown;
      note?: unknown;
      depositPaidAt?: unknown;
    };
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (typeof body.settled !== "boolean") {
    return NextResponse.json({ error: "settled must be a boolean" }, { status: 400 });
  }

  if (!body.settled) {
    return NextResponse.json(
      { error: "Settled status cannot be toggled off once unlocked." },
      { status: 400 }
    );
  }

  let depositPaidAt = new Date();
  if (
    body.depositPaidAt !== undefined &&
    body.depositPaidAt !== null &&
    body.depositPaidAt !== ""
  ) {
    if (typeof body.depositPaidAt !== "string") {
      return NextResponse.json(
        { error: "depositPaidAt must be a valid ISO date/time." },
        { status: 400 }
      );
    }
    const parsed = new Date(body.depositPaidAt);
    if (Number.isNaN(parsed.getTime())) {
      return NextResponse.json(
        { error: "depositPaidAt must be a valid ISO date/time." },
        { status: 400 }
      );
    }
    depositPaidAt = parsed;
  }

  const db = neon(requireDatabaseUrl());
  const adminName = adminCheck.admin.name || adminCheck.admin.email;
  const [pay] = await db`
    SELECT id, status FROM payment WHERE order_id = ${order.id} ORDER BY created_at DESC LIMIT 1`;

  if (pay?.status === "success") {
    return NextResponse.json({ error: "Deposit payment is already Success." }, { status: 400 });
  }
  if (pay?.status === "settled") {
    return NextResponse.json({
      ok: true,
      paymentStatus: "settled",
      orderStatus: order.status,
    });
  }

  const note =
    typeof body.note === "string" && body.note.trim()
      ? body.note.trim()
      : "Order stages unlocked by admin (payment marked Settled)";

  if (pay) {
    await db`
      UPDATE payment
      SET status = 'settled',
          method = 'manual',
          note = ${note},
          last_verified_at = now()
      WHERE id = ${pay.id}`;

    await db`
      INSERT INTO payment_status_event (
        payment_id, order_id, previous_status, new_status, source, changed_by_user_id, changed_by_name, note
      )
      VALUES (
        ${pay.id}, ${order.id}, ${pay.status}, 'settled', 'admin', ${adminCheck.admin.id}, ${adminName}, ${note}
      )`;
  } else {
    const [customer] = await db`SELECT name FROM users WHERE id = ${order.userId} LIMIT 1`;
    const chargeId = `manual-${randomBytes(5).toString("hex")}`;
    await db`
      INSERT INTO payment (id, order_id, order_number, customer_name, method, amount, status, note, last_verified_at)
      VALUES (
        ${chargeId}, ${order.id}, ${order.orderNumber}, ${customer?.name ?? null}, 'manual', ${order.depositMwk}, 'settled', ${note}, now()
      )`;

    await db`
      INSERT INTO payment_status_event (
        payment_id, order_id, previous_status, new_status, source, changed_by_user_id, changed_by_name, note
      )
      VALUES (
        ${chargeId}, ${order.id}, NULL, 'settled', 'admin', ${adminCheck.admin.id}, ${adminName}, ${note}
      )`;
  }

  let nextOrderStatus = order.status;
  if (PRE_DEPOSIT_STATUSES.has(order.status)) {
    nextOrderStatus = "deposit_paid";
    await db`
      UPDATE orders
      SET status = 'deposit_paid',
          deposit_paid_at = COALESCE(deposit_paid_at, ${depositPaidAt.toISOString()})
      WHERE id = ${order.id}`;

    await db`
      INSERT INTO order_status_event (order_id, status, source)
      VALUES (${order.id}, 'deposit_paid', 'admin')`;
  }

  if (!order.depositPaidAt) {
    await db`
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
      WHERE i.order_id = ${order.id}
        AND p.id = i.product_id`;

    revalidateCatalogue();
  }

  return NextResponse.json({
    ok: true,
    paymentStatus: "settled",
    orderStatus: nextOrderStatus,
  });
}
