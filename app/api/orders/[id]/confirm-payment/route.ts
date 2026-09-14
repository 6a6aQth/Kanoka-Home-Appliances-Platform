import { NextResponse } from "next/server";
import { getOptionalCustomer } from "@/lib/auth/customer";
import { getOrderDetail } from "@/lib/orders";
import { fulfillFromVerifiedPayment, PaymentFulfillError } from "@/lib/payment-fulfill";
import { verifyPaychanguPayment } from "@/lib/paychangu";
import { isUuid } from "@/lib/uuid";

export const dynamic = "force-dynamic";

type RouteCtx = { params: { id: string } };

/**
 * Server-side Paychangu verify. Query-string status is ignored.
 * Customer must own the order. Same fulfil path as the webhook.
 */
export async function POST(_request: Request, { params }: RouteCtx) {
  const customer = await getOptionalCustomer();
  if (!customer) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isUuid(params.id)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const detail = await getOrderDetail(params.id);
  if (!detail || detail.userId !== customer.id) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  try {
    const verified = await verifyPaychanguPayment(params.id);
    if (!verified) {
      return NextResponse.json({ orderId: params.id, outcome: "pending" as const });
    }
    const result = await fulfillFromVerifiedPayment(verified);
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof PaymentFulfillError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    throw err;
  }
}
