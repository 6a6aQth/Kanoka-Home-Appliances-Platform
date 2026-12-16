import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { neon } from "@neondatabase/serverless";
import { isAdminGuard, requireAdmin } from "@/lib/auth/require-admin";
import { requireDatabaseUrl } from "@/lib/db/env";
import { getOrderRowByKey } from "@/lib/orders";

export const dynamic = "force-dynamic";

type RouteCtx = { params: { id: string } };

/**
 * Admin-only toggle in Edit Order mode to unlock/lock order stages by setting
 * the deposit payment status to `settled` (without changing the order's current stage).
 */
export async function POST(request: Request, { params }: RouteCtx) {
  const adminCheck = await requireAdmin();
  if (!isAdminGuard(adminCheck)) return adminCheck;

  const order = await getOrderRowByKey(params.id);
  if (!order) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }

  let body: { settled?: unknown; note?: unknown } = {};
  try {
    body = (await request.json()) as { settled?: unknown; note?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (typeof body.settled !== "boolean") {
    return NextResponse.json({ error: "settled must be a boolean" }, { status: 400 });
  }

  const db = neon(requireDatabaseUrl());
  const adminName = adminCheck.admin.name || adminCheck.admin.email;
  const [pay] = await db`
    SELECT id, status FROM payment WHERE order_id = ${order.id} ORDER BY created_at DESC LIMIT 1`;

  if (body.settled) {
    if (pay?.status === "success") {
      return NextResponse.json({ error: "Deposit payment is already Success." }, { status: 400 });
    }
    if (pay?.status === "settled") {
      return NextResponse.json({ ok: true, paymentStatus: "settled" });
    }

    const note =
      typeof body.note === "string" && body.note.trim()
        ? body.note.trim()
        : "Order stages unlocked by admin (payment marked Settled)";

    if (pay) {
      await db`
        UPDATE payment
        SET status = 'settled',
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

    return NextResponse.json({ ok: true, paymentStatus: "settled" });
  }

  // Re-locking (settled -> previous status) is only permitted while order is still at order_pending
  if (!pay || pay.status !== "settled") {
    return NextResponse.json({ error: "Order is not currently Settled." }, { status: 400 });
  }
  if (order.status !== "order_pending") {
    return NextResponse.json(
      { error: "Cannot lock stages once the order has moved past Order Pending." },
      { status: 409 }
    );
  }

  const [lastEvt] = await db`
    SELECT previous_status
    FROM payment_status_event
    WHERE payment_id = ${pay.id} AND new_status = 'settled'
    ORDER BY occurred_at DESC
    LIMIT 1`;

  const revertStatus = (lastEvt?.previous_status as string | null) ?? "pending";
  const note = "Order stages re-locked by admin";

  await db`
    UPDATE payment
    SET status = ${revertStatus},
        note = ${note},
        last_verified_at = now()
    WHERE id = ${pay.id}`;

  await db`
    INSERT INTO payment_status_event (
      payment_id, order_id, previous_status, new_status, source, changed_by_user_id, changed_by_name, note
    )
    VALUES (
      ${pay.id}, ${order.id}, 'settled', ${revertStatus}, 'admin', ${adminCheck.admin.id}, ${adminName}, ${note}
    )`;

  return NextResponse.json({ ok: true, paymentStatus: revertStatus });
}
