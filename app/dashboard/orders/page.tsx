"use client";

import { useCallback, useEffect, useState } from "react";
import { formatMWK } from "@/lib/format";
import {
  nextFulfilmentStatus,
  ORDER_STATUS_LABEL,
  type OrderStatus,
  type OrderSummary,
} from "@/lib/order-types";
import OrderStatusBadge from "@/components/order/OrderStatusBadge";

export default function DashboardOrdersPage() {
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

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

  const advance = async (id: string, next: OrderStatus) => {
    setUpdatingId(id);
    setError(null);
    try {
      const res = await fetch(`/api/orders/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: next }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error ?? "Could not update order");
      }
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update order");
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="px-8 py-10">
      <p className="eyebrow text-gold-600">Fulfilment</p>
      <h1 className="mt-3 font-display text-3xl text-indigo-950">Orders</h1>
      <p className="mt-1 text-sm text-indigo-950/50">
        {loading ? "Loading…" : `${orders.length} orders across all districts`}
      </p>
      {error && <p className="mt-4 text-sm text-rust">{error}</p>}

      <div className="mt-8 overflow-x-auto rounded-2xl border border-indigo-950/10 bg-white">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-indigo-950/10 text-left text-xs text-indigo-950/40">
              <th className="px-6 py-4 font-medium">Order</th>
              <th className="px-6 py-4 font-medium">Customer</th>
              <th className="px-6 py-4 font-medium">District</th>
              <th className="px-6 py-4 font-medium">Items</th>
              <th className="px-6 py-4 font-medium">Total</th>
              <th className="px-6 py-4 font-medium">Date</th>
              <th className="px-6 py-4 font-medium">Status</th>
              <th className="px-6 py-4 font-medium">Fulfilment</th>
            </tr>
          </thead>
          <tbody>
            {!loading && orders.length === 0 && (
              <tr>
                <td colSpan={8} className="px-6 py-12 text-center text-indigo-950/50">
                  No orders yet. They appear here after checkout.
                </td>
              </tr>
            )}
            {orders.map((o) => {
              const next = nextFulfilmentStatus(o.status);
              return (
                <tr key={o.id} className="border-b border-indigo-950/5 last:border-0">
                  <td className="px-6 py-4 font-mono text-xs text-indigo-950">{o.id.slice(0, 8)}…</td>
                  <td className="px-6 py-4 text-indigo-950">
                    <p>{o.customer?.name ?? "—"}</p>
                    <p className="text-xs text-indigo-950/40">{o.customer?.email}</p>
                  </td>
                  <td className="px-6 py-4 text-indigo-950/60">{o.district}</td>
                  <td className="px-6 py-4 text-indigo-950/60">{o.itemCount}</td>
                  <td className="px-6 py-4 font-mono text-indigo-950">{formatMWK(o.totalMwk)}</td>
                  <td className="px-6 py-4 text-indigo-950/50">{new Date(o.createdAt).toLocaleDateString("en-GB")}</td>
                  <td className="px-6 py-4">
                    <OrderStatusBadge status={o.status} />
                  </td>
                  <td className="px-6 py-4">
                    {next ? (
                      <button
                        type="button"
                        disabled={updatingId === o.id}
                        onClick={() => void advance(o.id, next)}
                        className="rounded-full bg-indigo-950 px-3 py-1.5 text-xs font-medium text-ivory disabled:opacity-60"
                      >
                        {updatingId === o.id ? "Updating…" : `Mark ${ORDER_STATUS_LABEL[next]}`}
                      </button>
                    ) : (
                      <span className="text-xs text-indigo-950/40">No action</span>
                    )}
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
