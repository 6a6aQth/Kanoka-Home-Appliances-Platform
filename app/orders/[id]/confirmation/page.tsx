"use client";

import Link from "next/link";
import { useParams, usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import useSWR from "swr";
import { ArrowLeft, CheckCircle2, CircleAlert, LoaderCircle } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { loginHref } from "@/lib/auth/safe-next";
import { formatMWK } from "@/lib/format";
import type { OrderDetail } from "@/lib/order-types";
import { ORDER_STATUS_LABEL } from "@/lib/order-types";
import OrderStatusBadge from "@/components/order/OrderStatusBadge";
import CheckoutOverlay from "@/components/checkout/CheckoutOverlay";

async function fetchOrder(url: string): Promise<OrderDetail> {
  const res = await fetch(url);
  if (res.status === 404) throw new Error("Order not found");
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error ?? "Could not load order");
  }
  return (await res.json()) as OrderDetail;
}

export default function OrderConfirmationPage() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useParams<{ id: string }>();
  const { user, isPending } = useAuth();
  const [ready, setReady] = useState(false);
  const [confirmError, setConfirmError] = useState<string | null>(null);

  useEffect(() => {
    if (isPending) return;
    if (user) {
      setReady(true);
      return;
    }
    const wait = window.setTimeout(() => {
      router.replace(loginHref(pathname));
    }, 2500);
    return () => window.clearTimeout(wait);
  }, [isPending, user, router, pathname]);

  const orderId = params.id;
  const { data: order, error, isLoading, mutate } = useSWR(
    ready && user && orderId ? `/api/orders/${orderId}` : null,
    fetchOrder,
    {
      refreshInterval: (current) => {
        if (!current || current.status === "awaiting_payment") return 2000;
        return 0;
      },
      revalidateOnFocus: true,
      errorRetryCount: 3,
    }
  );

  const awaiting = !order || order.status === "awaiting_payment";

  useEffect(() => {
    if (!ready || !user || !orderId || !awaiting) return;
    let cancelled = false;
    let ticks = 0;

    const confirm = () => {
      void fetch(`/api/orders/${orderId}/confirm-payment`, { method: "POST" }).then(async (res) => {
        if (!res.ok) {
          const body = (await res.json().catch(() => null)) as { error?: string } | null;
          if (!cancelled) {
            setConfirmError(body?.error ?? `Could not confirm payment (${res.status})`);
          }
        }
        if (!cancelled) void mutate();
      });
    };

    confirm();
    const interval = window.setInterval(() => {
      ticks += 1;
      if (ticks % 3 === 0) confirm();
    }, 2000);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [ready, user, orderId, awaiting, mutate]);

  if (!ready || isPending || !user) {
    return (
      <CheckoutOverlay
        title="Returning from Paychangu"
        detail="Restoring your account and confirming the payment. Stay on this page."
      />
    );
  }

  if (error) {
    return (
      <div className="mx-auto max-w-3xl px-6 py-32 text-center">
        <p className="text-sm text-rust">{error instanceof Error ? error.message : "Order not found"}</p>
        <Link href="/orders" className="mt-6 inline-flex items-center gap-2 text-sm text-indigo-950 hover:text-gold-600">
          <ArrowLeft className="h-4 w-4" /> Back to orders
        </Link>
      </div>
    );
  }

  if (isLoading || !order) {
    return (
      <CheckoutOverlay
        title="Confirming payment"
        detail="Checking Paychangu and updating your order. This can take a few seconds."
      />
    );
  }

  const pending = order.status === "awaiting_payment";
  const failed = order.status === "payment_failed";
  const paid =
    order.status === "processing" || order.status === "dispatched" || order.status === "delivered";

  return (
    <div className="mx-auto max-w-3xl px-6 py-14 lg:px-10">
      <Link href="/orders" className="inline-flex items-center gap-2 text-sm text-indigo-950/60 hover:text-gold-600">
        <ArrowLeft className="h-4 w-4" /> All orders
      </Link>

      <div className="mt-8 flex items-start gap-3">
        {pending && <LoaderCircle className="mt-1 h-6 w-6 animate-spin text-gold-600" />}
        {paid && <CheckCircle2 className="mt-1 h-6 w-6 text-moss" />}
        {failed && <CircleAlert className="mt-1 h-6 w-6 text-rust" />}
        <div>
          <p className="eyebrow text-gold-600">Payment</p>
          <h1 className="mt-2 font-display text-3xl text-indigo-950">
            {pending && "Confirming your payment"}
            {paid && "Order confirmed"}
            {failed && "Payment failed"}
          </h1>
          <div className="mt-3">
            <OrderStatusBadge status={order.status} />
          </div>
          <p className="mt-3 text-sm text-indigo-950/60">
            {pending &&
              "Paychangu is confirming the charge. This page updates when the order leaves awaiting payment."}
            {paid && `${ORDER_STATUS_LABEL[order.status]}. A confirmation email will follow once that is wired (10.2).`}
            {failed && "The charge did not complete. You can add items again and retry checkout."}
          </p>
          {pending && confirmError && <p className="mt-3 text-sm text-rust">{confirmError}</p>}
        </div>
      </div>

      <section className="mt-10 rounded-2xl border border-indigo-950/10 bg-white p-6">
        <p className="eyebrow text-indigo-950/40">Order {order.id.slice(0, 8)}</p>
        {(order.customer?.name || user.name) && (
          <p className="mt-2 text-sm text-indigo-950/70">
            {order.customer?.name ?? user.name}
            <span className="text-indigo-950/40"> · {order.customer?.email ?? user.email}</span>
          </p>
        )}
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
        <div className="mt-4 flex justify-between border-t border-indigo-950/10 pt-4">
          <span className="text-sm text-indigo-950/60">Total charged</span>
          <span className="font-mono text-indigo-950">{formatMWK(order.totalMwk)}</span>
        </div>
      </section>

      <div className="mt-8 flex flex-wrap gap-3">
        {failed && (
          <Link
            href="/cart"
            className="inline-flex rounded-full bg-indigo-950 px-6 py-3 text-sm font-medium text-ivory hover:bg-indigo-900"
          >
            Return to cart
          </Link>
        )}
        {paid && (
          <Link
            href={`/orders/${order.id}`}
            className="inline-flex rounded-full bg-indigo-950 px-6 py-3 text-sm font-medium text-ivory hover:bg-indigo-900"
          >
            View order
          </Link>
        )}
      </div>
    </div>
  );
}
