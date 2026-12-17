"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, ClipboardList } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { loginHref } from "@/lib/auth/safe-next";
import { formatMWK } from "@/lib/format";
import { customerStatusLabel, type OrderSummary } from "@/lib/order-types";
import OrderStatusBadge from "@/components/order/OrderStatusBadge";
import PaymentStatusBadge from "@/components/order/PaymentStatusBadge";
import BrandLoader from "@/components/ui/BrandLoader";
import { GooeyInput } from "@/components/ui/gooey-input";
import { PillSelect } from "@/components/ui/PillSelect";

function AccountBack() {
  return (
    <Link href="/account" className="inline-flex items-center gap-2 text-sm text-indigo-950/60 hover:text-gold-600">
      <ArrowLeft className="h-4 w-4" /> Your account
    </Link>
  );
}

export default function OrdersPage() {
  const router = useRouter();
  const pathname = usePathname();
  const { user, isPending } = useAuth();
  const [ready, setReady] = useState(false);
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "pending">("all");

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

  const visibleOrders = useMemo(() => {
    const q = query.trim().toLowerCase();
    return orders.filter((order) => {
      const isPending = order.status === "order_pending" || order.status === "submitted" || order.status === "payment_failed";
      if (statusFilter === "active" && isPending) return false;
      if (statusFilter === "pending" && !isPending) return false;
      if (!q) return true;
      const hay = [
        order.orderNumber,
        order.district,
        customerStatusLabel(order.status, order.latestProofStatus),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [orders, query, statusFilter]);

  if (!ready || isPending || !user || loading) {
    return <BrandLoader label="Loading orders" />;
  }

  if (error) {
    return (
      <div className="mx-auto max-w-3xl px-6 py-14 lg:px-10">
        <AccountBack />
        <p className="mt-8 text-sm text-rust">{error}</p>
      </div>
    );
  }

  if (orders.length === 0) {
    return (
      <div className="mx-auto max-w-3xl px-6 py-14 lg:px-10">
        <AccountBack />
        <div className="mt-16 flex flex-col items-center text-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-stone-150">
            <ClipboardList className="h-6 w-6 text-indigo-950/40" />
          </span>
          <h1 className="mt-6 font-display text-3xl text-indigo-950">No orders yet</h1>
          <p className="mt-2 text-indigo-950/50">When you check out, your orders will show up here.</p>
          <Link href="/products" className="mt-8 inline-flex items-center gap-2 rounded-full bg-indigo-950 px-7 py-3.5 text-sm font-medium text-ivory hover:bg-indigo-900">
            Enter the showroom <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-6 py-14 lg:px-10">
      <AccountBack />
      <div className="mt-8 flex flex-col items-start gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow text-gold-600">Account</p>
          <h1 className="mt-3 font-display text-4xl text-indigo-950">Your orders · {orders.length}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <PillSelect
            id="customer-orders-filter"
            ariaLabel="Filter orders"
            value={statusFilter}
            onChange={(value) => setStatusFilter(value as "all" | "active" | "pending")}
            options={[
              { value: "all", label: "All orders" },
              { value: "active", label: "Confirmed & active" },
              { value: "pending", label: "Order Pending" },
            ]}
          />
          <GooeyInput
            placeholder="Search..."
            value={query}
            onValueChange={setQuery}
            expandedWidth={168}
          />
        </div>
      </div>

      {visibleOrders.length === 0 ? (
        <p className="mt-10 rounded-3xl border border-indigo-950/10 bg-white px-6 py-12 text-center text-sm text-indigo-950/50">
          No orders match that search.
        </p>
      ) : (
      <ul className="mt-10 space-y-5">
        {visibleOrders.map((o) => (
          <li key={o.id} className="overflow-hidden rounded-3xl border border-indigo-950/10 bg-white">
            <div className="flex flex-wrap items-center justify-between gap-4 px-6 py-5">
              <div>
                <p className="font-mono text-sm text-indigo-950">{o.orderNumber}</p>
                <p className="mt-1 text-xs text-indigo-950/50">
                  {new Date(o.createdAt).toLocaleDateString("en-GB")} · Items ({o.itemCount}) · Collect in {o.district}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <OrderStatusBadge status={o.status} proofStatus={o.latestProofStatus} />
                <PaymentStatusBadge status={o.paymentStatus} prefix="Deposit" />
                <p className="font-mono text-sm text-indigo-950">{formatMWK(o.totalMwk)}</p>
                <Link
                  href={`/orders/${o.orderNumber}`}
                  className="inline-flex items-center gap-1 text-sm text-indigo-950 hover:text-gold-600"
                >
                  Open <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
          </li>
        ))}
      </ul>
      )}
    </div>
  );
}
