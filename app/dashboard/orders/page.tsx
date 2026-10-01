"use client";

import { useCallback, useEffect, useState } from "react";
import { ChevronDown } from "lucide-react";
import { formatMWK } from "@/lib/format";
import {
  CANONICAL_STAGES,
  nextFulfilmentStatus,
  ORDER_STATUS_LABEL,
  showsArrivalEstimate,
  type CanonicalStage,
  type OrderSummary,
} from "@/lib/order-types";
import OrderStatusBadge from "@/components/order/OrderStatusBadge";

function StagePicker({ value, onChange }: { value: CanonicalStage; onChange: (stage: CanonicalStage) => void }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="relative mt-2">
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="listbox"
        onClick={() => setOpen((current) => !current)}
        className="flex w-full items-center justify-between gap-3 rounded-full border border-indigo-950/10 bg-white px-4 py-2.5 text-left text-sm text-indigo-950"
      >
        <span className="truncate">{ORDER_STATUS_LABEL[value]}</span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-gold-600 transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open ? (
          <ul
          role="listbox"
          className="mt-2 max-h-56 overflow-auto rounded-2xl border border-indigo-950/10 bg-white py-1"
        >
          {CANONICAL_STAGES.map((stage) => {
            const active = stage === value;
            return (
              <li key={stage}>
                <button
                  type="button"
                  role="option"
                  aria-selected={active}
                  className={`w-full px-4 py-2.5 text-left text-sm ${
                    active ? "bg-indigo-950 text-ivory" : "text-indigo-950 hover:bg-white"
                  }`}
                  onClick={() => {
                    onChange(stage);
                    setOpen(false);
                  }}
                >
                  {ORDER_STATUS_LABEL[stage]}
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}

export default function DashboardOrdersPage() {
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [draftStage, setDraftStage] = useState<Record<string, CanonicalStage>>({});
  const [draftDate, setDraftDate] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setError(null);
    const res = await fetch("/api/orders?admin=1");
    if (!res.ok) {
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      throw new Error(body?.error ?? "Could not load orders");
    }
    const data = (await res.json()) as { orders: OrderSummary[] };
    setOrders(data.orders);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await load();
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load orders");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [load]);

  const save = async (
    id: string,
    body: { status?: CanonicalStage; estimatedReadyAt?: string; collectionImageUrl?: string }
  ) => {
    setUpdatingId(id);
    setError(null);
    try {
      const res = await fetch(`/api/orders/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const payload = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(payload?.error ?? "Could not update order");
      }
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update order");
    } finally {
      setUpdatingId(null);
    }
  };

  const uploadPhoto = async (id: string, file: File) => {
    setUpdatingId(id);
    setError(null);
    try {
      const form = new FormData();
      form.set("file", file);
      const uploaded = await fetch("/api/upload", { method: "POST", body: form });
      const payload = (await uploaded.json().catch(() => null)) as { error?: string; url?: string } | null;
      if (!uploaded.ok || !payload?.url) {
        throw new Error(payload?.error ?? "Could not upload the pickup photo");
      }
      await save(id, { status: "ready_for_collection", collectionImageUrl: payload.url });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not upload the pickup photo");
      setUpdatingId(null);
    }
  };

  const stageControls = (o: OrderSummary) => {
    const next = nextFulfilmentStatus(o.status);
    const selected = draftStage[o.id] ?? (o.status === "payment_failed" ? "deposit_paid" : o.status);
    const dateValue = draftDate[o.id] ?? (o.estimatedReadyAt ? o.estimatedReadyAt.slice(0, 10) : "");
    return (
      <div className="flex min-w-0 flex-col gap-3 lg:min-w-64">
        {next && next !== "ready_for_collection" && (
          <button
            type="button"
            disabled={updatingId === o.id}
            onClick={() => void save(o.id, { status: next })}
            className="rounded-full bg-indigo-950 px-4 py-2.5 text-xs tracking-wide text-ivory transition hover:bg-indigo-900 disabled:opacity-60"
          >
            {updatingId === o.id ? "Updating…" : `Next: ${ORDER_STATUS_LABEL[next]}`}
          </button>
        )}
        <div>
          <p className="eyebrow text-gold-600">Stage</p>
          <StagePicker
            value={selected}
            onChange={(stage) => setDraftStage((prev) => ({ ...prev, [o.id]: stage }))}
          />
        </div>
        {(selected === "estimated_arrival" || showsArrivalEstimate(o.status)) && (
          <label className="text-xs text-indigo-950/50">
            Estimated ready
            <input
              type="date"
              className="mt-1 w-full rounded-full border border-indigo-950/10 bg-white px-4 py-2 text-xs text-indigo-950"
              value={dateValue}
              onChange={(e) => setDraftDate((prev) => ({ ...prev, [o.id]: e.target.value }))}
            />
          </label>
        )}
        {(selected === "ready_for_collection" || next === "ready_for_collection") && (
          <label className="text-xs text-indigo-950/50">
            Pickup photo
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="mt-1 block w-full text-xs"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void uploadPhoto(o.id, file);
              }}
            />
          </label>
        )}
        <button
          type="button"
          disabled={updatingId === o.id || (selected === "ready_for_collection" && o.status !== "ready_for_collection")}
          onClick={() =>
            void save(o.id, {
              status: selected,
              estimatedReadyAt: dateValue ? new Date(`${dateValue}T12:00:00`).toISOString() : undefined,
            })
          }
          className="rounded-full border border-indigo-950/15 px-4 py-2.5 text-xs tracking-wide text-indigo-950 transition hover:border-gold-500 disabled:opacity-40"
        >
          {selected === "ready_for_collection" ? "Use the photo to set this stage" : "Apply stage"}
        </button>
      </div>
    );
  };

  return (
    <div className="px-4 py-8 sm:px-8 sm:py-10">
      <p className="eyebrow text-gold-600">Fulfilment</p>
      <h1 className="mt-3 font-display text-3xl text-indigo-950">Orders</h1>
      <p className="mt-1 max-w-2xl text-sm text-indigo-950/50">
        {loading ? "Loading…" : `${orders.length} orders across all districts.`} Stock moves only when a verified
        deposit charge succeeds. Setting a stage here does not change stock.
      </p>
      {error && <p className="mt-4 text-sm text-rust">{error}</p>}

      <div className="mt-8 space-y-4 lg:hidden">
        {!loading && orders.length === 0 && (
          <p className="rounded-2xl border border-indigo-950/10 bg-white px-4 py-12 text-center text-sm text-indigo-950/50">
            No orders yet. They appear here after checkout.
          </p>
        )}
        {orders.map((o) => (
          <article key={o.id} className="rounded-3xl border border-indigo-950/10 bg-white">
            <div className="px-5 py-5">
              <div className="flex items-start justify-between gap-3">
                <p className="font-mono text-[0.65rem] tracking-[0.18em] text-gold-600">{o.id.slice(0, 8)}</p>
                <OrderStatusBadge status={o.status} />
              </div>
              <h2 className="mt-3 font-display text-xl tracking-tight text-indigo-950">{o.customer?.name ?? "—"}</h2>
              <p className="mt-1 text-xs text-indigo-950/40">{o.customer?.email}</p>
              <p className="mt-4 text-xs uppercase tracking-[0.14em] text-indigo-950/45">{o.district}</p>
              <p className="mt-2 font-mono text-xs text-indigo-950">{formatMWK(o.depositMwk)} deposit</p>
              <p className="font-mono text-xs text-indigo-950/40">{formatMWK(o.balanceMwk)} balance</p>
            </div>
            <div className="border-t border-indigo-950/5 bg-ivory/70 px-5 py-5">{stageControls(o)}</div>
          </article>
        ))}
      </div>

      <div className="mt-8 hidden overflow-x-auto rounded-2xl border border-indigo-950/10 bg-white lg:block">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-indigo-950/10 text-left text-xs text-indigo-950/40">
              <th className="px-6 py-4 font-medium">Order</th>
              <th className="px-6 py-4 font-medium">Customer</th>
              <th className="px-6 py-4 font-medium">District</th>
              <th className="px-6 py-4 font-medium">Deposit / balance</th>
              <th className="px-6 py-4 font-medium">Status</th>
              <th className="px-6 py-4 font-medium">Stage</th>
            </tr>
          </thead>
          <tbody>
            {!loading && orders.length === 0 && (
              <tr>
                <td colSpan={6} className="px-6 py-12 text-center text-indigo-950/50">
                  No orders yet. They appear here after checkout.
                </td>
              </tr>
            )}
            {orders.map((o) => (
                <tr key={o.id} className="border-b border-indigo-950/5 align-top last:border-0">
                  <td className="px-6 py-4 font-mono text-xs text-indigo-950">{o.id.slice(0, 8)}…</td>
                  <td className="px-6 py-4 text-indigo-950">
                    <p>{o.customer?.name ?? "—"}</p>
                    <p className="text-xs text-indigo-950/40">{o.customer?.email}</p>
                  </td>
                  <td className="px-6 py-4 text-indigo-950/60">{o.district}</td>
                  <td className="px-6 py-4 font-mono text-indigo-950">
                    <p>{formatMWK(o.depositMwk)}</p>
                    <p className="text-xs text-indigo-950/40">{formatMWK(o.balanceMwk)} balance</p>
                  </td>
                  <td className="px-6 py-4">
                    <OrderStatusBadge status={o.status} />
                    {showsArrivalEstimate(o.status) && o.estimatedReadyAt && (
                      <p className="mt-2 text-xs text-indigo-950/50">
                        Ready {new Date(o.estimatedReadyAt).toLocaleDateString("en-GB")}
                      </p>
                    )}
                  </td>
                  <td className="px-6 py-4">{stageControls(o)}</td>
                </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
