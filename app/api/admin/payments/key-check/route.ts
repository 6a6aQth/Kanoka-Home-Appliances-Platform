import { NextResponse } from "next/server";
import { isAdminGuard, requireAdmin } from "@/lib/auth/require-admin";
import { checkSecretKey } from "@/lib/paychangu-direct";

export const dynamic = "force-dynamic";

export async function GET() {
  const adminCheck = await requireAdmin();
  if (!isAdminGuard(adminCheck)) return adminCheck;

  const status = await checkSecretKey();
  return NextResponse.json({ status });
}

