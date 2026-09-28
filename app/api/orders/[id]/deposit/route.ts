import { NextResponse } from "next/server";
import { getOptionalCustomer } from "@/lib/auth/customer";
import { CheckoutError, startDirectCharge } from "@/lib/checkout";
import { rateLimit } from "@/lib/rate-limit";
import { PaychanguHttpError } from "@/lib/retry";
import { isUuid } from "@/lib/uuid";

export const dynamic = "force-dynamic";

type RouteCtx = { params: { id: string } };

export async function POST(request: Request, { params }: RouteCtx) {
  const customer = await getOptionalCustomer();
  if (!customer) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isUuid(params.id)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const limited = rateLimit(`deposit:${customer.id}`, { limit: 6, windowMs: 10 * 60 * 1000 });
  if (!limited.ok) {
    return NextResponse.json(
      { error: "Too many payment attempts. Try again shortly." },
      { status: 429, headers: { "Retry-After": String(limited.retryAfterSec) } }
    );
  }

  let mobile: unknown;
  let operatorRef: unknown;
  try {
    const body = (await request.json()) as {
      mobile?: unknown;
      mobileMoneyOperatorRefId?: unknown;
      operatorRef?: unknown;
    };
    mobile = body.mobile;
    operatorRef = body.mobileMoneyOperatorRefId ?? body.operatorRef;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  try {
    const started = await startDirectCharge({
      userId: customer.id,
      orderId: params.id,
      kind: "deposit",
      mobile: typeof mobile === "string" ? mobile : "",
      operatorRef: typeof operatorRef === "string" ? operatorRef : "",
    });
    return NextResponse.json({ chargeId: started.chargeId, orderId: started.orderId });
  } catch (err) {
    if (err instanceof CheckoutError) {
      return NextResponse.json({ error: err.message, message: err.message }, { status: err.status });
    }
    if (err instanceof PaychanguHttpError) {
      const status = err.status >= 400 && err.status < 500 ? 400 : 502;
      return NextResponse.json({ error: err.message, message: err.message }, { status });
    }
    throw err;
  }
}
