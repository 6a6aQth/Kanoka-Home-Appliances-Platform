"use client";

import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { formatK } from "@/lib/format";
import {
  CANONICAL_STAGES,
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
  const [stageTarget, setStageTarget] = useState<OrderSummary | null>(null);
  const [needsPhoto, setNeedsPhoto] = useState(false);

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
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update order");
      return false;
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
      const saved = await save(id, { status: "ready_for_collection", collectionImageUrl: payload.url });
      if (saved) {
        setStageTarget(null);
        setNeedsPhoto(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not upload the pickup photo");
      setUpdatingId(null);
    }
  };

  const openStage = (order: OrderSummary) => {
    setError(null);
    setNeedsPhoto(false);
    setStageTarget(order);
  };

  const closeStage = () => {
    if (updatingId) return;
    setStageTarget(null);
    setNeedsPhoto(false);
  };

  const pickStage = async (stage: CanonicalStage) => {
    if (!stageTarget || updatingId) return;
    if (stage === stageTarget.status) {
      closeStage();
      return;
    }
    if (stage === "ready_for_collection" && !stageTarget.collectionImageUrl) {
      setNeedsPhoto(true);
      return;
    }
    const saved = await save(stageTarget.id, { status: stage });
    if (saved) {
      setStageTarget(null);
      setNeedsPhoto(false);
    }
  };

  return (
    <div className="px-4 py-8 sm:px-8 sm:py-10">
      <p className="eyebrow text-gold-600">Fulfilment</p>
      <h1 className="mt-3 font-display text-3xl text-indigo-950">Orders</h1>
      <p className="mt-1 max-w-2xl text-sm text-indigo-950/50">
        {loading ? "Loading…" : `${orders.length} orders across all districts.`} Stock moves only when a verified
        deposit charge succeeds. Setting a stage here does not change stock.
      </p>
      {error && !stageTarget && <p className="mt-4 text-sm text-rust">{error}</p>}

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
                <div>
                  <p className="font-mono text-[0.65rem] tracking-[0.18em] text-gold-600">{o.id.slice(0, 8)}</p>
                  <p className="mt-1 text-xs text-indigo-950/45">{o.district}</p>
                </div>
                <StatusButton order={o} onOpen={openStage} />
              </div>
              <h2 className="mt-3 font-display text-xl tracking-tight text-indigo-950">{o.customer?.name ?? "—"}</h2>
              <p className="mt-1 text-xs text-indigo-950/40">{o.customer?.email}</p>
              <div className="mt-4 flex gap-6 text-sm text-indigo-950">
                <p>
                  <span className="block text-[0.65rem] uppercase tracking-[0.14em] text-indigo-950/40">Deposit</span>
                  {formatK(o.depositMwk)}
                </p>
                <p>
                  <span className="block text-[0.65rem] uppercase tracking-[0.14em] text-indigo-950/40">Balance</span>
                  {formatK(o.balanceMwk)}
                </p>
              </div>
              {showsArrivalEstimate(o.status) && o.estimatedReadyAt && (
                <p className="mt-3 text-xs text-indigo-950/50">
                  Ready {new Date(o.estimatedReadyAt).toLocaleDateString("en-GB")}
                </p>
              )}
            </div>
          </article>
        ))}
      </div>

      <div className="mt-8 hidden overflow-x-auto rounded-2xl border border-indigo-950/10 bg-white lg:block">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-indigo-950/10 text-left text-xs text-indigo-950/40">
              <th className="px-6 py-4 font-medium">Order</th>
              <th className="px-6 py-4 font-medium">Customer</th>
              <th className="px-6 py-4 font-medium">Deposit</th>
              <th className="px-6 py-4 font-medium">Balance</th>
              <th className="px-6 py-4 font-medium">Status</th>
            </tr>
          </thead>
          <tbody>
            {!loading && orders.length === 0 && (
              <tr>
                <td colSpan={5} className="px-6 py-12 text-center text-indigo-950/50">
                  No orders yet. They appear here after checkout.
                </td>
              </tr>
            )}
            {orders.map((o) => (
              <tr key={o.id} className="border-b border-indigo-950/5 align-top last:border-0">
                <td className="px-6 py-4">
                  <p className="font-mono text-xs text-indigo-950">{o.id.slice(0, 8)}…</p>
                  <p className="mt-1 text-xs text-indigo-950/40">{o.district}</p>
                </td>
                <td className="px-6 py-4 text-indigo-950">
                  <p>{o.customer?.name ?? "—"}</p>
                  <p className="text-xs text-indigo-950/40">{o.customer?.email}</p>
                </td>
                <td className="px-6 py-4 text-sm text-indigo-950">{formatK(o.depositMwk)}</td>
                <td className="px-6 py-4 text-sm text-indigo-950">{formatK(o.balanceMwk)}</td>
                <td className="px-6 py-4">
                  <StatusButton order={o} onOpen={openStage} />
                  {showsArrivalEstimate(o.status) && o.estimatedReadyAt && (
                    <p className="mt-2 text-xs text-indigo-950/50">
                      Ready {new Date(o.estimatedReadyAt).toLocaleDateString("en-GB")}
                    </p>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {stageTarget && (
        <StageDialog
          order={stageTarget}
          saving={updatingId === stageTarget.id}
          needsPhoto={needsPhoto}
          error={error}
          onClose={closeStage}
          onPick={(stage) => void pickStage(stage)}
          onPhoto={(file) => void uploadPhoto(stageTarget.id, file)}
        />
      )}
    </div>
  );
}

function StatusButton({ order, onOpen }: { order: OrderSummary; onOpen: (order: OrderSummary) => void }) {
  return (
    <button
      type="button"
      onClick={() => onOpen(order)}
      aria-haspopup="dialog"
      className="rounded-full text-left transition hover:opacity-80"
    >
      <OrderStatusBadge status={order.status} />
    </button>
  );
}

function StageDialog({
  order,
  saving,
  needsPhoto,
  error,
  onClose,
  onPick,
  onPhoto,
}: {
  order: OrderSummary;
  saving: boolean;
  needsPhoto: boolean;
  error: string | null;
  onClose: () => void;
  onPick: (stage: CanonicalStage) => void;
  onPhoto: (file: File) => void;
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [onClose]);

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center">
      <button type="button" aria-label="Close dialog" className="absolute inset-0 bg-indigo-950/40" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Change status"
        className="relative max-h-[85vh] w-full max-w-md overflow-y-auto rounded-3xl border border-indigo-950/10 bg-white p-6 shadow-xl"
      >
        <p className="font-mono text-[0.65rem] tracking-[0.18em] text-gold-600">{order.id.slice(0, 8)}</p>
        <h3 className="mt-2 font-display text-2xl text-indigo-950">Change status</h3>
        <p className="mt-1 text-sm text-indigo-950/45">{order.customer?.name ?? "Order"}</p>
        {error && <p className="mt-4 text-sm text-rust">{error}</p>}
        <ul className="mt-5 space-y-2">
          {CANONICAL_STAGES.map((stage) => {
            const current = stage === order.status;
            return (
              <li key={stage}>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => onPick(stage)}
                  className={`w-full rounded-2xl px-4 py-3 text-left text-sm transition disabled:opacity-50 ${
                    current ? "bg-indigo-950 text-ivory" : "border border-indigo-950/10 text-indigo-950 hover:border-gold-500"
                  }`}
                >
                  {ORDER_STATUS_LABEL[stage]}
                </button>
              </li>
            );
          })}
        </ul>
        {needsPhoto && (
          <label className="mt-5 block text-sm text-indigo-950/60">
            Ready for collection needs a pickup photo.
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              disabled={saving}
              className="mt-2 block w-full text-xs text-indigo-950"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) onPhoto(file);
              }}
            />
          </label>
        )}
      </div>
    </div>,
    document.body
  );
}
