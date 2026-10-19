"use client";

import { useEffect, useRef, useState } from "react";
import type { Product } from "@/lib/types";
import { slugify } from "@/lib/slugify";
import { formatMWK } from "@/lib/format";
import { FileUpload } from "@/components/ui/file-upload";
import { Onboarding } from "@/components/ui/onboarding";
import { DialogClose } from "@/components/dashboard/DialogClose";

const MAX_PRODUCT_IMAGES = 5;

type CategoryRow = { id: string; name: string; slug: string; typeId?: string };
type BrandOption = { id: string; name: string; typeIds: string[] };
type CatalogueTypeOption = { id: string; name: string; slug: string };
type SpecRow = { label: string; value: string };

const fieldClass =
  "mt-1.5 w-full rounded-2xl border border-indigo-950/10 bg-white px-3.5 py-3 text-base text-indigo-950 outline-none transition focus:border-gold-500 focus:ring-2 focus:ring-gold-500/30 sm:py-2.5 sm:text-sm";
const labelClass = "block text-[0.7rem] font-medium uppercase tracking-[0.14em] text-gold-700";
const chipClass = (on: boolean) =>
  `flex min-h-11 items-center gap-2 rounded-full border px-3 py-2 text-sm text-indigo-950 ${on ? "border-gold-500 bg-gold-50" : "border-indigo-950/10 bg-white"}`;

function iconForCategory(categories: CategoryRow[], categoryId: string): Product["icon"] {
  const name = categories.find((category) => category.id === categoryId)?.name ?? "";
  if (name === "Televisions") return "tv";
  if (name === "Microwaves") return "microwave";
  if (name === "Refrigerators") return "fridge";
  if (name === "Cookers") return "cooker";
  return "washer";
}

