"use client";

import Link from "next/link";
import { useParams, usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useCart } from "@/context/CartContext";
import { loginHref } from "@/lib/auth/safe-next";
import { formatMWK } from "@/lib/format";
import type { BalanceProofStatus, OrderDetail } from "@/lib/order-types";
import { customerStatusLabel, showsArrivalEstimate } from "@/lib/order-types";
import { StationMap, StationMapLink } from "@/components/delivery/StationMap";
import OrderFileCard from "@/components/order/OrderFileCard";
import OrderStatusBadge from "@/components/order/OrderStatusBadge";
import PaymentStatusBadge from "@/components/order/PaymentStatusBadge";
import OrderTimeline from "@/components/order/OrderTimeline";
import PaymentDetails from "@/components/order/PaymentDetails";
import { MobileMoneyForm } from "@/components/paychangu/MobileMoneyForm";
import { FileUpload } from "@/components/ui/file-upload";
import BrandLoader from "@/components/ui/BrandLoader";

export default function OrderDetailPage() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useParams<{ id: string }>();
  const { user, isPending } = useAuth();
  const { refresh: refreshCart } = useCart();
  const [ready, setReady] = useState(false);
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [proofFormKey, setProofFormKey] = useState(0);
  const [collecting, setCollecting] = useState(false);
  const [collectError, setCollectError] = useState<string | null>(null);

  useEffect(() => {
    if (isPending) return;
    if (!user) {
      router.replace(loginHref(pathname));
      return;
    }
    setReady(true);
  }, [isPending, user, router, pathname]);

  useEffect(() => {
    if (!ready || !user || !params.id) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/orders/${params.id}`);
        if (res.status === 404) {
          throw new Error("Order not found");
        }
        if (!res.ok) {
          const body = (await res.json().catch(() => null)) as { error?: string } | null;
          throw new Error(body?.error ?? "Could not load order");
        }
        const data = (await res.json()) as OrderDetail;
        if (!cancelled) setOrder(data);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load order");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [ready, user, params.id]);

  async function startOrderCharge(orderId: string, input: { channel: "mobile" | "bank"; mobile?: string }) {
    const res = await fetch(`/api/orders/${orderId}/deposit`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ channel: input.channel, mobile: input.mobile }),
    });
    const body = (await res.json().catch(() => null)) as {
      chargeId?: string;
      method?: string;
      expiresAt?: string;
      account?: { bank: string; name: string; number: string };
      error?: string;
      message?: string;
    } | null;
    if (!res.ok || !body?.chargeId) {
      throw new Error(body?.error ?? body?.message ?? "Could not start the payment");
    }
    return {
      chargeId: body.chargeId,
      method: body.method,
      expiresAt: body.expiresAt,
      account: body.account,
    };
  }

  async function reloadOrder() {
    if (!params.id) return;
    const res = await fetch(`/api/orders/${params.id}`);
    if (!res.ok) return;
    setOrder((await res.json()) as OrderDetail);
  }

  async function uploadProof(file: File) {
    if (!order) return;
    setUploading(true);
    setUploadError(null);
    try {
      const form = new FormData();
      form.set("file", file);
      const res = await fetch(`/api/orders/${order.orderNumber}/balance-proof`, { method: "POST", body: form });
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) throw new Error(body?.error ?? "Could not upload the proof of payment");
      setProofFile(null);
      setProofFormKey((key) => key + 1);
      await reloadOrder();
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Could not upload the proof of payment");
    } finally {
      setUploading(false);
    }
  }

  if (!ready || isPending || !user) {
    return <BrandLoader label="Loading order" />;
  }

  if (loading) {
    return <BrandLoader label="Loading order" />;
  }

  if (error || !order) {
    return (
      <div className="mx-auto max-w-3xl px-6 py-32 text-center">
        <p className="text-sm text-rust">{error ?? "Order not found"}</p>
        <Link href="/orders" className="mt-6 inline-flex items-center gap-2 text-sm text-indigo-950 hover:text-gold-600">
          <ArrowLeft className="h-4 w-4" /> Back to orders
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-6 py-14 lg:px-10">
      <Link href="/orders" className="inline-flex items-center gap-2 text-sm text-indigo-950/60 hover:text-gold-600">
        <ArrowLeft className="h-4 w-4" /> All orders
      </Link>
      <p className="mt-8 eyebrow text-gold-600">Order</p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <h1 className="font-display text-3xl text-indigo-950">{order.orderNumber}</h1>
        <OrderStatusBadge status={order.status} proofStatus={order.latestProofStatus} />
        <PaymentStatusBadge status={order.paymentStatus} prefix="Deposit" />
      </div>
      {order.status === "review" && (
        <section className="mt-8 rounded-2xl border border-gold-400/40 bg-gold-400/10 p-6">
          <p className="eyebrow text-gold-600">Under review</p>
          <p className="mt-2 text-sm text-indigo-950/80">
            Your deposit payment for <span className="font-mono font-medium">{order.orderNumber}</span> was received after the payment window closed and is currently under manual staff review.
          </p>
        </section>
      )}
      {(order.status === "payment_failed" || (order.status === "order_pending" && order.paymentStatus === "failed")) && (
        <section className="mt-8 rounded-2xl border border-rust/30 bg-rust/5 p-6">
          <p className="eyebrow text-rust">Payment failed</p>
          <p className="mt-2 text-sm text-indigo-950/80">
            The deposit for <span className="font-mono font-medium">{order.orderNumber}</span> was not completed. Failed payments are final for this order — you can restore these items to your cart and place a new order.
          </p>
          <button
            type="button"
            onClick={async () => {
              const res = await fetch(`/api/orders/${order.orderNumber}/retry`, { method: "POST" });
              if (res.ok) {
                await refreshCart();
                router.push("/cart");
              }
            }}
            className="mt-4 rounded-full bg-indigo-950 px-5 py-2.5 text-xs font-medium text-ivory hover:bg-indigo-900"
          >
            Try again (restore cart)
          </button>
        </section>
      )}
      {(order.status === "submitted" || (order.status === "order_pending" && order.paymentStatus !== "failed")) && (
        <section className="mt-8 rounded-2xl border border-indigo-950/10 bg-white p-6">
          <p className="eyebrow text-indigo-950/40">Deposit</p>
          {order.payments.length > 0 && !order.pendingChargeId ? (
            <div className="mt-3">
              <p className="text-sm text-indigo-950/70">
                The payment window for <span className="font-mono font-medium">{order.orderNumber}</span> has ended. Restore your items to the cart to start a fresh order.
              </p>
              <button
                type="button"
                onClick={async () => {
                  const res = await fetch(`/api/orders/${order.orderNumber}/retry`, { method: "POST" });
                  if (res.ok) {
                    await refreshCart();
                    router.push("/cart");
                  }
                }}
                className="mt-4 rounded-full bg-indigo-950 px-5 py-2.5 text-xs font-medium text-ivory hover:bg-indigo-900"
              >
                Try again (restore cart)
              </button>
            </div>
          ) : (
            <MobileMoneyForm
              payLabel="Pay deposit"
              reassurance={`25% Deposit ${formatMWK(order.depositMwk)}`}
              fieldId="order-deposit-mobile"
              resumeChargeId={order.pendingChargeId}
              orderNumber={order.orderNumber}
              exactAmountMwk={order.depositMwk}
              startCharge={(input) => startOrderCharge(order.orderNumber, input)}
              onSuccess={() => router.push(`/orders/${order.orderNumber}/confirmation`)}
              onCancel={() => router.push("/orders")}
              onRetryNewOrder={async () => {
                const res = await fetch(`/api/orders/${order.orderNumber}/retry`, { method: "POST" });
                if (res.ok) {
                  await refreshCart();
                  router.push("/cart");
                }
              }}
            />
          )}
        </section>
      )}
      {(order.customer?.name || user.name) && (
        <p className="mt-2 text-sm text-indigo-950/70">
          {order.customer?.name ?? user.name}
          <span className="text-indigo-950/40"> · {order.customer?.email ?? user.email}</span>
        </p>
      )}
      <p className="mt-2 text-sm text-indigo-950/50">
        Placed {new Date(order.createdAt).toLocaleString("en-GB")} · {customerStatusLabel(order.status, order.latestProofStatus)}
      </p>

      <section className="mt-10 rounded-2xl border border-indigo-950/10 bg-white p-6">
        <p className="eyebrow text-indigo-950/40">Items</p>
        <ul className="mt-4 divide-y divide-indigo-950/5">
          {order.lines.map((line) => (
            <li key={line.productId} className="flex items-start justify-between gap-4 py-4">
              <div>
                <Link href={`/products/${line.slug}`} className="text-sm text-indigo-950 hover:text-gold-600">
                  {line.name}
                </Link>
                <p className="mt-1 text-xs text-indigo-950/50">Qty {line.quantity}</p>
              </div>
              <p className="font-mono text-sm text-indigo-950">{formatMWK(line.unitPriceMwk * line.quantity)}</p>
            </li>
          ))}
        </ul>
        <div className="mt-4 space-y-2 border-t border-indigo-950/10 pt-4 text-sm">
          <div className="flex justify-between">
            <span className="text-indigo-950/60">Merchandise</span>
            <span className="font-mono text-indigo-950">{formatMWK(order.totalMwk)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-indigo-950/60">Deposit</span>
            <span className="font-mono text-indigo-950">{formatMWK(order.depositMwk)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-indigo-950/60">Balance</span>
            <span className="font-mono text-indigo-950">{formatMWK(order.balanceMwk)}</span>
          </div>
        </div>
      </section>

      <section className="mt-6 rounded-2xl border border-indigo-950/10 bg-white p-6">
        <p className="eyebrow text-indigo-950/40">Stage history</p>
        <div className="mt-4">
          <OrderTimeline events={order.events} proof={order.latestProof} orderStatus={order.status} />
        </div>
      </section>

      {(order.status === "awaiting_balance" || order.status === "review_pop" || order.latestProof || order.popDeclineNote) && (
        <section className="mt-6 rounded-2xl border border-indigo-950/10 bg-white p-6">
          <div className="flex items-center justify-between gap-3">
            <p className="eyebrow text-indigo-950/40">Balance payment</p>
            <ProofTag
              status={
                order.latestProof?.status ?? (order.popDeclineNote ? "declined" : null)
              }
            />
          </div>
          <div className="mt-4 flex justify-between text-sm">
            <span className="text-indigo-950/60">Balance</span>
            <span className="font-mono text-indigo-950">{formatMWK(order.balanceMwk)}</span>
          </div>
          {order.popDeclineNote && order.latestProof?.status !== "approved" && order.latestProof?.status !== "pending" && (
            <p className="mt-4 rounded-2xl bg-rust/10 px-4 py-3 text-sm text-rust">{order.popDeclineNote}</p>
          )}
          {order.latestProof?.status === "pending" && (
            <p className="mt-4 text-sm text-indigo-950/70">Your proof of payment is waiting for review.</p>
          )}
          {order.latestProof?.status === "approved" && (
            <p className="mt-4 text-sm text-indigo-950/70">
              {order.latestProof.note ? `Approved. ${order.latestProof.note}` : "Your proof of payment was approved."}
            </p>
          )}
          {order.latestProof?.imageUrl && (
            <div className="mt-4">
              <OrderFileCard
                orderKey={order.orderNumber}
                kind="proof"
                title="Proof of payment"
                imageUrl={order.latestProof.imageUrl}
              />
            </div>
          )}
          {((order.status === "awaiting_balance" || order.status === "review_pop") &&
            order.latestProof?.status !== "pending" &&
            order.latestProof?.status !== "approved") && (
            <div className="mt-4">
              <PaymentDetails />
              <div className="mt-4">
                <FileUpload
                  key={proofFormKey}
                  maxFiles={1}
                  onChange={(files) => setProofFile(files[0] ?? null)}
                />
                <button
                  type="button"
                  disabled={uploading || !proofFile}
                  onClick={() => {
                    if (proofFile) void uploadProof(proofFile);
                  }}
                  className="mt-4 rounded-full bg-indigo-950 px-5 py-2.5 text-sm text-ivory disabled:opacity-50"
                >
                  {uploading ? "Uploading…" : order.popDeclineNote ? "Upload another proof" : "Upload proof"}
                </button>
                {uploadError && <p className="mt-3 text-sm text-rust">{uploadError}</p>}
              </div>
            </div>
          )}
        </section>
      )}

      {showsArrivalEstimate(order.status) && order.estimatedReadyAt && (
        <section className="mt-6 rounded-2xl border border-indigo-950/10 bg-white p-6">
          <p className="eyebrow text-indigo-950/40">Estimated arrival</p>
          <p className="mt-3 font-display text-lg text-indigo-950">
            {new Date(order.estimatedReadyAt).toLocaleDateString("en-GB", {
              day: "numeric",
              month: "long",
              year: "numeric",
            })}
          </p>
        </section>
      )}

      {(order.collectionImageUrl || order.status === "ready_for_collection") && (
        <section className="mt-6 rounded-2xl border border-indigo-950/10 bg-white p-6">
          <p className="eyebrow text-indigo-950/40">Collection</p>
          {order.collectionImageUrl && (
            <div className="mt-4">
              <OrderFileCard
                orderKey={order.orderNumber}
                kind="collection"
                title="Collection photo"
                imageUrl={order.collectionImageUrl}
              />
            </div>
          )}
          {order.status === "ready_for_collection" && (
            <div className="mt-4">
              <button
                type="button"
                disabled={collecting}
                onClick={() => {
                  setCollecting(true);
                  setCollectError(null);
                  void (async () => {
                    try {
                      const res = await fetch(`/api/orders/${order.orderNumber}/collected`, { method: "POST" });
                      const body = (await res.json().catch(() => null)) as OrderDetail & { error?: string };
                      if (!res.ok) throw new Error(body?.error ?? "Could not mark this order collected");
                      setOrder(body);
                    } catch (err) {
                      setCollectError(err instanceof Error ? err.message : "Could not mark this order collected");
                    } finally {
                      setCollecting(false);
                    }
                  })();
                }}
                className="rounded-full bg-indigo-950 px-5 py-2.5 text-sm text-ivory disabled:opacity-50"
              >
                Collected
              </button>
              {collectError && <p className="mt-3 text-sm text-rust">{collectError}</p>}
            </div>
          )}
        </section>
      )}

      <section className="mt-6 rounded-2xl border border-indigo-950/10 bg-white p-6">
        <p className="eyebrow text-indigo-950/40">Collection station</p>
        <p className="mt-3 font-display text-lg text-indigo-950">{order.deliveryStation.district}</p>
        <p className="mt-1 text-sm text-indigo-950/70">{order.deliveryStation.address}</p>
        <p className="mt-1 text-sm text-indigo-950/60">Phone: {order.deliveryStation.phone}</p>
        <div className="mt-4 overflow-hidden rounded-2xl border border-indigo-950/10">
          <StationMap
            mapsUrl={order.deliveryStation.mapsUrl}
            label={`${order.deliveryStation.address}, ${order.deliveryStation.district}`}
          />
        </div>
        <StationMapLink
          mapsUrl={order.deliveryStation.mapsUrl}
          className="mt-3 inline-block text-sm text-gold-700 hover:text-gold-600"
        />
        <p className="mt-3 text-xs text-indigo-950/40">Collection district: {order.district}</p>
      </section>
    </div>
  );
}

function ProofTag({ status }: { status: BalanceProofStatus | null }) {
  if (!status) return null;
  const label = status === "approved" ? "Approved" : status === "declined" ? "Declined" : "Pending";
  const tone =
    status === "approved"
      ? "bg-emerald-100 text-emerald-800"
      : status === "declined"
        ? "bg-rust/10 text-rust"
        : "bg-gold-500/15 text-gold-700";
  return <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${tone}`}>{label}</span>;
}
