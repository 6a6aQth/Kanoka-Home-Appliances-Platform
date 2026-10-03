"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ArrowRight, ClipboardList } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { loginHref } from "@/lib/auth/safe-next";
import { formatMWK } from "@/lib/format";
import { isRemoteImageSrc } from "@/lib/product-image";
import { ORDER_STATUS_LABEL, type OrderSummary } from "@/lib/order-types";
import OrderStatusBadge from "@/components/order/OrderStatusBadge";
import BrandLoader from "@/components/ui/BrandLoader";
import { GooeyInput } from "@/components/ui/gooey-input";

export default function OrdersPage() {
  const router = useRouter();
  const pathname = usePathname();
  const { user, isPending } = useAuth();
  const [ready, setReady] = useState(false);
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");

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
    if (!q) return orders;
    return orders.filter((order) => {
      const hay = [
        order.orderNumber,
        order.district,
        ORDER_STATUS_LABEL[order.status],
        ...(order.previews ?? []).map((line) => line.name),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [orders, query]);

  if (!ready || isPending || !user || loading) {
    return <BrandLoader label="Loading orders" />;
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
    <div className="mx-auto max-w-3xl px-6 py-14 lg:px-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow text-gold-600">Account</p>
          <h1 className="mt-3 font-display text-4xl text-indigo-950">Your orders · {orders.length}</h1>
        </div>
        <GooeyInput
          placeholder="Search..."
          value={query}
          onValueChange={setQuery}
          expandedWidth={168}
        />
      </div>

      {visibleOrders.length === 0 ? (
        <p className="mt-10 rounded-3xl border border-indigo-950/10 bg-white px-6 py-12 text-center text-sm text-indigo-950/50">
          No orders match that search.
        </p>
      ) : (
      <ul className="mt-10 space-y-5">
        {visibleOrders.map((o) => (
          <li key={o.id} className="overflow-hidden rounded-3xl border border-indigo-950/10 bg-white">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-indigo-950/10 px-6 py-5">
              <div>
                <p className="font-mono text-sm text-indigo-950">{o.orderNumber}</p>
                <p className="mt-1 text-xs text-indigo-950/50">
                  {new Date(o.createdAt).toLocaleDateString("en-GB")} · {o.itemCount} {o.itemCount === 1 ? "item" : "items"} · Collect in {o.district}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-4">
                <OrderStatusBadge status={o.status} />
                <p className="font-mono text-sm text-indigo-950">{formatMWK(o.totalMwk)}</p>
                <Link
                  href={`/orders/${o.orderNumber}`}
                  className="inline-flex items-center gap-1 text-sm text-indigo-950 hover:text-gold-600"
                >
                  Open <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
            {(o.previews ?? []).length > 0 && (
              <ul className="grid gap-3 p-4 sm:grid-cols-2">
                {(o.previews ?? []).map((line) => (
                  <li key={`${o.id}-${line.name}`} className="flex items-center gap-3 rounded-2xl bg-ivory p-3">
                    <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-white">
                      {line.imageUrl ? (
                        <Image
                          src={line.imageUrl}
                          alt=""
                          fill
                          className="object-contain"
                          sizes="64px"
                          unoptimized={isRemoteImageSrc(line.imageUrl)}
                        />
                      ) : null}
                    </div>
                    <div className="min-w-0">
                      <p className="line-clamp-2 text-sm text-indigo-950">{line.name}</p>
                      <p className="mt-1 text-xs text-indigo-950/50">Qty {line.quantity}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
      )}
      <Link href="/products" className="mt-8 inline-flex items-center gap-2 text-sm text-indigo-950 hover:text-gold-600">
        Continue in the showroom <ArrowRight className="h-4 w-4" />
      </Link>
    </div>
  );
}
