"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { formatK } from "@/lib/format";
import {
  CANONICAL_STAGES,
  ORDER_STATUS_LABEL,
  showsArrivalEstimate,
  stageIndex,
  type CanonicalStage,
  type OrderDetail,
  type OrderSummary,
} from "@/lib/order-types";
import OrderStatusBadge from "@/components/order/OrderStatusBadge";
import OrderTimeline from "@/components/order/OrderTimeline";
import { ConfirmDialog, RowActions } from "@/components/dashboard/RowActions";
import { GooeyInput } from "@/components/ui/gooey-input";

export default function DashboardOrdersPage() {
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [stageTarget, setStageTarget] = useState<OrderSummary | null>(null);
  const [viewTarget, setViewTarget] = useState<OrderSummary | null>(null);
  const [needsPhoto, setNeedsPhoto] = useState(false);
  const [needsArrivalWindow, setNeedsArrivalWindow] = useState(false);
  const [query, setQuery] = useState("");
  const [pendingDelete, setPendingDelete] = useState<OrderSummary | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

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
    body: { status?: CanonicalStage; arrivalWindowDays?: 3 | 4; collectionImageUrl?: string }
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
        setNeedsArrivalWindow(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not upload the pickup photo");
      setUpdatingId(null);
    }
  };

  const openStage = (order: OrderSummary) => {
    setError(null);
    setNeedsPhoto(false);
    setNeedsArrivalWindow(false);
    setViewTarget(null);
    setStageTarget(order);
  };

  const openTimestamps = (order: OrderSummary) => {
    setStageTarget(null);
    setNeedsPhoto(false);
    setNeedsArrivalWindow(false);
    setViewTarget(order);
  };

  const removeOrder = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      const res = await fetch(`/api/orders/${pendingDelete.id}`, { method: "DELETE" });
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) throw new Error(body?.error ?? "Could not delete order");
      if (stageTarget?.id === pendingDelete.id) setStageTarget(null);
      if (viewTarget?.id === pendingDelete.id) setViewTarget(null);
      await load();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "Could not delete order");
      throw err;
    } finally {
      setDeleting(false);
    }
  };

  const closeStage = () => {
    if (updatingId) return;
    setStageTarget(null);
    setNeedsPhoto(false);
    setNeedsArrivalWindow(false);
  };

  const pickStage = async (stage: CanonicalStage) => {
    if (!stageTarget || updatingId) return;
    if (stage === stageTarget.status) {
      closeStage();
      return;
    }
    if (stage === "estimated_arrival") {
      setNeedsArrivalWindow(true);
      setNeedsPhoto(false);
      return;
    }
    if (stage === "ready_for_collection" && !stageTarget.collectionImageUrl) {
      setNeedsPhoto(true);
      setNeedsArrivalWindow(false);
      return;
    }
    const saved = await save(stageTarget.id, { status: stage });
    if (saved) {
      setStageTarget(null);
      setNeedsPhoto(false);
      setNeedsArrivalWindow(false);
    }
  };

  const pickArrivalWindow = async (days: 3 | 4) => {
    if (!stageTarget || updatingId) return;
    const saved = await save(stageTarget.id, { status: "estimated_arrival", arrivalWindowDays: days });
    if (saved) {
      setStageTarget(null);
      setNeedsPhoto(false);
      setNeedsArrivalWindow(false);
    }
  };

  const visibleOrders = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return orders;
    return orders.filter((order) => {
      const hay = [
        order.orderNumber,
        order.district,
        order.customer?.name,
        order.customer?.email,
        ORDER_STATUS_LABEL[order.status],
        ...(order.previews ?? []).map((line) => line.name),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [orders, query]);

  return (
    <div className="px-4 py-8 sm:px-8 sm:py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow text-gold-600">Fulfilment</p>
          <h1 className="mt-3 font-display text-3xl text-indigo-950">Orders</h1>
        </div>
        <GooeyInput
          placeholder="Search..."
          value={query}
          onValueChange={setQuery}
          expandedWidth={168}
        />
      </div>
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
        {!loading && orders.length > 0 && visibleOrders.length === 0 && (
          <p className="rounded-2xl border border-indigo-950/10 bg-white px-4 py-12 text-center text-sm text-indigo-950/50">
            No orders match that search.
          </p>
        )}
        {visibleOrders.map((o) => (
          <article key={o.id} className="rounded-3xl border border-indigo-950/10 bg-white">
            <div className="px-5 py-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-[0.65rem] tracking-[0.18em] text-gold-600">{o.orderNumber}</p>
                  <p className="mt-1 text-xs text-indigo-950/45">{o.district}</p>
                </div>
                <div className="flex items-center gap-1">
                  <StatusButton order={o} onOpen={openTimestamps} />
                  <RowActions
                    label={o.orderNumber}
                    editLabel="Update"
                    onEdit={() => openStage(o)}
                    onDelete={() => {
                      setDeleteError(null);
                      setPendingDelete(o);
                    }}
                  />
                </div>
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
              <th className="px-6 py-4 font-medium"></th>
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
            {!loading && orders.length > 0 && visibleOrders.length === 0 && (
              <tr>
                <td colSpan={6} className="px-6 py-12 text-center text-indigo-950/50">
                  No orders match that search.
                </td>
              </tr>
            )}
            {visibleOrders.map((o) => (
              <tr key={o.id} className="border-b border-indigo-950/5 align-top last:border-0">
                <td className="px-6 py-4">
                  <p className="font-mono text-xs text-indigo-950">{o.orderNumber}</p>
                  <p className="mt-1 text-xs text-indigo-950/40">{o.district}</p>
                </td>
                <td className="px-6 py-4 text-indigo-950">
                  <p>{o.customer?.name ?? "—"}</p>
                  <p className="text-xs text-indigo-950/40">{o.customer?.email}</p>
                </td>
                <td className="px-6 py-4 text-sm text-indigo-950">{formatK(o.depositMwk)}</td>
                <td className="px-6 py-4 text-sm text-indigo-950">{formatK(o.balanceMwk)}</td>
                <td className="px-6 py-4">
                  <StatusButton order={o} onOpen={openTimestamps} />
                  {showsArrivalEstimate(o.status) && o.estimatedReadyAt && (
                    <p className="mt-2 text-xs text-indigo-950/50">
                      Ready {new Date(o.estimatedReadyAt).toLocaleDateString("en-GB")}
                    </p>
                  )}
                </td>
                <td className="px-6 py-4 text-right">
                  <RowActions
                    label={o.orderNumber}
                    editLabel="Update"
                    onEdit={() => openStage(o)}
                    onDelete={() => {
                      setDeleteError(null);
                      setPendingDelete(o);
                    }}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {viewTarget && <TimestampsDialog order={viewTarget} onClose={() => setViewTarget(null)} />}

      {pendingDelete && (
        <ConfirmDialog
          title="Delete this order?"
          body={`${pendingDelete.orderNumber} will be removed, including its payments and warranty registrations.`}
          confirmLabel="Delete order"
          pending={deleting}
          error={deleteError}
          onConfirm={() => removeOrder()}
          onClose={() => {
            if (!deleting) setPendingDelete(null);
          }}
        />
      )}

      {stageTarget && (
        <StageDialog
          order={stageTarget}
          saving={updatingId === stageTarget.id}
          needsPhoto={needsPhoto}
          needsArrivalWindow={needsArrivalWindow}
          error={error}
          onClose={closeStage}
          onPick={(stage) => void pickStage(stage)}
          onArrivalWindow={(days) => void pickArrivalWindow(days)}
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

function TimestampsDialog({ order, onClose }: { order: OrderSummary; onClose: () => void }) {
  const [detail, setDetail] = useState<OrderDetail | null>(null);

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

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const res = await fetch(`/api/orders/${order.id}`);
      if (!res.ok) return;
      const body = (await res.json()) as OrderDetail;
      if (!cancelled) setDetail(body);
    })();
    return () => {
      cancelled = true;
    };
  }, [order.id]);

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center">
      <button type="button" aria-label="Close dialog" className="absolute inset-0 bg-indigo-950/40" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Stage timestamps"
        className="relative max-h-[85vh] w-full max-w-md overflow-y-auto rounded-3xl border border-indigo-950/10 bg-white p-6 shadow-xl"
      >
        <p className="font-mono text-[0.65rem] tracking-[0.18em] text-gold-600">{order.orderNumber}</p>
        <h3 className="mt-2 font-display text-2xl text-indigo-950">Stage timestamps</h3>
        <p className="mt-1 text-sm text-indigo-950/45">{order.customer?.name ?? "Order"}</p>
        <div className="mt-5 rounded-2xl border border-indigo-950/10 bg-stone-150/60 p-4">
          <OrderTimeline events={detail?.events ?? []} />
        </div>
      </div>
    </div>,
    document.body
  );
}

function StageDialog({
  order,
  saving,
  needsPhoto,
  needsArrivalWindow,
  error,
  onClose,
  onPick,
  onArrivalWindow,
  onPhoto,
}: {
  order: OrderSummary;
  saving: boolean;
  needsPhoto: boolean;
  needsArrivalWindow: boolean;
  error: string | null;
  onClose: () => void;
  onPick: (stage: CanonicalStage) => void;
  onArrivalWindow: (days: 3 | 4) => void;
  onPhoto: (file: File) => void;
}) {
  const upcoming = CANONICAL_STAGES.filter((stage) => stageIndex(stage) > stageIndex(order.status));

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
        aria-label="Update status"
        className="relative max-h-[85vh] w-full max-w-md overflow-y-auto rounded-3xl border border-indigo-950/10 bg-white p-6 shadow-xl"
      >
        <p className="font-mono text-[0.65rem] tracking-[0.18em] text-gold-600">{order.orderNumber}</p>
        <h3 className="mt-2 font-display text-2xl text-indigo-950">Update status</h3>
        <p className="mt-1 text-sm text-indigo-950/45">{order.customer?.name ?? "Order"}</p>
        {error && <p className="mt-4 text-sm text-rust">{error}</p>}
        {upcoming.length === 0 ? (
          <p className="mt-5 text-sm text-indigo-950/50">This order is already at the last stage.</p>
        ) : (
          <ul className="mt-5 space-y-2">
            {upcoming.map((stage) => (
              <li key={stage}>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => onPick(stage)}
                  className="w-full rounded-2xl border border-indigo-950/10 px-4 py-3 text-left text-sm text-indigo-950 transition hover:border-gold-500 disabled:opacity-50"
                >
                  {ORDER_STATUS_LABEL[stage]}
                </button>
              </li>
            ))}
          </ul>
        )}
        {needsArrivalWindow && (
          <div className="mt-5 space-y-2">
            <p className="text-sm text-indigo-950/60">Ready date is 3 or 4 days after ship (default 4).</p>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => onArrivalWindow(3)}
                className="flex-1 rounded-2xl border border-indigo-950/10 px-4 py-3 text-sm text-indigo-950 disabled:opacity-50"
              >
                3 days
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => onArrivalWindow(4)}
                className="flex-1 rounded-2xl bg-indigo-950 px-4 py-3 text-sm text-ivory disabled:opacity-50"
              >
                4 days
              </button>
            </div>
          </div>
        )}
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
