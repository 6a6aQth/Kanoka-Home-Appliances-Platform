"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowUpDown, ChevronDown, X } from "lucide-react";
import { Product } from "@/lib/types";
import ProductCard from "./ProductCard";

const sortOptions = [
  { value: "featured", label: "Featured" },
  { value: "price-asc", label: "Price: Low to High" },
  { value: "price-desc", label: "Price: High to Low" },
  { value: "rating", label: "Highest Rated" },
] as const;

type PriceBracket = {
  id: string;
  label: string;
  min?: number;
  max?: number;
};

const PRICE_BRACKETS: PriceBracket[] = [
  { id: "under-500k", label: "Under MWK 500,000", max: 500_000 },
  { id: "500k-1.5m", label: "MWK 500,000 to MWK 1,500,000", min: 500_000, max: 1_500_000 },
  { id: "1.5m-5m", label: "MWK 1,500,000 to MWK 5,000,000", min: 1_500_000, max: 5_000_000 },
  { id: "5m-10m", label: "MWK 5,000,000 to MWK 10,000,000", min: 5_000_000, max: 10_000_000 },
  { id: "over-10m", label: "Over MWK 10,000,000", min: 10_000_000 },
];

type OpenMenu = "applied" | "type" | "brand" | "price" | "sort" | null;

