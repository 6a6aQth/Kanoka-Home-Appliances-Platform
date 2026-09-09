import { NextResponse } from "next/server";
import { requireCustomer, isCustomerGuard } from "@/lib/auth/customer";

export async function notImplementedForCustomer() {
  const result = await requireCustomer();
  if (!isCustomerGuard(result)) return result;
  return NextResponse.json({ error: "Not implemented" }, { status: 501 });
}
