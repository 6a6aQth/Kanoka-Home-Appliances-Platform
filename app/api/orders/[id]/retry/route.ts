import { NextResponse } from "next/server";
import { neon } from "@neondatabase/serverless";
import { getOptionalCustomer } from "@/lib/auth/customer";
import { requireDatabaseUrl } from "@/lib/db/env";
import { getOrderRowByKey } from "@/lib/orders";

export const dynamic = "force-dynamic";

type RouteCtx = { params: { id: string } };

/**
 * "Try again" for 1:1 Direct Charge X:
 * Re-populates the customer's cart from an owned failed/expired order so they
 * can place a fresh order without rebuilding their cart.
 */
export async function POST(_request: Request, { params }: RouteCtx) {
  const customer = await getOptionalCustomer();
  if (!customer) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const order = await getOrderRowByKey(params.id);
  if (!order || order.userId !== customer.id) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  if (
    order.status !== "order_pending" &&
    order.status !== "payment_failed" &&
    order.status !== "submitted" &&
    order.status !== "review"
  ) {
    return NextResponse.json(
      { error: "Only unpaid or failed orders can be retried." },
      { status: 400 }
    );
  }

  const db = neon(requireDatabaseUrl());
  const items = await db`
    SELECT oi.product_id, oi.quantity, p.price_mwk, p.stock_status, p.name
    FROM order_item oi
    JOIN product p ON p.id = oi.product_id
    WHERE oi.order_id = ${order.id}`;

  if (items.length === 0) {
    return NextResponse.json({ error: "This order has no items." }, { status: 400 });
  }

  let added = 0;
  const skipped: string[] = [];

  for (const item of items) {
    if (item.stock_status === "Out of Stock") {
      skipped.push(String(item.name));
      continue;
    }
    await db`
      INSERT INTO cart_item (user_id, product_id, quantity, unit_price_mwk)
      VALUES (${customer.id}, ${item.product_id}, ${Number(item.quantity)}, ${Number(item.price_mwk)})
      ON CONFLICT (user_id, product_id) WHERE product_id IS NOT NULL
      DO UPDATE SET
        quantity = cart_item.quantity + EXCLUDED.quantity,
        unit_price_mwk = EXCLUDED.unit_price_mwk`;
    added += 1;
  }

  if (added === 0) {
    return NextResponse.json(
      { error: "Items from this order are currently out of stock." },
      { status: 400 }
    );
  }

  return NextResponse.json({ ok: true, added, skipped });
}
