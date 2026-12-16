import { NextResponse } from "next/server";
import { neon } from "@neondatabase/serverless";
import { isAdminGuard, requireAdmin } from "@/lib/auth/require-admin";
import { requireDatabaseUrl } from "@/lib/db/env";
import { getOrderRowByKey } from "@/lib/orders";
import { LOW_STOCK_THRESHOLD } from "@/lib/stock";
import { revalidateCatalogue } from "@/lib/revalidate-catalogue";

export const dynamic = "force-dynamic";

type RouteCtx = { params: { id: string } };

/**
 * Resolve an order currently in `review` (late successful deposit or amount mismatch):
 * - `confirm`: move to `deposit_paid`, set `deposit_paid_at`, decrement stock atomically
 * - `close`: move to `payment_failed` after manual refund
 */
export async function POST(request: Request, { params }: RouteCtx) {
  const adminCheck = await requireAdmin();
  if (!isAdminGuard(adminCheck)) return adminCheck;

  const order = await getOrderRowByKey(params.id);
  if (!order) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }
  if (order.status !== "review") {
    return NextResponse.json(
      { error: "Order is not awaiting review." },
      { status: 400 }
    );
  }

  let body: { action?: unknown; note?: unknown } = {};
  try {
    body = (await request.json()) as { action?: unknown; note?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const action = body.action === "confirm" ? "confirm" : body.action === "close" ? "close" : null;
  if (!action) {
    return NextResponse.json({ error: "action must be 'confirm' or 'close'" }, { status: 400 });
  }
  const note = typeof body.note === "string" && body.note.trim() ? body.note.trim() : null;

  const db = neon(requireDatabaseUrl());

  if (action === "confirm") {
    const done = await db`
      WITH ord AS (
        UPDATE orders
        SET status = 'deposit_paid',
            deposit_paid_at = COALESCE(deposit_paid_at, now())
        WHERE id = ${order.id} AND status = 'review'
        RETURNING id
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
        INSERT INTO order_status_event (order_id, status, message, source)
        SELECT ord.id, 'deposit_paid', ${note ?? "Late deposit honoured after staff review"}, 'admin'
        FROM ord
        RETURNING id
      )
      SELECT ord.id FROM ord`;

    if (done.length > 0) {
      revalidateCatalogue();
    }
    return NextResponse.json({ ok: true, status: "deposit_paid" });
  }

  await db`
    WITH ord AS (
      UPDATE orders
      SET status = 'order_pending'
      WHERE id = ${order.id} AND status = 'review'
      RETURNING id
    ),
    pay AS (
      UPDATE payment
      SET status = 'failed',
          finalized_at = COALESCE(finalized_at, now()),
          note = ${note ?? "Closed after staff review / manual refund"}
      FROM ord
      WHERE payment.order_id = ord.id
      RETURNING payment.id, payment.order_id
    ),
    pevt AS (
      INSERT INTO payment_status_event (payment_id, order_id, previous_status, new_status, source, changed_by_user_id, changed_by_name, note)
      SELECT pay.id, pay.order_id, 'review', 'failed', 'admin', ${adminCheck.admin.id}, ${adminCheck.admin.name ?? adminCheck.admin.email}, ${note ?? "Closed after staff review / manual refund"}
      FROM pay
    )
    INSERT INTO order_status_event (order_id, status, message, source)
    SELECT ord.id, 'order_pending', ${note ?? "Closed after staff review / manual refund"}, 'admin'
    FROM ord`;

  return NextResponse.json({ ok: true, status: "order_pending" });
}
