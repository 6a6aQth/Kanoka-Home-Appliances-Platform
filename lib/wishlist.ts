import { and, eq } from "drizzle-orm";
import { createDb } from "@/lib/db";
import { wishlistItems } from "@/lib/db/schema";
import { getProductsByIds } from "@/lib/catalogue";
import type { Product } from "@/lib/types";

export class WishlistError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
    this.name = "WishlistError";
  }
}

export async function getWishlist(userId: string): Promise<Product[]> {
  const db = createDb();
  const rows = await db.select().from(wishlistItems).where(eq(wishlistItems.userId, userId));
  return getProductsByIds(rows.map((r) => r.productId));
}

export async function addWishlistItem(userId: string, productId: string): Promise<Product[]> {
  const [product] = await getProductsByIds([productId]);
  if (!product) throw new WishlistError("Product not found", 404);

  const db = createDb();
  const [existing] = await db
    .select()
    .from(wishlistItems)
    .where(and(eq(wishlistItems.userId, userId), eq(wishlistItems.productId, productId)))
    .limit(1);

  if (!existing) {
    await db.insert(wishlistItems).values({ userId, productId });
  }

  return getWishlist(userId);
}

export async function removeWishlistItem(userId: string, productId: string): Promise<Product[]> {
  const db = createDb();
  await db
    .delete(wishlistItems)
    .where(and(eq(wishlistItems.userId, userId), eq(wishlistItems.productId, productId)));
  return getWishlist(userId);
}
