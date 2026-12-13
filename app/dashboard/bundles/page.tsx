"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Bundle, Product } from "@/lib/types";
import { formatMWK } from "@/lib/format";
import { slugify } from "@/lib/slugify";
import { OrganicButton } from "@/components/ui/organic-button";
import { Onboarding } from "@/components/ui/onboarding";
import { FileUpload } from "@/components/ui/file-upload";
import { Plus, Search } from "lucide-react";
import { ConfirmDialog, RowActions } from "@/components/dashboard/RowActions";
import BrandLoader from "@/components/ui/BrandLoader";
import { DialogClose } from "@/components/dashboard/DialogClose";

const fieldClass =
  "mt-1.5 w-full rounded-2xl border border-indigo-950/10 bg-white px-3.5 py-3 text-base text-indigo-950 outline-none transition focus:border-gold-500 focus:ring-2 focus:ring-gold-500/30 sm:py-2.5 sm:text-sm";
const labelClass = "block text-[0.7rem] font-medium uppercase tracking-[0.14em] text-gold-700";

type BundleRow = Bundle & { bundle_price_mwk?: number };

function asBundle(row: BundleRow): Bundle {
  return {
    ...row,
    bundlePrice: row.bundlePrice ?? row.bundle_price_mwk ?? 0,
  };
}

export default function DashboardBundlesPage() {
  const [bundles, setBundles] = useState<Bundle[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [editing, setEditing] = useState<Bundle | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [pendingDelete, setPendingDelete] = useState<Bundle | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [bRes, pRes] = await Promise.all([fetch("/api/bundles"), fetch("/api/products")]);
    const bBody = (await bRes.json().catch(() => null)) as BundleRow[] | { error?: string } | null;
    const pBody = (await pRes.json().catch(() => null)) as Product[] | { error?: string } | null;
    if (!bRes.ok || !Array.isArray(bBody)) throw new Error(!Array.isArray(bBody) ? bBody?.error ?? "Could not load bundles" : "Could not load bundles");
    if (!pRes.ok || !Array.isArray(pBody)) throw new Error(!Array.isArray(pBody) ? pBody?.error ?? "Could not load products" : "Could not load products");
    setBundles(bBody.map(asBundle));
    setProducts(pBody);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await load();
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load bundles");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [load]);

  const removeBundle = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      const res = await fetch(`/api/bundles/${pendingDelete.id}`, { method: "DELETE" });
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) throw new Error(body?.error ?? "Could not delete bundle");
      await load();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "Could not delete bundle");
      throw err;
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return <BrandLoader label="Loading bundles" className="flex min-h-[calc(100dvh-4rem)] items-center justify-center px-6" />;
  }

  return (
    <div className="px-4 py-8 sm:px-8 sm:py-10">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="eyebrow text-gold-600">Merchandising</p>
          <h1 className="mt-3 font-display text-3xl text-indigo-950">Smart Bundles</h1>
          <p className="mt-1 text-sm text-indigo-950/50">{bundles.length} bundles</p>
        </div>
        <OrganicButton
          label="New bundle"
          size="sm"
          icon={<Plus className="organic-icon" />}
          onClick={() =>
            setEditing({
              id: "",
              slug: "",
              name: "",
              tagline: "",
              audience: "",
              productIds: [],
              bundlePrice: 0,
              icon: "family",
            })
          }
        />
      </div>
      {error && <p className="mt-4 text-sm text-rust">{error}</p>}

      <div className="mt-8 space-y-4">
        {bundles.map((b) => (
          <div key={b.id} className="flex items-center justify-between gap-4 rounded-2xl border border-indigo-950/10 bg-white px-6 py-5">
            <div className="flex min-w-0 items-center gap-4">
              {b.imageUrl ? (
                <img src={b.imageUrl} alt="" className="h-16 w-24 shrink-0 rounded-xl object-cover" />
              ) : (
                <div className="h-16 w-24 shrink-0 rounded-xl bg-stone-150" />
              )}
              <div className="min-w-0">
                <p className="font-display text-lg text-indigo-950">{b.name}</p>
                <p className="text-sm text-indigo-950/50">{b.tagline}</p>
                <p className="mt-1 font-mono text-sm text-indigo-950">
                  {formatMWK(b.bundlePrice)} · {b.productIds.length} products
                </p>
              </div>
            </div>
            <RowActions
              label={b.name}
              onEdit={() => setEditing(b)}
              onDelete={() => {
                setDeleteError(null);
                setPendingDelete(b);
              }}
            />
          </div>
        ))}
      </div>

      {pendingDelete && (
        <ConfirmDialog
          title="Delete this bundle?"
          body={`${pendingDelete.name} will leave the bundles page. The products themselves stay in stock.`}
          confirmLabel="Delete bundle"
          pending={deleting}
          error={deleteError}
          onConfirm={() => removeBundle()}
          onClose={() => {
            if (!deleting) setPendingDelete(null);
          }}
        />
      )}

      {editing && (
        <BundleEditor
          bundle={editing.id ? editing : null}
          products={products}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            void load();
          }}
        />
      )}
    </div>
  );
}

