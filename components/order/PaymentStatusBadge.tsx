import { PAYMENT_STATUS_LABEL, type PaymentStatus } from "@/lib/order-types";

const paymentStyles: Record<PaymentStatus | "unpaid", string> = {
  unpaid: "bg-stone-150 text-indigo-950/60",
  pending: "bg-gold-400/20 text-gold-700",
  success: "bg-moss/10 text-moss",
  settled: "bg-indigo-700/10 text-indigo-700",
  failed: "bg-rust/10 text-rust",
  expired: "bg-rust/10 text-rust",
  review: "bg-gold-400/25 text-indigo-950",
};

export default function PaymentStatusBadge({
  status,
  prefix = "Payment",
}: {
  status: PaymentStatus | null | undefined;
  prefix?: string;
}) {
  const key = status ?? "unpaid";
  const label = status ? PAYMENT_STATUS_LABEL[status] : "Unpaid";
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[0.7rem] font-medium ${paymentStyles[key]}`}>
      {prefix ? `${prefix}: ${label}` : label}
    </span>
  );
}
