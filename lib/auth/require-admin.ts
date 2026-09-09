import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth/admin-session";
import { findAdmin } from "@/lib/auth/admin-user";

export async function requireAdmin() {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const admin = await findAdmin();
  if (!admin || admin.id !== session.userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return { admin };
}

export function isAdminGuard(
  result: { admin: NonNullable<Awaited<ReturnType<typeof findAdmin>>> } | NextResponse
): result is { admin: NonNullable<Awaited<ReturnType<typeof findAdmin>>> } {
  return !(result instanceof NextResponse);
}
