"use client";

import Link from "next/link";
import { useParams, usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { loginHref } from "@/lib/auth/safe-next";
import { formatMWK } from "@/lib/format";
import type { OrderDetail } from "@/lib/order-types";
import { ORDER_STATUS_LABEL, showsArrivalEstimate } from "@/lib/order-types";
import { StationMap, StationMapLink } from "@/components/delivery/StationMap";
import OrderStatusBadge from "@/components/order/OrderStatusBadge";
import OrderTimeline from "@/components/order/OrderTimeline";
import { MobileMoneyForm } from "@/components/paychangu/MobileMoneyForm";

export default function OrderDetailPage() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useParams<{ id: string }>();
  const { user, isPending } = useAuth();
  const [ready, setReady] = useState(false);
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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

  async function startOrderCharge(
    orderId: string,
    kind: "deposit" | "balance",
    input: { mobile: string }
  ) {
    const res = await fetch(`/api/orders/${orderId}/${kind}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mobile: input.mobile }),
    });
    const body = (await res.json().catch(() => null)) as { chargeId?: string; error?: string; message?: string } | null;
    if (!res.ok || !body?.chargeId) {
      throw new Error(body?.error ?? body?.message ?? "Could not start the payment");
    }
    return { chargeId: body.chargeId };
  }

  async function reloadOrder() {
    if (!params.id) return;
    const res = await fetch(`/api/orders/${params.id}`);
    if (!res.ok) return;
    setOrder((await res.json()) as OrderDetail);
  }

  if (!ready || isPending || !user) {
    return (
      <div className="mx-auto max-w-7xl px-6 py-32 text-center text-sm text-indigo-950/50">Loading order…</div>
    );
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-6 py-32 text-center text-sm text-indigo-950/50">Loading order…</div>
    );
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
        <OrderStatusBadge status={order.status} />
      </div>
      {(order.status === "submitted" || order.status === "payment_failed") && (
        <section className="mt-8 rounded-2xl border border-indigo-950/10 bg-white p-6">
          <p className="eyebrow text-indigo-950/40">Deposit</p>
          <MobileMoneyForm
            payLabel="Pay deposit"
            reassurance={`20% Deposit ${formatMWK(order.depositMwk)}`}
            fieldId="order-deposit-mobile"
            resumeChargeId={order.pendingChargeId}
            startCharge={(input) => startOrderCharge(order.orderNumber, "deposit", input)}
            onSuccess={() => router.push(`/orders/${order.orderNumber}/confirmation`)}
            onCancel={() => router.push("/orders")}
          />
        </section>
      )}
      {(order.customer?.name || user.name) && (
        <p className="mt-2 text-sm text-indigo-950/70">
          {order.customer?.name ?? user.name}
          <span className="text-indigo-950/40"> · {order.customer?.email ?? user.email}</span>
        </p>
      )}
      <p className="mt-2 text-sm text-indigo-950/50">
        Placed {new Date(order.createdAt).toLocaleString("en-GB")} · {ORDER_STATUS_LABEL[order.status]}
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
        {order.status === "awaiting_balance" && !order.balancePaid && order.balanceMwk > 0 && (
          <div className="mt-6">
            <MobileMoneyForm
              payLabel="Pay balance"
              fieldId="order-balance-mobile"
              resumeChargeId={order.pendingChargeId}
              startCharge={(input) => startOrderCharge(order.orderNumber, "balance", input)}
              onSuccess={() => void reloadOrder()}
              onCancel={() => router.push("/orders")}
            />
          </div>
        )}
        {order.balancePaid && (
          <p className="mt-4 text-sm text-moss">Balance paid. Collection follows once the pickup photo is attached.</p>
        )}
      </section>

      <section className="mt-6 rounded-2xl border border-indigo-950/10 bg-white p-6">
        <p className="eyebrow text-indigo-950/40">Stage history</p>
        <div className="mt-4">
          <OrderTimeline events={order.events} />
        </div>
      </section>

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

      {order.status === "ready_for_collection" && order.collectionImageUrl && (
        <section className="mt-6 rounded-2xl border border-indigo-950/10 bg-white p-6">
          <p className="eyebrow text-indigo-950/40">Pickup photo</p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={order.collectionImageUrl}
            alt="Appliance ready for collection"
            className="mt-4 max-h-80 w-full rounded-xl object-contain"
          />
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
