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
    return NextResponse.json({ message: "Ignored: no charge_id" }, { status: 200 });
  }

  try {
    await settle(chargeId);
    return NextResponse.json({ message: "Processed", chargeId }, { status: 200 });
  } catch (err) {
    console.error("webhook settle error", chargeId, err);
    return NextResponse.json({ error: "Settle failed" }, { status: 500 });
  }
}
