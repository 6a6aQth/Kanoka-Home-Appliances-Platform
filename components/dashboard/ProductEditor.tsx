"use client";

import { useEffect, useState } from "react";
import type { Product } from "@/lib/types";
import { PRODUCT_ICONS } from "@/lib/catalogue-icons";
import { slugify } from "@/lib/slugify";
import { FileUpload } from "@/components/ui/file-upload";

const MAX_PRODUCT_IMAGES = 5;

type CategoryRow = { id: string; name: string; slug: string };
type SpecRow = { label: string; value: string };

const fieldClass =
  "w-full rounded-xl border border-indigo-950/15 bg-white px-3 py-2 text-sm text-indigo-950 outline-none focus:border-gold-500";

function toForm(product: Product | null, categories: CategoryRow[]) {
  return {
    name: product?.name ?? "",
    sku: product?.sku ?? "",
    slug: product?.slug ?? "",
    brand: product?.brand ?? "",
    categoryId: product?.categoryId ?? categories[0]?.id ?? "",
    price: product?.price?.toString() ?? "",
    compareAtPrice: product?.compareAtPrice?.toString() ?? "",
    stockCount: String(product?.stockCount ?? 0),
    isPreorder: Boolean(product?.isPreorder),
    warrantyDays: String(product?.warrantyDays ?? 365),
    description: product?.description ?? "",
    icon: product?.icon ?? "washer",
    featured: Boolean(product?.featured),
    newArrival: Boolean(product?.newArrival),
    imageUrls: product?.imageUrls?.length
      ? product.imageUrls
      : product?.imageUrl
        ? [product.imageUrl]
        : [],
    highlights: (product?.highlights ?? []).join("\n"),
    specs: (product?.specs?.length ? product.specs : [{ label: "", value: "" }]) as SpecRow[],
  };
}

