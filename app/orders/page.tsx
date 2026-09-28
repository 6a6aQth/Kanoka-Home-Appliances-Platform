"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowRight, ClipboardList } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { loginHref } from "@/lib/auth/safe-next";
import { formatMWK } from "@/lib/format";
import { showsArrivalEstimate, type OrderSummary } from "@/lib/order-types";
import OrderStatusBadge from "@/components/order/OrderStatusBadge";

export default function OrdersPage() {
  const router = useRouter();
  const pathname = usePathname();
  const { user, isPending } = useAuth();
  const [ready, setReady] = useState(false);
  const [orders, setOrders] = useState<OrderSummary[]>([]);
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
    if (!ready || !user) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch("/api/orders");
        if (!res.ok) {
          const body = (await res.json().catch(() => null)) as { error?: string } | null;
          throw new Error(body?.error ?? "Could not load orders");
        }
        const data = (await res.json()) as { orders: OrderSummary[] };
        if (!cancelled) setOrders(data.orders);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load orders");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [ready, user]);

  if (!ready || isPending || !user) {
    return (
      <div className="mx-auto max-w-7xl px-6 py-32 text-center text-sm text-indigo-950/50">Loading orders…</div>
    );
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-6 py-32 text-center text-sm text-indigo-950/50">Loading orders…</div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto max-w-7xl px-6 py-32 text-center">
        <p className="text-sm text-rust">{error}</p>
      </div>
    );
  }

  if (orders.length === 0) {
    return (
      <div className="mx-auto flex max-w-7xl flex-col items-center px-6 py-32 text-center">
        <span className="flex h-16 w-16 items-center justify-center rounded-full bg-stone-150">
          <ClipboardList className="h-6 w-6 text-indigo-950/40" />
        </span>
        <h1 className="mt-6 font-display text-3xl text-indigo-950">No orders yet</h1>
        <p className="mt-2 text-indigo-950/50">When you check out, your orders will show up here.</p>
        <Link href="/products" className="mt-8 inline-flex items-center gap-2 rounded-full bg-indigo-950 px-7 py-3.5 text-sm font-medium text-ivory hover:bg-indigo-900">
          Enter the showroom <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-6 py-14 lg:px-10">
      <p className="eyebrow text-gold-600">Account</p>
      <h1 className="mt-3 font-display text-4xl text-indigo-950">Your orders · {orders.length}</h1>

      <div className="mt-12 overflow-x-auto rounded-2xl border border-indigo-950/10 bg-white">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-indigo-950/10 text-left text-xs text-indigo-950/40">
              <th className="px-6 py-4 font-medium">Order</th>
              <th className="px-6 py-4 font-medium">Name</th>
              <th className="px-6 py-4 font-medium">Date</th>
              <th className="px-6 py-4 font-medium">District</th>
              <th className="px-6 py-4 font-medium">Items</th>
              <th className="px-6 py-4 font-medium">Total</th>
              <th className="px-6 py-4 font-medium">Status</th>
              <th className="px-6 py-4 font-medium">Estimate</th>
            </tr>
          </thead>
          <tbody>
            {orders.map((o) => (
              <tr key={o.id} className="border-b border-indigo-950/5 last:border-0">
                <td className="px-6 py-4 font-mono text-xs text-indigo-950">
                  <Link href={`/orders/${o.id}`} className="hover:text-gold-600">
                    {o.id.slice(0, 8)}…
                  </Link>
                </td>
                <td className="px-6 py-4 text-indigo-950">
                  <p>{o.customer?.name ?? user.name}</p>
                  <p className="text-xs text-indigo-950/40">{o.customer?.email ?? user.email}</p>
                </td>
                <td className="px-6 py-4 text-indigo-950/50">{new Date(o.createdAt).toLocaleDateString("en-GB")}</td>
                <td className="px-6 py-4 text-indigo-950/60">{o.district}</td>
                <td className="px-6 py-4 text-indigo-950/60">{o.itemCount}</td>
                <td className="px-6 py-4 font-mono text-indigo-950">{formatMWK(o.totalMwk)}</td>
                <td className="px-6 py-4">
                  <OrderStatusBadge status={o.status} />
                </td>
                <td className="px-6 py-4 text-indigo-950/60">
                  {showsArrivalEstimate(o.status) && o.estimatedReadyAt
                    ? new Date(o.estimatedReadyAt).toLocaleDateString("en-GB")
                    : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