function BundleEditor({
  bundle,
  products,
  onClose,
  onSaved,
}: {
  bundle: Bundle | null;
  products: Product[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(bundle?.name ?? "");
  const [tagline, setTagline] = useState(bundle?.tagline ?? "");
  const [audience, setAudience] = useState(bundle?.audience ?? "");
  const [bundlePrice, setBundlePrice] = useState(String(bundle?.bundlePrice ?? ""));
  const [priceEdited, setPriceEdited] = useState(Boolean(bundle));
  const [productIds, setProductIds] = useState<string[]>(bundle?.productIds ?? []);
  const [productQuery, setProductQuery] = useState("");
  const [imageUrl, setImageUrl] = useState<string | null>(bundle?.imageUrl ?? null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const uploadedKeys = useRef<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const productsById = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  const combinedTotal = useMemo(
    () => productIds.reduce((sum, id) => sum + (productsById.get(id)?.price ?? 0), 0),
    [productIds, productsById]
  );

  const filteredProducts = useMemo(() => {
    const q = productQuery.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        (p.sku ?? "").toLowerCase().includes(q)
    );
  }, [products, productQuery]);

  const toggle = (id: string) => {
    setProductIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      if (!priceEdited) {
        const nextTotal = next.reduce((sum, pid) => sum + (productsById.get(pid)?.price ?? 0), 0);
        setBundlePrice(next.length > 0 ? String(nextTotal) : "");
      }
      return next;
    });
  };

  const handleImageUpload = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    const key = `${file.name}:${file.size}:${file.lastModified}`;
    if (uploadedKeys.current.has(key)) return;
    uploadedKeys.current.add(key);
    setUploadingImage(true);
    setError(null);
    try {
      const data = new FormData();
      data.set("file", file);
      data.set("purpose", "bundle");
      if (bundle?.id) data.set("bundleId", bundle.id);
      const res = await fetch("/api/upload", { method: "POST", body: data });
      const body = (await res.json().catch(() => null)) as { url?: string; error?: string } | null;
      if (!res.ok || !body?.url) throw new Error(body?.error ?? "Upload failed");
      setImageUrl(body.url);
    } catch (err) {
      uploadedKeys.current.delete(key);
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploadingImage(false);
    }
  };

  const save = async () => {
    setSaving(true);
    setError(null);
    const payload = {
      name,
      slug: bundle?.slug || slugify(name),
      tagline,
      audience,
      icon: bundle?.icon ?? "family",
      bundlePrice: Number(bundlePrice),
      productIds,
      imageUrl,
    };
    try {
      const res = await fetch(bundle ? `/api/bundles/${bundle.id}` : "/api/bundles", {
        method: bundle ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) throw new Error(body?.error ?? "Could not save bundle");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save bundle");
      throw err instanceof Error ? err : new Error("Could not save bundle");
    } finally {
      setSaving(false);
    }
  };

  const priceReady = bundlePrice.trim() !== "" && !Number.isNaN(Number(bundlePrice));
  const numericPrice = Number(bundlePrice);
  const savings = priceReady && combinedTotal > numericPrice ? combinedTotal - numericPrice : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-indigo-950/50 p-0 sm:items-center sm:p-6">
      <button type="button" aria-label="Close dialog" className="absolute inset-0" onClick={onClose} />
      <div className="relative w-full max-w-4xl">
        <Onboarding
          totalSteps={3}
          canGoNext={(step) => {
            if (saving || uploadingImage) return false;
            if (step === 1) return name.trim().length > 0;
            if (step === 2) return productIds.length > 0;
            if (step === 3) return priceReady && productIds.length > 0;
            return true;
          }}
          onComplete={save}
          afterComplete={onSaved}
          className="shadow-plinth"
        >
          <div className="mb-5 flex items-center justify-between gap-3">
            <Onboarding.StepIndicator />
            <DialogClose onClick={onClose} />
          </div>
          {error && <p className="mb-4 text-sm text-rust">{error}</p>}
          <div className="min-h-0 flex-1 overflow-y-auto sm:min-h-[260px]">
            <Onboarding.Step step={1}>
              <Onboarding.Header
                title={bundle ? "Edit the bundle" : "Add a bundle"}
                description="The name customers see, who it is for, and an optional bundle photo."
              />
              <div className="mt-5 flex flex-col gap-4 md:flex-row md:items-start">
                <div className="order-2 grid min-w-0 flex-1 gap-4 md:order-1">
                  <label className={labelClass}>
                    Name
                    <input className={fieldClass} value={name} onChange={(e) => setName(e.target.value)} />
                  </label>
                  <label className={labelClass}>
                    Tagline
                    <input className={fieldClass} value={tagline} onChange={(e) => setTagline(e.target.value)} />
                  </label>
                  <label className={labelClass}>
                    Audience
                    <input className={fieldClass} value={audience} onChange={(e) => setAudience(e.target.value)} />
                  </label>
                  <div>
                    <span className={labelClass}>Bundle image (optional)</span>
                    {imageUrl ? (
                      <div className="mt-2 flex items-center gap-3">
                        <img src={imageUrl} alt="" className="h-16 w-24 rounded-xl border border-indigo-950/10 object-cover" />
                        <button
                          type="button"
                          onClick={() => setImageUrl(null)}
                          className="rounded-full border border-indigo-950/15 px-3 py-1.5 text-xs text-indigo-950/70 transition hover:border-rust hover:text-rust"
                        >
                          Remove image
                        </button>
                      </div>
                    ) : (
                      <div className="mt-2 max-w-xs overflow-hidden rounded-2xl border border-dashed border-indigo-950/15 bg-ivory">
                        <FileUpload maxFiles={1} onChange={(files) => void handleImageUpload(files)} />
                      </div>
                    )}
                    {uploadingImage && <p className="mt-1.5 text-xs text-indigo-950/50">Uploading image…</p>}
                  </div>
                </div>
                <BundlePreview
                  name={name}
                  tagline={tagline}
                  audience={audience}
                  price={bundlePrice}
                  count={productIds.length}
                  imageUrl={imageUrl}
                  focus="story"
                />
              </div>
            </Onboarding.Step>
            <Onboarding.Step step={2}>
              <Onboarding.Header title="Products in the set" description="Search and select the items included in this bundle." />
              <div className="mt-4">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-indigo-950/40" />
                  <input
                    type="search"
                    value={productQuery}
                    onChange={(e) => setProductQuery(e.target.value)}
                    placeholder="Search by name, brand, category, or SKU..."
                    className="w-full rounded-2xl border border-indigo-950/10 bg-white py-2.5 pl-10 pr-4 text-sm text-indigo-950 outline-none transition focus:border-gold-500 focus:ring-2 focus:ring-gold-500/30"
                  />
                </div>
                <div className="mt-3 max-h-60 space-y-2 overflow-y-auto pr-1">
                  {filteredProducts.length === 0 ? (
                    <p className="py-6 text-center text-sm text-indigo-950/50">No products match &ldquo;{productQuery}&rdquo;.</p>
                  ) : (
                    filteredProducts.map((p) => {
                      const on = productIds.includes(p.id);
                      return (
                        <label
                          key={p.id}
                          className={`flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-2xl border px-3 py-2 text-sm text-indigo-950 ${on ? "border-gold-500 bg-gold-50" : "border-indigo-950/10 bg-white"}`}
                        >
                          <span className="flex min-w-0 items-center gap-2.5">
                            <input type="checkbox" checked={on} onChange={() => toggle(p.id)} />
                            <span className="truncate">{p.name}</span>
                            <span className="hidden shrink-0 text-xs text-indigo-950/40 sm:inline">· {p.brand}</span>
                          </span>
                          <span className="shrink-0 font-mono text-xs text-indigo-950/70">{formatMWK(p.price)}</span>
                        </label>
                      );
                    })
                  )}
                </div>
                <div className="mt-3 flex items-center justify-between rounded-xl bg-stone-150 px-3.5 py-2 text-xs text-indigo-950/70">
                  <span>{productIds.length} selected</span>
                  <span className="font-mono font-medium text-indigo-950">Combined total: {formatMWK(combinedTotal)}</span>
                </div>
              </div>
            </Onboarding.Step>
            <Onboarding.Step step={3}>
              <Onboarding.Header title="Bundle price" description="Auto-calculated from selected items, or set a custom bundle price in MWK." />
              <div className="mt-5 flex flex-col gap-4 md:flex-row md:items-start">
                <div className="order-2 min-w-0 flex-1 space-y-3 md:order-1">
                  <label className={`block ${labelClass}`}>
                    Price (MWK)
                    <input
                      className={`${fieldClass} font-mono`}
                      inputMode="numeric"
                      pattern="[0-9]*"
                      value={bundlePrice}
                      onChange={(e) => {
                        setPriceEdited(true);
                        setBundlePrice(e.target.value.replace(/\D/g, ""));
                      }}
                    />
                  </label>
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-indigo-950/10 bg-white px-4 py-3 text-xs text-indigo-950/70">
                    <span>
                      Combined items total: <strong className="font-mono text-indigo-950">{formatMWK(combinedTotal)}</strong>
                      {savings > 0 && <span className="ml-2 text-emerald-700">(Saves {formatMWK(savings)})</span>}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setPriceEdited(false);
                        setBundlePrice(String(combinedTotal));
                      }}
                      className="font-medium text-gold-700 underline-offset-2 hover:underline"
                    >
                      Use combined total
                    </button>
                  </div>
                </div>
                <BundlePreview
                  name={name}
                  tagline={tagline}
                  audience={audience}
                  price={bundlePrice}
                  count={productIds.length}
                  imageUrl={imageUrl}
                  focus="price"
                />
              </div>
            </Onboarding.Step>
          </div>
          <Onboarding.Navigation className="mt-4 border-t border-gold-500/20 pt-4" completeLabel="Save" />
        </Onboarding>
      </div>
    </div>
  );
}