export default function ProductEditor({
  product,
  categories,
  onClose,
  onSaved,
}: {
  product: Product | null;
  categories: CategoryRow[];
  onClose: () => void;
  onSaved: (product: Product) => void;
}) {
  const [form, setForm] = useState(() => toForm(product, categories));
  const [brands, setBrands] = useState<string[]>([]);
  const [galleryFiles, setGalleryFiles] = useState<File[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/brands");
        const body = (await res.json().catch(() => null)) as { name?: string }[] | null;
        if (!res.ok || !Array.isArray(body) || cancelled) return;
        setBrands(body.map((row) => row.name).filter((name): name is string => Boolean(name)));
      } catch {
        /* the select stays empty and save explains that a brand is required */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const uploadFile = async (file: File) => {
    const data = new FormData();
    data.set("file", file);
    const res = await fetch("/api/upload", { method: "POST", body: data });
    const body = (await res.json().catch(() => null)) as { url?: string; error?: string } | null;
    if (!res.ok || !body?.url) throw new Error(body?.error ?? "Upload failed");
    return body.url;
  };

  const save = async () => {
    setSaving(true);
    setError(null);
    let imageUrls = form.imageUrls;
    try {
      const uploaded: string[] = [];
      for (const file of galleryFiles) {
        uploaded.push(await uploadFile(file));
      }
      imageUrls = [...form.imageUrls, ...uploaded].slice(0, MAX_PRODUCT_IMAGES);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
      setSaving(false);
      return;
    }
    const payload = {
      name: form.name,
      sku: form.sku,
      slug: form.slug || slugify(form.name),
      brand: form.brand,
      categoryId: form.categoryId,
      price: Number(form.price),
      compareAtPrice: form.compareAtPrice === "" ? null : Number(form.compareAtPrice),
      stockCount: Number(form.stockCount),
      isPreorder: form.isPreorder,
      warrantyDays: Number(form.warrantyDays),
      description: form.description,
      icon: form.icon,
      featured: form.featured,
      newArrival: form.newArrival,
      imageUrls,
      highlights: form.highlights,
      specs: form.specs.filter((s) => s.label.trim() && s.value.trim()),
    };

    try {
      const res = await fetch(product ? `/api/products/${product.id}` : "/api/products", {
        method: product ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = (await res.json().catch(() => null)) as Product & { error?: string };
      if (!res.ok) throw new Error(body?.error ?? "Could not save product");
      onSaved(body);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save product");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-indigo-950/40 p-4 sm:items-center">
      <button type="button" aria-label="Close dialog" className="absolute inset-0" onClick={onClose} />
      <div className="relative max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-indigo-950/10 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs uppercase tracking-[0.16em] text-gold-600">{product ? "Edit product" : "New product"}</p>
            <h2 className="mt-1 truncate font-display text-xl text-indigo-950">{product?.name ?? "Create a product"}</h2>
          </div>
          <button type="button" onClick={onClose} className="shrink-0 text-sm text-indigo-950/45 hover:text-indigo-950">
            Close
          </button>
        </div>
        {error && <p className="mt-4 text-sm text-rust">{error}</p>}

        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="sm:col-span-2 text-xs text-indigo-950/50">
            Name
            <input className={`${fieldClass} mt-1`} value={form.name} onChange={(e) => set("name", e.target.value)} />
          </label>
          <label className="text-xs text-indigo-950/50">
            SKU
            <input className={`${fieldClass} mt-1 font-mono`} value={form.sku} onChange={(e) => set("sku", e.target.value)} />
          </label>
          <label className="text-xs text-indigo-950/50">
            Slug
            <input className={`${fieldClass} mt-1 font-mono`} value={form.slug} onChange={(e) => set("slug", e.target.value)} placeholder="auto from name" />
          </label>
          <label className="text-xs text-indigo-950/50">
            Brand
            <select className={`${fieldClass} mt-1`} value={form.brand} onChange={(e) => set("brand", e.target.value)}>
              <option value="">Select a brand</option>
              {brands.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
              {form.brand && !brands.includes(form.brand) ? <option value={form.brand}>{form.brand}</option> : null}
            </select>
            <span className="mt-1 block text-[11px] text-indigo-950/40">
              The list is the brands on the Categories page.
            </span>
          </label>
          <label className="text-xs text-indigo-950/50">
            Category
            <select className={`${fieldClass} mt-1`} value={form.categoryId} onChange={(e) => set("categoryId", e.target.value)}>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs text-indigo-950/50">
            Price (MWK)
            <input className={`${fieldClass} mt-1 font-mono`} value={form.price} onChange={(e) => set("price", e.target.value)} />
          </label>
          <label className="text-xs text-indigo-950/50">
            Compare-at (optional)
            <input className={`${fieldClass} mt-1 font-mono`} value={form.compareAtPrice} onChange={(e) => set("compareAtPrice", e.target.value)} />
          </label>
          <label className="text-xs text-indigo-950/50">
            Stock
            <input className={`${fieldClass} mt-1 font-mono`} value={form.stockCount} onChange={(e) => set("stockCount", e.target.value)} />
          </label>
          <label className="text-xs text-indigo-950/50">
            Warranty days
            <input className={`${fieldClass} mt-1 font-mono`} value={form.warrantyDays} onChange={(e) => set("warrantyDays", e.target.value)} />
          </label>
          <label className="text-xs text-indigo-950/50">
            Icon
            <select className={`${fieldClass} mt-1`} value={form.icon} onChange={(e) => set("icon", e.target.value as Product["icon"])}>
              {PRODUCT_ICONS.map((icon) => (
                <option key={icon} value={icon}>
                  {icon}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2 text-sm text-indigo-950 sm:mt-6">
            <input type="checkbox" checked={form.isPreorder} onChange={(e) => set("isPreorder", e.target.checked)} />
            Pre-order (count 0 stays orderable)
          </label>
          <label className="flex items-center gap-2 text-sm text-indigo-950 sm:mt-6">
            <input type="checkbox" checked={form.featured} onChange={(e) => set("featured", e.target.checked)} />
            Featured
          </label>
          <label className="flex items-center gap-2 text-sm text-indigo-950 sm:mt-6">
            <input type="checkbox" checked={form.newArrival} onChange={(e) => set("newArrival", e.target.checked)} />
            New arrival
          </label>
          <label className="sm:col-span-2 text-xs text-indigo-950/50">
            Description
            <textarea className={`${fieldClass} mt-1 min-h-[88px]`} value={form.description} onChange={(e) => set("description", e.target.value)} />
          </label>
          <label className="sm:col-span-2 text-xs text-indigo-950/50">
            Highlights (one per line)
            <textarea className={`${fieldClass} mt-1 min-h-[88px]`} value={form.highlights} onChange={(e) => set("highlights", e.target.value)} />
          </label>
          <div className="sm:col-span-2">
            <p className="text-xs text-indigo-950/50">Specs</p>
            <div className="mt-2 space-y-2">
              {form.specs.map((spec, i) => (
                <div key={i} className="grid grid-cols-2 gap-2">
                  <input
                    className={fieldClass}
                    placeholder="Label"
                    value={spec.label}
                    onChange={(e) => {
                      const specs = [...form.specs];
                      specs[i] = { ...spec, label: e.target.value };
                      set("specs", specs);
                    }}
                  />
                  <input
                    className={fieldClass}
                    placeholder="Value"
                    value={spec.value}
                    onChange={(e) => {
                      const specs = [...form.specs];
                      specs[i] = { ...spec, value: e.target.value };
                      set("specs", specs);
                    }}
                  />
                </div>
              ))}
            </div>
            <button
              type="button"
              className="mt-2 text-xs font-medium text-gold-700"
              onClick={() => set("specs", [...form.specs, { label: "", value: "" }])}
            >
              Add spec
            </button>
          </div>
          <div className="sm:col-span-2">
            <p className="text-xs text-indigo-950/50">Images · {form.imageUrls.length + galleryFiles.length} of {MAX_PRODUCT_IMAGES}</p>
            {form.imageUrls.length > 0 && (
              <ul className="mt-3 flex flex-wrap gap-2">
                {form.imageUrls.map((url) => (
                  <li key={url} className="relative">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={url} alt="" className="h-16 w-16 rounded-xl object-cover" />
                    <button
                      type="button"
                      className="absolute -right-1 -top-1 rounded-full bg-indigo-950 px-1.5 text-[10px] text-ivory"
                      onClick={() => set("imageUrls", form.imageUrls.filter((item) => item !== url))}
                    >
                      ×
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {form.imageUrls.length < MAX_PRODUCT_IMAGES && (
              <div className="mt-3 max-w-xs overflow-hidden rounded-2xl border border-dashed border-indigo-950/15 bg-ivory">
                <FileUpload
                  key={form.imageUrls.length}
                  maxFiles={MAX_PRODUCT_IMAGES - form.imageUrls.length}
                  onChange={setGalleryFiles}
                />
              </div>
            )}
          </div>
        </div>

        <div className="mt-8 flex items-center justify-center gap-4">
          <button
            type="button"
            disabled={saving}
            onClick={() => void save()}
            className="rounded-full bg-indigo-950 px-5 py-2.5 text-sm tracking-wide text-ivory disabled:opacity-60"
          >
            {saving ? "Saving…" : "Save"}
          </button>
          <button type="button" onClick={onClose} className="text-sm text-indigo-950/45">
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
