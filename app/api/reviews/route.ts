import { NextResponse } from "next/server";
import { isCustomerGuard, requireCustomer } from "@/lib/auth/customer";
import { rateLimit } from "@/lib/rate-limit";
import {
  ReviewError,
  createVerifiedReview,
  listReviewsForProduct,
  resolveProductId,
} from "@/lib/reviews";

function reviewError(err: unknown) {
  if (err instanceof ReviewError) {
    return NextResponse.json({ error: err.message }, { status: err.status });
  }
  throw err;
}

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const productKey = new URL(request.url).searchParams.get("product")?.trim() ?? "";
  if (!productKey) {
    return NextResponse.json({ error: "product query is required (id or slug)" }, { status: 400 });
  }

  try {
    const productId = await resolveProductId(productKey);
    if (!productId) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }
    const items = await listReviewsForProduct(productId);
    return NextResponse.json({ reviews: items });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Reviews unavailable";
    const status = message.includes("DATABASE_URL") ? 503 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}

export async function POST(request: Request) {
  const result = await requireCustomer();
  if (!isCustomerGuard(result)) return result;

  const limited = rateLimit(`reviews:${result.user.id}`, { limit: 8, windowMs: 10 * 60 * 1000 });
  if (!limited.ok) {
    return NextResponse.json(
      { error: "Too many review submissions. Try again shortly." },
      { status: 429, headers: { "Retry-After": String(limited.retryAfterSec) } }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  try {
    const review = await createVerifiedReview(result.user.id, {
      productId: typeof body.productId === "string" ? body.productId : undefined,
      slug: typeof body.slug === "string" ? body.slug : undefined,
      rating: body.rating,
      title: body.title,
      body: body.body,
    });
    return NextResponse.json({ review }, { status: 201 });
  } catch (err) {
    return reviewError(err);
  }
}
