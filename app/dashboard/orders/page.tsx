"use client";

import { useCallback, useEffect, useState } from "react";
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

  return (
    <div className="px-8 py-10">
      <p className="eyebrow text-gold-600">Fulfilment</p>
      <h1 className="mt-3 font-display text-3xl text-indigo-950">Orders</h1>
      <p className="mt-1 max-w-2xl text-sm text-indigo-950/50">
        {loading ? "Loading…" : `${orders.length} orders across all districts.`} Stock moves only when a verified
        deposit charge succeeds. Setting a stage here does not change stock.
      </p>
      {error && <p className="mt-4 text-sm text-rust">{error}</p>}

      <div className="mt-8 overflow-x-auto rounded-2xl border border-indigo-950/10 bg-white">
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
            {orders.map((o) => {
              const next = nextFulfilmentStatus(o.status);
              const selected = draftStage[o.id] ?? (o.status === "payment_failed" ? "deposit_paid" : o.status);
              const dateValue =
                draftDate[o.id] ??
                (o.estimatedReadyAt ? o.estimatedReadyAt.slice(0, 10) : "");
              return (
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
                  <td className="px-6 py-4">
                    <div className="flex min-w-56 flex-col gap-2">
                      {next && next !== "ready_for_collection" && (
                        <button
                          type="button"
                          disabled={updatingId === o.id}
                          onClick={() => void save(o.id, { status: next })}
                          className="rounded-full bg-indigo-950 px-3 py-1.5 text-xs font-medium text-ivory disabled:opacity-60"
                        >
                          {updatingId === o.id ? "Updating…" : `Next: ${ORDER_STATUS_LABEL[next]}`}
                        </button>
                      )}
                      <label className="text-xs text-indigo-950/50">
                        Set stage
                        <select
                          className="mt-1 w-full rounded-lg border border-indigo-950/15 bg-ivory px-2 py-1.5 text-xs text-indigo-950"
                          value={selected}
                          onChange={(e) =>
                            setDraftStage((prev) => ({ ...prev, [o.id]: e.target.value as CanonicalStage }))
                          }
                        >
                          {CANONICAL_STAGES.map((stage) => (
                            <option key={stage} value={stage}>
                              {ORDER_STATUS_LABEL[stage]}
                            </option>
                          ))}
                        </select>
                      </label>
                      {(selected === "estimated_arrival" || showsArrivalEstimate(o.status)) && (
                        <label className="text-xs text-indigo-950/50">
                          Estimated ready
                          <input
                            type="date"
                            className="mt-1 w-full rounded-lg border border-indigo-950/15 bg-ivory px-2 py-1.5 text-xs text-indigo-950"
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
                        disabled={
                          updatingId === o.id ||
                          (selected === "ready_for_collection" && o.status !== "ready_for_collection")
                        }
                        onClick={() =>
                          void save(o.id, {
                            status: selected,
                            estimatedReadyAt: dateValue ? new Date(`${dateValue}T12:00:00`).toISOString() : undefined,
                          })
                        }
                        className="rounded-full border border-indigo-950/20 px-3 py-1.5 text-xs font-medium text-indigo-950 disabled:opacity-40"
                      >
                        {selected === "ready_for_collection" ? "Use the photo to set this stage" : "Apply stage"}
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
