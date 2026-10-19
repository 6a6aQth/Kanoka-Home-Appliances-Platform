import {
  ORDER_STATUS_LABEL,
  stageIndex,
  type BalanceProof,
  type OrderStatus,
  type OrderStatusEvent,
} from "@/lib/order-types";

export function proofTimelineNote(proof: BalanceProof | null, status: OrderStatus): string | null {
  if (proof?.status === "approved") {
    return proof.note ? `Proof of payment approved. ${proof.note}` : "Proof of payment approved.";
  }
  if (proof?.status === "declined") {
    return proof.note ? `Proof of payment was declined. ${proof.note}` : "Proof of payment was declined.";
  }
  if (proof?.status === "pending") {
    return "Proof of payment is awaiting review.";
  }
  if (status === "ready_for_collection" || status === "collected") {
    return "Proof of payment was not submitted.";
  }
  return null;
}

export default function OrderTimeline({
  events,
  proof = null,
  orderStatus,
}: {
  events: OrderStatusEvent[];
  proof?: BalanceProof | null;
  orderStatus?: OrderStatus;
}) {
  const proofNote = orderStatus ? proofTimelineNote(proof ?? null, orderStatus) : null;
  const ordered = [...events].sort((a, b) => {
    const time = new Date(a.occurredAt).getTime() - new Date(b.occurredAt).getTime();
    if (time !== 0) return time;
    return stageIndex(a.status) - stageIndex(b.status);
  });

  if (events.length === 0 && !proofNote) {
    return <p className="text-sm text-indigo-950/50">No stage timestamps yet.</p>;
  }

  return (
    <div className="space-y-4">
      {proofNote && <p className="text-sm text-indigo-950/70">{proofNote}</p>}
      {events.length === 0 ? (
        <p className="text-sm text-indigo-950/50">No stage timestamps yet.</p>
      ) : (
        <ol className="space-y-4">
          {ordered.map((event, index) => (
            <li key={`${event.status}-${event.occurredAt}-${index}`} className="flex gap-3">
              <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-gold-600" />
              <div>
                <p className="text-sm text-indigo-950">{ORDER_STATUS_LABEL[event.status]}</p>
                {event.message && <p className="mt-0.5 text-sm text-indigo-950/70">{event.message}</p>}
                <p className="mt-0.5 text-xs text-indigo-950/50">
                  {new Date(event.occurredAt).toLocaleString("en-GB")}
                  <span className="text-indigo-950/35"> · {event.source}</span>
                </p>
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
