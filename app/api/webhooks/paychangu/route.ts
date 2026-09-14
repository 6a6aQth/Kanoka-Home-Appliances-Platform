import { NextResponse } from "next/server";
import { isUuid } from "@/lib/uuid";
import { fulfillFromVerifiedPayment, PaymentFulfillError } from "@/lib/payment-fulfill";
import { verifyPaychanguPayment } from "@/lib/paychangu";
import { paychanguSignatureHeader, verifyPaychanguSignature } from "@/lib/paychangu-signature";
import { rateLimit } from "@/lib/rate-limit";
import { appBaseUrl } from "@/lib/app-url";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function clientKey(request: Request) {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "webhook";
}

function extractTxRef(body: unknown): string | null {
  if (!body || typeof body !== "object") return null;
  const root = body as Record<string, unknown>;
  const nested =
    root.data && typeof root.data === "object" ? (root.data as Record<string, unknown>) : root;
  const tx = nested.tx_ref ?? nested.reference ?? root.tx_ref ?? root.reference;
  return typeof tx === "string" && tx.trim() ? tx.trim() : null;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const txRef = url.searchParams.get("tx_ref");
  const origin = appBaseUrl() || url.origin;
  if (txRef && isUuid(txRef)) {
    return NextResponse.redirect(new URL(`/orders/${txRef}/confirmation`, origin));
  }
  return NextResponse.redirect(new URL("/cart?payment=failed", origin));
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

  const txRef = extractTxRef(parsed);
  if (!txRef) {
    return NextResponse.json({ message: "Ignored: no tx_ref" }, { status: 200 });
  }

  try {
    const verified = await verifyPaychanguPayment(txRef);
    if (!verified) {
      return NextResponse.json({ message: "Payment not found at Paychangu", tx_ref: txRef }, { status: 200 });
    }
    const result = await fulfillFromVerifiedPayment(verified);
    return NextResponse.json({ message: "Processed", ...result }, { status: 200 });
  } catch (err) {
    if (err instanceof PaymentFulfillError && err.status === 404) {
      return NextResponse.json({ message: "Order not found", tx_ref: txRef }, { status: 200 });
    }
    if (err instanceof PaymentFulfillError) {
      return NextResponse.json({ error: err.message }, { status: err.status === 409 ? 200 : err.status });
    }
    throw err;
  }
}
