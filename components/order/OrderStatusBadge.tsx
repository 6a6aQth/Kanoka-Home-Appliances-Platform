import { customerStatusLabel, type BalanceProofStatus, type OrderStatus } from "@/lib/order-types";

const statusStyles: Record<OrderStatus, string> = {
  order_pending: "bg-stone-200 text-indigo-950/75",
  submitted: "bg-stone-200 text-indigo-950/70",
  deposit_paid: "bg-gold-50 text-gold-700",
  awaiting_preparation: "bg-gold-50 text-gold-700",
  warehouse_awaiting_shipping: "bg-indigo-700/10 text-indigo-700",
  estimated_arrival: "bg-indigo-700/10 text-indigo-700",
  customs_clearance: "bg-indigo-700/10 text-indigo-700",
  awaiting_balance: "bg-rust/10 text-rust",
  review_pop: "bg-gold-50 text-gold-700",
  awaiting_collection: "bg-indigo-700/10 text-indigo-700",
  ready_for_collection: "bg-moss/10 text-moss",
  collected: "bg-indigo-950/10 text-indigo-950",
  payment_failed: "bg-rust/15 text-rust",
  review: "bg-gold-50 text-gold-700",
};

export default function OrderStatusBadge({
  status,
  proofStatus,
}: {
  status: OrderStatus;
  proofStatus?: BalanceProofStatus | null;
}) {
  const awaitingReview = status === "review_pop" || (status === "awaiting_balance" && proofStatus === "pending");
  return (
    <span
      className={`rounded-full px-2.5 py-1 text-xs font-medium ${
        awaitingReview ? "bg-gold-50 text-gold-700" : statusStyles[status]
      }`}
    >
      {customerStatusLabel(status, proofStatus)}
    </span>
  );
}
