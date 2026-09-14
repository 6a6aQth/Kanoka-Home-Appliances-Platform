import { NextResponse } from "next/server";
import { isCustomerGuard, requireCustomer } from "@/lib/auth/customer";
import { WishlistError, addWishlistItem, getWishlist, removeWishlistItem } from "@/lib/wishlist";
import { isUuid } from "@/lib/uuid";

function wishlistError(err: unknown) {
  if (err instanceof WishlistError) {
    return NextResponse.json({ error: err.message }, { status: err.status });
  }
  throw err;
}

export async function GET() {
  const result = await requireCustomer();
  if (!isCustomerGuard(result)) return result;
  const items = await getWishlist(result.user.id);
  return NextResponse.json({ items });
}

export async function POST(request: Request) {
  const result = await requireCustomer();
  if (!isCustomerGuard(result)) return result;

  let body: { productId?: string };
  try {
    body = (await request.json()) as { productId?: string };
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  if (!body.productId || !isUuid(body.productId)) {
    return NextResponse.json({ error: "productId is required" }, { status: 400 });
  }

  try {
    const items = await addWishlistItem(result.user.id, body.productId);
    return NextResponse.json({ items });
  } catch (err) {
    return wishlistError(err);
  }
}

export async function DELETE(request: Request) {
  const result = await requireCustomer();
  if (!isCustomerGuard(result)) return result;

  const url = new URL(request.url);
  let productId = url.searchParams.get("productId");
  if (!productId) {
    try {
      const body = (await request.json()) as { productId?: string };
      productId = body.productId ?? null;
    } catch {
      productId = null;
    }
  }
  if (!productId || !isUuid(productId)) {
    return NextResponse.json({ error: "productId is required" }, { status: 400 });
  }

  try {
    const items = await removeWishlistItem(result.user.id, productId);
    return NextResponse.json({ items });
  } catch (err) {
    return wishlistError(err);
  }
}
