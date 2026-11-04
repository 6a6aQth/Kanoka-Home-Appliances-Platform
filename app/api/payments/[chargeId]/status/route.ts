import { NextResponse } from "next/server";
import { getOptionalCustomer } from "@/lib/auth/customer";
import { getPaymentView, reconcile } from "@/lib/payments";
import { rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

type RouteCtx = { params: { chargeId: string } };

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

export async function GET(_request: Request, { params }: RouteCtx) {
  const customer = await getOptionalCustomer();
  if (!customer) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const chargeId = params.chargeId?.trim() ?? "";
  if (!chargeId || chargeId.length > 80) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const limited = rateLimit(`payment-status:${customer.id}`, { limit: 60, windowMs: 60 * 1000 });
  if (!limited.ok) {
    return NextResponse.json(
      { error: "Too many status checks. Try again shortly." },
      { status: 429, headers: { "Retry-After": String(limited.retryAfterSec) } }
    );
  }

  try {
    const view = await getPaymentView(chargeId, customer.id);
    if (!view) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    runBackgroundSweep(3);

    return NextResponse.json(view);
  } catch (err) {
    console.error("status route error", err);
    return NextResponse.json({ error: "Payment status is unavailable right now." }, { status: 502 });
  }
}
