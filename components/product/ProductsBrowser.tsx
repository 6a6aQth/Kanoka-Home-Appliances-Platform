"use client";

import { useMemo, useState } from "react";
import { Product } from "@/lib/types";
import ProductCard from "./ProductCard";
import { PillSelect } from "@/components/ui/PillSelect";

const stockOptions = ["In Stock", "Low Stock", "Pre-Order"] as const;
const sortOptions = [
  { value: "featured", label: "Featured" },
  { value: "price-asc", label: "Price: Low to High" },
  { value: "price-desc", label: "Price: High to Low" },
  { value: "rating", label: "Highest Rated" },
] as const;

const HOME_APPLIANCE = "home_appliance";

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
  brands: { name: string; typeSlug: string }[];
  initialCategory?: string;
}) {
  const startingType = useMemo(() => {
    const fromCategory = categories.find(
      (category) => category.name === initialCategory || category.slug === initialCategory
    )?.typeSlug;
    const preferred = fromCategory ?? HOME_APPLIANCE;
    if (types.some((type) => type.slug === preferred)) return preferred;
    return types[0]?.slug ?? HOME_APPLIANCE;
  }, [categories, initialCategory, types]);

  const [typeSlug, setTypeSlug] = useState(startingType);
  const [category, setCategory] = useState<string>(() => {
    const match = categories.find((row) => row.name === initialCategory || row.slug === initialCategory);
    return match?.name ?? "All";
  });
  const [brand, setBrand] = useState<string>("All");
  const [stock, setStock] = useState<string[]>([]);
  const [maxPrice, setMaxPrice] = useState<number>(11000000);
  const [sort, setSort] = useState<(typeof sortOptions)[number]["value"]>("featured");

  const categoryNames = useMemo(() => {
    const names = new Set(
      categories.filter((row) => row.typeSlug === typeSlug).map((row) => row.name)
    );
    for (const product of products) {
      if (product.typeSlug === typeSlug) names.add(product.category);
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [categories, products, typeSlug]);

  const brandNames = useMemo(() => {
    const names = new Set(brands.filter((row) => row.typeSlug === typeSlug).map((row) => row.name));
    for (const product of products) {
      if (product.typeSlug === typeSlug) names.add(product.brand);
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [brands, products, typeSlug]);

  const selectType = (slug: string) => {
    setTypeSlug(slug);
    setCategory("All");
    setBrand("All");
  };

  const filtered = useMemo(() => {
    let list = products.filter((p) => {
      if (p.typeSlug !== typeSlug) return false;
      if (category !== "All" && p.category !== category) return false;
      if (brand !== "All" && p.brand !== brand) return false;
      if (stock.length > 0 && !stock.includes(p.stockStatus)) return false;
      if (p.price > maxPrice) return false;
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
  }, [products, typeSlug, category, brand, stock, maxPrice, sort]);

  const toggleStock = (s: string) => {
    setStock((prev) => (prev.includes(s) ? prev.filter((v) => v !== s) : [...prev, s]));
  };

  const TypePicker = (
    <div>
      <p className="mb-3 eyebrow text-indigo-950/40">Type</p>
      <div className="flex flex-wrap gap-2">
        {types.map((type) => (
          <button
            key={type.id}
            type="button"
            onClick={() => selectType(type.slug)}
            className={`rounded-full px-4 py-2 text-sm transition ${
              typeSlug === type.slug ? "bg-indigo-950 text-ivory" : "border border-indigo-950/15 text-indigo-950/70 hover:bg-indigo-950/5"
            }`}
          >
            {type.name}
          </button>
        ))}
      </div>
    </div>
  );

  const selectClass =
    "w-full rounded-lg border border-indigo-950/15 bg-ivory px-3 py-2.5 text-sm text-indigo-950 outline-none focus:border-gold-500";

  const FiltersPanel = (
    <div className="grid grid-cols-2 gap-x-3 gap-y-5 lg:grid-cols-1 lg:gap-8 [&>*]:min-w-0">
      <div>
        <label htmlFor="showroom-category" className="mb-3 block eyebrow text-indigo-950/40">
          Category
        </label>
        <select
          id="showroom-category"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className={`${selectClass} lg:hidden`}
        >
          <option value="All">All categories</option>
          {categoryNames.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
        <div className="hidden space-y-1 lg:block">
          {["All", ...categoryNames].map((c) => (
            <button
              key={c}
              onClick={() => setCategory(c)}
              className={`block w-full rounded-lg px-3 py-2 text-left text-sm transition ${
                category === c ? "bg-indigo-950 text-ivory" : "text-indigo-950/70 hover:bg-indigo-950/5"
              }`}
            >
              {c}
            </button>
          ))}
        </div>
      </div>

      <div>
        <label htmlFor="showroom-brand" className="mb-3 block eyebrow text-indigo-950/40">
          Brand
        </label>
        <select
          id="showroom-brand"
          value={brand}
          onChange={(e) => setBrand(e.target.value)}
          className={selectClass}
        >
          <option value="All">All Brands</option>
          {brandNames.map((b) => (
            <option key={b} value={b}>{b}</option>
          ))}
        </select>
      </div>

      <div className="col-span-2 lg:col-span-1">
        <p className="mb-3 eyebrow text-indigo-950/40">Availability</p>
        <div className="space-y-2">
          {stockOptions.map((s) => (
            <label key={s} className="flex items-center gap-2.5 text-sm text-indigo-950/70">
              <input
                type="checkbox"
                checked={stock.includes(s)}
                onChange={() => toggleStock(s)}
                className="h-4 w-4 rounded border-indigo-950/30 text-gold-500 focus:ring-gold-500"
              />
              {s}
            </label>
          ))}
        </div>
      </div>

      <div className="col-span-2 lg:col-span-1">
        <div className="mb-3 flex items-center justify-between">
          <p className="eyebrow text-indigo-950/40">Max Price</p>
          <span className="font-mono text-xs text-indigo-950/60">MWK {maxPrice.toLocaleString()}</span>
        </div>
        <input
          type="range"
          min={200000}
          max={11000000}
          step={100000}
          value={maxPrice}
          onChange={(e) => setMaxPrice(Number(e.target.value))}
          className="w-full accent-gold-500"
        />
      </div>
    </div>
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-14 lg:px-10">
      <div className="mb-6 flex flex-col gap-4 lg:mb-10 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="eyebrow text-gold-600">The Showroom</p>
          <h1 className="mt-3 font-display text-3xl text-indigo-950 sm:text-4xl">Full Catalogue</h1>
          <div className="mt-5">{TypePicker}</div>
          <p className="mt-4 text-sm text-indigo-950/50">{filtered.length} products available</p>
        </div>
        <PillSelect
          ariaLabel="Sort products"
          value={sort}
          onChange={(value) => setSort(value as typeof sort)}
          options={sortOptions.map((option) => ({ value: option.value, label: option.label }))}
        />
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[240px_1fr] lg:gap-12">
        <aside className="rounded-3xl border border-indigo-950/10 bg-white p-4 lg:rounded-none lg:border-0 lg:bg-transparent lg:p-0">
          {FiltersPanel}
        </aside>

        {filtered.length > 0 ? (
          <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 xl:grid-cols-4">
            {filtered.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-indigo-950/15 py-24 text-center">
            <p className="font-display text-xl text-indigo-950">No products match those filters</p>
            <p className="mt-2 text-sm text-indigo-950/50">Try widening your price range or clearing a filter.</p>
          </div>
        )}
      </div>
    </div>
  );
}