export default function ProductsBrowser({
  products,
  categories,
  types,
  brands,
  initialCategory,
}: {
  products: Product[];
  categories: { name: string; slug: string; typeSlug: string }[];
  types: { id: string; name: string; slug: string }[];
  brands: { name: string; types: { slug: string }[] }[];
  initialCategory?: string;
}) {
  const [typeSlug, setTypeSlug] = useState<string>("All");
  const resolveCategory = (raw?: string) => {
    if (!raw) return "All";
    const match = categories.find(
      (row) => row.name.toLowerCase() === raw.toLowerCase() || row.slug.toLowerCase() === raw.toLowerCase()
    );
    return match?.name ?? "All";
  };
  const [category, setCategory] = useState<string>(() => resolveCategory(initialCategory));

  useEffect(() => {
    if (initialCategory !== undefined) {
      setCategory(resolveCategory(initialCategory));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialCategory]);
  const [brand, setBrand] = useState<string>("All");
  const [priceBracketId, setPriceBracketId] = useState<string>("All");
  const [sort, setSort] = useState<(typeof sortOptions)[number]["value"]>("featured");
  const [openMenu, setOpenMenu] = useState<OpenMenu>(null);
  const [showAllMobileCats, setShowAllMobileCats] = useState(false);

  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!openMenu) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenMenu(null);
    };
    const onClickOutside = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        if (window.innerWidth >= 1024) setOpenMenu(null);
      }
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClickOutside);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClickOutside);
    };
  }, [openMenu]);

  const categoryNames = useMemo(() => {
    const names = new Set(
      (typeSlug === "All" ? categories : categories.filter((row) => row.typeSlug === typeSlug)).map((row) => row.name)
    );
    for (const product of products) {
      if (typeSlug === "All" || product.typeSlug === typeSlug) names.add(product.category);
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [categories, products, typeSlug]);

  const brandNames = useMemo(() => {
    const names = new Set(
      (typeSlug === "All"
        ? brands
        : brands.filter((row) => row.types.some((type) => type.slug === typeSlug))
      ).map((row) => row.name)
    );
    for (const product of products) {
      if (typeSlug === "All" || product.typeSlug === typeSlug) names.add(product.brand);
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [brands, products, typeSlug]);

  const selectType = (slug: string) => {
    setTypeSlug(slug);
    setCategory("All");
    setBrand("All");
    setOpenMenu(null);
  };

  const activePriceBracket = useMemo(
    () => PRICE_BRACKETS.find((b) => b.id === priceBracketId) ?? null,
    [priceBracketId]
  );

  const filtered = useMemo(() => {
    let list = products.filter((p) => {
      if (typeSlug !== "All" && p.typeSlug !== typeSlug) return false;
      if (category !== "All" && p.category !== category) return false;
      if (brand !== "All" && p.brand !== brand) return false;
      if (activePriceBracket) {
        if (activePriceBracket.min != null && p.price < activePriceBracket.min) return false;
        if (activePriceBracket.max != null && p.price > activePriceBracket.max) return false;
      }
      return true;
    });
    switch (sort) {
      case "price-asc":
        list = [...list].sort((a, b) => a.price - b.price);
        break;
      case "price-desc":
        list = [...list].sort((a, b) => b.price - a.price);
        break;
      case "rating":
        list = [...list].sort((a, b) => b.rating - a.rating);
        break;
      default:
        list = [...list].sort((a, b) => Number(b.featured) - Number(a.featured));
    }
    return list;
  }, [products, typeSlug, category, brand, activePriceBracket, sort]);

  const appliedFilters = useMemo(() => {
    const items: { key: string; label: string; clear: () => void }[] = [];
    if (category !== "All") {
      items.push({ key: "category", label: `Category: ${category}`, clear: () => setCategory("All") });
    }
    if (typeSlug !== "All") {
      const tName = types.find((t) => t.slug === typeSlug)?.name ?? typeSlug;
      items.push({ key: "type", label: `Type: ${tName}`, clear: () => setTypeSlug("All") });
    }
    if (brand !== "All") {
      items.push({ key: "brand", label: `Brand: ${brand}`, clear: () => setBrand("All") });
    }
    if (activePriceBracket) {
      items.push({ key: "price", label: `Price: ${activePriceBracket.label}`, clear: () => setPriceBracketId("All") });
    }
    return items;
  }, [category, typeSlug, types, brand, activePriceBracket]);

  const clearAllFilters = () => {
    setTypeSlug("All");
    setCategory("All");
    setBrand("All");
    setPriceBracketId("All");
    setOpenMenu(null);
  };

  const activeSortLabel = sortOptions.find((o) => o.value === sort)?.label ?? "Featured";
  const mobileCategories = showAllMobileCats ? categoryNames : categoryNames.slice(0, 8);

  const renderFilterOptions = (menu: Exclude<OpenMenu, null>) => {
    if (menu === "applied") {
      return (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-2">
            {appliedFilters.map((f) => (
              <button
                key={f.key}
                type="button"
                onClick={() => {
                  f.clear();
                  if (appliedFilters.length <= 1) setOpenMenu(null);
                }}
                className="inline-flex items-center gap-1.5 rounded-full bg-indigo-950 px-3 py-1.5 text-xs font-medium text-ivory hover:bg-indigo-900"
              >
                {f.label}
                <X className="h-3.5 w-3.5" />
              </button>
            ))}
          </div>
          <div className="border-t border-indigo-950/10 pt-2">
            <button
              type="button"
              onClick={clearAllFilters}
              className="text-xs font-medium text-indigo-950/70 underline hover:text-indigo-950"
            >
              Clear All
            </button>
          </div>
        </div>
      );
    }

    if (menu === "type") {
      const opts = [{ value: "All", label: "All Types" }, ...types.map((t) => ({ value: t.slug, label: t.name }))];
      return (
        <ul className="space-y-1">
          {opts.map((opt) => (
            <li key={opt.value}>
              <label className="flex cursor-pointer items-center gap-2.5 rounded-xl px-2 py-2 text-sm text-indigo-950 hover:bg-stone-150/60">
                <input
                  type="radio"
                  name="showroom-type"
                  checked={typeSlug === opt.value}
                  onChange={() => selectType(opt.value)}
                  className="h-4 w-4 accent-indigo-950"
                />
                <span>{opt.label}</span>
              </label>
            </li>
          ))}
        </ul>
      );
    }

    if (menu === "brand") {
      const opts = ["All", ...brandNames];
      return (
        <ul className="max-h-64 space-y-1 overflow-y-auto">
          {opts.map((opt) => (
            <li key={opt}>
              <label className="flex cursor-pointer items-center gap-2.5 rounded-xl px-2 py-2 text-sm text-indigo-950 hover:bg-stone-150/60">
                <input
                  type="radio"
                  name="showroom-brand"
                  checked={brand === opt}
                  onChange={() => {
                    setBrand(opt);
                    setOpenMenu(null);
                  }}
                  className="h-4 w-4 accent-indigo-950"
                />
                <span>{opt === "All" ? "All Brands" : opt}</span>
              </label>
            </li>
          ))}
        </ul>
      );
    }

    if (menu === "price") {
      return (
        <ul className="space-y-1">
          <li>
            <label className="flex cursor-pointer items-center gap-2.5 rounded-xl px-2 py-2 text-sm text-indigo-950 hover:bg-stone-150/60">
              <input
                type="radio"
                name="showroom-price"
                checked={priceBracketId === "All"}
                onChange={() => {
                  setPriceBracketId("All");
                  setOpenMenu(null);
                }}
                className="h-4 w-4 accent-indigo-950"
              />
              <span>Any price</span>
            </label>
          </li>
          {PRICE_BRACKETS.map((b) => (
            <li key={b.id}>
              <label className="flex cursor-pointer items-center gap-2.5 rounded-xl px-2 py-2 text-sm text-indigo-950 hover:bg-stone-150/60">
                <input
                  type="radio"
                  name="showroom-price"
                  checked={priceBracketId === b.id}
                  onChange={() => {
                    setPriceBracketId(b.id);
                    setOpenMenu(null);
                  }}
                  className="h-4 w-4 accent-indigo-950"
                />
                <span>{b.label}</span>
              </label>
            </li>
          ))}
        </ul>
      );
    }

    return (
      <ul className="space-y-1">
        {sortOptions.map((opt) => (
          <li key={opt.value}>
            <label className="flex cursor-pointer items-center gap-2.5 rounded-xl px-2 py-2 text-sm text-indigo-950 hover:bg-stone-150/60">
              <input
                type="radio"
                name="showroom-sort"
                checked={sort === opt.value}
                onChange={() => {
                  setSort(opt.value);
                  setOpenMenu(null);
                }}
                className="h-4 w-4 accent-indigo-950"
              />
              <span>{opt.label}</span>
            </label>
          </li>
        ))}
      </ul>
    );
  };

  const menuTitle: Record<Exclude<OpenMenu, null>, string> = {
    applied: `${appliedFilters.length} ${appliedFilters.length === 1 ? "filter" : "filters"} applied`,
    type: "Type",
    brand: "Brand",
    price: "Price",
    sort: "Sort",
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-10 lg:px-10">
      <div className="mb-5">
        <h1 className="font-display text-2xl text-indigo-950 sm:text-3xl">Shop by category</h1>
      </div>

      {/* Mobile: category list (capped at 8 initially) */}
      <div className="mb-4 lg:hidden">
        <ul className="space-y-2 text-sm">
          {category !== "All" && (
            <li>
              <button
                type="button"
                onClick={() => setCategory("All")}
                className="text-left text-xs font-medium text-gold-600 underline"
              >
                All Categories
              </button>
            </li>
          )}
          {mobileCategories.map((cat) => (
            <li key={cat}>
              <button
                type="button"
                onClick={() => setCategory(category === cat ? "All" : cat)}
                className={`text-left transition ${
                  category === cat ? "font-semibold text-indigo-950 underline" : "text-indigo-950/75 hover:text-indigo-950"
                }`}
              >
                {cat}
              </button>
            </li>
          ))}
        </ul>
        {categoryNames.length > 8 && (
          <button
            type="button"
            onClick={() => setShowAllMobileCats((prev) => !prev)}
            className="mt-2.5 text-xs font-medium text-indigo-950/60 underline hover:text-indigo-950"
          >
            {showAllMobileCats ? "Show fewer" : `See all (${categoryNames.length})`}
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[220px_1fr] lg:gap-10">
        {/* Desktop: Left sidebar categories */}
        <aside className="hidden lg:block">
          <ul className="space-y-2.5 text-sm">
            <li>
              <button
                type="button"
                onClick={() => setCategory("All")}
                className={`text-left transition ${
                  category === "All" ? "font-semibold text-indigo-950" : "text-indigo-950/70 hover:text-indigo-950"
                }`}
              >
                All Categories
              </button>
            </li>
            {categoryNames.map((cat) => (
              <li key={cat}>
                <button
                  type="button"
                  onClick={() => setCategory(category === cat ? "All" : cat)}
                  className={`text-left transition ${
                    category === cat ? "font-semibold text-indigo-950 underline" : "text-indigo-950/70 hover:text-indigo-950"
                  }`}
                >
                  {cat}
                </button>
              </li>
            ))}
          </ul>
        </aside>

        <div ref={barRef} className="min-w-0">
          {/* Filter pills bar */}
          <div className="relative border-y border-indigo-950/10 py-3 lg:border-t-0 lg:border-b-0 lg:py-0">
            <div className="flex items-center gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:flex-wrap lg:gap-2.5 lg:overflow-visible">
              {appliedFilters.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => setOpenMenu(openMenu === "applied" ? null : "applied")}
                    className="inline-flex shrink-0 items-center gap-2 rounded-full bg-indigo-950 px-4 py-1.5 text-xs font-medium text-ivory transition hover:bg-indigo-900 lg:px-5 lg:py-2"
                  >
                    <span>
                      {appliedFilters.length} {appliedFilters.length === 1 ? "filter" : "filters"} applied
                    </span>
                    <ChevronDown className="h-3.5 w-3.5" />
                  </button>
                  <span className="h-5 w-px shrink-0 bg-indigo-950/15" aria-hidden="true" />
                </>
              )}

              <button
                type="button"
                onClick={() => setOpenMenu(openMenu === "type" ? null : "type")}
                className={`inline-flex shrink-0 items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium transition lg:px-5 lg:py-2 ${
                  typeSlug !== "All"
                    ? "bg-indigo-950 text-ivory"
                    : "border border-indigo-950/20 bg-white text-indigo-950 hover:border-indigo-950/40"
                }`}
              >
                <span>{typeSlug !== "All" ? "Type (1)" : "Type"}</span>
                <ChevronDown className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={() => setOpenMenu(openMenu === "brand" ? null : "brand")}
                className={`inline-flex shrink-0 items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium transition lg:px-5 lg:py-2 ${
                  brand !== "All"
                    ? "bg-indigo-950 text-ivory"
                    : "border border-indigo-950/20 bg-white text-indigo-950 hover:border-indigo-950/40"
                }`}
              >
                <span>{brand !== "All" ? "Brand (1)" : "Brand"}</span>
                <ChevronDown className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={() => setOpenMenu(openMenu === "price" ? null : "price")}
                className={`inline-flex shrink-0 items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium transition lg:px-5 lg:py-2 ${
                  priceBracketId !== "All"
                    ? "bg-indigo-950 text-ivory"
                    : "border border-indigo-950/20 bg-white text-indigo-950 hover:border-indigo-950/40"
                }`}
              >
                <span>{priceBracketId !== "All" ? "Price (1)" : "Price"}</span>
                <ChevronDown className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Desktop popover for filter pills */}
            {openMenu && openMenu !== "sort" && (
              <div className="hidden lg:block">
                <div className="absolute left-0 top-full z-30 mt-2 w-72 rounded-2xl border border-indigo-950/10 bg-white p-3 shadow-lg">
                  {renderFilterOptions(openMenu)}
                </div>
              </div>
            )}
          </div>

          {/* Second pane: Results count & Sort */}
          <div className="relative flex items-center justify-between border-b border-indigo-950/10 py-3 lg:mt-4 lg:border-t lg:border-b">
            <p className="text-xs font-medium text-indigo-950/60 sm:text-sm">
              {filtered.length} {filtered.length === 1 ? "result" : "results"}
            </p>
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenMenu(openMenu === "sort" ? null : "sort")}
                className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium text-indigo-950 hover:bg-indigo-950/5 sm:text-sm"
              >
                <ArrowUpDown className="h-3.5 w-3.5 lg:hidden" />
                <span className="lg:hidden">Sort</span>
                <span className="hidden lg:inline">Sort: {activeSortLabel}</span>
                <ChevronDown className="hidden h-3.5 w-3.5 lg:inline" />
              </button>

              {openMenu === "sort" && (
                <div className="hidden lg:block">
                  <div className="absolute right-0 top-full z-30 mt-2 w-56 rounded-2xl border border-indigo-950/10 bg-white p-2 shadow-lg">
                    {renderFilterOptions("sort")}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Products grid */}
          {filtered.length > 0 ? (
            <div className="mt-6 grid grid-cols-2 items-stretch gap-x-4 gap-y-8 md:grid-cols-3 xl:grid-cols-4">
              {filtered.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          ) : (
            <div className="mt-6 flex flex-col items-center justify-center rounded-3xl border border-dashed border-indigo-950/15 py-24 text-center">
              <p className="font-display text-xl text-indigo-950">No products match those filters</p>
              <p className="mt-2 text-sm text-indigo-950/50">Try clearing a filter to see more products.</p>
              {appliedFilters.length > 0 && (
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="mt-4 rounded-full bg-indigo-950 px-5 py-2 text-xs font-medium text-ivory hover:bg-indigo-900"
                >
                  Clear All
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Mobile centered floating modal when a filter or sort pill is tapped */}
      {openMenu && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 lg:hidden">
          <button
            type="button"
            aria-label="Close filter"
            className="absolute inset-0 bg-indigo-950/45"
            onClick={() => setOpenMenu(null)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label={menuTitle[openMenu]}
            className="relative w-full max-w-sm max-h-[75vh] overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl"
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-display text-xl font-semibold text-indigo-950">{menuTitle[openMenu]}</h3>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setOpenMenu(null)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-stone-150/80 text-indigo-950/70 hover:bg-stone-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {renderFilterOptions(openMenu)}
          </div>
        </div>
      )}
    </div>
  );
}
