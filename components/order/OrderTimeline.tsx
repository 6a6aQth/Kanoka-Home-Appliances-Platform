import { ORDER_STATUS_LABEL, type OrderStatusEvent } from "@/lib/order-types";

export default function OrderTimeline({ events }: { events: OrderStatusEvent[] }) {
  if (events.length === 0) {
    return <p className="text-sm text-indigo-950/50">No stage timestamps yet.</p>;
  }

  return (
    <ol className="space-y-4">
      {events.map((event, index) => (
        <li key={`${event.status}-${event.occurredAt}-${index}`} className="flex gap-3">
          <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-gold-600" />
          <div>
            <p className="text-sm text-indigo-950">{ORDER_STATUS_LABEL[event.status]}</p>
            <p className="mt-0.5 text-xs text-indigo-950/50">
              {new Date(event.occurredAt).toLocaleString("en-GB")}
              <span className="text-indigo-950/35"> · {event.source}</span>
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}
