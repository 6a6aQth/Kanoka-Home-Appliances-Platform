import { NextResponse } from "next/server";
import { getOptionalCustomer } from "@/lib/auth/customer";
import { rateLimit } from "@/lib/rate-limit";
import { getOrderRowByKey } from "@/lib/orders";
import { startPayment, reconcile } from "@/lib/payments";
import { splitPersonName } from "@/lib/person-name";

export const dynamic = "force-dynamic";

type RouteCtx = { params: { id: string } };

function runBackgroundSweep(limit = 3) {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const nextServer = require("next/server");
    if (typeof nextServer.after === "function") {
      nextServer.after(() => reconcile(limit));
      return;
    }
    if (typeof nextServer.unstable_after === "function") {
      nextServer.unstable_after(() => reconcile(limit));
      return;
    }
  } catch {}
  void reconcile(limit).catch((err) => console.error("background sweep error", err));
}

export async function POST(request: Request, { params }: RouteCtx) {
  const customer = await getOptionalCustomer();
  if (!customer) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const order = await getOrderRowByKey(params.id);
  if (!order || order.userId !== customer.id) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const limited = rateLimit(`deposit:${customer.id}`, { limit: 10, windowMs: 10 * 60 * 1000 });
  if (!limited.ok) {
    return NextResponse.json(
      { error: "Too many payment attempts. Try again shortly." },
      { status: 429, headers: { "Retry-After": String(limited.retryAfterSec) } }
    );
  }

  let body: { channel?: unknown; mobile?: unknown } = {};
  try {
    body = (await request.json()) as { channel?: unknown; mobile?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const channel = body.channel === "bank" ? "bank" : "mobile";
  const mobile = typeof body.mobile === "string" ? body.mobile : undefined;
  const nameParts = splitPersonName(customer.name, customer.email);

  const result = await startPayment({
    orderId: order.id,
    userId: customer.id,
    channel,
    mobile,
    email: customer.email,
    firstName: nameParts.first_name,
    lastName: nameParts.last_name,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.message, message: result.message }, { status: 400 });
  }

  runBackgroundSweep(3);

  return NextResponse.json({
    ok: true,
    chargeId: result.chargeId,
    method: result.method,
    expiresAt: result.expiresAt,
    account: result.account,
    orderId: order.id,
  });
}
