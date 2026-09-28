import { NextResponse } from "next/server";
import { neon } from "@neondatabase/serverless";
import { requireDatabaseUrl } from "@/lib/db/env";
import { fulfillVerifiedCharge } from "@/lib/payment-fulfill";
import { PaychanguHttpError } from "@/lib/retry";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BATCH = 25;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) {
    return NextResponse.json({ error: "Cron secret is not configured" }, { status: 500 });
  }
  if (request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const sql = neon(requireDatabaseUrl());
  const rows = await sql`
    SELECT paychangu_ref
    FROM payment
    WHERE status = 'pending'
      AND created_at < now() - interval '5 minutes'
      AND position(':' in paychangu_ref) = 0
    ORDER BY created_at
    LIMIT ${BATCH}
  `;

  let updated = 0;
  for (const row of rows) {
    const chargeId = String(row.paychangu_ref);
    try {
      const result = await fulfillVerifiedCharge(chargeId);
      if (result.outcome !== "pending" && result.outcome !== "refused") updated += 1;
    } catch (err) {
      const detail = err instanceof PaychanguHttpError ? err.message : err instanceof Error ? err.message : "failed";
      console.error("reconcile payment", chargeId, detail);
    }
  }

  return NextResponse.json({ checked: rows.length, updated });
}
