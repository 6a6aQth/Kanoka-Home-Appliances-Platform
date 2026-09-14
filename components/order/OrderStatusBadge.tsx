import { ORDER_STATUS_LABEL, type OrderStatus } from "@/lib/order-types";

const statusStyles: Record<OrderStatus, string> = {
  awaiting_payment: "bg-rust/10 text-rust",
  processing: "bg-gold-50 text-gold-700",
  dispatched: "bg-indigo-700/10 text-indigo-700",
  delivered: "bg-moss/10 text-moss",
  payment_failed: "bg-rust/15 text-rust",
};

export default function OrderStatusBadge({ status }: { status: OrderStatus }) {
  return (
    <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${statusStyles[status]}`}>
      {ORDER_STATUS_LABEL[status]}
    </span>
  );
}
