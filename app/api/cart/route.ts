import { NextResponse } from "next/server";
import { isCustomerGuard, requireCustomer } from "@/lib/auth/customer";
import {
  CartError,
  addBundleToCart,
  addProductToCart,
  getCart,
  removeCartItem,
  updateCartQty,
} from "@/lib/cart";
import { isUuid } from "@/lib/uuid";

export const dynamic = "force-dynamic";

function cartError(err: unknown) {
  if (err instanceof CartError) {
    return NextResponse.json({ error: err.message }, { status: err.status });
  }
  throw err;
}

function lineIdFrom(request: Request, bodyId?: string | null) {
  const url = new URL(request.url);
  return url.searchParams.get("id") ?? bodyId ?? null;
}

export async function GET() {
  const result = await requireCustomer();
  if (!isCustomerGuard(result)) return result;
  const cart = await getCart(result.user.id, result.user.district);
  return NextResponse.json(cart, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const result = await requireCustomer();
  if (!isCustomerGuard(result)) return result;

  let body: { productId?: string; qty?: number; bundleId?: string };
  try {
    body = (await request.json()) as { productId?: string; qty?: number; bundleId?: string };
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  try {
    if (body.bundleId) {
      if (!isUuid(body.bundleId)) {
        return NextResponse.json({ error: "Invalid bundle id" }, { status: 400 });
      }
      const cart = await addBundleToCart(result.user.id, result.user.district, body.bundleId);
      return NextResponse.json(cart);
    }

    if (!body.productId || !isUuid(body.productId)) {
      return NextResponse.json({ error: "productId or bundleId is required" }, { status: 400 });
    }
    const qty = body.qty ?? 1;
    const cart = await addProductToCart(result.user.id, result.user.district, body.productId, qty);
    return NextResponse.json(cart);
  } catch (err) {
    return cartError(err);
  }
}

export async function PATCH(request: Request) {
  const result = await requireCustomer();
  if (!isCustomerGuard(result)) return result;

  let body: { id?: string; qty?: number };
  try {
    body = (await request.json()) as { id?: string; qty?: number };
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (!body.id || !isUuid(body.id)) {
    return NextResponse.json({ error: "id is required" }, { status: 400 });
  }
  if (typeof body.qty !== "number") {
    return NextResponse.json({ error: "qty is required" }, { status: 400 });
  }

  try {
    const cart = await updateCartQty(result.user.id, result.user.district, body.id, body.qty);
    return NextResponse.json(cart);
  } catch (err) {
    return cartError(err);
  }
}

export async function DELETE(request: Request) {
  const result = await requireCustomer();
  if (!isCustomerGuard(result)) return result;

  let bodyId: string | null = null;
  try {
    const body = (await request.json()) as { id?: string };
    bodyId = body.id ?? null;
  } catch {
    bodyId = null;
  }

  const id = lineIdFrom(request, bodyId);
  if (!id || !isUuid(id)) {
    return NextResponse.json({ error: "id is required" }, { status: 400 });
  }

  try {
    const cart = await removeCartItem(result.user.id, result.user.district, id);
    return NextResponse.json(cart);
  } catch (err) {
    return cartError(err);
  }
}