function BundlePreview({
  name,
  tagline,
  audience,
  price,
  count,
  imageUrl,
  focus,
}: {
  name: string;
  tagline: string;
  audience: string;
  price: string;
  count: number;
  imageUrl: string | null;
  focus: "story" | "price";
}) {
  const amount = Number(price);
  return (
    <aside className="order-1 w-full shrink-0 md:order-2 md:w-72">
      <div className="rounded-2xl border border-gold-500/30 bg-indigo-950 p-5 text-ivory">
        <p className="text-[0.65rem] font-medium uppercase tracking-[0.16em] text-gold-400">On the bundles page</p>
        {imageUrl && <img src={imageUrl} alt="" className="mt-3 h-28 w-full rounded-xl object-cover" />}
        <p className="mt-2 font-display text-2xl">{name || "Bundle name"}</p>
        <p className="mt-2 text-sm text-ivory/75">{tagline || "Tagline"}</p>
        <p className="mt-3 text-xs uppercase tracking-[0.14em] text-gold-300">{audience || "Audience"}</p>
        {focus === "price" && (
          <p className="mt-4 font-mono text-2xl text-gold-300">{price.trim() === "" || Number.isNaN(amount) ? "MWK —" : formatMWK(amount)}</p>
        )}
        <p className="mt-3 text-sm text-ivory/60">{count} products in the set</p>
      </div>
    </aside>
  );
}
