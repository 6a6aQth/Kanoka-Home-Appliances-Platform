"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { OrganicButton } from "@/components/ui/organic-button";
import { GooeyInput } from "@/components/ui/gooey-input";
import { PillSelect } from "@/components/ui/PillSelect";
import type { Product } from "@/lib/types";
import { formatMWK } from "@/lib/format";
import { productImageSrc } from "@/lib/product-image";
import StockBadge from "@/components/ui/StockBadge";
import ProductEditor from "@/components/dashboard/ProductEditor";
import { ConfirmDialog, RowActions } from "@/components/dashboard/RowActions";
import { TableLoadingRow } from "@/components/ui/BrandLoader";

type CategoryRow = { id: string; name: string; slug: string; typeId: string; typeSlug: string; typeName: string };
type CatalogueTypeOption = { id: string; name: string; slug: string };

export default function DashboardProductsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [types, setTypes] = useState<CatalogueTypeOption[]>([]);
  const [query, setQuery] = useState("");
  const [typeSlug, setTypeSlug] = useState("All");
  const [category, setCategory] = useState("All");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [editor, setEditor] = useState<Product | null | "new">(null);
  const [pendingDelete, setPendingDelete] = useState<Product | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [productRes, categoryRes, typeRes] = await Promise.all([
      fetch("/api/products"),
      fetch("/api/categories"),
      fetch("/api/catalogue-types"),
    ]);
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
    const typeBody = (await typeRes.json().catch(() => null)) as CatalogueTypeOption[] | { error?: string } | null;
    if (!typeRes.ok) {
      throw new Error(
        typeBody && !Array.isArray(typeBody) ? typeBody.error ?? "Could not load catalogue types" : "Could not load catalogue types"
      );
    }
    setProducts(Array.isArray(productBody) ? productBody : []);
    setCategories(Array.isArray(categoryBody) ? categoryBody : []);
    setTypes(Array.isArray(typeBody) ? typeBody : []);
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
    const names = new Set(
      categories.filter((row) => typeSlug === "All" || row.typeSlug === typeSlug).map((row) => row.name)
    );
    for (const product of products) {
      if (typeSlug !== "All" && product.typeSlug !== typeSlug) continue;
      names.add(product.category);
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [categories, products, typeSlug]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((p) => {
      if (typeSlug !== "All" && p.typeSlug !== typeSlug) return false;
      if (category !== "All" && p.category !== category) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        (p.sku ?? "").toLowerCase().includes(q)
      );
    });
  }, [products, query, category, typeSlug]);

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

  const removeProduct = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      const res = await fetch(`/api/products/${pendingDelete.id}`, { method: "DELETE" });
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) throw new Error(body?.error ?? "Could not delete product");
      await load();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "Could not delete product");
      throw err;
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="px-4 py-8 sm:px-8 sm:py-10">
      <div>
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="eyebrow text-gold-600">Inventory</p>
            <h1 className="mt-3 font-display text-3xl text-indigo-950">Stock & Products</h1>
            {!loading && (
              <p className="mt-1 text-sm text-indigo-950/50">
                {filtered.length} of {products.length} SKUs shown
              </p>
            )}
          </div>
          <OrganicButton
            label="Add stock"
            size="sm"
            icon={<Plus className="organic-icon" />}
            onClick={() => setEditor("new")}
          />
        </div>
        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="flex flex-wrap gap-3">
          <PillSelect
            id="stock-type"
            ariaLabel="Type"
            value={typeSlug}
            onChange={(next) => {
              setTypeSlug(next);
              setCategory("All");
            }}
            options={[{ value: "All", label: "All types" }, ...types.map((type) => ({ value: type.slug, label: type.name }))]}
          />
          <PillSelect
            id="stock-category"
            ariaLabel="Category"
            value={category}
            onChange={setCategory}
            options={[{ value: "All", label: "All categories" }, ...categoryOptions.map((name) => ({ value: name, label: name }))]}
          />
          </div>
          <GooeyInput
            placeholder="Search..."
            value={query}
            onValueChange={setQuery}
            tone="light"
          />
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
            {loading && <TableLoadingRow colSpan={6} />}
            {!loading && filtered.length === 0 && (
              <tr>
                <td colSpan={6} className="px-6 py-12 text-center text-indigo-950/50">
                  No products match.
                </td>
              </tr>
            )}
            {!loading && filtered.map((p) => (
              <tr key={p.id} className="border-b border-indigo-950/5 last:border-0">
                <td className="max-w-xs px-6 py-4">
                  <div className="flex items-center gap-3">
                    <span className="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-indigo-950/5">
                      {productImageSrc(p) ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={productImageSrc(p)} alt="" className="h-full w-full object-cover" />
                      ) : (
                        <span className="flex h-full items-center justify-center font-display text-gold-700">{p.name.slice(0, 1)}</span>
                      )}
                    </span>
                    <div className="min-w-0">
                  <p className="truncate text-indigo-950">{p.name}</p>
                  <p className="text-xs text-indigo-950/40">
                    {p.brand}
                    {p.sku ? ` · ${p.sku}` : ""}
                    {p.featured ? " · Featured" : ""}
                    {p.newArrival ? " · New" : ""}
                  </p>
                    </div>
                  </div>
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
                  <RowActions
                    label={p.name}
                    onEdit={() => setEditor(p)}
                    onDelete={() => {
                      setDeleteError(null);
                      setPendingDelete(p);
                    }}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {pendingDelete && (
        <ConfirmDialog
          title="Delete this product?"
          body={`${pendingDelete.name} will leave the catalogue, including any cart or bundle. It stays if a customer order or a warranty still uses it.`}
          confirmLabel="Delete product"
          pending={deleting}
          error={deleteError}
          onConfirm={() => removeProduct()}
          onClose={() => {
            if (!deleting) setPendingDelete(null);
          }}
        />
      )}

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
