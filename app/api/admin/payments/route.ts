import { NextResponse } from "next/server";
import { neon } from "@neondatabase/serverless";
import { isAdminGuard, requireAdmin } from "@/lib/auth/require-admin";
import { requireDatabaseUrl } from "@/lib/db/env";

export const dynamic = "force-dynamic";

function todayBlantyreDate(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Blantyre",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

/**
 * Staff Payments dashboard:
 * - `?q=` searches charge id, order_number, customer_name, mobile, or ids.ref / ids.trace
 * - `?date=YYYY-MM-DD` lists that Africa/Blantyre calendar day's transactions (defaults to today)
 */
export async function GET(req: Request) {
  const adminCheck = await requireAdmin();
  if (!isAdminGuard(adminCheck)) return adminCheck;

  const url = new URL(req.url);
  const q = url.searchParams.get("q")?.trim() ?? "";
  const dateParam = url.searchParams.get("date")?.trim() || todayBlantyreDate();
  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(dateParam) ? dateParam : todayBlantyreDate();

  const db = neon(requireDatabaseUrl());

  const rows = q
    ? await db`
        SELECT p.id, p.order_id, p.order_number, p.customer_name, p.method, p.mobile,
               p.amount, p.status, p.ids, p.bank_details, p.fee_mwk, p.note,
               p.last_verified_at, p.finalized_at, p.created_at,
               o.status AS order_status
        FROM payment p
        JOIN orders o ON o.id = p.order_id
        WHERE p.id ILIKE ${"%" + q + "%"}
           OR p.order_number ILIKE ${"%" + q + "%"}
           OR COALESCE(p.customer_name, '') ILIKE ${"%" + q + "%"}
           OR COALESCE(p.mobile, '') ILIKE ${"%" + q + "%"}
           OR COALESCE(p.ids->>'ref', '') ILIKE ${"%" + q + "%"}
           OR COALESCE(p.ids->>'trace', '') ILIKE ${"%" + q + "%"}
        ORDER BY p.created_at DESC
        LIMIT 100`
    : await db`
        SELECT p.id, p.order_id, p.order_number, p.customer_name, p.method, p.mobile,
               p.amount, p.status, p.ids, p.bank_details, p.fee_mwk, p.note,
               p.last_verified_at, p.finalized_at, p.created_at,
               o.status AS order_status
        FROM payment p
        JOIN orders o ON o.id = p.order_id
        WHERE (p.created_at AT TIME ZONE 'Africa/Blantyre')::date = ${validDate}::date
        ORDER BY p.created_at DESC
        LIMIT 200`;

  const [counts] = await db`
    SELECT
      COUNT(*) FILTER (WHERE o.status = 'review')::int AS review_orders,
      COUNT(*) FILTER (WHERE o.status = 'payment_failed')::int AS failed_orders,
      COUNT(*) FILTER (WHERE p.status IN ('pending', 'expired'))::int AS open_payments
    FROM payment p
    JOIN orders o ON o.id = p.order_id`;

  return NextResponse.json({
    date: validDate,
    query: q,
    counts: counts ?? { review_orders: 0, failed_orders: 0, open_payments: 0 },
    payments: rows.map((r) => ({
      id: r.id,
      orderId: r.order_id,
      orderNumber: r.order_number,
      orderStatus: r.order_status,
      customerName: r.customer_name,
      method: r.method,
      mobile: r.mobile,
      amount: Number(r.amount),
      status: r.status,
      ids: r.ids,
      bankDetails: r.bank_details,
      feeMwk: r.fee_mwk != null ? Number(r.fee_mwk) : null,
      note: r.note,
      lastVerifiedAt: r.last_verified_at,
      finalizedAt: r.finalized_at,
      createdAt: r.created_at,
    })),
  });
}
