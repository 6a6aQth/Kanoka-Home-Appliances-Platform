import { orders } from "@/lib/data";
import { formatMWK } from "@/lib/format";

const statusStyles: Record<string, string> = {
  Processing: "bg-gold-50 text-gold-700",
  Dispatched: "bg-indigo-700/10 text-indigo-700",
  Delivered: "bg-moss/10 text-moss",
  "Awaiting Payment": "bg-rust/10 text-rust",
};

export default function DashboardOrdersPage() {
  return (
    <div className="px-8 py-10">
      <p className="eyebrow text-gold-600">Fulfilment</p>
      <h1 className="mt-3 font-display text-3xl text-indigo-950">Orders</h1>
      <p className="mt-1 text-sm text-indigo-950/50">{orders.length} orders across all districts</p>

      <div className="mt-8 overflow-x-auto rounded-2xl border border-indigo-950/10 bg-white">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-indigo-950/10 text-left text-xs text-indigo-950/40">
              <th className="px-6 py-4 font-medium">Order</th>
              <th className="px-6 py-4 font-medium">Customer</th>
              <th className="px-6 py-4 font-medium">District</th>
              <th className="px-6 py-4 font-medium">Items</th>
              <th className="px-6 py-4 font-medium">Total</th>
              <th className="px-6 py-4 font-medium">Date</th>
              <th className="px-6 py-4 font-medium">Status</th>
            </tr>
          </thead>
          <tbody>
            {orders.map((o) => (
              <tr key={o.id} className="border-b border-indigo-950/5 last:border-0">
                <td className="px-6 py-4 font-mono text-xs text-indigo-950">{o.id}</td>
                <td className="px-6 py-4 text-indigo-950">{o.customer}</td>
                <td className="px-6 py-4 text-indigo-950/60">{o.district}</td>
                <td className="px-6 py-4 text-indigo-950/60">{o.items}</td>
                <td className="px-6 py-4 font-mono text-indigo-950">{formatMWK(o.total)}</td>
                <td className="px-6 py-4 text-indigo-950/50">{o.date}</td>
                <td className="px-6 py-4">
                  <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${statusStyles[o.status]}`}>{o.status}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
