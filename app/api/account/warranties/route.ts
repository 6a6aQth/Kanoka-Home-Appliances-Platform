import { NextResponse } from "next/server";
import { isCustomerGuard, requireCustomer } from "@/lib/auth/customer";
import { listAccountWarranties } from "@/lib/warranty";

export const dynamic = "force-dynamic";

export async function GET() {
  const result = await requireCustomer();
  if (!isCustomerGuard(result)) return result;

  try {
    const warranties = await listAccountWarranties(result.user.id);
    return NextResponse.json({ warranties });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Warranties unavailable";
    const status = message.includes("DATABASE_URL") ? 503 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
