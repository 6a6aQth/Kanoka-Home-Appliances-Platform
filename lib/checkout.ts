import { and, eq } from "drizzle-orm";
import { allocateBundleUnitPrices } from "@/lib/bundle-price";
import { CartError, clearCartForUser, getCart } from "@/lib/cart";
import { splitDeposit } from "@/lib/deposit";
import { createDb } from "@/lib/db";
import { orders, orderItems, payments, users } from "@/lib/db/schema";
import { getOrderRowByKey, recordOrderStatusEvent } from "@/lib/orders";
import { operatorRefForNetwork, parseMalawiMobileMoney } from "@/lib/mobile-money-number";
import { fulfillVerifiedCharge } from "@/lib/payment-fulfill";
import { chargeMobileMoney, getMobileMoneyOperators } from "@/lib/paychangu-direct";
import { splitPersonName } from "@/lib/person-name";
import { PaychanguHttpError } from "@/lib/retry";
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
type ChargeKind = "deposit" | "balance";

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

export async function checkoutFromCart(user: CustomerRow): Promise<{
  orderId: string;
  orderNumber: string;
  depositMwk: number;
  balanceMwk: number;
}> {
  if (!user.district) {
    throw new CheckoutError("Choose a collection district on your account before checkout.", 400);
  }

  const cart = await getCart(user.id, user.district);
  if (cart.lines.length === 0) {
    throw new CheckoutError("Your cart is empty", 400);
  }
  if (!cart.deliveryStation?.id) {
    throw new CheckoutError("No delivery station for your district.", 400);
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
      status: "submitted",
      totalMwk,
      depositMwk,
      balanceMwk,
      district: user.district,
      deliveryStationId: cart.deliveryStation.id,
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
    await recordOrderStatusEvent(order.id, "submitted", "system");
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

export async function startDirectCharge(input: {
  userId: string;
  orderId: string;
  kind: ChargeKind;
  mobile: string;
}): Promise<{ chargeId: string; orderId: string }> {
  const parsed = parseMalawiMobileMoney(input.mobile);
  if (!parsed) {
    throw new CheckoutError("Invalid Mobile Money Number", 400);
  }
  const mobile = parsed.mobile;

  const db = createDb();
  const order = await getOrderRowByKey(input.orderId);
  if (!order || order.userId !== input.userId) {
    throw new CheckoutError("Order not found", 404);
  }

  if (input.kind === "deposit") {
    if (order.status !== "submitted" && order.status !== "payment_failed") {
      throw new CheckoutError("The deposit can only be paid while the order is awaiting it.", 409);
    }
  } else if (order.status !== "awaiting_balance") {
    throw new CheckoutError("The balance can be paid once the order is awaiting collection.", 409);
  }

  const amountMwk = input.kind === "deposit" ? order.depositMwk : order.balanceMwk;
  if (amountMwk <= 0) {
    throw new CheckoutError(input.kind === "deposit" ? "This order has no deposit due." : "This order has no balance due.", 409);
  }

  const [completed] = await db
    .select({ id: payments.id })
    .from(payments)
    .where(and(eq(payments.orderId, order.id), eq(payments.kind, input.kind), eq(payments.status, "completed")))
    .limit(1);
  if (completed) {
    throw new CheckoutError(
      input.kind === "deposit" ? "The deposit is already paid." : "The balance is already paid.",
      409
    );
  }

  const [customer] = await db.select().from(users).where(eq(users.id, input.userId)).limit(1);
  if (!customer) {
    throw new CheckoutError("Account not found", 404);
  }

  const pending = await db
    .select({ paychanguRef: payments.paychanguRef })
    .from(payments)
    .where(and(eq(payments.orderId, order.id), eq(payments.kind, input.kind), eq(payments.status, "pending")));
  for (const row of pending) {
    try {
      const result = await fulfillVerifiedCharge(row.paychanguRef);
      if (result.clientStatus === "success") {
        throw new CheckoutError(
          input.kind === "deposit" ? "The deposit is already paid." : "The balance is already paid.",
          409
        );
      }
    } catch (err) {
      if (err instanceof CheckoutError) throw err;
    }
  }

  let operatorRef: string;
  try {
    operatorRef = operatorRefForNetwork(parsed.network, await getMobileMoneyOperators()) ?? "";
  } catch {
    throw new CheckoutError("Mobile money is unavailable right now.", 503);
  }
  if (!operatorRef) {
    throw new CheckoutError("Invalid Mobile Money Number", 400);
  }

  const chargeId = crypto.randomUUID();
  await db.insert(payments).values({
    orderId: order.id,
    kind: input.kind,
    paychanguRef: chargeId,
    status: "pending",
    confirmedAt: null,
  });

  const { first_name, last_name } = splitPersonName(customer.name, customer.email);

  try {
    const started = await chargeMobileMoney({
      mobile,
      mobileMoneyOperatorRefId: operatorRef,
      amount: amountMwk,
      chargeId,
      email: customer.email,
      firstName: first_name,
      lastName: last_name,
    });
    if (started.chargeId !== chargeId) {
      await db
        .update(payments)
        .set({ paychanguRef: started.chargeId })
        .where(eq(payments.paychanguRef, chargeId));
    }
    return { chargeId: started.chargeId, orderId: order.id };
  } catch (err) {
    if (err instanceof PaychanguHttpError && err.status >= 400 && err.status < 500) {
      await db
        .update(payments)
        .set({ status: "failed", confirmedAt: new Date() })
        .where(and(eq(payments.paychanguRef, chargeId), eq(payments.status, "pending")));
      throw err;
    }
    // The prompt may already have been sent. Keep the pending row and let the client poll it.
    console.error("Paychangu initialize did not confirm", chargeId);
    return { chargeId, orderId: order.id };
  }
}
