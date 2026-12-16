export const CANONICAL_STAGES = [
  "submitted",
  "deposit_paid",
  "awaiting_preparation",
  "warehouse_awaiting_shipping",
  "estimated_arrival",
  "customs_clearance",
  "awaiting_balance",
  "review_pop",
  "awaiting_collection",
  "ready_for_collection",
  "collected",
] as const;

export type CanonicalStage = (typeof CANONICAL_STAGES)[number];

export type OrderStatus = CanonicalStage | "order_pending" | "payment_failed" | "review";

export type PaymentStatus = "pending" | "success" | "settled" | "failed" | "expired" | "review";

export const PAYMENT_STATUSES: PaymentStatus[] = ["pending", "success", "settled", "failed", "expired", "review"];

/** Statuses an admin can set directly from Deposit Payment Details. `settled` is only set via Edit Order unlock toggle. */
export const ADMIN_SELECTABLE_PAYMENT_STATUSES: PaymentStatus[] = ["pending", "success", "failed", "expired", "review"];

export const PAYMENT_STATUS_LABEL: Record<PaymentStatus, string> = {
  pending: "Pending",
  success: "Success",
  settled: "Settled",
  failed: "Failed",
  expired: "Expired",
  review: "Review",
};

export function isPaymentClearedForStages(status: PaymentStatus | null | undefined): boolean {
  return status === "success" || status === "settled";
}

export function isPaymentStatus(value: string): value is PaymentStatus {
  return (PAYMENT_STATUSES as string[]).includes(value);
}

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  order_pending: "Order Pending",
  submitted: "Order submitted",
  deposit_paid: "Deposit paid successfully",
  awaiting_preparation: "Order awaiting preparation",
  warehouse_awaiting_shipping: "International warehouse awaiting shipping",
  estimated_arrival: "Estimated arrival",
  customs_clearance: "Customs clearance processing",
  awaiting_balance: "Awaiting Payment, Upload POP",
  review_pop: "Review POP",
  awaiting_collection: "Awaiting Collection",
  ready_for_collection: "Ready for collection",
  collected: "Collected",
  payment_failed: "Payment failed",
  review: "Under staff review",
};

export const ORDER_STATUSES: OrderStatus[] = ["order_pending", ...CANONICAL_STAGES, "payment_failed", "review"];

/** Deposit paid and every later canonical stage. Excludes order_pending, submitted, payment_failed, and review. */
export const POST_DEPOSIT_STAGES: CanonicalStage[] = CANONICAL_STAGES.filter((stage) => stage !== "submitted");

export function isOrderStatus(value: string): value is OrderStatus {
  return (ORDER_STATUSES as string[]).includes(value);
}

export function isCanonicalStage(value: string): value is CanonicalStage {
  return (CANONICAL_STAGES as readonly string[]).includes(value);
}

export function stageIndex(status: OrderStatus): number {
  if (status === "order_pending" || status === "payment_failed" || status === "review") return -1;
  return CANONICAL_STAGES.indexOf(status);
}

/** Normal admin control starts at deposit_paid. Submitted and payment_failed have no single next step. */
export function nextFulfilmentStatus(status: OrderStatus): CanonicalStage | null {
  const index = stageIndex(status);
  if (index < 1 || index >= CANONICAL_STAGES.length - 1) return null;
  return CANONICAL_STAGES[index + 1] ?? null;
}

/** Customer-facing label. A proof still waiting on the old payment stage reads as Review POP. */
export function customerStatusLabel(status: OrderStatus, proofStatus?: BalanceProofStatus | null): string {
  if (status === "awaiting_balance" && proofStatus === "pending") return ORDER_STATUS_LABEL.review_pop;
  return ORDER_STATUS_LABEL[status];
}

export function showsArrivalEstimate(status: OrderStatus): boolean {
  return stageIndex(status) >= stageIndex("estimated_arrival");
}

export type OrderLine = {
  productId: string;
  name: string;
  slug: string;
  quantity: number;
  unitPriceMwk: number;
};

export type OrderStatusEventSource = "system" | "admin" | "payment" | "customer";

export type OrderStatusEvent = {
  status: OrderStatus;
  message: string | null;
  occurredAt: string;
  source: OrderStatusEventSource;
};

export type BalanceProofStatus = "pending" | "approved" | "declined";

export type BalanceProof = {
  id: string;
  imageUrl: string;
  status: BalanceProofStatus;
  note: string | null;
  reviewedAt: string | null;
  createdAt: string;
};

export type OrderPayment = {
  id: string;
  method: string;
  mobile: string | null;
  amount?: number;
  status: string;
  feeMwk: number | null;
  note: string | null;
  ids?: { ref?: string | null; trace?: string | null; receipt?: string | null } | null;
  bankDetails?: {
    ours?: { bank?: string | null; name?: string | null; number?: string | null };
    payer?: { bank?: string | null; name?: string | null; number?: string | null };
    bank?: string;
    name?: string;
    number?: string;
    payer_bank?: string;
    payer_account_name?: string;
    payer_account_number?: string;
  } | null;
  createdAt: string;
};

export type PaymentStatusEvent = {
  id: string;
  paymentId: string;
  previousStatus: string | null;
  newStatus: string;
  source: string;
  changedByName: string | null;
  note: string | null;
  occurredAt: string;
};

export type OrderDeliveryStation = {
  id: string;
  district: string;
  address: string;
  mapsUrl: string;
  phone: string;
};

export type OrderCustomer = {
  name: string;
  email: string;
};

export type OrderLinePreview = {
  name: string;
  quantity: number;
  unitPriceMwk?: number;
  imageUrl: string | null;
};

export type OrderSummary = {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus | null;
  paymentMethod: string | null;
  totalMwk: number;
  depositMwk: number;
  balanceMwk: number;
  district: string;
  itemCount: number;
  createdAt: string;
  estimatedReadyAt: string | null;
  collectionImageUrl: string | null;
  popDeclineNote: string | null;
  latestProofStatus: BalanceProofStatus | null;
  previews: OrderLinePreview[];
  customer?: OrderCustomer;
  deliveryStation: OrderDeliveryStation | null;
};

export type OrderDetail = OrderSummary & {
  lines: OrderLine[];
  deliveryStation: OrderDeliveryStation;
  shippedAt: string | null;
  balancePaid: boolean;
  pendingChargeId: string | null;
  latestProof: BalanceProof | null;
  payments: OrderPayment[];
  paymentEvents: PaymentStatusEvent[];
  events: OrderStatusEvent[];
};
