import { NextResponse } from "next/server";
import { neon } from "@neondatabase/serverless";
import { isAdminGuard, requireAdmin } from "@/lib/auth/require-admin";
import { requireDatabaseUrl } from "@/lib/db/env";
import { ADMIN_SELECTABLE_PAYMENT_STATUSES } from "@/lib/order-types";
import { LOW_STOCK_THRESHOLD } from "@/lib/stock";
import { revalidateCatalogue } from "@/lib/revalidate-catalogue";

export const dynamic = "force-dynamic";

type RouteCtx = { params: { chargeId: string } };

/**
 * Admin manual payment status override with mandatory audit trail.
 * - Moving to `success` from a pre-deposit order stage unlocks `deposit_paid` and decrements stock (if not already stamped).
 * - Moving away from `success` reverts `deposit_paid` orders back to `order_pending` (blocked if order already progressed past `deposit_paid`).
 */
export async function PATCH(request: Request, { params }: RouteCtx) {
  const adminCheck = await requireAdmin();
  if (!isAdminGuard(adminCheck)) return adminCheck;

  let body: { status?: unknown; note?: unknown };
  try {
    body = (await request.json()) as { status?: unknown; note?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (typeof body.status !== "string" || !(ADMIN_SELECTABLE_PAYMENT_STATUSES as string[]).includes(body.status)) {
    return NextResponse.json(
      { error: "status must be one of: pending, success, failed, expired, review" },
      { status: 400 }
    );
  }
  const newStatus = body.status as (typeof ADMIN_SELECTABLE_PAYMENT_STATUSES)[number];
  const note = typeof body.note === "string" ? body.note.trim() : "";
  if (note.length < 3) {
    return NextResponse.json(
      { error: "Please provide a short reason/note for this payment status change." },
      { status: 400 }
    );
  }
  if (note.length > 500) {
    return NextResponse.json({ error: "Note must be 500 characters or fewer." }, { status: 400 });
  }

  const db = neon(requireDatabaseUrl());
  const [row] = await db`
    SELECT p.id, p.order_id, p.status AS pay_status, o.status AS order_status, o.deposit_paid_at
    FROM payment p
    JOIN orders o ON o.id = p.order_id
    WHERE p.id = ${params.chargeId}`;

  if (!row) {
    return NextResponse.json({ error: "Payment not found" }, { status: 404 });
  }

  const previousStatus = String(row.pay_status);
  if (previousStatus === newStatus) {
    return NextResponse.json({ error: `Payment is already marked as ${newStatus}.` }, { status: 400 });
  }

  const orderStatus = String(row.order_status);
  const preDepositStages = ["order_pending", "submitted", "payment_failed", "review"];

  if (
    (previousStatus === "success" || previousStatus === "settled") &&
    newStatus !== "success" &&
    !preDepositStages.includes(orderStatus) &&
    orderStatus !== "deposit_paid"
  ) {
    return NextResponse.json(
      { error: "Cannot revert payment status once the order has progressed past Deposit Paid." },
      { status: 409 }
    );
  }

  const adminName = adminCheck.admin.name || adminCheck.admin.email;

  await db`
    UPDATE payment
    SET status = ${newStatus},
        note = ${note},
        last_verified_at = now(),
        finalized_at = CASE
          WHEN ${newStatus} IN ('success', 'failed') THEN COALESCE(finalized_at, now())
          ELSE NULL
        END
    WHERE id = ${row.id}`;

  await db`
    INSERT INTO payment_status_event (
      payment_id, order_id, previous_status, new_status, source, changed_by_user_id, changed_by_name, note
    )
    VALUES (
      ${row.id}, ${row.order_id}, ${previousStatus}, ${newStatus}, 'admin', ${adminCheck.admin.id}, ${adminName}, ${note}
    )`;

  if (newStatus === "success" && preDepositStages.includes(orderStatus)) {
    const firstDeposit = !row.deposit_paid_at;
    const done = await db`
      WITH ord AS (
        UPDATE orders
        SET status = 'deposit_paid',
            deposit_paid_at = COALESCE(deposit_paid_at, now())
        WHERE id = ${row.order_id}
        RETURNING id
      ),
      evt AS (
        INSERT INTO order_status_event (order_id, status, message, source)
        SELECT ord.id, 'deposit_paid', ${`Deposit confirmed via manual payment update: ${note}`}, 'admin'
        FROM ord
        RETURNING id
      )
      SELECT ord.id FROM ord`;

    if (firstDeposit && done.length > 0) {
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
        WHERE i.order_id = ${row.order_id} AND p.id = i.product_id`;
      revalidateCatalogue();
    }
  } else if ((previousStatus === "success" || previousStatus === "settled") && newStatus !== "success" && orderStatus === "deposit_paid") {
    await db`
      WITH ord AS (
        UPDATE orders
        SET status = 'order_pending'
        WHERE id = ${row.order_id} AND status = 'deposit_paid'
        RETURNING id
      )
      INSERT INTO order_status_event (order_id, status, message, source)
      SELECT ord.id, 'order_pending', ${`Reverted to Order Pending after payment status update: ${note}`}, 'admin'
      FROM ord`;
  }

  return NextResponse.json({ ok: true, status: newStatus });
}
