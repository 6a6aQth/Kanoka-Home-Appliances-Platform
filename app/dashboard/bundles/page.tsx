"use client";

import { useCallback, useEffect, useState } from "react";
import type { Bundle, Product } from "@/lib/types";
import { BUNDLE_ICONS } from "@/lib/catalogue-icons";
import { formatMWK } from "@/lib/format";

const fieldClass =
  "w-full rounded-xl border border-indigo-950/15 bg-white px-3 py-2 text-sm text-indigo-950 outline-none focus:border-gold-500";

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

  return (
    <div className="px-4 py-8 sm:px-8 sm:py-10">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="eyebrow text-gold-600">Merchandising</p>
          <h1 className="mt-3 font-display text-3xl text-indigo-950">Smart Bundles</h1>
          <p className="mt-1 text-sm text-indigo-950/50">{loading ? "Loading…" : `${bundles.length} bundles`}</p>
        </div>
        <button
          type="button"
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
          className="rounded-full bg-indigo-950 px-4 py-2.5 text-sm font-medium text-ivory"
        >
          New bundle
        </button>
      </div>
      {error && <p className="mt-4 text-sm text-rust">{error}</p>}

      <div className="mt-8 space-y-4">
        {bundles.map((b) => (
          <div key={b.id} className="flex items-center justify-between rounded-2xl border border-indigo-950/10 bg-white px-6 py-5">
            <div>
              <p className="font-display text-lg text-indigo-950">{b.name}</p>
              <p className="text-sm text-indigo-950/50">{b.tagline}</p>
              <p className="mt-1 font-mono text-sm text-indigo-950">{formatMWK(b.bundlePrice)} · {b.productIds.length} SKUs</p>
            </div>
            <button type="button" className="text-sm font-medium text-gold-700" onClick={() => setEditing(b)}>
              Edit
            </button>
          </div>
        ))}
      </div>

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
  const [slug, setSlug] = useState(bundle?.slug ?? "");
  const [tagline, setTagline] = useState(bundle?.tagline ?? "");
  const [audience, setAudience] = useState(bundle?.audience ?? "");
  const [icon, setIcon] = useState(bundle?.icon ?? "family");
  const [bundlePrice, setBundlePrice] = useState(String(bundle?.bundlePrice ?? ""));
  const [productIds, setProductIds] = useState<string[]>(bundle?.productIds ?? []);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggle = (id: string) => {
    setProductIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const save = async () => {
    setSaving(true);
    setError(null);
    const payload = { name, slug, tagline, audience, icon, bundlePrice: Number(bundlePrice), productIds };
    try {
      const res = await fetch(bundle ? `/api/bundles/${bundle.id}` : "/api/bundles", {
        method: bundle ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) throw new Error(body?.error ?? "Could not save bundle");
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save bundle");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-indigo-950/40 p-4 sm:p-8">
      <div className="w-full max-w-2xl rounded-2xl bg-ivory p-6 shadow-plinth sm:p-8">
        <div className="flex justify-between">
          <h2 className="font-display text-2xl text-indigo-950">{bundle ? "Edit bundle" : "New bundle"}</h2>
          <button type="button" onClick={onClose} className="text-sm text-indigo-950/50">
            Close
          </button>
        </div>
        {error && <p className="mt-4 text-sm text-rust">{error}</p>}
        <div className="mt-6 grid gap-4">
          <input className={fieldClass} placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} />
          <input className={fieldClass} placeholder="Slug" value={slug} onChange={(e) => setSlug(e.target.value)} />
          <input className={fieldClass} placeholder="Tagline" value={tagline} onChange={(e) => setTagline(e.target.value)} />
          <input className={fieldClass} placeholder="Audience" value={audience} onChange={(e) => setAudience(e.target.value)} />
          <select className={fieldClass} value={icon} onChange={(e) => setIcon(e.target.value as Bundle["icon"])}>
            {BUNDLE_ICONS.map((i) => (
              <option key={i} value={i}>
                {i}
              </option>
            ))}
          </select>
          <input className={fieldClass} placeholder="Bundle price MWK" value={bundlePrice} onChange={(e) => setBundlePrice(e.target.value)} />
          <div className="max-h-64 space-y-2 overflow-y-auto rounded-xl border border-indigo-950/10 p-3">
            {products.map((p) => (
              <label key={p.id} className="flex items-center gap-2 text-sm text-indigo-950">
                <input type="checkbox" checked={productIds.includes(p.id)} onChange={() => toggle(p.id)} />
                {p.name}
              </label>
            ))}
          </div>
        </div>
        <div className="mt-6 flex justify-end gap-3">
          <button type="button" onClick={onClose} className="text-sm text-indigo-950/50">
            Cancel
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void save()}
            className="rounded-full bg-indigo-950 px-5 py-2 text-sm font-medium text-ivory disabled:opacity-60"
          >
            {saving ? "Saving…" : "Save"}
          </button>
        </div>
      </div>
    </div>
  );
}
