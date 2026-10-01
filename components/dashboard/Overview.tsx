import { DollarSign, Boxes, ClipboardList, AlertTriangle } from "lucide-react";
import { products, orders } from "@/lib/data";
import { formatK } from "@/lib/format";
import StatCard from "@/components/dashboard/StatCard";
import StockBadge from "@/components/ui/StockBadge";
import Link from "next/link";

export default function DashboardOverview() {
  const revenue = orders.reduce((sum, o) => sum + o.total, 0);
  const lowStock = products.filter((p) => p.stockStatus === "Low Stock" || p.stockStatus === "Out of Stock");
  const totalUnits = products.reduce((sum, p) => sum + p.stockCount, 0);

  return (
    <div className="px-4 py-8 sm:px-8 sm:py-10">
      <p className="eyebrow text-gold-600">Dashboard</p>
      <h1 className="mt-3 font-display text-3xl text-indigo-950">Good Evening, Gift Saka</h1>
      <p className="mt-1 text-sm text-indigo-950/50">Here&apos;s what&apos;s happening across the four collection stations today.</p>

      <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Revenue (recent orders)" value={formatK(revenue)} delta="+12.4% vs last week" tone="positive" icon={DollarSign} />
        <StatCard label="Units in stock" value={totalUnits.toLocaleString()} delta="Across 34 SKUs" icon={Boxes} />
        <StatCard label="Open orders" value={orders.filter((o) => o.status !== "Delivered").length.toString()} delta="3 dispatched today" icon={ClipboardList} />
        <StatCard label="Low / out of stock" value={lowStock.length.toString()} delta="Needs reorder" tone="negative" icon={AlertTriangle} />
      </div>

      <div className="mt-12 grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="min-w-0 overflow-hidden rounded-2xl border border-indigo-950/10 bg-white">
          <div className="flex items-center justify-between border-b border-indigo-950/10 px-6 py-5">
            <p className="font-display text-lg text-indigo-950">Recent orders</p>
            <Link href="/dashboard/orders" className="text-xs font-medium text-indigo-950/60 hover:text-gold-600">View all</Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-indigo-950/40">
                  <th className="px-6 py-3 font-medium">Order</th>
                  <th className="px-6 py-3 font-medium">Customer</th>
                  <th className="px-6 py-3 font-medium">District</th>
                  <th className="px-6 py-3 font-medium">Total</th>
                  <th className="px-6 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {orders.slice(0, 5).map((o) => (
                  <tr key={o.id} className="border-t border-indigo-950/5">
                    <td className="px-6 py-4 font-mono text-xs text-indigo-950">{o.id}</td>
                    <td className="px-6 py-4 text-indigo-950/80">{o.customer}</td>
                    <td className="px-6 py-4 text-indigo-950/60">{o.district}</td>
                    <td className="px-6 py-4 text-sm text-indigo-950">{formatK(o.total)}</td>
                    <td className="px-6 py-4">
                      <span className="rounded-full bg-stone-150 px-2.5 py-1 text-xs text-indigo-950/70">{o.status}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="min-w-0 overflow-hidden rounded-2xl border border-indigo-950/10 bg-white">
          <div className="flex items-center justify-between gap-3 border-b border-indigo-950/10 px-5 py-5">
            <p className="font-display text-lg text-indigo-950">Needs attention</p>
            <Link href="/dashboard/products" className="shrink-0 text-xs font-medium text-indigo-950/60 hover:text-gold-600">Manage stock</Link>
          </div>
          <div className="divide-y divide-indigo-950/5">
            {lowStock.map((p) => (
              <div key={p.id} className="flex items-center gap-3 px-5 py-3.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-indigo-950" title={p.name}>{p.name}</p>
                  <p className="truncate text-xs text-indigo-950/40">{p.brand}</p>
                </div>
                <StockBadge status={p.stockStatus} count={p.stockCount} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
