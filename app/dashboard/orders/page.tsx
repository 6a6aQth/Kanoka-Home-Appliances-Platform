"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { formatK, formatMWK } from "@/lib/format";
import {
  CANONICAL_STAGES,
  ORDER_STATUS_LABEL,
  showsArrivalEstimate,
  stageIndex,
  type CanonicalStage,
  type OrderDetail,
  type OrderSummary,
} from "@/lib/order-types";
import OrderFileCard from "@/components/order/OrderFileCard";
import OrderStatusBadge from "@/components/order/OrderStatusBadge";
import OrderTimeline from "@/components/order/OrderTimeline";
import { FileUpload } from "@/components/ui/file-upload";
import BrandLoader, { TableLoadingRow } from "@/components/ui/BrandLoader";
import { ConfirmDialog, RowActions } from "@/components/dashboard/RowActions";
import { GooeyInput } from "@/components/ui/gooey-input";
import { PillSelect } from "@/components/ui/PillSelect";
import { DialogClose } from "@/components/dashboard/DialogClose";

export default function DashboardOrdersPage() {
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [stageTarget, setStageTarget] = useState<OrderSummary | null>(null);
  const [stageMode, setStageMode] = useState<"update" | "edit">("update");
  const [viewTarget, setViewTarget] = useState<OrderSummary | null>(null);
  const [reviewTarget, setReviewTarget] = useState<OrderSummary | null>(null);
  const [needsPhoto, setNeedsPhoto] = useState(false);
  const [needsArrivalWindow, setNeedsArrivalWindow] = useState(false);
  const [query, setQuery] = useState("");
  const [listFilter, setListFilter] = useState<"open" | "review" | "failed" | "all" | "closed">("open");
  const [pendingDelete, setPendingDelete] = useState<OrderSummary | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [sweeping, setSweeping] = useState(false);
  const [sweepMsg, setSweepMsg] = useState<string | null>(null);
  const [keyChecking, setKeyChecking] = useState(false);
  const [keyMsg, setKeyMsg] = useState<string | null>(null);

  const handleSweep = async () => {
    setSweeping(true);
    setSweepMsg(null);
    try {
      const res = await fetch("/api/admin/payments/sweep", { method: "POST" });
      const data = await res.json();
      setSweepMsg(`Sweep checked ${data.checked ?? 0} charges.`);
      await load();
    } catch {
      setSweepMsg("Sweep failed.");
    } finally {
      setSweeping(false);
      setTimeout(() => setSweepMsg(null), 5000);
    }
  };

  const handleKeyCheck = async () => {
    setKeyChecking(true);
    setKeyMsg(null);
    try {
      const res = await fetch("/api/admin/payments/key-check");
      const data = await res.json();
      if (data.status === "ok") setKeyMsg("Key healthy (404 on missing charge)");
      else if (data.status === "bad_key") setKeyMsg("Key invalid (403 forbidden)");
      else setKeyMsg("Paychangu unreachable");
    } catch {
      setKeyMsg("Check failed.");
    } finally {
      setKeyChecking(false);
      setTimeout(() => setKeyMsg(null), 6000);
    }
  };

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
    body: {
      intent: "update" | "edit";
      status?: CanonicalStage;
      message?: string;
      arrivalWindowDays?: 3 | 4;
      collectionImageUrl?: string;
      clearCollectionImage?: boolean;
    }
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

  const uploadPhoto = async (id: string, file: File, intent: "update" | "edit") => {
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
      const saved = await save(id, { intent, status: "ready_for_collection", collectionImageUrl: payload.url });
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

  const openStage = (order: OrderSummary, mode: "update" | "edit") => {
    setError(null);
    setNeedsPhoto(false);
    setNeedsArrivalWindow(false);
    setViewTarget(null);
    setReviewTarget(null);
    setStageMode(mode);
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
      if (reviewTarget?.id === pendingDelete.id) setReviewTarget(null);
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
    if ((stage === "ready_for_collection" || stage === "collected") && !stageTarget.collectionImageUrl) {
      setNeedsPhoto(true);
      setNeedsArrivalWindow(false);
      return;
    }
    const saved = await save(stageTarget.id, { intent: stageMode, status: stage });
    if (saved) {
      setStageTarget(null);
      setNeedsPhoto(false);
      setNeedsArrivalWindow(false);
    }
  };

  const pickArrivalWindow = async (days: 3 | 4) => {
    if (!stageTarget || updatingId) return;
    const saved = await save(stageTarget.id, { intent: stageMode, status: "estimated_arrival", arrivalWindowDays: days });
    if (saved) {
      setStageTarget(null);
      setNeedsPhoto(false);
      setNeedsArrivalWindow(false);
    }
  };

  const openCount = orders.filter((order) => order.status !== "collected").length;
  const reviewCount = orders.filter((order) => order.status === "review").length;
  const failedCount = orders.filter((order) => order.status === "payment_failed").length;

  const visibleOrders = useMemo(() => {
    const q = query.trim().toLowerCase();
    return orders.filter((order) => {
      if (listFilter === "open" && order.status === "collected") return false;
      if (listFilter === "closed" && order.status !== "collected") return false;
      if (listFilter === "review" && order.status !== "review") return false;
      if (listFilter === "failed" && order.status !== "payment_failed") return false;
      if (!q) return true;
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
  }, [orders, query, listFilter]);

  return (
    <div className="px-4 py-8 sm:px-8 sm:py-10">
      <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow text-gold-600">Fulfilment</p>
          <h1 className="mt-3 font-display text-3xl text-indigo-950">Orders</h1>
        </div>
        <div className="flex w-full flex-col items-start gap-3 sm:w-auto sm:flex-row sm:items-center">
          <PillSelect
            id="order-list-filter"
            ariaLabel="Order list"
            value={listFilter}
            onChange={(value) => setListFilter(value as "open" | "review" | "failed" | "all" | "closed")}
            options={[
              { value: "open", label: "Open orders" },
              { value: "review", label: `Under review (${reviewCount})` },
              { value: "failed", label: `Payment failed (${failedCount})` },
              { value: "all", label: "All orders" },
              { value: "closed", label: "Closed orders" },
            ]}
          />
          <GooeyInput
            placeholder="Search..."
            value={query}
            onValueChange={setQuery}
            expandedWidth={168}
          />
          <button
            type="button"
            onClick={() => void handleSweep()}
            disabled={sweeping}
            className="rounded-full border border-indigo-950/15 bg-white px-3.5 py-2 text-xs font-medium text-indigo-950 hover:bg-stone-150 transition disabled:opacity-50"
          >
            {sweeping ? "Sweeping..." : "Sweep now"}
          </button>
          <button
            type="button"
            onClick={() => void handleKeyCheck()}
            disabled={keyChecking}
            className="rounded-full border border-indigo-950/15 bg-white px-3.5 py-2 text-xs font-medium text-indigo-950 hover:bg-stone-150 transition disabled:opacity-50"
          >
            {keyChecking ? "Checking..." : "Key check"}
          </button>
        </div>
      </div>
      {(sweepMsg || keyMsg) && (
        <p className="mt-2 text-xs font-medium text-gold-600">
          {sweepMsg || keyMsg}
        </p>
      )}
      {!loading && (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
          <span className="text-indigo-950/50">
            {openCount} open · {orders.length} {orders.length === 1 ? "order" : "orders"}
          </span>
          {reviewCount > 0 && (
            <button
              type="button"
              onClick={() => setListFilter(listFilter === "review" ? "open" : "review")}
              className={`rounded-full px-2.5 py-0.5 font-medium transition ${
                listFilter === "review" ? "bg-gold-400 text-indigo-950" : "bg-gold-400/20 text-indigo-950 hover:bg-gold-400/35"
              }`}
            >
              Under review: {reviewCount}
            </button>
          )}
          {failedCount > 0 && (
            <button
              type="button"
              onClick={() => setListFilter(listFilter === "failed" ? "open" : "failed")}
              className={`rounded-full px-2.5 py-0.5 font-medium transition ${
                listFilter === "failed" ? "bg-rust text-white" : "bg-rust/10 text-rust hover:bg-rust/20"
              }`}
            >
              Payment failed: {failedCount}
            </button>
          )}
        </div>
      )}
      {error && !stageTarget && <p className="mt-4 text-sm text-rust">{error}</p>}

      <div className="mt-8 space-y-4 lg:hidden">
        {loading && <BrandLoader compact label="Loading orders" />}
        {!loading && orders.length === 0 && (
          <p className="rounded-2xl border border-indigo-950/10 bg-white px-4 py-12 text-center text-sm text-indigo-950/50">
            No orders yet. They appear here after checkout.
          </p>
        )}
        {!loading && orders.length > 0 && visibleOrders.length === 0 && (
          <p className="rounded-2xl border border-indigo-950/10 bg-white px-4 py-12 text-center text-sm text-indigo-950/50">
            {query.trim() ? "No orders match that search." : listFilter === "closed" ? "No closed orders." : "No open orders."}
          </p>
        )}
        {!loading && visibleOrders.map((o) => (
          <article key={o.id} className="rounded-3xl border border-indigo-950/10 bg-white">
            <div className="px-5 py-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-[0.65rem] tracking-[0.18em] text-gold-600">{o.orderNumber}</p>
                  <p className="mt-1 text-xs text-indigo-950/45">{o.district}</p>
                </div>
                <div className="flex items-center gap-1">
                  <StatusButton order={o} onOpen={openTimestamps} onReview={setReviewTarget} />
                  <RowActions
                    label={o.orderNumber}
                    onEdit={() => openStage(o, "edit")}
                    onUpdate={() => openStage(o, "update")}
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
            {loading && <TableLoadingRow colSpan={6} />}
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
                  {query.trim() ? "No orders match that search." : listFilter === "closed" ? "No closed orders." : "No open orders."}
                </td>
              </tr>
            )}
            {!loading && visibleOrders.map((o) => (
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
                  <StatusButton order={o} onOpen={openTimestamps} onReview={setReviewTarget} />
                  {showsArrivalEstimate(o.status) && o.estimatedReadyAt && (
                    <p className="mt-2 text-xs text-indigo-950/50">
                      Ready {new Date(o.estimatedReadyAt).toLocaleDateString("en-GB")}
                    </p>
                  )}
                </td>
                <td className="px-6 py-4 text-right">
                  <RowActions
                    label={o.orderNumber}
                    onEdit={() => openStage(o, "edit")}
                    onUpdate={() => openStage(o, "update")}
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

      {viewTarget && (
        <TimestampsDialog order={viewTarget} onClose={() => setViewTarget(null)} onChanged={() => void load()} />
      )}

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

      {reviewTarget && (
        <ReviewProofDialog
          order={reviewTarget}
          onClose={() => setReviewTarget(null)}
          onReviewed={() => {
            setReviewTarget(null);
            void load();
          }}
        />
      )}

      {stageTarget && (
        <StageDialog
          order={stageTarget}
          mode={stageMode}
          saving={updatingId === stageTarget.id}
          needsPhoto={needsPhoto}
          needsArrivalWindow={needsArrivalWindow}
          error={error}
          onClose={closeStage}
          onPick={(stage) => void pickStage(stage)}
          onMessage={(message) => void save(stageTarget.id, { intent: "edit", message }).then((saved) => saved && closeStage())}
          onArrivalWindow={(days) => void pickArrivalWindow(days)}
          onPhoto={(file) => void uploadPhoto(stageTarget.id, file, stageMode)}
        />
      )}
    </div>
  );
}

function StatusButton({
  order,
  onOpen,
  onReview,
}: {
  order: OrderSummary;
  onOpen: (order: OrderSummary) => void;
  onReview: (order: OrderSummary) => void;
}) {
  if (order.latestProofStatus === "pending") {
    return (
      <button
        type="button"
        onClick={() => onReview(order)}
        aria-haspopup="dialog"
        className="rounded-full bg-rust/10 px-2.5 py-1 text-xs font-medium text-rust transition hover:opacity-80"
      >
        Review POP
      </button>
    );
  }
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

function OrderDetailsBlock({ order }: { order: OrderSummary }) {
  return (
    <>
      <h3 className="mt-2 font-display text-2xl text-indigo-950">Details</h3>
      <p className="mt-1 text-sm text-indigo-950/45">{order.customer?.name ?? "Order"}</p>
      <dl className="mt-4 space-y-2 text-sm text-indigo-950">
        <div className="flex items-baseline justify-between gap-4">
          <dt className="text-indigo-950/45">Full amount</dt>
          <dd className="font-mono">{formatMWK(order.totalMwk)}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-4">
          <dt className="text-indigo-950/45">Deposit paid</dt>
          <dd className="font-mono">{formatMWK(order.depositMwk)}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-4">
          <dt className="text-indigo-950/45">Balance</dt>
          <dd className="font-mono">{formatMWK(order.balanceMwk)}</dd>
        </div>
        <div className="flex items-start justify-between gap-4">
          <dt className="text-indigo-950/45">Delivery station</dt>
          <dd className="text-right">
            <span className="block">{order.deliveryStation?.district ?? order.district}</span>
            {order.deliveryStation?.address ? (
              <span className="mt-0.5 block text-xs font-normal text-indigo-950/55">{order.deliveryStation.address}</span>
            ) : null}
            {order.deliveryStation?.phone ? (
              <span className="mt-0.5 block text-xs font-normal text-indigo-950/55">{order.deliveryStation.phone}</span>
            ) : null}
          </dd>
        </div>
      </dl>
    </>
  );
}

function TimestampsDialog({ order, onClose, onChanged }: { order: OrderSummary; onClose: () => void; onChanged: () => void }) {
  const [detail, setDetail] = useState<OrderDetail | null>(null);
  const [ready, setReady] = useState(false);
  const [deletingPhoto, setDeletingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);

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
      try {
        const res = await fetch(`/api/orders/${order.id}`);
        if (!res.ok) return;
        const body = (await res.json()) as OrderDetail;
        if (!cancelled) setDetail(body);
      } finally {
        if (!cancelled) setReady(true);
      }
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
        aria-label="Order details"
        className="relative max-h-[85vh] w-full max-w-md overflow-y-auto rounded-3xl border border-indigo-950/10 bg-white p-6 shadow-xl"
      >
        <div className="flex items-start justify-between gap-3">
          <p className="font-mono text-[0.65rem] tracking-[0.18em] text-gold-600">{order.orderNumber}</p>
          <DialogClose onClick={onClose} />
        </div>
        <OrderDetailsBlock order={order} />
        {order.status === "review" && (
          <div className="mt-4 rounded-2xl border border-gold-400/40 bg-gold-400/10 p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-950">Manual Review Required</p>
            <p className="mt-1 text-xs text-indigo-950/70">
              Confirm this deposit to move the order to Deposit Paid (decrements stock), or close it as Payment Failed after issuing a manual refund.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={async () => {
                  const res = await fetch(`/api/admin/orders/${order.id}/resolve-review`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ action: "confirm" }),
                  });
                  if (res.ok) {
                    onClose();
                    window.location.reload();
                  }
                }}
                className="rounded-full bg-indigo-950 px-4 py-1.5 text-xs font-medium text-ivory hover:bg-indigo-900"
              >
                Confirm deposit
              </button>
              <button
                type="button"
                onClick={async () => {
                  const res = await fetch(`/api/admin/orders/${order.id}/resolve-review`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ action: "close" }),
                  });
                  if (res.ok) {
                    onClose();
                    window.location.reload();
                  }
                }}
                className="rounded-full border border-rust/40 px-4 py-1.5 text-xs font-medium text-rust hover:bg-rust/10"
              >
                Close as failed
              </button>
            </div>
          </div>
        )}
        {detail && detail.payments && detail.payments.length > 0 && (
          <div className="mt-6 rounded-2xl border border-indigo-950/10 bg-stone-150/50 p-4">
            <h4 className="font-display text-lg text-indigo-950">Deposit Payment</h4>
            <div className="mt-3 space-y-2">
              {detail.payments.map((p) => (
                <div key={p.id} className="rounded-xl border border-indigo-950/10 bg-white p-3 text-xs text-indigo-950 shadow-sm">
                  <div className="flex items-center justify-between border-b border-indigo-950/10 pb-1.5">
                    <span className="font-semibold uppercase tracking-wider text-indigo-950/70">
                      {p.method.replace("_", " ")}
                    </span>
                    <span className={`rounded-full px-2 py-0.5 text-[0.65rem] font-semibold ${
                      p.status === "success"
                        ? "bg-moss/10 text-moss"
                        : p.status === "pending"
                        ? "bg-gold-500/10 text-gold-700"
                        : "bg-rust/10 text-rust"
                    }`}>
                      {p.status}
                    </span>
                  </div>
                  <dl className="mt-2 space-y-1">
                    {p.mobile && (
                      <div className="flex justify-between">
                        <dt className="text-indigo-950/50">Mobile</dt>
                        <dd className="font-mono">{p.mobile}</dd>
                      </div>
                    )}
                    {p.feeMwk != null && (
                      <div className="flex justify-between">
                        <dt className="text-indigo-950/50">Fee</dt>
                        <dd className="font-mono">{formatMWK(p.feeMwk)}</dd>
                      </div>
                    )}
                    {p.ids?.ref && (
                      <div className="flex justify-between">
                        <dt className="text-indigo-950/50">Ref</dt>
                        <dd className="font-mono truncate" title={p.ids.ref}>{p.ids.ref}</dd>
                      </div>
                    )}
                    {p.ids?.trace && (
                      <div className="flex justify-between">
                        <dt className="text-indigo-950/50">Trace</dt>
                        <dd className="font-mono truncate" title={p.ids.trace}>{p.ids.trace}</dd>
                      </div>
                    )}
                    {p.ids?.receipt && (
                      <div className="flex justify-between">
                        <dt className="text-indigo-950/50">Receipt</dt>
                        <dd className="font-mono truncate" title={p.ids.receipt}>{p.ids.receipt}</dd>
                      </div>
                    )}
                    {(p.bankDetails?.payer?.name ?? p.bankDetails?.payer_account_name) && (
                      <div className="flex justify-between">
                        <dt className="text-indigo-950/50">Payer Name</dt>
                        <dd className="font-medium truncate">{p.bankDetails?.payer?.name ?? p.bankDetails?.payer_account_name}</dd>
                      </div>
                    )}
                    {(p.bankDetails?.payer?.number ?? p.bankDetails?.payer_account_number) && (
                      <div className="flex justify-between">
                        <dt className="text-indigo-950/50">Payer Account</dt>
                        <dd className="font-mono">{p.bankDetails?.payer?.number ?? p.bankDetails?.payer_account_number}</dd>
                      </div>
                    )}
                    {(p.bankDetails?.payer?.bank ?? p.bankDetails?.payer_bank) && (
                      <div className="flex justify-between">
                        <dt className="text-indigo-950/50">Payer Bank</dt>
                        <dd className="truncate">{p.bankDetails?.payer?.bank ?? p.bankDetails?.payer_bank}</dd>
                      </div>
                    )}
                  </dl>
                  {p.note && (
                    <p className="mt-2 border-t border-indigo-950/10 pt-1 text-[0.7rem] text-rust">
                      <span className="font-medium">Note:</span> {p.note}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
        <h3 className="mt-6 font-display text-2xl text-indigo-950">Stage timestamps</h3>
        <div className="mt-3 rounded-2xl border border-indigo-950/10 bg-stone-150/60 p-4">
          {!ready ? (
            <BrandLoader compact label="Loading timestamps" />
          ) : detail ? (
            <OrderTimeline events={detail.events} proof={detail.latestProof} orderStatus={detail.status} />
          ) : (
            <p className="text-sm text-indigo-950/50">Could not load the stage timestamps.</p>
          )}
        </div>
        {photoError && <p className="mt-3 text-sm text-rust">{photoError}</p>}
        {detail?.latestProof?.imageUrl && (
          <div className="mt-4 rounded-2xl border border-indigo-950/10 p-4">
            <OrderFileCard
              orderKey={order.id}
              kind="proof"
              title="Proof of payment"
              imageUrl={detail.latestProof.imageUrl}
            />
          </div>
        )}
        {detail?.collectionImageUrl && (
          <div className="mt-4 rounded-2xl border border-indigo-950/10 p-4">
            <OrderFileCard
              orderKey={order.id}
              kind="collection"
              title="Collection photo"
              imageUrl={detail.collectionImageUrl}
              deleting={deletingPhoto}
              onDelete={() => {
                setDeletingPhoto(true);
                setPhotoError(null);
                void (async () => {
                  try {
                    const res = await fetch(`/api/orders/${order.id}`, {
                      method: "PATCH",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ intent: "edit", clearCollectionImage: true }),
                    });
                    const body = (await res.json().catch(() => null)) as OrderDetail & { error?: string };
                    if (!res.ok) throw new Error(body?.error ?? "Could not delete the collection photo");
                    setDetail(body);
                    onChanged();
                  } catch (err) {
                    setPhotoError(err instanceof Error ? err.message : "Could not delete the collection photo");
                  } finally {
                    setDeletingPhoto(false);
                  }
                })();
              }}
            />
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}

function StageDialog({
  order,
  mode,
  saving,
  needsPhoto,
  needsArrivalWindow,
  error,
  onClose,
  onPick,
  onMessage,
  onArrivalWindow,
  onPhoto,
}: {
  order: OrderSummary;
  mode: "update" | "edit";
  saving: boolean;
  needsPhoto: boolean;
  needsArrivalWindow: boolean;
  error: string | null;
  onClose: () => void;
  onPick: (stage: CanonicalStage) => void;
  onMessage: (message: string) => void;
  onArrivalWindow: (days: 3 | 4) => void;
  onPhoto: (file: File) => void;
}) {
  const [message, setMessage] = useState("");
  const [messageReady, setMessageReady] = useState(mode !== "edit");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const proofApproved = order.latestProofStatus === "approved";

  useEffect(() => {
    if (mode !== "edit") return;
    let cancelled = false;
    (async () => {
      const res = await fetch(`/api/orders/${order.id}`);
      if (!res.ok) {
        if (!cancelled) setMessageReady(true);
        return;
      }
      const body = (await res.json()) as OrderDetail;
      const current = [...body.events].reverse().find((event) => event.status === order.status);
      if (!cancelled) {
        setMessage(current?.message ?? "");
        setMessageReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [mode, order.id, order.status]);
  const stages =
    mode === "edit"
      ? [...CANONICAL_STAGES]
      : CANONICAL_STAGES.filter((stage) => stageIndex(stage) > stageIndex(order.status));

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
        aria-label={mode === "edit" ? "Edit order" : "Update status"}
        className="relative max-h-[85vh] w-full max-w-md overflow-y-auto rounded-3xl border border-indigo-950/10 bg-white p-6 shadow-xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="font-mono text-[0.65rem] tracking-[0.18em] text-gold-600">{order.orderNumber}</p>
            <h3 className="mt-2 font-display text-2xl text-indigo-950">{mode === "edit" ? "Edit order" : "Update status"}</h3>
            <p className="mt-1 text-sm text-indigo-950/45">{order.customer?.name ?? "Order"}</p>
            <p className="mt-2 text-sm text-indigo-950/70">
              Delivery station: {order.deliveryStation?.district ?? order.district}
              {order.deliveryStation?.address ? ` · ${order.deliveryStation.address}` : ""}
            </p>
          </div>
          <DialogClose onClick={onClose} />
        </div>
        {error && <p className="mt-4 text-sm text-rust">{error}</p>}
        {mode === "edit" && (
          <label className="mt-5 block text-sm text-indigo-950/70">
            Message on the current stage
            <span className="mt-1 block text-xs font-normal text-indigo-950/45">
              This note stays on the current stage. Choosing another stage below starts a new timestamp.
            </span>
            <textarea
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              rows={3}
              maxLength={1000}
              disabled={saving}
              className="mt-2 w-full rounded-2xl border border-indigo-950/10 px-3 py-2 text-sm text-indigo-950"
            />
            <button
              type="button"
              disabled={saving || !messageReady}
              onClick={() => onMessage(message)}
              className="mt-2 rounded-full bg-indigo-950 px-4 py-2 text-sm text-ivory disabled:opacity-50"
            >
              Save message
            </button>
          </label>
        )}
        {mode === "update" && (
          <p className="mt-5 w-full rounded-2xl bg-indigo-950 px-4 py-3 text-left text-sm text-ivory">
            {ORDER_STATUS_LABEL[order.status]} (current)
          </p>
        )}
        {stages.length === 0 ? (
          <p className="mt-5 text-sm text-indigo-950/50">This order is already at the last stage.</p>
        ) : (
          <ul className={`${mode === "update" ? "mt-2" : "mt-5"} space-y-2`}>
            {stages.map((stage) => {
              const currentStage = mode === "edit" && stage === order.status;
              const blockedCollection = mode === "update" && stage === "ready_for_collection" && !proofApproved;
              const blockedCollected = mode === "update" && stage === "collected" && order.status !== "ready_for_collection";
              const automatic = mode === "update" && (stage === "review_pop" || stage === "awaiting_collection");
              return (
                <li key={stage}>
                  <button
                    type="button"
                    disabled={saving || currentStage || blockedCollection || blockedCollected || automatic}
                    onClick={() => onPick(stage)}
                    className={
                      currentStage
                        ? "w-full rounded-2xl bg-indigo-950 px-4 py-3 text-left text-sm text-ivory"
                        : "w-full rounded-2xl border border-indigo-950/10 px-4 py-3 text-left text-sm text-indigo-950 transition hover:border-gold-500 disabled:opacity-50"
                    }
                  >
                    {ORDER_STATUS_LABEL[stage]}
                    {currentStage ? " (current)" : ""}
                  </button>
                  {automatic && stage === "review_pop" && (
                    <p className="mt-1 px-1 text-xs text-indigo-950/50">Set when the customer uploads a proof of payment.</p>
                  )}
                  {automatic && stage === "awaiting_collection" && (
                    <p className="mt-1 px-1 text-xs text-indigo-950/50">Set when the proof of payment is approved.</p>
                  )}
                  {blockedCollection && (
                    <p className="mt-1 px-1 text-xs text-indigo-950/50">Approve the proof of payment before this stage.</p>
                  )}
                  {blockedCollected && (
                    <p className="mt-1 px-1 text-xs text-indigo-950/50">Ready for collection comes first.</p>
                  )}
                </li>
              );
            })}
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
          <div className="mt-5">
            <p className="text-sm text-indigo-950/60">Ready for collection needs a pickup photo.</p>
            <div className="mt-3 overflow-hidden rounded-2xl border border-dashed border-indigo-950/15 bg-ivory">
              <FileUpload maxFiles={1} onChange={(files) => setPhotoFile(files[0] ?? null)} />
            </div>
            <button
              type="button"
              disabled={saving || !photoFile}
              onClick={() => {
                if (photoFile) onPhoto(photoFile);
              }}
              className="mt-3 rounded-full bg-indigo-950 px-4 py-2 text-sm text-ivory disabled:opacity-50"
            >
              {saving ? "Uploading…" : "Upload photo"}
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}

function ReviewProofDialog({
  order,
  onClose,
  onReviewed,
}: {
  order: OrderSummary;
  onClose: () => void;
  onReviewed: () => void;
}) {
  const [detail, setDetail] = useState<OrderDetail | null>(null);
  const [ready, setReady] = useState(false);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !saving) onClose();
    };
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [onClose, saving]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/orders/${order.id}`);
        if (!res.ok) return;
        const body = (await res.json()) as OrderDetail;
        if (!cancelled) setDetail(body);
      } finally {
        if (!cancelled) setReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [order.id]);

  const decide = async (status: "approved" | "declined") => {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/orders/${order.id}/balance-proof`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, note }),
      });
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) throw new Error(body?.error ?? "Could not review the proof");
      onReviewed();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not review the proof");
    } finally {
      setSaving(false);
    }
  };

  const proof = detail?.latestProof;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center">
      <button type="button" aria-label="Close dialog" className="absolute inset-0 bg-indigo-950/40" onClick={() => !saving && onClose()} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Review proof of payment"
        className="relative max-h-[85vh] w-full max-w-md overflow-y-auto rounded-3xl border border-indigo-950/10 bg-white p-6 shadow-xl"
      >
        <div className="flex items-start justify-between gap-3">
          <p className="font-mono text-[0.65rem] tracking-[0.18em] text-gold-600">{order.orderNumber}</p>
          <DialogClose onClick={() => !saving && onClose()} />
        </div>
        <OrderDetailsBlock order={order} />
        {order.status === "review" && (
          <div className="mt-4 rounded-2xl border border-gold-400/40 bg-gold-400/10 p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-950">Manual Review Required</p>
            <p className="mt-1 text-xs text-indigo-950/70">
              Confirm this deposit to move the order to Deposit Paid (decrements stock), or close it as Payment Failed after issuing a manual refund.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={async () => {
                  const res = await fetch(`/api/admin/orders/${order.id}/resolve-review`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ action: "confirm" }),
                  });
                  if (res.ok) {
                    onClose();
                    window.location.reload();
                  }
                }}
                className="rounded-full bg-indigo-950 px-4 py-1.5 text-xs font-medium text-ivory hover:bg-indigo-900"
              >
                Confirm deposit
              </button>
              <button
                type="button"
                onClick={async () => {
                  const res = await fetch(`/api/admin/orders/${order.id}/resolve-review`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ action: "close" }),
                  });
                  if (res.ok) {
                    onClose();
                    window.location.reload();
                  }
                }}
                className="rounded-full border border-rust/40 px-4 py-1.5 text-xs font-medium text-rust hover:bg-rust/10"
              >
                Close as failed
              </button>
            </div>
          </div>
        )}
        {detail && detail.payments && detail.payments.length > 0 && (
          <div className="mt-6 rounded-2xl border border-indigo-950/10 bg-stone-150/50 p-4">
            <h4 className="font-display text-lg text-indigo-950">Deposit Payment</h4>
            <div className="mt-3 space-y-2">
              {detail.payments.map((p) => (
                <div key={p.id} className="rounded-xl border border-indigo-950/10 bg-white p-3 text-xs text-indigo-950 shadow-sm">
                  <div className="flex items-center justify-between border-b border-indigo-950/10 pb-1.5">
                    <span className="font-semibold uppercase tracking-wider text-indigo-950/70">
                      {p.method.replace("_", " ")}
                    </span>
                    <span className={`rounded-full px-2 py-0.5 text-[0.65rem] font-semibold ${
                      p.status === "success"
                        ? "bg-moss/10 text-moss"
                        : p.status === "pending"
                        ? "bg-gold-500/10 text-gold-700"
                        : "bg-rust/10 text-rust"
                    }`}>
                      {p.status}
                    </span>
                  </div>
                  <dl className="mt-2 space-y-1">
                    {p.mobile && (
                      <div className="flex justify-between">
                        <dt className="text-indigo-950/50">Mobile</dt>
                        <dd className="font-mono">{p.mobile}</dd>
                      </div>
                    )}
                    {p.feeMwk != null && (
                      <div className="flex justify-between">
                        <dt className="text-indigo-950/50">Fee</dt>
                        <dd className="font-mono">{formatMWK(p.feeMwk)}</dd>
                      </div>
                    )}
                    {p.ids?.ref && (
                      <div className="flex justify-between">
                        <dt className="text-indigo-950/50">Ref</dt>
                        <dd className="font-mono truncate" title={p.ids.ref}>{p.ids.ref}</dd>
                      </div>
                    )}
                    {p.ids?.trace && (
                      <div className="flex justify-between">
                        <dt className="text-indigo-950/50">Trace</dt>
                        <dd className="font-mono truncate" title={p.ids.trace}>{p.ids.trace}</dd>
                      </div>
                    )}
                    {p.ids?.receipt && (
                      <div className="flex justify-between">
                        <dt className="text-indigo-950/50">Receipt</dt>
                        <dd className="font-mono truncate" title={p.ids.receipt}>{p.ids.receipt}</dd>
                      </div>
                    )}
                    {(p.bankDetails?.payer?.name ?? p.bankDetails?.payer_account_name) && (
                      <div className="flex justify-between">
                        <dt className="text-indigo-950/50">Payer Name</dt>
                        <dd className="font-medium truncate">{p.bankDetails?.payer?.name ?? p.bankDetails?.payer_account_name}</dd>
                      </div>
                    )}
                    {(p.bankDetails?.payer?.number ?? p.bankDetails?.payer_account_number) && (
                      <div className="flex justify-between">
                        <dt className="text-indigo-950/50">Payer Account</dt>
                        <dd className="font-mono">{p.bankDetails?.payer?.number ?? p.bankDetails?.payer_account_number}</dd>
                      </div>
                    )}
                    {(p.bankDetails?.payer?.bank ?? p.bankDetails?.payer_bank) && (
                      <div className="flex justify-between">
                        <dt className="text-indigo-950/50">Payer Bank</dt>
                        <dd className="truncate">{p.bankDetails?.payer?.bank ?? p.bankDetails?.payer_bank}</dd>
                      </div>
                    )}
                  </dl>
                  {p.note && (
                    <p className="mt-2 border-t border-indigo-950/10 pt-1 text-[0.7rem] text-rust">
                      <span className="font-medium">Note:</span> {p.note}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
        {error && <p className="mt-4 text-sm text-rust">{error}</p>}
        <h3 className="mt-6 font-display text-2xl text-indigo-950">Stage timestamps</h3>
        <div className="mt-3 rounded-2xl border border-indigo-950/10 bg-stone-150/60 p-4">
          {!ready ? (
            <BrandLoader compact label="Loading timestamps" />
          ) : detail ? (
            <OrderTimeline events={detail.events} proof={proof} orderStatus={detail.status} />
          ) : (
            <p className="text-sm text-indigo-950/50">Could not load the stage timestamps.</p>
          )}
        </div>
        {proof?.imageUrl && (
          <div className="mt-4 rounded-2xl border border-indigo-950/10 p-4">
            <OrderFileCard orderKey={order.id} kind="proof" title="Proof of payment" imageUrl={proof.imageUrl} />
          </div>
        )}
        {detail?.collectionImageUrl && (
          <div className="mt-4 rounded-2xl border border-indigo-950/10 p-4">
            <OrderFileCard
              orderKey={order.id}
              kind="collection"
              title="Collection photo"
              imageUrl={detail.collectionImageUrl}
            />
          </div>
        )}
        <h3 className="mt-6 font-display text-2xl text-indigo-950">Review POP</h3>
        <p className="mt-2 text-sm text-indigo-950/55">
          View or download the proof before you decide. Decline removes the file, keeps the order on Review POP, and shows your note to the customer.
        </p>
        <label className="mt-3 block text-sm text-indigo-950/70">
          Note (optional)
          <textarea
            value={note}
            onChange={(event) => setNote(event.target.value)}
            rows={2}
            maxLength={1000}
            disabled={saving}
            className="mt-2 w-full rounded-2xl border border-indigo-950/10 px-3 py-2 text-sm text-indigo-950"
          />
        </label>
        <div className="mt-4 flex gap-2">
          <button
            type="button"
            disabled={saving || !proof}
            onClick={() => void decide("approved")}
            className="flex-1 rounded-2xl bg-indigo-950 px-4 py-3 text-sm text-ivory disabled:opacity-50"
          >
            Approve
          </button>
          <button
            type="button"
            disabled={saving || !proof}
            onClick={() => void decide("declined")}
            className="flex-1 rounded-2xl border border-indigo-950/10 px-4 py-3 text-sm text-indigo-950 disabled:opacity-50"
          >
            Decline
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
