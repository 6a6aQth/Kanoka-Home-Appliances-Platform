"use client";

import { useMemo, useState } from "react";
import { Search, Pencil, Minus, Plus } from "lucide-react";
import { products as initialProducts } from "@/lib/data";
import { Product } from "@/lib/types";
import { formatMWK } from "@/lib/format";
import StockBadge from "@/components/ui/StockBadge";

export default function DashboardProductsPage() {
  const [products, setProducts] = useState<Product[]>(initialProducts);
  const [query, setQuery] = useState("");

  const filtered = useMemo(
    () => products.filter((p) => p.name.toLowerCase().includes(query.toLowerCase()) || p.brand.toLowerCase().includes(query.toLowerCase())),
    [products, query]
  );

  const adjustStock = (id: string, delta: number) => {
    setProducts((prev) =>
      prev.map((p) => {
        if (p.id !== id) return p;
        const nextCount = Math.max(0, p.stockCount + delta);
        const nextStatus =
          nextCount === 0 ? "Out of Stock" : nextCount <= 4 ? "Low Stock" : p.stockStatus === "Pre-Order" ? "Pre-Order" : "In Stock";
        return { ...p, stockCount: nextCount, stockStatus: nextStatus };
      })
    );
  };

  return (
    <div className="px-8 py-10">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="eyebrow text-gold-600">Inventory</p>
          <h1 className="mt-3 font-display text-3xl text-indigo-950">Stock & Products</h1>
          <p className="mt-1 text-sm text-indigo-950/50">{filtered.length} of {products.length} SKUs shown</p>
        </div>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-indigo-950/30" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search products or brand…"
            className="w-72 rounded-full border border-indigo-950/15 bg-white py-2.5 pl-10 pr-4 text-sm text-indigo-950 outline-none focus:border-gold-500"
          />
        </div>
      </div>

      <div className="mt-8 overflow-x-auto rounded-2xl border border-indigo-950/10 bg-white">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-indigo-950/10 text-left text-xs text-indigo-950/40">
              <th className="px-6 py-4 font-medium">Product</th>
              <th className="px-6 py-4 font-medium">Category</th>
              <th className="px-6 py-4 font-medium">Price</th>
              <th className="px-6 py-4 font-medium">Stock</th>
              <th className="px-6 py-4 font-medium">Status</th>
              <th className="px-6 py-4 font-medium"></th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((p) => (
              <tr key={p.id} className="border-b border-indigo-950/5 last:border-0">
                <td className="max-w-xs px-6 py-4">
                  <p className="truncate text-indigo-950">{p.name}</p>
                  <p className="text-xs text-indigo-950/40">{p.brand}</p>
                </td>
                <td className="px-6 py-4 text-indigo-950/60">{p.category}</td>
                <td className="px-6 py-4 font-mono text-indigo-950">{formatMWK(p.price)}</td>
                <td className="px-6 py-4">
                  <div className="flex items-center gap-2">
                    <button onClick={() => adjustStock(p.id, -1)} className="flex h-7 w-7 items-center justify-center rounded-full border border-indigo-950/15 text-indigo-950/60 hover:bg-indigo-950/5" aria-label="Decrease stock">
                      <Minus className="h-3 w-3" />
                    </button>
                    <span className="w-8 text-center font-mono text-indigo-950">{p.stockCount}</span>
                    <button onClick={() => adjustStock(p.id, 1)} className="flex h-7 w-7 items-center justify-center rounded-full border border-indigo-950/15 text-indigo-950/60 hover:bg-indigo-950/5" aria-label="Increase stock">
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                </td>
                <td className="px-6 py-4">
                  <StockBadge status={p.stockStatus} />
                </td>
                <td className="px-6 py-4 text-right">
                  <button className="text-indigo-950/40 hover:text-gold-600" aria-label="Edit product">
                    <Pencil className="h-4 w-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-4 text-xs text-indigo-950/30">Stock changes here are simulated for the demo and reset on reload.</p>
    </div>
  );
}
