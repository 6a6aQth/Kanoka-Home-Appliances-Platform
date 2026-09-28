import { ORDER_STATUS_LABEL, type OrderStatus } from "@/lib/order-types";

const statusStyles: Record<OrderStatus, string> = {
  submitted: "bg-stone-200 text-indigo-950/70",
  deposit_paid: "bg-gold-50 text-gold-700",
  awaiting_preparation: "bg-gold-50 text-gold-700",
  warehouse_awaiting_shipping: "bg-indigo-700/10 text-indigo-700",
  estimated_arrival: "bg-indigo-700/10 text-indigo-700",
  customs_clearance: "bg-indigo-700/10 text-indigo-700",
  awaiting_balance: "bg-rust/10 text-rust",
  ready_for_collection: "bg-moss/10 text-moss",
  payment_failed: "bg-rust/15 text-rust",
};

export default function OrderStatusBadge({ status }: { status: OrderStatus }) {
  return (
    <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${statusStyles[status]}`}>
      {ORDER_STATUS_LABEL[status]}
    </span>
  );
}
