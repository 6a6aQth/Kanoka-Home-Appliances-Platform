"use client";

import { useEffect, useState } from "react";
import { ORDER_STATUS_LABEL, type OrderStatus } from "@/lib/order-types";
import OrderStatusBadge from "@/components/order/OrderStatusBadge";

type AdminWarrantyRow = {
  id: string;
  orderId: string;
  orderNumber: string;
  serialNumber: string;
  deliveryDate: string;
  registeredAt: string;
  orderStatus: OrderStatus;
  product: { id: string; name: string } | null;
  customer: { name: string; email: string };
};

export default function DashboardWarrantyPage() {
  const [rows, setRows] = useState<AdminWarrantyRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/warranty");
        const body = (await res.json().catch(() => null)) as
          | { registrations?: AdminWarrantyRow[]; error?: string }
          | null;
        if (!res.ok) {
          throw new Error(body?.error ?? "Could not load warranty registrations");
        }
        if (!cancelled) setRows(body?.registrations ?? []);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Could not load warranty registrations");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="px-4 py-8 sm:px-8 sm:py-10">
      <p className="eyebrow text-gold-600">After-sales</p>
      <h1 className="mt-3 font-display text-3xl text-indigo-950">Warranty registrations</h1>
      <p className="mt-1 text-sm text-indigo-950/50">
        {loading ? "Loading…" : `${rows.length} registration${rows.length === 1 ? "" : "s"}`}
      </p>
      {error && <p className="mt-4 text-sm text-rust">{error}</p>}

      <div className="mt-8 overflow-x-auto rounded-2xl border border-indigo-950/10 bg-white">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-indigo-950/10 text-left text-xs text-indigo-950/40">
              <th className="px-6 py-4 font-medium">Registered</th>
              <th className="px-6 py-4 font-medium">Customer</th>
              <th className="px-6 py-4 font-medium">Order</th>
              <th className="px-6 py-4 font-medium">Product</th>
              <th className="px-6 py-4 font-medium">Serial</th>
              <th className="px-6 py-4 font-medium">Delivery date</th>
              <th className="px-6 py-4 font-medium">Order status</th>
            </tr>
          </thead>
          <tbody>
            {!loading && rows.length === 0 && (
              <tr>
                <td colSpan={7} className="px-6 py-12 text-center text-indigo-950/50">
                  No warranty registrations yet.
                </td>
              </tr>
            )}
            {rows.map((row) => (
              <tr key={row.id} className="border-b border-indigo-950/5 last:border-0">
                <td className="px-6 py-4 text-indigo-950/50">
                  {new Date(row.registeredAt).toLocaleDateString("en-GB")}
                </td>
                <td className="px-6 py-4 text-indigo-950">
                  <p>{row.customer.name}</p>
                  <p className="text-xs text-indigo-950/40">{row.customer.email}</p>
                </td>
                <td className="px-6 py-4 font-mono text-xs text-indigo-950">{row.orderNumber}</td>
                <td className="px-6 py-4 text-indigo-950">{row.product?.name ?? "—"}</td>
                <td className="px-6 py-4 font-mono text-xs text-indigo-950">{row.serialNumber}</td>
                <td className="px-6 py-4 text-indigo-950/60">{row.deliveryDate}</td>
                <td className="px-6 py-4">
                  <span className="sr-only">{ORDER_STATUS_LABEL[row.orderStatus]}</span>
                  <OrderStatusBadge status={row.orderStatus} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
