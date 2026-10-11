"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import type { CustomerDetail, CustomerReviewRow } from "@/lib/customers";
import { formatMWK } from "@/lib/format";
import { ORDER_STATUS_LABEL } from "@/lib/order-types";
import BrandLoader from "@/components/ui/BrandLoader";

export default function DashboardCustomerPage() {
  const params = useParams<{ id: string }>();
  const customerId = params.id;
  const [detail, setDetail] = useState<CustomerDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/customers/${customerId}`);
        const body = (await res.json().catch(() => null)) as (CustomerDetail & { error?: string }) | null;
        if (!res.ok) throw new Error(body?.error ?? "Could not load this customer");
        if (!cancelled && body) setDetail(body);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load this customer");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [customerId]);

  async function setBlocked(review: CustomerReviewRow, blocked: boolean) {
    setPendingId(review.id);
    setError(null);
    try {
      const res = await fetch(`/api/reviews/${review.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ blocked }),
      });
      const body = (await res.json().catch(() => null)) as { error?: string; review?: { blocked: boolean } } | null;
      if (!res.ok) throw new Error(body?.error ?? "Could not update this review");
      setDetail((current) => {
        if (!current) return current;
        return {
          ...current,
          reviews: current.reviews.map((row) =>
            row.id === review.id ? { ...row, blocked: body?.review?.blocked ?? blocked } : row
          ),
        };
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update this review");
    } finally {
      setPendingId(null);
    }
  }

  return (
    <div className="px-4 py-8 sm:px-8 sm:py-10">
      <Link href="/dashboard/customers" className="text-sm text-indigo-950/50 hover:text-indigo-950">
        All customers
      </Link>
      {loading && <BrandLoader compact label="Loading customer" />}
      {error && <p className="mt-4 text-sm text-rust">{error}</p>}
      {detail && (
        <>
          <p className="eyebrow mt-6 text-gold-600">Customer</p>
          <h1 className="mt-3 font-display text-3xl text-indigo-950">{detail.customer.name}</h1>
          <p className="mt-1 text-sm text-indigo-950/60">
            {detail.customer.email}
            {detail.customer.district ? ` · ${detail.customer.district}` : ""}
            {" · Joined "}
            {new Date(detail.customer.createdAt).toLocaleDateString("en-GB")}
          </p>

          <section className="mt-10">
            <h2 className="font-display text-xl text-indigo-950">Orders</h2>
            <div className="mt-4 overflow-x-auto rounded-2xl border border-indigo-950/10 bg-white">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-indigo-950/10 text-left text-xs text-indigo-950/40">
                    <th className="px-6 py-4 font-medium">Order</th>
                    <th className="px-6 py-4 font-medium">Placed</th>
                    <th className="px-6 py-4 font-medium">District</th>
                    <th className="px-6 py-4 font-medium">Status</th>
                    <th className="px-6 py-4 font-medium">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {detail.orders.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-6 py-10 text-center text-indigo-950/50">
                        No orders.
                      </td>
                    </tr>
                  )}
                  {detail.orders.map((order) => (
                    <tr key={order.id} className="border-b border-indigo-950/5 last:border-0">
                      <td className="px-6 py-4 font-mono text-xs text-indigo-950">{order.orderNumber}</td>
                      <td className="px-6 py-4 text-indigo-950/50">
                        {new Date(order.createdAt).toLocaleDateString("en-GB")}
                      </td>
                      <td className="px-6 py-4 text-indigo-950/60">{order.district}</td>
                      <td className="px-6 py-4 text-indigo-950">{ORDER_STATUS_LABEL[order.status]}</td>
                      <td className="px-6 py-4 font-mono text-xs text-indigo-950">{formatMWK(order.totalMwk)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="mt-10">
            <h2 className="font-display text-xl text-indigo-950">Warranty registrations</h2>
            <div className="mt-4 overflow-x-auto rounded-2xl border border-indigo-950/10 bg-white">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-indigo-950/10 text-left text-xs text-indigo-950/40">
                    <th className="px-6 py-4 font-medium">Registered</th>
                    <th className="px-6 py-4 font-medium">Order</th>
                    <th className="px-6 py-4 font-medium">Product</th>
                    <th className="px-6 py-4 font-medium">Serial</th>
                    <th className="px-6 py-4 font-medium">Collection date</th>
                  </tr>
                </thead>
                <tbody>
                  {detail.warranties.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-6 py-10 text-center text-indigo-950/50">
                        No warranty registrations.
                      </td>
                    </tr>
                  )}
                  {detail.warranties.map((row) => (
                    <tr key={row.id} className="border-b border-indigo-950/5 last:border-0">
                      <td className="px-6 py-4 text-indigo-950/50">
                        {new Date(row.registeredAt).toLocaleDateString("en-GB")}
                      </td>
                      <td className="px-6 py-4 font-mono text-xs text-indigo-950">{row.orderNumber}</td>
                      <td className="px-6 py-4 text-indigo-950">{row.productName ?? "—"}</td>
                      <td className="px-6 py-4 font-mono text-xs text-indigo-950">{row.serialNumber}</td>
                      <td className="px-6 py-4 text-indigo-950/60">{row.deliveryDate}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="mt-10">
            <h2 className="font-display text-xl text-indigo-950">Reviews</h2>
            <p className="mt-1 text-sm text-indigo-950/50">Blocking hides a review from the catalogue. It stays on this account.</p>
            <div className="mt-4 space-y-3">
              {detail.reviews.length === 0 && (
                <div className="rounded-2xl border border-indigo-950/10 bg-white px-6 py-10 text-center text-sm text-indigo-950/50">
                  No reviews.
                </div>
              )}
              {detail.reviews.map((review) => (
                <article key={review.id} className="rounded-2xl border border-indigo-950/10 bg-white px-6 py-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-sm text-indigo-950">{review.productName}</p>
                      <p className="mt-1 text-xs text-indigo-950/40">
                        {review.rating} / 5 · {new Date(review.createdAt).toLocaleDateString("en-GB")}
                        {review.blocked ? " · Hidden from the catalogue" : ""}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={pendingId === review.id}
                      onClick={() => setBlocked(review, !review.blocked)}
                      className="rounded-full bg-indigo-950 px-4 py-2 text-sm text-ivory disabled:opacity-50"
                    >
                      {pendingId === review.id ? "Saving…" : review.blocked ? "Unblock" : "Block"}
                    </button>
                  </div>
                  <p className="mt-3 text-sm font-medium text-indigo-950">{review.title}</p>
                  <p className="mt-1 text-sm text-indigo-950/70">{review.body}</p>
                </article>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
