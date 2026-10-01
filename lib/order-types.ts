export const CANONICAL_STAGES = [
  "submitted",
  "deposit_paid",
  "awaiting_preparation",
  "warehouse_awaiting_shipping",
  "estimated_arrival",
  "customs_clearance",
  "awaiting_balance",
  "ready_for_collection",
] as const;

export type CanonicalStage = (typeof CANONICAL_STAGES)[number];

export type OrderStatus = CanonicalStage | "payment_failed";

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  submitted: "Order submitted",
  deposit_paid: "Deposit paid successfully",
  awaiting_preparation: "Order awaiting preparation",
  warehouse_awaiting_shipping: "International warehouse awaiting shipping",
  estimated_arrival: "Estimated arrival",
  customs_clearance: "Customs clearance processing",
  awaiting_balance: "Awaiting payment, ready for collection",
  ready_for_collection: "Ready for collection",
  payment_failed: "Payment failed",
};

export const ORDER_STATUSES: OrderStatus[] = [...CANONICAL_STAGES, "payment_failed"];

/** Deposit paid and every later canonical stage. Excludes submitted and payment_failed. */
export const POST_DEPOSIT_STAGES: CanonicalStage[] = CANONICAL_STAGES.filter((stage) => stage !== "submitted");

export function isOrderStatus(value: string): value is OrderStatus {
  return (ORDER_STATUSES as string[]).includes(value);
}

export function isCanonicalStage(value: string): value is CanonicalStage {
  return (CANONICAL_STAGES as readonly string[]).includes(value);
}

export function stageIndex(status: OrderStatus): number {
  if (status === "payment_failed") return -1;
  return CANONICAL_STAGES.indexOf(status);
}

/** Normal admin control starts at deposit_paid. Submitted and payment_failed have no single next step. */
export function nextFulfilmentStatus(status: OrderStatus): CanonicalStage | null {
  const index = stageIndex(status);
  if (index < 1 || index >= CANONICAL_STAGES.length - 1) return null;
  return CANONICAL_STAGES[index + 1] ?? null;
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

export type OrderStatusEventSource = "system" | "admin" | "payment";

export type OrderStatusEvent = {
  status: OrderStatus;
  occurredAt: string;
  source: OrderStatusEventSource;
};

export type OrderPayment = {
  kind: "deposit" | "balance";
  status: string;
  paychanguRef: string;
  createdAt: string;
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
  imageUrl: string | null;
};

export type OrderSummary = {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  totalMwk: number;
  depositMwk: number;
  balanceMwk: number;
  district: string;
  itemCount: number;
  createdAt: string;
  estimatedReadyAt: string | null;
  collectionImageUrl: string | null;
  previews: OrderLinePreview[];
  customer?: OrderCustomer;
};

export type OrderDetail = OrderSummary & {
  lines: OrderLine[];
  deliveryStation: OrderDeliveryStation;
  shippedAt: string | null;
  balancePaid: boolean;
  pendingChargeId: string | null;
  payments: OrderPayment[];
  events: OrderStatusEvent[];
};
