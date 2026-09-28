import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getOptionalCustomer } from "@/lib/auth/customer";
import { createDb } from "@/lib/db";
import { orders, payments } from "@/lib/db/schema";
import { fulfillVerifiedCharge, PaymentFulfillError } from "@/lib/payment-fulfill";
import { rateLimit } from "@/lib/rate-limit";
import { PaychanguHttpError } from "@/lib/retry";

export const dynamic = "force-dynamic";

type RouteCtx = { params: { chargeId: string } };

export async function GET(_request: Request, { params }: RouteCtx) {
  const customer = await getOptionalCustomer();
  if (!customer) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const chargeId = params.chargeId?.trim() ?? "";
  if (!chargeId || chargeId.length > 80) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const limited = rateLimit(`payment-status:${customer.id}`, { limit: 40, windowMs: 60 * 1000 });
  if (!limited.ok) {
    return NextResponse.json(
      { error: "Too many status checks. Try again shortly." },
      { status: 429, headers: { "Retry-After": String(limited.retryAfterSec) } }
    );
  }

  const db = createDb();
  const [payment] = await db.select().from(payments).where(eq(payments.paychanguRef, chargeId)).limit(1);
  if (!payment) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const [order] = await db.select({ userId: orders.userId }).from(orders).where(eq(orders.id, payment.orderId)).limit(1);
  if (!order || order.userId !== customer.id) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  try {
    const result = await fulfillVerifiedCharge(chargeId);
    return NextResponse.json({
      status: result.clientStatus,
      orderId: result.orderId,
      outcome: result.outcome,
    });
  } catch (err) {
    if (err instanceof PaymentFulfillError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    if (err instanceof PaychanguHttpError) {
      return NextResponse.json({ error: "Payment status is unavailable right now." }, { status: 502 });
    }
    throw err;
  }
}
