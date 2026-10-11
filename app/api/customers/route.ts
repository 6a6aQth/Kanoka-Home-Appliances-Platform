import { NextResponse } from "next/server";
import { isAdminGuard, requireAdmin } from "@/lib/auth/require-admin";
import { listCustomers } from "@/lib/customers";

export const dynamic = "force-dynamic";

export async function GET() {
  const admin = await requireAdmin();
  if (!isAdminGuard(admin)) return admin;

  try {
    const customers = await listCustomers();
    return NextResponse.json({ customers });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Customers unavailable";
    const status = message.includes("DATABASE_URL") ? 503 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
