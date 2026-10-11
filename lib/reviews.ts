import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { createDb } from "@/lib/db";
import { orderItems, orders, products, reviews, users } from "@/lib/db/schema";
import { isDistrict } from "@/lib/districts";
import { isUuid } from "@/lib/uuid";
import { UNVERIFIED_REVIEW_MESSAGE } from "@/lib/review-messages";
import type { District, Review } from "@/lib/types";

/** Verified-purchase reviews open at ready for collection and stay open after Collected. */
export const REVIEW_ELIGIBLE_STATUSES = ["ready_for_collection", "collected"] as const;

export type EligibleReviewProduct = {
  productId: string;
  name: string;
  slug: string;
  orderNumber: string;
};

export { UNVERIFIED_REVIEW_MESSAGE };

const TITLE_MAX = 120;
const BODY_MAX = 4000;

export class ReviewError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
    this.name = "ReviewError";
  }
}

function asRating(value: number): Review["rating"] {
  return Math.min(5, Math.max(1, Math.round(value))) as Review["rating"];
}

function asDistrict(value: string): District {
  return isDistrict(value) ? value : (value as District);
}

function mapRow(row: {
  id: string;
  rating: number;
  title: string;
  body: string;
  district: string;
  verifiedPurchase: boolean;
  createdAt: Date;
  author: string;
}): Review {
  return {
    id: row.id,
    author: row.author,
    district: asDistrict(row.district),
    rating: asRating(row.rating),
    date: row.createdAt.toISOString().slice(0, 10),
    title: row.title,
    body: row.body,
    verifiedPurchase: row.verifiedPurchase,
  };
}

export async function resolveProductId(productKey: string): Promise<string | null> {
  const db = createDb();
  if (isUuid(productKey)) {
    const [row] = await db.select({ id: products.id }).from(products).where(eq(products.id, productKey)).limit(1);
    return row?.id ?? null;
  }
  const [row] = await db.select({ id: products.id }).from(products).where(eq(products.slug, productKey)).limit(1);
  return row?.id ?? null;
}

export async function listReviewsForProduct(productId: string): Promise<Review[]> {
  const db = createDb();
  const rows = await db
    .select({
      id: reviews.id,
      rating: reviews.rating,
      title: reviews.title,
      body: reviews.body,
      district: reviews.district,
      verifiedPurchase: reviews.verifiedPurchase,
      createdAt: reviews.createdAt,
      author: users.name,
    })
    .from(reviews)
    .innerJoin(users, eq(reviews.userId, users.id))
    .where(and(eq(reviews.productId, productId), eq(reviews.blocked, false)))
    .orderBy(desc(reviews.createdAt));

  return rows.map(mapRow);
}

/** Hide or restore a review. The row stays; public reads omit it while blocked. */
export async function setReviewBlocked(reviewId: string, blocked: boolean): Promise<{ id: string; blocked: boolean }> {
  if (!isUuid(reviewId)) throw new ReviewError("Review not found", 404);
  const db = createDb();
  const [row] = await db
    .update(reviews)
    .set({ blocked })
    .where(eq(reviews.id, reviewId))
    .returning({ id: reviews.id, blocked: reviews.blocked });
  if (!row) throw new ReviewError("Review not found", 404);
  return row;
}

function uniqueViolation(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const code = "code" in err ? String((err as { code?: unknown }).code) : "";
  if (code === "23505") return true;
  const message = "message" in err ? String((err as { message?: unknown }).message) : "";
  return message.includes("review_user_product") || message.includes("duplicate key");
}

export async function createVerifiedReview(
  userId: string,
  input: { productId?: string; slug?: string; rating?: unknown; title?: unknown; body?: unknown }
): Promise<Review> {
  const productKey =
    typeof input.productId === "string" && input.productId
      ? input.productId
      : typeof input.slug === "string"
        ? input.slug
        : "";
  if (!productKey) {
    throw new ReviewError("productId or slug is required", 400);
  }

  const ratingNum = typeof input.rating === "number" ? input.rating : Number(input.rating);
  if (!Number.isFinite(ratingNum) || ratingNum < 1 || ratingNum > 5) {
    throw new ReviewError("rating must be between 1 and 5", 400);
  }

  const title = typeof input.title === "string" ? input.title.trim() : "";
  const body = typeof input.body === "string" ? input.body.trim() : "";
  if (!title) throw new ReviewError("title is required", 400);
  if (!body) throw new ReviewError("body is required", 400);
  if (title.length > TITLE_MAX) throw new ReviewError(`title must be ${TITLE_MAX} characters or fewer`, 400);
  if (body.length > BODY_MAX) throw new ReviewError(`body must be ${BODY_MAX} characters or fewer`, 400);

  const productId = await resolveProductId(productKey);
  if (!productId) throw new ReviewError("Product not found", 404);

  const db = createDb();
  const [eligible] = await db
    .select({ orderId: orders.id, district: orders.district })
    .from(orders)
    .innerJoin(orderItems, eq(orderItems.orderId, orders.id))
    .where(
      and(
        eq(orders.userId, userId),
        eq(orderItems.productId, productId),
        inArray(orders.status, [...REVIEW_ELIGIBLE_STATUSES])
      )
    )
    .orderBy(desc(orders.createdAt))
    .limit(1);

  if (!eligible) {
    throw new ReviewError(UNVERIFIED_REVIEW_MESSAGE, 403);
  }

  const [already] = await db
    .select({ id: reviews.id })
    .from(reviews)
    .where(and(eq(reviews.userId, userId), eq(reviews.productId, productId)))
    .limit(1);
  if (already) {
    throw new ReviewError("You already reviewed this product.", 409);
  }

  try {
    const [inserted] = await db
      .insert(reviews)
      .values({
        userId,
        productId,
        orderId: eligible.orderId,
        rating: asRating(ratingNum),
        title,
        body,
        district: eligible.district,
        verifiedPurchase: true,
      })
      .returning();

    const [authorRow] = await db.select({ name: users.name }).from(users).where(eq(users.id, userId)).limit(1);

    return mapRow({
      id: inserted.id,
      rating: inserted.rating,
      title: inserted.title,
      body: inserted.body,
      district: inserted.district,
      verifiedPurchase: inserted.verifiedPurchase,
      createdAt: inserted.createdAt,
      author: authorRow?.name ?? "Customer",
    });
  } catch (err) {
    if (uniqueViolation(err)) {
      throw new ReviewError("You already reviewed this product.", 409);
    }
    throw err;
  }
}

/** Products on this customer's collected orders that they have not reviewed yet. */
export async function listUnreviewedCollectionProducts(userId: string): Promise<EligibleReviewProduct[]> {
  const db = createDb();
  const rows = await db
    .select({
      productId: products.id,
      name: products.name,
      slug: products.slug,
      orderNumber: orders.orderNumber,
    })
    .from(orderItems)
    .innerJoin(orders, eq(orders.id, orderItems.orderId))
    .innerJoin(products, eq(products.id, orderItems.productId))
    .leftJoin(reviews, and(eq(reviews.userId, userId), eq(reviews.productId, orderItems.productId)))
    .where(and(eq(orders.userId, userId), inArray(orders.status, [...REVIEW_ELIGIBLE_STATUSES]), isNull(reviews.id)))
    .orderBy(desc(orders.createdAt));

  const seen = new Set<string>();
  const items: EligibleReviewProduct[] = [];
  for (const row of rows) {
    if (seen.has(row.productId)) continue;
    seen.add(row.productId);
    items.push(row);
  }
  return items;
}
