"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { MoreVertical, Plus, Search } from "lucide-react";
import type { Product } from "@/lib/types";
import { formatMWK } from "@/lib/format";
import StockBadge from "@/components/ui/StockBadge";
import ProductEditor from "@/components/dashboard/ProductEditor";

type CategoryRow = { id: string; name: string; slug: string };

export default function DashboardProductsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [editor, setEditor] = useState<Product | null | "new">(null);

  const load = useCallback(async () => {
    const [productRes, categoryRes] = await Promise.all([fetch("/api/products"), fetch("/api/categories")]);
    const productBody = (await productRes.json().catch(() => null)) as Product[] | { error?: string } | null;
    const categoryBody = (await categoryRes.json().catch(() => null)) as CategoryRow[] | { error?: string } | null;
    if (!productRes.ok) {
      throw new Error(
        productBody && !Array.isArray(productBody) ? productBody.error ?? "Could not load products" : "Could not load products"
      );
    }
    if (!categoryRes.ok) {
      throw new Error(
        categoryBody && !Array.isArray(categoryBody)
          ? categoryBody.error ?? "Could not load categories"
          : "Could not load categories"
      );
    }
    setProducts(Array.isArray(productBody) ? productBody : []);
    setCategories(Array.isArray(categoryBody) ? categoryBody : []);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await load();
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load products");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [load]);

  const categoryOptions = useMemo(() => {
    const names = new Set(categories.map((row) => row.name));
    for (const product of products) names.add(product.category);
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [categories, products]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((p) => {
      if (category !== "All" && p.category !== category) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        (p.sku ?? "").toLowerCase().includes(q)
      );
    });
  }, [products, query, category]);

  const patchStock = async (product: Product, nextCount: number, isPreorder = Boolean(product.isPreorder)) => {
    setUpdatingId(product.id);
    setError(null);
    try {
      const res = await fetch(`/api/products/${product.id}/stock`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stockCount: Math.max(0, nextCount), isPreorder }),
      });
      const body = (await res.json().catch(() => null)) as Product & { error?: string };
      if (!res.ok) throw new Error(body?.error ?? "Could not update stock");
      setProducts((prev) => prev.map((p) => (p.id === body.id ? body : p)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update stock");
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="px-4 py-8 sm:px-8 sm:py-10">
      <div>
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="eyebrow text-gold-600">Inventory</p>
            <h1 className="mt-3 font-display text-3xl text-indigo-950">Stock & Products</h1>
            <p className="mt-1 text-sm text-indigo-950/50">
              {loading ? "Loading…" : `${filtered.length} of ${products.length} SKUs shown`}
            </p>
          </div>
          <button
            type="button"
            aria-label="New product"
            onClick={() => setEditor("new")}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-indigo-950 text-ivory"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>
        <div className="mt-5 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
          <label className="sr-only" htmlFor="stock-category">
            Category
          </label>
          <select
            id="stock-category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="rounded-full border border-indigo-950/15 bg-white px-4 py-2 text-sm text-indigo-950 outline-none focus:border-gold-500"
          >
            <option value="All">All categories</option>
            {categoryOptions.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
          <div className="relative w-full max-w-[16rem]">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-indigo-950/30" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search products"
              aria-label="Search products"
              className="w-full rounded-full border border-indigo-950/15 bg-white py-2 pl-10 pr-4 text-sm text-indigo-950 outline-none focus:border-gold-500"
            />
          </div>
        </div>
      </div>
      {error && <p className="mt-4 text-sm text-rust">{error}</p>}

      <div className="mt-8 overflow-x-auto rounded-2xl border border-indigo-950/10 bg-white">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-indigo-950/10 text-left text-xs text-indigo-950/40">
              <th className="px-6 py-4 font-medium">Product</th>
              <th className="px-6 py-4 font-medium">Price</th>
              <th className="px-6 py-4 font-medium">Stock</th>
              <th className="px-6 py-4 font-medium">Pre-order</th>
              <th className="px-6 py-4 font-medium">Status</th>
              <th className="px-6 py-4 font-medium"></th>
            </tr>
          </thead>
          <tbody>
            {!loading && filtered.length === 0 && (
              <tr>
                <td colSpan={6} className="px-6 py-12 text-center text-indigo-950/50">
                  No products match.
                </td>
              </tr>
            )}
            {filtered.map((p) => (
              <tr key={p.id} className="border-b border-indigo-950/5 last:border-0">
                <td className="max-w-xs px-6 py-4">
                  <p className="truncate text-indigo-950">{p.name}</p>
                  <p className="text-xs text-indigo-950/40">
                    {p.brand}
                    {p.sku ? ` · ${p.sku}` : ""}
                    {p.featured ? " · Featured" : ""}
                    {p.newArrival ? " · New" : ""}
                  </p>
                </td>
                <td className="whitespace-nowrap px-6 py-4 text-sm text-indigo-950">{formatMWK(p.price)}</td>
                <td className="px-6 py-4 font-mono text-indigo-950">{p.stockCount}</td>
                <td className="px-6 py-4">
                  <input
                    type="checkbox"
                    checked={Boolean(p.isPreorder)}
                    disabled={updatingId === p.id}
                    onChange={(e) => void patchStock(p, p.stockCount, e.target.checked)}
                    aria-label={`Pre-order ${p.name}`}
                  />
                </td>
                <td className="px-6 py-4">
                  <StockBadge status={p.stockStatus} />
                </td>
                <td className="px-6 py-4 text-right">
                  <button
                    type="button"
                    onClick={() => setEditor(p)}
                    className="inline-flex h-8 w-8 items-center justify-center text-indigo-950"
                    aria-label={`Edit ${p.name}`}
                  >
                    <MoreVertical className="h-5 w-5" strokeWidth={2.25} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-4 text-xs text-indigo-950/30">
        Stock and merchandising writes go to Neon. A pre-order SKU at 0 stays Pre-Order, not Out of Stock.
      </p>

      {editor !== null && (
        <ProductEditor
          product={editor === "new" ? null : editor}
          categories={categories}
          onClose={() => setEditor(null)}
          onSaved={() => {
            setEditor(null);
            void load();
          }}
        />
      )}
    </div>
  );
}
