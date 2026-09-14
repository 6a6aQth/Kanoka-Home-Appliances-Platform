import { NextResponse } from "next/server";
import { isCustomerGuard, requireCustomer } from "@/lib/auth/customer";
import { originFromRequest } from "@/lib/app-url";
import { CheckoutError, checkoutFromCart } from "@/lib/checkout";
import { rateLimit } from "@/lib/rate-limit";
import { PaychanguHttpError } from "@/lib/retry";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const result = await requireCustomer();
  if (!isCustomerGuard(result)) return result;

  const limited = rateLimit(`checkout:${result.user.id}`, { limit: 6, windowMs: 10 * 60 * 1000 });
  if (!limited.ok) {
    return NextResponse.json(
      { error: "Too many checkout attempts. Try again shortly." },
      { status: 429, headers: { "Retry-After": String(limited.retryAfterSec) } }
    );
  }

  try {
    const { orderId, checkoutUrl } = await checkoutFromCart(result.user, {
      baseUrl: originFromRequest(request),
    });
    return NextResponse.json({ orderId, checkoutUrl });
  } catch (err) {
    if (err instanceof CheckoutError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    if (err instanceof PaychanguHttpError) {
      return NextResponse.json({ error: err.message }, { status: 502 });
    }
    throw err;
  }
}
