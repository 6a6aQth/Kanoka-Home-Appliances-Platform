import { and, eq } from "drizzle-orm";
import { createDb } from "@/lib/db";
import { cartItems } from "@/lib/db/schema";
import { getBundleById, getProductsByIds, listDeliveryStations } from "@/lib/catalogue";
import { DELIVERY_ESTIMATE_MWK, type CartLine, type CartPayload } from "@/lib/cart-types";

export class CartError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
    this.name = "CartError";
  }
}

async function hydrateCart(userId: string, district: string | null): Promise<CartPayload> {
  const db = createDb();
  const rows = await db.select().from(cartItems).where(eq(cartItems.userId, userId));

  const productIds = rows.flatMap((r) => (r.productId ? [r.productId] : []));
  const bundleIds = rows.flatMap((r) => (r.bundleId ? [r.bundleId] : []));
  const products = await getProductsByIds(productIds);
  const productById = new Map(products.map((p) => [p.id, p]));

  const bundles = await Promise.all(bundleIds.map((id) => getBundleById(id)));
  const bundleById = new Map(
    bundles.flatMap((b) => (b ? [[b.id, b] as const] : []))
  );

  const containedIds = [...new Set(bundles.flatMap((b) => b?.productIds ?? []))];
  const contained = await getProductsByIds(containedIds);
  const containedById = new Map(contained.map((p) => [p.id, p]));

  const lines: CartLine[] = [];
  for (const row of rows) {
    if (row.bundleId) {
      const bundle = bundleById.get(row.bundleId);
      if (!bundle) continue;
      const items = bundle.productIds
        .map((id) => containedById.get(id))
        .filter((p): p is NonNullable<typeof p> => Boolean(p));
      const listPriceMwk = items.reduce((sum, p) => sum + p.price, 0);
      lines.push({
        id: row.id,
        kind: "bundle",
        bundle,
        products: items,
        qty: row.quantity,
        unitPriceMwk: row.unitPriceMwk,
        listPriceMwk,
      });
      continue;
    }
    if (!row.productId) continue;
    const product = productById.get(row.productId);
    if (!product) continue;
    lines.push({
      id: row.id,
      kind: "product",
      product,
      qty: row.quantity,
      unitPriceMwk: row.unitPriceMwk,
    });
  }

  const stations = await listDeliveryStations();
  const deliveryStation = district ? stations.find((s) => s.district === district) ?? null : null;

  return {
    lines,
    subtotal: lines.reduce((sum, l) => sum + l.unitPriceMwk * l.qty, 0),
    itemCount: lines.reduce((sum, l) => sum + l.qty, 0),
    deliveryStation,
    deliveryEstimateMwk: DELIVERY_ESTIMATE_MWK,
  };
}

export async function getCart(userId: string, district: string | null): Promise<CartPayload> {
  return hydrateCart(userId, district);
}

export async function addProductToCart(
  userId: string,
  district: string | null,
  productId: string,
  qty: number
): Promise<CartPayload> {
  if (!Number.isInteger(qty) || qty < 1) {
    throw new CartError("Quantity must be a positive integer", 400);
  }

  const [product] = await getProductsByIds([productId]);
  if (!product) throw new CartError("Product not found", 404);
  if (product.stockStatus === "Out of Stock") {
    throw new CartError("This item is out of stock", 409);
  }

  const db = createDb();
  const [existing] = await db
    .select()
    .from(cartItems)
    .where(and(eq(cartItems.userId, userId), eq(cartItems.productId, productId)))
    .limit(1);

  if (!existing) {
    await db.insert(cartItems).values({
      userId,
      productId,
      bundleId: null,
      quantity: qty,
      unitPriceMwk: product.price,
    });
  } else {
    await db
      .update(cartItems)
      .set({ quantity: existing.quantity + qty, unitPriceMwk: product.price })
      .where(eq(cartItems.id, existing.id));
  }

  return hydrateCart(userId, district);
}

export async function addBundleToCart(
  userId: string,
  district: string | null,
  bundleId: string
): Promise<CartPayload> {
  const bundle = await getBundleById(bundleId);
  if (!bundle) throw new CartError("Bundle not found", 404);
  if (bundle.productIds.length === 0) throw new CartError("Bundle has no products", 400);

  const products = await getProductsByIds(bundle.productIds);
  if (products.length !== bundle.productIds.length) {
    throw new CartError("Bundle contains an unknown product", 400);
  }
  const oos = products.find((p) => p.stockStatus === "Out of Stock");
  if (oos) {
    throw new CartError(`Cannot add bundle: ${oos.name} is out of stock`, 409);
  }

  const db = createDb();
  const [existing] = await db
    .select()
    .from(cartItems)
    .where(and(eq(cartItems.userId, userId), eq(cartItems.bundleId, bundleId)))
    .limit(1);

  if (!existing) {
    await db.insert(cartItems).values({
      userId,
      productId: null,
      bundleId,
      quantity: 1,
      unitPriceMwk: bundle.bundlePrice,
    });
  } else {
    await db
      .update(cartItems)
      .set({ quantity: existing.quantity + 1, unitPriceMwk: bundle.bundlePrice })
      .where(eq(cartItems.id, existing.id));
  }

  return hydrateCart(userId, district);
}

async function assertLineCanIncrease(row: typeof cartItems.$inferSelect) {
  if (row.bundleId) {
    const bundle = await getBundleById(row.bundleId);
    if (!bundle) throw new CartError("Bundle not found", 404);
    const products = await getProductsByIds(bundle.productIds);
    const oos = products.find((p) => p.stockStatus === "Out of Stock");
    if (oos) throw new CartError(`Cannot increase: ${oos.name} is out of stock`, 409);
    return;
  }
  if (!row.productId) throw new CartError("Invalid cart line", 400);
  const [product] = await getProductsByIds([row.productId]);
  if (!product) throw new CartError("Product not found", 404);
  if (product.stockStatus === "Out of Stock") {
    throw new CartError("This item is out of stock", 409);
  }
}

export async function updateCartQty(
  userId: string,
  district: string | null,
  lineId: string,
  qty: number
): Promise<CartPayload> {
  if (!Number.isInteger(qty) || qty < 1) {
    throw new CartError("Quantity must be a positive integer", 400);
  }

  const db = createDb();
  const [existing] = await db
    .select()
    .from(cartItems)
    .where(and(eq(cartItems.userId, userId), eq(cartItems.id, lineId)))
    .limit(1);
  if (!existing) throw new CartError("Item is not in the cart", 404);

  if (qty > existing.quantity) {
    await assertLineCanIncrease(existing);
  }

  await db.update(cartItems).set({ quantity: qty }).where(eq(cartItems.id, existing.id));
  return hydrateCart(userId, district);
}

export async function removeCartItem(
  userId: string,
  district: string | null,
  lineId: string
): Promise<CartPayload> {
  const db = createDb();
  await db.delete(cartItems).where(and(eq(cartItems.userId, userId), eq(cartItems.id, lineId)));
  return hydrateCart(userId, district);
}

export async function clearCartForUser(userId: string): Promise<void> {
  const db = createDb();
  await db.delete(cartItems).where(eq(cartItems.userId, userId));
}
