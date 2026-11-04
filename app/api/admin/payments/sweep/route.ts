import { NextResponse } from "next/server";
import { isAdminGuard, requireAdmin } from "@/lib/auth/require-admin";
import { reconcile } from "@/lib/payments";

export const dynamic = "force-dynamic";

export async function POST() {
  const adminCheck = await requireAdmin();
  if (!isAdminGuard(adminCheck)) return adminCheck;

  const started = Date.now();
  let checked = 0;
  while (Date.now() - started < 30_000) {
    const n = await reconcile(10);
    checked += n;
    if (n < 10) break;
  }

  return NextResponse.json({ ok: true, checked });
}

