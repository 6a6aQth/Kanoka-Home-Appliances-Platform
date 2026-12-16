import { and, eq } from "drizzle-orm";
import { allocateBundleUnitPrices } from "@/lib/bundle-price";
import { CartError, clearCartForUser, getCart } from "@/lib/cart";
import { listDeliveryStations } from "@/lib/catalogue";
import { splitDeposit } from "@/lib/deposit";
import { createDb } from "@/lib/db";
import { orders, orderItems } from "@/lib/db/schema";
import { recordOrderStatusEvent } from "@/lib/orders";
import type { CustomerRow } from "@/lib/auth/customer";
import type { CartLine } from "@/lib/cart-types";

export class CheckoutError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
    this.name = "CheckoutError";
  }
}

type SnapshotLine = { productId: string; quantity: number; unitPriceMwk: number };

function explodeAndMerge(lines: CartLine[]): SnapshotLine[] {
  const buckets = new Map<string, { quantity: number; unitPriceMwk: number }>();

  const add = (productId: string, quantity: number, unitPriceMwk: number) => {
    const existing = buckets.get(productId);
    if (!existing) {
      buckets.set(productId, { quantity, unitPriceMwk });
      return;
    }
    if (existing.unitPriceMwk !== unitPriceMwk) {
      throw new CheckoutError(
        "The same product appears in your cart at two different prices (bundle and standalone). Remove one line and try again.",
        409
      );
    }
    existing.quantity += quantity;
  };

  for (const line of lines) {
    if (line.kind === "product") {
      if (line.product.stockStatus === "Out of Stock") {
        throw new CheckoutError(`${line.product.name} is out of stock`, 409);
      }
      add(line.product.id, line.qty, line.unitPriceMwk);
      continue;
    }

    const oos = line.products.find((p) => p.stockStatus === "Out of Stock");
    if (oos) {
      throw new CheckoutError(`Cannot checkout: ${oos.name} is out of stock`, 409);
    }

    const allocated = allocateBundleUnitPrices(
      line.products.map((p) => ({ productId: p.id, listPriceMwk: p.price })),
      line.unitPriceMwk
    );
    for (const product of line.products) {
      const unit = allocated.get(product.id);
      if (unit == null) {
        throw new CheckoutError("Could not allocate bundle prices", 500);
      }
      add(product.id, line.qty, unit);
    }
  }

  return [...buckets.entries()].map(([productId, row]) => ({
    productId,
    quantity: row.quantity,
    unitPriceMwk: row.unitPriceMwk,
  }));
}

export async function checkoutFromCart(
  user: CustomerRow,
  deliveryStationId: string | undefined
): Promise<{
  orderId: string;
  orderNumber: string;
  depositMwk: number;
  balanceMwk: number;
}> {
  const stationId = deliveryStationId?.trim();
  if (!stationId) {
    throw new CheckoutError("Choose a delivery station before checkout.", 400);
  }

  const stations = await listDeliveryStations();
  const station = stations.find((row) => row.id === stationId);
  if (!station?.id) {
    throw new CheckoutError("Choose a delivery station before checkout.", 400);
  }

  const cart = await getCart(user.id, station.district);
  if (cart.lines.length === 0) {
    throw new CheckoutError("Your cart is empty", 400);
  }

  const snapshots = explodeAndMerge(cart.lines);
  const totalMwk = snapshots.reduce((sum, row) => sum + row.unitPriceMwk * row.quantity, 0);
  if (totalMwk <= 0) {
    throw new CheckoutError("Order total must be greater than zero", 400);
  }
  const { depositMwk, balanceMwk } = splitDeposit(totalMwk);
  if (depositMwk <= 0) {
    throw new CheckoutError("Deposit must be greater than zero", 400);
  }

  const db = createDb();
  const [order] = await db
    .insert(orders)
    .values({
      userId: user.id,
      status: "order_pending",
      totalMwk,
      depositMwk,
      balanceMwk,
      district: station.district,
      deliveryStationId: station.id,
    })
    .returning();

  try {
    await db.insert(orderItems).values(
      snapshots.map((row) => ({
        orderId: order.id,
        productId: row.productId,
        quantity: row.quantity,
        unitPriceMwk: row.unitPriceMwk,
      }))
    );
    await recordOrderStatusEvent(order.id, "order_pending", "system");
    await clearCartForUser(user.id);
    return { orderId: order.id, orderNumber: order.orderNumber, depositMwk, balanceMwk };
  } catch (err) {
    await db.delete(orderItems).where(eq(orderItems.orderId, order.id));
    await db.delete(orders).where(eq(orders.id, order.id));
    if (err instanceof CheckoutError || err instanceof CartError) throw err;
    const message = err instanceof Error ? err.message : "Checkout failed";
    throw new CheckoutError(message, 500);
  }
}
