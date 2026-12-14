import { NextResponse } from "next/server";
import { reconcile } from "@/lib/payments";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Level 2 daily scheduled sweep (called by cron-job.org with Bearer CRON_SECRET).
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const started = Date.now();
  let checked = 0;
  while (Date.now() - started < 40_000) {
    const n = await reconcile(10);
    checked += n;
    if (n < 10) break;
  }

  return NextResponse.json({ ok: true, checked });
}
