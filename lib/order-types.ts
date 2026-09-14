export type OrderStatus =
  | "awaiting_payment"
  | "processing"
  | "dispatched"
  | "delivered"
  | "payment_failed";

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  awaiting_payment: "Awaiting Payment",
  processing: "Processing",
  dispatched: "Dispatched",
  delivered: "Delivered",
  payment_failed: "Payment Failed",
};

export const ORDER_STATUSES: OrderStatus[] = [
  "awaiting_payment",
  "processing",
  "dispatched",
  "delivered",
  "payment_failed",
];

export function isOrderStatus(value: string): value is OrderStatus {
  return (ORDER_STATUSES as string[]).includes(value);
}

/**
 * Admin fulfilment only. Payment states are owned by the Paychangu webhook (5.4).
 * processing → dispatched → delivered. No skips, no reverse.
 */
export const FULFILMENT_NEXT: Partial<Record<OrderStatus, OrderStatus>> = {
  processing: "dispatched",
  dispatched: "delivered",
};

export function nextFulfilmentStatus(status: OrderStatus): OrderStatus | null {
  return FULFILMENT_NEXT[status] ?? null;
}

export type OrderLine = {
  productId: string;
  name: string;
  slug: string;
  quantity: number;
  unitPriceMwk: number;
};

export type OrderDeliveryStation = {
  id: string;
  district: string;
  address: string;
  leadTime: string;
  phone: string;
};

export type OrderCustomer = {
  name: string;
  email: string;
};

export type OrderSummary = {
  id: string;
  status: OrderStatus;
  totalMwk: number;
  district: string;
  itemCount: number;
  createdAt: string;
  customer?: OrderCustomer;
};

export type OrderDetail = OrderSummary & {
  lines: OrderLine[];
  deliveryStation: OrderDeliveryStation;
};
