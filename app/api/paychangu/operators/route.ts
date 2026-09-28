import { NextResponse } from "next/server";
import { isCustomerGuard, requireCustomer } from "@/lib/auth/customer";
import { getMobileMoneyOperators } from "@/lib/paychangu-direct";
import { rateLimit } from "@/lib/rate-limit";
import { PaychanguHttpError } from "@/lib/retry";

export const dynamic = "force-dynamic";

export async function GET() {
  const result = await requireCustomer();
  if (!isCustomerGuard(result)) return result;

  const limited = rateLimit(`paychangu-operators:${result.user.id}`, { limit: 30, windowMs: 10 * 60 * 1000 });
  if (!limited.ok) {
    return NextResponse.json(
      { error: "Too many requests. Try again shortly." },
      { status: 429, headers: { "Retry-After": String(limited.retryAfterSec) } }
    );
  }

  try {
    const operators = await getMobileMoneyOperators();
    return NextResponse.json({
      operators: operators.map((op) => ({
        name: op.name,
        ref_id: op.ref_id,
        short_code: op.short_code,
      })),
    });
  } catch (err) {
    if (err instanceof PaychanguHttpError) {
      return NextResponse.json({ error: "Mobile money providers are unavailable right now." }, { status: 502 });
    }
    if (err instanceof Error && err.message.includes("PAYCHANGU_SECRET_KEY")) {
      return NextResponse.json({ error: "Payments are not configured." }, { status: 503 });
    }
    throw err;
  }
}
