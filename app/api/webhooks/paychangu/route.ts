import { NextResponse } from "next/server";
import { paychanguSignatureHeader, verifyPaychanguSignature } from "@/lib/paychangu-signature";
import { settle } from "@/lib/payments";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function clientKey(request: Request) {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "webhook";
}

function extractChargeId(body: unknown): string | null {
  if (!body || typeof body !== "object") return null;
  const root = body as Record<string, unknown>;
  const nested = root.data && typeof root.data === "object" ? (root.data as Record<string, unknown>) : null;
  const candidates = [root.charge_id, root.chargeId, nested?.charge_id, nested?.chargeId];
  for (const value of candidates) {
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return null;
}

function runWebhookSettle(chargeId: string) {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const nextServer = require("next/server");
    if (typeof nextServer.after === "function") {
      nextServer.after(() => settle(chargeId));
      return;
    }
    if (typeof nextServer.unstable_after === "function") {
      nextServer.unstable_after(() => settle(chargeId));
      return;
    }
  } catch {}
  void settle(chargeId).catch((err) => console.error("webhook settle error", chargeId, err));
}

export async function POST(request: Request) {
  const limited = rateLimit(`paychangu-webhook:${clientKey(request)}`, {
    limit: 60,
    windowMs: 60 * 1000,
  });
  if (!limited.ok) {
    return NextResponse.json(
      { error: "Too many requests" },
      { status: 429, headers: { "Retry-After": String(limited.retryAfterSec) } }
    );
  }

  const secret = process.env.PAYCHANGU_WEBHOOK_SECRET?.trim();
  if (!secret) {
    return NextResponse.json({ error: "Webhook secret is not configured" }, { status: 500 });
  }

  const payload = await request.text();
  const signature = paychanguSignatureHeader(request.headers);
  if (!verifyPaychanguSignature(payload, signature, secret)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(payload);
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const chargeId = extractChargeId(parsed);
  if (!chargeId) {
    return NextResponse.json({ ok: true, message: "Ignored: no charge_id" }, { status: 200 });
  }

  // Nudge-only: answer 200 quickly, then re-verify and settle via after().
  runWebhookSettle(chargeId);
  return NextResponse.json({ ok: true, chargeId }, { status: 200 });
}
