"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Product } from "@/lib/types";
import { formatMWK } from "@/lib/format";
import BrandLoader from "@/components/ui/BrandLoader";
import { GooeyInput } from "@/components/ui/gooey-input";

export default function CatalogueSearch() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [catalogue, setCatalogue] = useState<Product[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [narrow, setNarrow] = useState(false);

  useEffect(() => {
    const query = window.matchMedia("(max-width: 639px)");
    const apply = () => setNarrow(query.matches);
    apply();
    query.addEventListener("change", apply);
    return () => query.removeEventListener("change", apply);
  }, []);

  useEffect(() => {
    setQuery("");
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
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

  const showResults = open && (query.trim().length > 0 || Boolean(loadError) || catalogue === null);

  return (
    <div className={`relative z-20 ${narrow ? "w-10" : ""}`}>
      <div className={narrow && open ? "absolute right-0 top-0 z-30" : undefined}>
      <GooeyInput
        key={pathname}
        placeholder="Search..."
        value={query}
        onValueChange={setQuery}
        onOpenChange={setOpen}
        collapsedWidth={narrow ? 40 : 115}
        expandedWidth={narrow ? 210 : 168}
        expandedOffset={narrow ? 0 : 50}
        iconOnlyCollapsed={narrow}
      />
      </div>
      {showResults && (
        <div className="absolute right-0 top-12 z-[60] w-[min(92vw,22rem)] rounded-3xl border border-indigo-950/10 bg-ivory p-3 shadow-lg">
          <div className="max-h-80 overflow-y-auto">
            {loadError && <p className="px-2 py-3 text-sm text-indigo-950/50">{loadError}</p>}
            {!loadError && !catalogue && <BrandLoader compact label="Loading catalogue" />}
            {catalogue && query.trim() && hits.length === 0 && (
              <p className="px-2 py-3 text-sm text-indigo-950/50">No matching products</p>
            )}
            {hits.map((p) => (
              <Link
                key={p.id}
                href={`/products/${p.slug}`}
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
      )}
    </div>
  );
}
