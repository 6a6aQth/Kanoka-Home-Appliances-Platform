import { NextResponse } from "next/server";
import { isCustomerGuard, requireCustomer } from "@/lib/auth/customer";
import { listUnreviewedCollectionProducts } from "@/lib/reviews";

export const dynamic = "force-dynamic";

export async function GET() {
  const result = await requireCustomer();
  if (!isCustomerGuard(result)) return result;

  try {
    const products = await listUnreviewedCollectionProducts(result.user.id);
    return NextResponse.json({ products });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Reviews unavailable";
    const status = message.includes("DATABASE_URL") ? 503 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
