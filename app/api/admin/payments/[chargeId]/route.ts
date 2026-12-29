import { NextResponse } from "next/server";
import { neon } from "@neondatabase/serverless";
import { isAdminGuard, requireAdmin } from "@/lib/auth/require-admin";
import { requireDatabaseUrl } from "@/lib/db/env";
import { getChargeStatus, Method } from "@/lib/paychangu-direct";
import { settle } from "@/lib/payments";

export const dynamic = "force-dynamic";

type RouteCtx = { params: { chargeId: string } };

function resolveInspectMethod(method: string, chargeId: string): Method | null {
  if (method === "airtel_money" || method === "tnm_mpamba" || method === "bank_transfer") {
    return method;
  }
  if (chargeId.startsWith("airtel-")) return "airtel_money";
  if (chargeId.startsWith("tnm-")) return "tnm_mpamba";
  if (chargeId.startsWith("bank-")) return "bank_transfer";
  return null;
}

/**
 * Staff on-demand Paychangu check:
 * - Settles if the payment is still pending/expired
 * - Skips Paychangu lookup for manual-* charges
 * - Derives Paychangu Method from chargeId prefix when method === 'manual'
 * - Returns the updated payment row and the raw Paychangu response for inspection
 */
export async function POST(_request: Request, { params }: RouteCtx) {
  const adminCheck = await requireAdmin();
  if (!isAdminGuard(adminCheck)) return adminCheck;

  const chargeId = params.chargeId?.trim() ?? "";
  if (!chargeId) {
    return NextResponse.json({ error: "chargeId required" }, { status: 400 });
  }

  const db = neon(requireDatabaseUrl());
  const [before] = await db`
    SELECT id, method, status FROM payment WHERE id = ${chargeId}`;
  if (!before) {
    return NextResponse.json({ error: "Payment not found" }, { status: 404 });
  }

  const isManualCharge = chargeId.startsWith("manual-");
  const inspectMethod = isManualCharge
    ? null
    : resolveInspectMethod(String(before.method ?? ""), chargeId);

  if (!isManualCharge && inspectMethod && (before.status === "pending" || before.status === "expired")) {
    await settle(chargeId);
  }

  const rawResult =
    !isManualCharge && inspectMethod
      ? await getChargeStatus(inspectMethod, chargeId)
      : null;

  const [updated] = await db`
    SELECT p.id, p.order_id, p.order_number, p.customer_name, p.method, p.mobile,
           p.amount, p.status, p.ids, p.bank_details, p.fee_mwk, p.note,
           p.last_verified_at, p.finalized_at, p.created_at,
           o.status AS order_status
    FROM payment p
    JOIN orders o ON o.id = p.order_id
    WHERE p.id = ${chargeId}`;

  return NextResponse.json({
    ok: true,
    payment: updated
      ? {
          id: updated.id,
          orderId: updated.order_id,
          orderNumber: updated.order_number,
          orderStatus: updated.order_status,
          customerName: updated.customer_name,
          method: updated.method,
          mobile: updated.mobile,
          amount: Number(updated.amount),
          status: updated.status,
          ids: updated.ids,
          bankDetails: updated.bank_details,
          feeMwk: updated.fee_mwk != null ? Number(updated.fee_mwk) : null,
          note: updated.note,
          lastVerifiedAt: updated.last_verified_at,
          finalizedAt: updated.finalized_at,
          createdAt: updated.created_at,
        }
      : null,
    paychangu: !rawResult
      ? { ok: false, message: "Manual payment — no Paychangu charge" }
      : rawResult.ok
        ? { ok: true, state: rawResult.state, raw: rawResult.raw }
        : { ok: false, http: rawResult.http, kind: rawResult.kind, message: rawResult.message },
  });
}
