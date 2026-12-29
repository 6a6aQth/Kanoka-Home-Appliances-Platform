"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { formatK, formatMWK } from "@/lib/format";
import {
  ADMIN_SELECTABLE_PAYMENT_STATUSES,
  isPaymentClearedForStages,
  ORDER_STATUS_LABEL,
  PAYMENT_STATUSES,
  PAYMENT_STATUS_LABEL,
  POST_DEPOSIT_STAGES,
  showsArrivalEstimate,
  stageIndex,
  type CanonicalStage,
  type OrderDetail,
  type OrderStatus,
  type OrderSummary,
  type PaymentStatus,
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
  const [filterBy, setFilterBy] = useState<"scope" | "payment" | "stage">("scope");
  const [listFilter, setListFilter] = useState<"open" | "all" | "closed">("open");
  const [paymentFilter, setPaymentFilter] = useState<"all" | "unpaid" | PaymentStatus>("all");
  const [stageFilter, setStageFilter] = useState<"all" | OrderStatus>("all");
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

  const visibleOrders = useMemo(() => {
    const q = query.trim().toLowerCase();
    return orders.filter((order) => {
      if (listFilter === "open" && order.status === "collected") return false;
      if (listFilter === "closed" && order.status !== "collected") return false;
      if (paymentFilter !== "all") {
        if (paymentFilter === "unpaid") {
          if (order.paymentStatus !== null) return false;
        } else if (order.paymentStatus !== paymentFilter) {
          return false;
        }
      }
      if (stageFilter !== "all" && order.status !== stageFilter) return false;
      if (!q) return true;
      const hay = [
        order.orderNumber,
        order.district,
        order.customer?.name,
        order.customer?.email,
        ORDER_STATUS_LABEL[order.status],
        order.paymentStatus ? PAYMENT_STATUS_LABEL[order.paymentStatus] : "unpaid",
        ...(order.previews ?? []).map((line) => line.name),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [orders, query, listFilter, paymentFilter, stageFilter]);

  return (
    <div className="px-4 py-8 sm:px-8 sm:py-10">
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="eyebrow text-gold-600">Fulfilment</p>
            <h1 className="mt-2 font-display text-3xl text-indigo-950">Orders</h1>
          </div>
          <div className="flex justify-start sm:justify-end">
            <GooeyInput
              placeholder="Search..."
              value={query}
              onValueChange={setQuery}
              expandedWidth={220}
            />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <PillSelect
            id="filter-by-dimension"
            ariaLabel="Filter by"
            value={filterBy}
            onChange={(value) => setFilterBy(value as "scope" | "payment" | "stage")}
            options={[
              { value: "scope", label: "Filter by: Scope" },
              { value: "payment", label: "Filter by: Payment" },
              { value: "stage", label: "Filter by: Stage" },
            ]}
          />
          {filterBy === "scope" && (
            <PillSelect
              id="order-list-filter"
              ariaLabel="Order scope"
              value={listFilter}
              onChange={(value) => setListFilter(value as "open" | "all" | "closed")}
              options={[
                { value: "open", label: "Open orders" },
                { value: "closed", label: "Closed orders" },
                { value: "all", label: "All orders" },
              ]}
            />
          )}
          {filterBy === "payment" && (
            <PillSelect
              id="payment-status-filter"
              ariaLabel="Payment status"
              value={paymentFilter}
              onChange={(value) => setPaymentFilter(value as "all" | "unpaid" | PaymentStatus)}
              options={[
                { value: "all", label: "All payments" },
                ...PAYMENT_STATUSES.map((s) => ({ value: s, label: PAYMENT_STATUS_LABEL[s] })),
                { value: "unpaid", label: "Unpaid" },
              ]}
            />
          )}
          {filterBy === "stage" && (
            <PillSelect
              id="order-stage-filter"
              ariaLabel="Order stage"
              value={stageFilter}
              onChange={(value) => setStageFilter(value as "all" | OrderStatus)}
              options={[
                { value: "all", label: "All stages" },
                { value: "order_pending", label: ORDER_STATUS_LABEL.order_pending },
                { value: "review", label: ORDER_STATUS_LABEL.review },
                ...POST_DEPOSIT_STAGES.map((s) => ({ value: s, label: ORDER_STATUS_LABEL[s] })),
              ]}
            />
          )}
        </div>
      </div>
      {!loading && (
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
          <span className="text-indigo-950/50">
            {openCount} open · {orders.length} {orders.length === 1 ? "order" : "orders"}
          </span>
          {listFilter !== "open" && (
            <button
              type="button"
              onClick={() => setListFilter("open")}
              className="rounded-full bg-indigo-950/10 px-2.5 py-0.5 font-medium text-indigo-950 hover:bg-indigo-950/15"
            >
              Scope: {listFilter === "closed" ? "Closed" : "All"} ×
            </button>
          )}
          {paymentFilter !== "all" && (
            <button
              type="button"
              onClick={() => setPaymentFilter("all")}
              className="rounded-full bg-indigo-950/10 px-2.5 py-0.5 font-medium text-indigo-950 hover:bg-indigo-950/15"
            >
              Payment: {paymentFilter === "unpaid" ? "Unpaid" : PAYMENT_STATUS_LABEL[paymentFilter]} ×
            </button>
          )}
          {stageFilter !== "all" && (
            <button
              type="button"
              onClick={() => setStageFilter("all")}
              className="rounded-full bg-indigo-950/10 px-2.5 py-0.5 font-medium text-indigo-950 hover:bg-indigo-950/15"
            >
              Stage: {ORDER_STATUS_LABEL[stageFilter]} ×
            </button>
          )}
          {(listFilter !== "open" || paymentFilter !== "all" || stageFilter !== "all") && (
            <button
              type="button"
              onClick={() => {
                setListFilter("open");
                setPaymentFilter("all");
                setStageFilter("all");
              }}
              className="text-indigo-950/50 underline hover:text-indigo-950"
            >
              Clear filters
            </button>
          )}
          {reviewCount > 0 && (
            <button
              type="button"
              onClick={() => setStageFilter(stageFilter === "review" ? "all" : "review")}
              className={`rounded-full px-2.5 py-0.5 font-medium transition ${
                stageFilter === "review" ? "bg-gold-400 text-indigo-950" : "bg-gold-400/20 text-indigo-950 hover:bg-gold-400/35"
              }`}
            >
              Under review: {reviewCount}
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
                <div className="flex flex-wrap items-center justify-end gap-1.5">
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
          onPaymentUnlocked={(newStatus, nextOrderStatus) => {
            setStageTarget((prev) =>
              prev
                ? {
                    ...prev,
                    paymentStatus: newStatus,
                    status: nextOrderStatus ?? prev.status,
                  }
                : prev
            );
            void load();
          }}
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

function OrderDetailsBlock({ order, detail }: { order: OrderSummary; detail?: OrderDetail | null }) {
  const items = detail?.lines
    ? detail.lines.map((l) => ({ name: l.name, quantity: l.quantity, lineTotal: l.unitPriceMwk * l.quantity }))
    : (order.previews ?? []).map((p) => ({
        name: p.name,
        quantity: p.quantity,
        lineTotal: p.unitPriceMwk != null ? p.unitPriceMwk * p.quantity : null,
      }));

  return (
    <>
      <h3 className="mt-2 font-display text-2xl text-indigo-950">Order &amp; User Details</h3>
      <p className="mt-1 text-sm font-medium text-indigo-950">{order.customer?.name ?? "Customer"}</p>
      {order.customer?.email && <p className="text-xs text-indigo-950/50">{order.customer.email}</p>}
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
      {items.length > 0 && (
        <div className="mt-4 border-t border-indigo-950/10 pt-3">
          <p className="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-indigo-950/45">Cart Items ({items.length})</p>
          <ul className="mt-2 space-y-1.5 text-xs text-indigo-950">
            {items.map((item, idx) => (
              <li key={`${item.name}-${idx}`} className="flex items-start justify-between gap-3">
                <span className="text-indigo-950/85">
                  <span className="font-mono text-indigo-950/50">{item.quantity}×</span> {item.name}
                </span>
                {item.lineTotal != null && (
                  <span className="shrink-0 font-mono text-indigo-950">{formatMWK(item.lineTotal)}</span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

function DepositPaymentDetailsSection({
  ready,
  detail,
  onUpdated,
}: {
  ready: boolean;
  detail: OrderDetail | null;
  onUpdated: () => void;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [nextStatus, setNextStatus] = useState<PaymentStatus>("success");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  if (!ready) {
    return (
      <div className="mt-6 rounded-2xl border border-indigo-950/10 bg-stone-150/50 p-4">
        <h4 className="font-display text-lg text-indigo-950">Deposit Payment Details</h4>
        <div className="mt-2">
          <BrandLoader compact label="Loading payment details" />
        </div>
      </div>
    );
  }

  if (!detail || !detail.payments || detail.payments.length === 0) {
    return (
      <div className="mt-6 rounded-2xl border border-indigo-950/10 bg-stone-150/50 p-4">
        <h4 className="font-display text-lg text-indigo-950">Deposit Payment Details</h4>
        <p className="mt-2 text-xs text-indigo-950/50">No deposit payment attempt recorded yet.</p>
      </div>
    );
  }

  const submitStatus = async (paymentId: string) => {
    setSaving(true);
    setErr(null);
    try {
      const res = await fetch(`/api/admin/payments/${paymentId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus, note }),
      });
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) throw new Error(body?.error ?? "Could not update payment status");
      setEditingId(null);
      setNote("");
      onUpdated();
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Could not update payment status");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mt-6 rounded-2xl border border-indigo-950/10 bg-stone-150/50 p-4">
      <h4 className="font-display text-lg text-indigo-950">Deposit Payment Details</h4>
      <div className="mt-3 space-y-3">
        {detail.payments.map((p) => {
          const isEditing = editingId === p.id;
          return (
            <div key={p.id} className="rounded-xl border border-indigo-950/10 bg-white p-3 text-xs text-indigo-950 shadow-sm">
              <div className="flex items-center justify-between border-b border-indigo-950/10 pb-1.5">
                <span className="font-semibold uppercase tracking-wider text-indigo-950/70">
                  {p.method.replace("_", " ")}
                </span>
                <div className="flex items-center gap-2">
                  <span className={`rounded-full px-2 py-0.5 text-[0.65rem] font-semibold ${
                    p.status === "success"
                      ? "bg-moss/10 text-moss"
                      : p.status === "pending"
                      ? "bg-gold-500/10 text-gold-700"
                      : "bg-rust/10 text-rust"
                  }`}>
                    {p.status}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      if (isEditing) {
                        setEditingId(null);
                        setErr(null);
                      } else {
                        setEditingId(p.id);
                        setNextStatus((ADMIN_SELECTABLE_PAYMENT_STATUSES.includes(p.status as PaymentStatus) ? p.status : "success") as PaymentStatus);
                        setNote("");
                        setErr(null);
                      }
                    }}
                    className="rounded-full border border-indigo-950/15 px-2 py-0.5 text-[0.65rem] font-medium text-indigo-950/70 hover:bg-stone-150"
                  >
                    {isEditing ? "Cancel" : "Change status"}
                  </button>
                </div>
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
                  <div className="flex justify-between gap-2">
                    <dt className="text-indigo-950/50">Ref</dt>
                    <dd className="font-mono truncate" title={p.ids.ref}>{p.ids.ref}</dd>
                  </div>
                )}
                {p.ids?.trace && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-indigo-950/50">Trace</dt>
                    <dd className="font-mono truncate" title={p.ids.trace}>{p.ids.trace}</dd>
                  </div>
                )}
                {p.ids?.receipt && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-indigo-950/50">Receipt</dt>
                    <dd className="font-mono truncate" title={p.ids.receipt}>{p.ids.receipt}</dd>
                  </div>
                )}
                {(p.bankDetails?.payer?.name ?? p.bankDetails?.payer_account_name) && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-indigo-950/50">Payer Name</dt>
                    <dd className="font-medium truncate">{p.bankDetails?.payer?.name ?? p.bankDetails?.payer_account_name}</dd>
                  </div>
                )}
                {(p.bankDetails?.payer?.number ?? p.bankDetails?.payer_account_number) && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-indigo-950/50">Payer Account</dt>
                    <dd className="font-mono">{p.bankDetails?.payer?.number ?? p.bankDetails?.payer_account_number}</dd>
                  </div>
                )}
                {(p.bankDetails?.payer?.bank ?? p.bankDetails?.payer_bank) && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-indigo-950/50">Payer Bank</dt>
                    <dd className="truncate">{p.bankDetails?.payer?.bank ?? p.bankDetails?.payer_bank}</dd>
                  </div>
                )}
              </dl>
              {p.note && (
                <p className="mt-2 border-t border-indigo-950/10 pt-1.5 text-[0.7rem] text-rust">
                  <span className="font-medium">Note:</span> {p.note}
                </p>
              )}
              {isEditing && (
                <div className="mt-3 space-y-2 border-t border-indigo-950/10 pt-3">
                  <label className="block text-[0.7rem] font-medium text-indigo-950/70">
                    New payment status
                    <select
                      value={nextStatus}
                      onChange={(e) => setNextStatus(e.target.value as PaymentStatus)}
                      disabled={saving}
                      className="mt-1 w-full rounded-xl border border-indigo-950/15 bg-white px-2.5 py-1.5 text-xs text-indigo-950"
                    >
                      {ADMIN_SELECTABLE_PAYMENT_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {PAYMENT_STATUS_LABEL[s]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block text-[0.7rem] font-medium text-indigo-950/70">
                    Reason (audit trail)
                    <input
                      type="text"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="e.g. Verified bank transfer in Paychangu dashboard"
                      disabled={saving}
                      className="mt-1 w-full rounded-xl border border-indigo-950/15 px-2.5 py-1.5 text-xs text-indigo-950"
                    />
                  </label>
                  {err && <p className="text-[0.7rem] text-rust">{err}</p>}
                  <button
                    type="button"
                    disabled={saving || note.trim().length < 3 || nextStatus === p.status}
                    onClick={() => void submitStatus(p.id)}
                    className="rounded-full bg-indigo-950 px-3.5 py-1.5 text-[0.7rem] font-medium text-ivory hover:bg-indigo-900 disabled:opacity-50"
                  >
                    {saving ? "Saving..." : "Save payment status"}
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
      {detail.paymentEvents && detail.paymentEvents.length > 0 && (
        <div className="mt-4 border-t border-indigo-950/10 pt-3">
          <p className="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-indigo-950/45">Payment Audit Trail</p>
          <ul className="mt-2 space-y-2 text-[0.7rem] text-indigo-950/80">
            {detail.paymentEvents.map((evt) => (
              <li key={evt.id} className="rounded-xl bg-white/80 px-3 py-2 border border-indigo-950/5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-indigo-950">
                    {evt.previousStatus ?? "created"} → {evt.newStatus}
                  </span>
                  <span className="text-[0.65rem] text-indigo-950/45">
                    {new Date(evt.occurredAt).toLocaleString("en-GB")}
                  </span>
                </div>
                {evt.changedByName && (
                  <p className="mt-0.5 text-[0.65rem] text-indigo-950/55">By {evt.changedByName} ({evt.source})</p>
                )}
                {evt.note && <p className="mt-0.5 text-indigo-950/70">{evt.note}</p>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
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
        const res = await fetch(`/api/orders/${order.id}?admin=1`);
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
        <OrderDetailsBlock order={order} detail={detail} />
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
        <DepositPaymentDetailsSection
          ready={ready}
          detail={detail}
          onUpdated={() => {
            onChanged();
            void (async () => {
              const res = await fetch(`/api/orders/${order.id}?admin=1`);
              if (res.ok) setDetail((await res.json()) as OrderDetail);
            })();
          }}
        />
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
  onPaymentUnlocked,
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
  onPaymentUnlocked: (paymentStatus: PaymentStatus | null, orderStatus?: CanonicalStage) => void;
}) {
  const [message, setMessage] = useState("");
  const [messageReady, setMessageReady] = useState(mode !== "edit");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [depositPaidAtInput, setDepositPaidAtInput] = useState("");
  const [unlocking, setUnlocking] = useState(false);
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const proofApproved = order.latestProofStatus === "approved";

  useEffect(() => {
    if (mode !== "edit") return;
    let cancelled = false;
    (async () => {
      const res = await fetch(`/api/orders/${order.id}?admin=1`);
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
  const paymentConfirmed = isPaymentClearedForStages(order.paymentStatus) && order.status !== "review";
  const stages = !paymentConfirmed
    ? []
    : mode === "edit"
    ? [...POST_DEPOSIT_STAGES]
    : POST_DEPOSIT_STAGES.filter((stage) => stageIndex(stage) > stageIndex(order.status));

  const unlockStages = async () => {
    if (order.paymentStatus === "settled") return;
    setUnlocking(true);
    setUnlockError(null);
    try {
      const payload: { settled: boolean; depositPaidAt?: string } = { settled: true };
      if (depositPaidAtInput.trim()) {
        const parsed = new Date(depositPaidAtInput);
        if (Number.isNaN(parsed.getTime())) {
          throw new Error("Please enter a valid deposit paid date and time.");
        }
        payload.depositPaidAt = parsed.toISOString();
      }
      const res = await fetch(`/api/admin/orders/${order.id}/unlock-stages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = (await res.json().catch(() => null)) as {
        error?: string;
        paymentStatus?: PaymentStatus;
        orderStatus?: CanonicalStage;
      } | null;
      if (!res.ok) throw new Error(body?.error ?? "Could not unlock order stages");
      onPaymentUnlocked(body?.paymentStatus ?? "settled", body?.orderStatus);
    } catch (err) {
      setUnlockError(err instanceof Error ? err.message : "Could not unlock order stages");
    } finally {
      setUnlocking(false);
    }
  };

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
        {mode === "edit" && order.paymentStatus !== "success" && (
          <div className="mt-5 rounded-2xl border border-indigo-950/10 bg-stone-150/60 px-4 py-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-indigo-950">Unlock order stages</p>
                <p className="mt-0.5 text-[0.7rem] text-indigo-950/60">
                  {order.paymentStatus === "settled"
                    ? "Payment status is Settled. Order stages are unlocked (one-way)."
                    : "Mark payment as Settled, advance pre-deposit orders to Deposit Paid, and deduct stock once."}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={order.paymentStatus === "settled"}
                disabled={unlocking || order.paymentStatus === "settled"}
                onClick={() => void unlockStages()}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition disabled:opacity-50 ${
                  order.paymentStatus === "settled" ? "bg-indigo-950" : "bg-indigo-950/20"
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${
                    order.paymentStatus === "settled" ? "translate-x-6" : "translate-x-1"
                  }`}
                />
              </button>
            </div>
            {order.paymentStatus !== "settled" && (
              <label className="mt-3 block text-[0.7rem] font-medium text-indigo-950/75">
                Deposit paid date & time (optional)
                <input
                  type="datetime-local"
                  value={depositPaidAtInput}
                  onChange={(event) => setDepositPaidAtInput(event.target.value)}
                  disabled={unlocking}
                  className="mt-1 w-full rounded-xl border border-indigo-950/15 bg-white px-2.5 py-1.5 text-xs text-indigo-950 disabled:opacity-50"
                />
                <span className="mt-1 block font-normal text-indigo-950/50">
                  Leave blank to record the current time.
                </span>
              </label>
            )}
            {unlockError && <p className="mt-2 text-[0.7rem] text-rust">{unlockError}</p>}
          </div>
        )}
        {!paymentConfirmed ? (
          <div className="mt-5 rounded-2xl border border-rust/25 bg-rust/5 p-4 text-sm text-indigo-950">
            <p className="font-medium text-rust">Order stages locked</p>
            <p className="mt-1 text-xs text-indigo-950/75">
              {mode === "edit"
                ? "Toggle \"Unlock order stages\" above to mark payment as Settled, or update the deposit payment status to Success in Order Details."
                : "This order cannot move to fulfilment stages until its deposit payment is Success or Settled. Use Edit order to unlock stages or update payment in Order Details."}
            </p>
          </div>
        ) : stages.length === 0 ? (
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
        const res = await fetch(`/api/orders/${order.id}?admin=1`);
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
        <OrderDetailsBlock order={order} detail={detail} />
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
        <DepositPaymentDetailsSection
          ready={ready}
          detail={detail}
          onUpdated={() => {
            onReviewed();
            void (async () => {
              const res = await fetch(`/api/orders/${order.id}?admin=1`);
              if (res.ok) setDetail((await res.json()) as OrderDetail);
            })();
          }}
        />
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