function toForm(product: Product | null) {
  return {
    name: product?.name ?? "",
    slug: product?.slug ?? "",
    typeId: product?.typeId ?? "",
    brandId: product?.brandId ?? "",
    categoryId: product?.categoryId ?? "",
    price: product?.price?.toString() ?? "",
    stockCount: String(product?.stockCount ?? 0),
    isPreorder: Boolean(product?.isPreorder),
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
  const [form, setForm] = useState(() => toForm(product));
  const [types, setTypes] = useState<CatalogueTypeOption[]>([]);
  const [brands, setBrands] = useState<BrandOption[]>([]);
  const [galleryFiles, setGalleryFiles] = useState<File[]>([]);
  const [uploadingImages, setUploadingImages] = useState(false);
  const uploadedKeys = useRef(new Set<string>());
  const imageUrlsRef = useRef(form.imageUrls);
  imageUrlsRef.current = form.imageUrls;
  const savedProduct = useRef<Product | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [brandRes, typeRes] = await Promise.all([fetch("/api/brands"), fetch("/api/catalogue-types")]);
        const brandBody = (await brandRes.json().catch(() => null)) as
          | { id?: string; name?: string; types?: { id?: string }[] }[]
          | null;
        const typeBody = (await typeRes.json().catch(() => null)) as CatalogueTypeOption[] | null;
        if (cancelled) return;
        if (brandRes.ok && Array.isArray(brandBody)) {
          setBrands(
            brandBody.flatMap((row) => {
              const typeIds = (row.types ?? []).flatMap((type) => (type.id ? [type.id] : []));
              return row.id && row.name && typeIds.length > 0 ? [{ id: row.id, name: row.name, typeIds }] : [];
            })
          );
        }
        if (typeRes.ok && Array.isArray(typeBody)) {
          setTypes(typeBody);
          setForm((prev) => {
            if (prev.typeId) return prev;
            const home = typeBody.find((type) => type.slug === "home_appliance") ?? typeBody[0];
            return home ? { ...prev, typeId: home.id } : prev;
          });
        }
      } catch {
        /* the selects stay empty and save explains that a type and brand are required */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const brandsForType = brands.filter((brand) => brand.typeIds.includes(form.typeId));
  const categoriesForType = categories.filter((category) => category.typeId === form.typeId);

  const selectType = (typeId: string) => {
    setForm((prev) => ({
      ...prev,
      typeId,
      brandId: brands.some((brand) => brand.id === prev.brandId && brand.typeIds.includes(typeId)) ? prev.brandId : "",
      categoryId: categories.some((category) => category.id === prev.categoryId && category.typeId === typeId)
        ? prev.categoryId
        : "",
    }));
  };

  const addGallery = async (files: File[]) => {
    const fresh = files.filter((file) => {
      const key = `${file.name}:${file.size}:${file.lastModified}`;
      if (uploadedKeys.current.has(key)) return false;
      uploadedKeys.current.add(key);
      return true;
    });
    if (fresh.length === 0) return;
    setUploadingImages(true);
    setError(null);
    try {
      const uploaded: string[] = [];
      for (const file of fresh) uploaded.push(await uploadFile(file));
      const next = [...imageUrlsRef.current, ...uploaded].slice(0, MAX_PRODUCT_IMAGES);
      await persistImages(next);
      setGalleryFiles([]);
    } catch (err) {
      for (const file of fresh) uploadedKeys.current.delete(`${file.name}:${file.size}:${file.lastModified}`);
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploadingImages(false);
    }
  };

  const uploadFile = async (file: File) => {
    const data = new FormData();
    data.set("file", file);
    const res = await fetch("/api/upload", { method: "POST", body: data });
    const body = (await res.json().catch(() => null)) as { url?: string; error?: string } | null;
    if (!res.ok || !body?.url) throw new Error(body?.error ?? "Upload failed");
    return body.url;
  };

  const persistImages = async (imageUrls: string[]) => {
    imageUrlsRef.current = imageUrls;
    setForm((prev) => ({ ...prev, imageUrls }));
    if (!product) return;
    const res = await fetch(`/api/products/${product.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ imageUrls }),
    });
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    if (!res.ok) throw new Error(body?.error ?? "Could not save photos");
  };

  const save = async () => {
    setSaving(true);
    setError(null);
    let imageUrls = imageUrlsRef.current;
    try {
      const uploaded: string[] = [];
      for (const file of galleryFiles) {
        uploaded.push(await uploadFile(file));
      }
      imageUrls = [...imageUrlsRef.current, ...uploaded].slice(0, MAX_PRODUCT_IMAGES);
      imageUrlsRef.current = imageUrls;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
      setSaving(false);
      throw err instanceof Error ? err : new Error("Upload failed");
    }
    const payload = {
      name: form.name,
      slug: product?.slug || slugify(form.name),
      typeId: form.typeId,
      brandId: form.brandId,
      categoryId: form.categoryId,
      price: Number(form.price),
      stockCount: Number(form.stockCount),
      isPreorder: form.isPreorder,
      description: form.description,
      icon: product?.icon ?? iconForCategory(categories, form.categoryId),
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
      savedProduct.current = body;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save product");
      throw err instanceof Error ? err : new Error("Could not save product");
    } finally {
      setSaving(false);
    }
  };

  const readyForPrice =
    form.name.trim().length > 0 && Boolean(form.typeId) && Boolean(form.brandId) && Boolean(form.categoryId);
  const readyForDetails = form.price.trim() !== "" && !Number.isNaN(Number(form.price)) && !Number.isNaN(Number(form.stockCount));

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-indigo-950/50 p-0 sm:items-center sm:p-6">
      <button type="button" aria-label="Close dialog" className="absolute inset-0" onClick={onClose} />
      <div className="relative w-full max-w-4xl">
        <Onboarding
          totalSteps={3}
          canGoNext={(step) => {
            if (uploadingImages) return false;
            if (saving) return false;
            if (step === 1) return readyForPrice;
            if (step === 2) return readyForDetails;
            return true;
          }}
          onComplete={save}
          afterComplete={() => {
            const saved = savedProduct.current;
            if (saved) onSaved(saved);
          }}
          className="shadow-plinth"
        >
          <div className="mb-5 flex items-center justify-between gap-3">
            <Onboarding.StepIndicator />
            <DialogClose onClick={onClose} />
          </div>
          {error && <p className="mb-4 text-sm text-rust">{error}</p>}
          <div className="min-h-0 flex-1 overflow-y-auto sm:min-h-[240px]">
            <Onboarding.Step step={1}>
              <Onboarding.Header
                title={product ? "Edit the product" : "Add a product"}
                description="Name, catalogue type, brand, and the department it belongs to."
              />
              <div className="mt-5 flex flex-col gap-4 md:flex-row md:items-start">
              <div className="order-2 grid min-w-0 flex-1 gap-4 md:order-1">
                <label className={labelClass}>
                  Name
                  <input className={fieldClass} value={form.name} onChange={(e) => set("name", e.target.value)} />
                </label>
                <label className={labelClass}>
                  Type
                  <select className={fieldClass} value={form.typeId} onChange={(e) => selectType(e.target.value)}>
                    <option value="">Select a type</option>
                    {types.map((type) => (
                      <option key={type.id} value={type.id}>
                        {type.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className={labelClass}>
                  Brand
                  <select className={fieldClass} value={form.brandId} onChange={(e) => set("brandId", e.target.value)}>
                    <option value="">Select a brand</option>
                    {brandsForType.map((brand) => (
                      <option key={brand.id} value={brand.id}>
                        {brand.name}
                      </option>
                    ))}
                    {form.brandId && !brandsForType.some((brand) => brand.id === form.brandId) ? (
                      <option value={form.brandId}>{product?.brand ?? "Current brand"}</option>
                    ) : null}
                  </select>
                </label>
                <label className={labelClass}>
                  Category
                  <select className={fieldClass} value={form.categoryId} onChange={(e) => set("categoryId", e.target.value)}>
                    <option value="">Select a category</option>
                    {categoriesForType.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                    {form.categoryId && !categoriesForType.some((c) => c.id === form.categoryId) ? (
                      <option value={form.categoryId}>{product?.category ?? "Current category"}</option>
                    ) : null}
                  </select>
                </label>
              </div>
              <ProductPreview
                name={form.name}
                brand={brands.find((brand) => brand.id === form.brandId)?.name ?? product?.brand ?? ""}
                category={categories.find((category) => category.id === form.categoryId)?.name ?? ""}
                imageUrl={form.imageUrls[0]}
              />
              </div>
            </Onboarding.Step>
            <Onboarding.Step step={2}>
              <Onboarding.Header title="Price and stock" description="What it costs, and how many you can sell." />
              <div className="mt-5 flex flex-col gap-4 md:flex-row md:items-start">
              <div className="order-2 grid min-w-0 flex-1 gap-4 sm:grid-cols-2 md:order-1">
                <label className={labelClass}>
                  Price (MWK)
                  <input
                    className={`${fieldClass} font-mono`}
                    inputMode="numeric"
                    pattern="[0-9]*"
                    value={form.price}
                    onChange={(e) => set("price", e.target.value.replace(/\D/g, ""))}
                  />
                </label>
                <label className={labelClass}>
                  Stock
                  <input className={`${fieldClass} font-mono`} inputMode="numeric" value={form.stockCount} onChange={(e) => set("stockCount", e.target.value)} />
                </label>
                <label className={chipClass(form.isPreorder)}>
                  <input type="checkbox" checked={form.isPreorder} onChange={(e) => set("isPreorder", e.target.checked)} />
                  Pre-order at zero
                </label>
                <label className={chipClass(form.featured)}>
                  <input type="checkbox" checked={form.featured} onChange={(e) => set("featured", e.target.checked)} />
                  Featured
                </label>
                <label className={chipClass(form.newArrival)}>
                  <input type="checkbox" checked={form.newArrival} onChange={(e) => set("newArrival", e.target.checked)} />
                  New arrival
                </label>
              </div>
              <OfferPreview
                name={form.name}
                price={form.price}
                stockCount={form.stockCount}
                isPreorder={form.isPreorder}
                featured={form.featured}
                newArrival={form.newArrival}
              />
              </div>
            </Onboarding.Step>
            <Onboarding.Step step={3}>
              <Onboarding.Header title="Details and photos" description="The story, the specs, and up to five images." />
              <div className="mt-5 grid gap-4">
                <label className={labelClass}>
                  Description
                  <textarea className={`${fieldClass} min-h-[88px]`} value={form.description} onChange={(e) => set("description", e.target.value)} />
                </label>
                <label className={labelClass}>
                  Highlights, one per line
                  <textarea className={`${fieldClass} min-h-[88px]`} value={form.highlights} onChange={(e) => set("highlights", e.target.value)} />
                </label>
                <div>
                  <p className={labelClass}>Specs</p>
                  <div className="mt-2 space-y-2">
                    {form.specs.map((spec, i) => (
                      <div key={i} className="grid grid-cols-1 gap-2 sm:grid-cols-2">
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
                    className="mt-3 rounded-full border border-gold-500/50 px-3 py-1.5 text-xs font-medium text-gold-700"
                    onClick={() => set("specs", [...form.specs, { label: "", value: "" }])}
                  >
                    Add spec
                  </button>
                </div>
                <div>
                  <p className={labelClass}>
                    Images · {form.imageUrls.length} of {MAX_PRODUCT_IMAGES}
                    {uploadingImages ? " · uploading…" : ""}
                  </p>
                  {form.imageUrls.length > 0 && (
                    <ul className="mt-3 flex flex-wrap gap-2">
                      {form.imageUrls.map((url) => (
                        <li key={url} className="relative">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={url} alt="" className="h-16 w-16 rounded-xl object-cover" />
                          <button
                            type="button"
                            className="absolute -right-1 -top-1 rounded-full bg-indigo-950 px-1.5 text-[10px] text-ivory"
                            onClick={() => {
                              void persistImages(imageUrlsRef.current.filter((item) => item !== url)).catch((err) => {
                                setError(err instanceof Error ? err.message : "Could not remove photo");
                              });
                            }}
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
                        onChange={(files) => void addGallery(files)}
                      />
                    </div>
                  )}
                </div>
              </div>
            </Onboarding.Step>
          </div>
          <Onboarding.Navigation className="mt-4 border-t border-gold-500/20 pt-4" completeLabel="Save" />
        </Onboarding>
      </div>
    </div>
  );
}

function ProductPreview({
  name,
  brand,
  category,
  imageUrl,
}: {
  name: string;
  brand: string;
  category: string;
  imageUrl?: string;
}) {
  return (
    <aside className="order-1 w-full shrink-0 md:order-2 md:w-72">
      <div className="overflow-hidden rounded-2xl border border-indigo-950/10 bg-indigo-950 text-ivory">
        <div className="relative flex aspect-[4/3] items-center justify-center bg-indigo-900">
          {imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={imageUrl} alt="" className="h-full w-full object-cover" />
          ) : (
            <span className="font-display text-5xl text-gold-400">{(name || "K").slice(0, 1)}</span>
          )}
        </div>
        <div className="p-4">
          <p className="brand-label text-gold-400">{brand || "Brand"}</p>
          <p className="mt-1 font-display text-xl">{name || "Product name"}</p>
          <p className="mt-1 text-sm text-ivory/70">{category || "Category"}</p>
        </div>
      </div>
    </aside>
  );
}

function OfferPreview({
  name,
  price,
  stockCount,
  isPreorder,
  featured,
  newArrival,
}: {
  name: string;
  price: string;
  stockCount: string;
  isPreorder: boolean;
  featured: boolean;
  newArrival: boolean;
}) {
  const amount = Number(price);
  return (
    <aside className="order-1 w-full shrink-0 md:order-2 md:w-72">
      <div className="rounded-2xl border border-gold-500/30 bg-indigo-950 p-5 text-ivory">
        <p className="text-[0.65rem] font-medium uppercase tracking-[0.16em] text-gold-400">On the product page</p>
        <p className="mt-2 font-display text-xl">{name || "Product name"}</p>
        <p className="mt-3 font-mono text-2xl text-gold-300">{Number.isNaN(amount) || price.trim() === "" ? "MWK —" : formatMWK(amount)}</p>
        <p className="mt-2 text-sm text-ivory/70">{stockCount || "0"} in stock</p>
        <div className="mt-4 flex flex-wrap gap-2">
          {isPreorder && <span className="rounded-full bg-gold-500 px-2.5 py-1 text-xs font-medium text-indigo-950">Pre-order</span>}
          {featured && <span className="rounded-full border border-ivory/30 px-2.5 py-1 text-xs">Featured</span>}
          {newArrival && <span className="rounded-full border border-ivory/30 px-2.5 py-1 text-xs">New arrival</span>}
        </div>
      </div>
    </aside>
  );
}
