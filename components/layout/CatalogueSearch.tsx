"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Search, X } from "lucide-react";
import type { Product } from "@/lib/types";
import { formatMWK } from "@/lib/format";
import BrandLoader from "@/components/ui/BrandLoader";

export default function CatalogueSearch() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [catalogue, setCatalogue] = useState<Product[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) inputRef.current?.focus();
    if (catalogue || loadError) return;
    let cancelled = false;

    const load = () => {
      fetch("/api/products")
        .then(async (res) => {
          if (!res.ok) throw new Error("Could not load catalogue");
          return (await res.json()) as Product[];
        })
        .then((rows) => {
          if (!cancelled) setCatalogue(rows);
        })
        .catch((err: unknown) => {
          if (!cancelled) setLoadError(err instanceof Error ? err.message : "Could not load catalogue");
        });
    };

    if (open) {
      load();
      return () => {
        cancelled = true;
      };
    }

    const timeout = window.setTimeout(load, 500);
    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
    };
  }, [open, catalogue, loadError]);

  const hits = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q || !catalogue) return [];
    return catalogue
      .filter((p) => {
        const hay = `${p.name} ${p.brand} ${p.sku ?? ""} ${p.category}`.toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 8);
  }, [catalogue, query]);

  return (
    <>
      <button
        type="button"
        aria-label="Search catalogue"
        onClick={() => setOpen(true)}
        className="flex h-10 w-10 items-center justify-center rounded-full text-indigo-950/70 transition hover:bg-indigo-950/5"
      >
        <Search className="h-4.5 w-4.5" />
      </button>

      {open && (
        <div className="fixed inset-0 z-[60]">
          <button
            type="button"
            className="absolute inset-0 bg-indigo-950/40"
            aria-label="Close search"
            onClick={() => setOpen(false)}
          />
          <div className="relative mx-auto mt-16 w-[min(92vw,36rem)] rounded-3xl border border-indigo-950/10 bg-ivory p-4 shadow-lg">
            <div className="flex items-center gap-2 rounded-full border border-indigo-950/15 px-4">
              <Search className="h-4 w-4 shrink-0 text-indigo-950/40" />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search name, brand, or SKU"
                className="h-12 w-full bg-transparent text-sm text-indigo-950 outline-none"
              />
              <button type="button" aria-label="Close search" onClick={() => setOpen(false)}>
                <X className="h-4 w-4 text-indigo-950/50" />
              </button>
            </div>
            <div className="mt-3 max-h-80 overflow-y-auto">
              {loadError && <p className="px-2 py-3 text-sm text-indigo-950/50">{loadError}</p>}
              {!loadError && !catalogue && <BrandLoader compact label="Loading catalogue" />}
              {catalogue && query.trim() && hits.length === 0 && (
                <p className="px-2 py-3 text-sm text-indigo-950/50">No matching products</p>
              )}
              {hits.map((p) => (
                <Link
                  key={p.id}
                  href={`/products/${p.slug}`}
                  onClick={() => setOpen(false)}
                  className="flex items-center justify-between gap-4 rounded-2xl px-3 py-3 hover:bg-indigo-950/5"
                >
                  <span>
                    <span className="block text-sm text-indigo-950">{p.name}</span>
                    <span className="block text-xs text-indigo-950/45">{p.brand} · {p.category}</span>
                  </span>
                  <span className="shrink-0 font-mono text-xs text-indigo-950/60">{formatMWK(p.price)}</span>
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
