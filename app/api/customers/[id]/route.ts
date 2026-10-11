import { NextResponse } from "next/server";
import { isAdminGuard, requireAdmin } from "@/lib/auth/require-admin";
import { CustomerError, getCustomerDetail } from "@/lib/customers";

export const dynamic = "force-dynamic";

type RouteCtx = { params: { id: string } };

export async function GET(_request: Request, { params }: RouteCtx) {
  const admin = await requireAdmin();
  if (!isAdminGuard(admin)) return admin;

  try {
    const detail = await getCustomerDetail(params.id);
    return NextResponse.json(detail);
  } catch (err) {
    if (err instanceof CustomerError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    const message = err instanceof Error ? err.message : "Customer unavailable";
    const status = message.includes("DATABASE_URL") ? 503 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
