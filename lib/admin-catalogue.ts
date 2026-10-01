import { eq } from "drizzle-orm";
import { createDb } from "@/lib/db";
import {
  bundleItems,
  bundles,
  categories,
  deliveryStations,
  products,
  type SpecEntry,
} from "@/lib/db/schema";
import { getProductById, listBundles } from "@/lib/catalogue";
import { BUNDLE_ICONS, PRODUCT_ICONS } from "@/lib/catalogue-icons";
import { isDistrict } from "@/lib/districts";
import { isForeignKeyViolation, isUniqueViolation } from "@/lib/pg-error";
import { canonicalBrandName } from "@/lib/brands";
import { slugify } from "@/lib/slugify";
import { deriveStockStatus } from "@/lib/stock";
import { isUuid } from "@/lib/uuid";
import type { Bundle, DeliveryStation, Product } from "@/lib/types";

export class CatalogueError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
    this.name = "CatalogueError";
  }
}

function asRecord(body: unknown): Record<string, unknown> {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new CatalogueError("Invalid JSON", 400);
  }
  return body as Record<string, unknown>;
}

function str(body: Record<string, unknown>, camel: string, snake?: string): string | undefined {
  const raw = body[camel] ?? (snake ? body[snake] : undefined);
  if (raw == null) return undefined;
  if (typeof raw !== "string") throw new CatalogueError(`${camel} must be a string`, 400);
  const trimmed = raw.trim();
  return trimmed === "" ? undefined : trimmed;
}

function bool(body: Record<string, unknown>, camel: string, snake?: string): boolean | undefined {
  const raw = body[camel] ?? (snake ? body[snake] : undefined);
  if (raw == null) return undefined;
  if (typeof raw === "boolean") return raw;
  throw new CatalogueError(`${camel} must be a boolean`, 400);
}

function int(body: Record<string, unknown>, camel: string, snake?: string): number | undefined {
  const raw = body[camel] ?? (snake ? body[snake] : undefined);
  if (raw == null) return undefined;
  if (typeof raw !== "number" || !Number.isInteger(raw)) {
    throw new CatalogueError(`${camel} must be an integer`, 400);
  }
  return raw;
}

function requireStr(body: Record<string, unknown>, camel: string, snake?: string): string {
  const value = str(body, camel, snake);
  if (!value) throw new CatalogueError(`${camel} is required`, 400);
  return value;
}

async function requireBrand(name: string): Promise<string> {
  const canonical = await canonicalBrandName(name);
  if (!canonical) {
    throw new CatalogueError("Choose a brand from the list. Add a new brand on the Categories page first.", 400);
  }
  return canonical;
}

function parseSpecs(raw: unknown): SpecEntry[] {
  if (raw == null) return [];
  if (!Array.isArray(raw)) throw new CatalogueError("specs must be an array", 400);
  return raw.map((entry, i) => {
    if (!entry || typeof entry !== "object") throw new CatalogueError(`specs[${i}] is invalid`, 400);
    const rec = entry as { label?: unknown; value?: unknown };
    if (typeof rec.label !== "string" || typeof rec.value !== "string") {
      throw new CatalogueError(`specs[${i}] needs string label and value`, 400);
    }
    return { label: rec.label.trim(), value: rec.value.trim() };
  }).filter((s) => s.label && s.value);
}

const MAX_PRODUCT_IMAGES = 5;

function parseImageUrls(raw: unknown): string[] | undefined {
  if (raw == null) return undefined;
  if (!Array.isArray(raw)) throw new CatalogueError("imageUrls must be an array", 400);
  if (raw.length > MAX_PRODUCT_IMAGES) {
    throw new CatalogueError(`A product can have at most ${MAX_PRODUCT_IMAGES} images`, 400);
  }
  return raw.map((entry, i) => {
    if (typeof entry !== "string") throw new CatalogueError(`imageUrls[${i}] must be an https URL`, 400);
    const trimmed = entry.trim();
    if (!trimmed) throw new CatalogueError(`imageUrls[${i}] must be an https URL`, 400);
    let url: URL;
    try {
      url = new URL(trimmed);
    } catch {
      throw new CatalogueError(`imageUrls[${i}] must be an https URL`, 400);
    }
    if (url.protocol !== "https:") throw new CatalogueError(`imageUrls[${i}] must be an https URL`, 400);
    return url.toString();
  });
}

function coverAndGallery(imageUrl: string | null, imageUrls: string[] | undefined, fallback: string[] = []) {
  const base = (imageUrls ?? fallback).slice(0, MAX_PRODUCT_IMAGES);
  const withCover = imageUrl && !base.includes(imageUrl) ? [imageUrl, ...base] : base;
  const gallery = (imageUrl ? [imageUrl, ...withCover.filter((url) => url !== imageUrl)] : withCover).slice(
    0,
    MAX_PRODUCT_IMAGES
  );
  return { imageUrl: gallery[0] ?? null, imageUrls: gallery };
}

function parseHighlights(raw: unknown): string[] {
  if (raw == null) return [];
  if (typeof raw === "string") {
    return raw
      .split("\n")
      .map((h) => h.trim())
      .filter(Boolean);
  }
  if (!Array.isArray(raw)) throw new CatalogueError("highlights must be an array of strings", 400);
  return raw.map((h, i) => {
    if (typeof h !== "string") throw new CatalogueError(`highlights[${i}] must be a string`, 400);
    return h.trim();
  }).filter(Boolean);
}

function parseProductIds(raw: unknown): string[] {
  if (raw == null) return [];
  if (!Array.isArray(raw)) throw new CatalogueError("productIds must be an array", 400);
  const ids = raw.map((id, i) => {
    if (typeof id !== "string" || !isUuid(id)) throw new CatalogueError(`productIds[${i}] must be a UUID`, 400);
    return id;
  });
  return [...new Set(ids)];
}

function asProductIcon(value: string): (typeof PRODUCT_ICONS)[number] {
  if ((PRODUCT_ICONS as readonly string[]).includes(value)) return value as (typeof PRODUCT_ICONS)[number];
  throw new CatalogueError(`icon must be one of: ${PRODUCT_ICONS.join(", ")}`, 400);
}

function asBundleIcon(value: string): (typeof BUNDLE_ICONS)[number] {
  if ((BUNDLE_ICONS as readonly string[]).includes(value)) return value as (typeof BUNDLE_ICONS)[number];
  throw new CatalogueError(`icon must be one of: ${BUNDLE_ICONS.join(", ")}`, 400);
}

async function requireProduct(id: string): Promise<typeof products.$inferSelect> {
  if (!isUuid(id)) throw new CatalogueError("Product not found", 404);
  const db = createDb();
  const [row] = await db.select().from(products).where(eq(products.id, id)).limit(1);
  if (!row) throw new CatalogueError("Product not found", 404);
  return row;
}

export async function createProduct(body: unknown): Promise<Product> {
  const rec = asRecord(body);
  const name = requireStr(rec, "name");
  const sku = requireStr(rec, "sku");
  const slug = str(rec, "slug") ?? slugify(name);
  if (!slug) throw new CatalogueError("slug is required", 400);
  const brand = await requireBrand(requireStr(rec, "brand"));
  const categoryId = requireStr(rec, "categoryId", "category_id");
  if (!isUuid(categoryId)) throw new CatalogueError("categoryId must be a UUID", 400);
  const price = int(rec, "price", "price_mwk");
  if (price == null || price < 0) throw new CatalogueError("price must be a non-negative integer", 400);
  const compareAt = int(rec, "compareAtPrice", "compare_at_price_mwk") ?? null;
  if (compareAt != null && compareAt < 0) throw new CatalogueError("compareAtPrice must be non-negative", 400);
  const stockCount = int(rec, "stockCount", "stock_count") ?? 0;
  if (stockCount < 0) throw new CatalogueError("stockCount must be >= 0", 400);
  const isPreorder = bool(rec, "isPreorder", "is_preorder") ?? false;
  const warrantyDays = int(rec, "warrantyDays", "warranty_days");
  if (warrantyDays == null || warrantyDays < 1) throw new CatalogueError("warrantyDays must be >= 1", 400);
  const description = requireStr(rec, "description");
  const icon = asProductIcon(requireStr(rec, "icon"));
  const featured = bool(rec, "featured") ?? false;
  const newArrival = bool(rec, "newArrival", "new_arrival") ?? false;
  const imageUrl = str(rec, "imageUrl", "image_url") ?? null;
  const images = coverAndGallery(imageUrl, parseImageUrls(rec.imageUrls ?? rec.image_urls));
  const specs = parseSpecs(rec.specs);
  const highlights = parseHighlights(rec.highlights);

  const db = createDb();
  const [category] = await db.select().from(categories).where(eq(categories.id, categoryId)).limit(1);
  if (!category) throw new CatalogueError("Category not found", 400);

  try {
    const [inserted] = await db
      .insert(products)
      .values({
        sku,
        slug,
        name,
        brand,
        categoryId,
        subCategory: "",
        priceMwk: price,
        compareAtPriceMwk: compareAt,
        stockCount,
        isPreorder,
        stockStatus: deriveStockStatus(stockCount, isPreorder),
        warrantyDays,
        description,
        specs,
        highlights,
        icon,
        featured,
        newArrival,
        imageUrl: images.imageUrl,
        imageUrls: images.imageUrls,
      })
      .returning({ id: products.id });

    const product = await getProductById(inserted.id);
    if (!product) throw new CatalogueError("Product create failed", 500);
    return product;
  } catch (err) {
    if (err instanceof CatalogueError) throw err;
    if (isUniqueViolation(err)) throw new CatalogueError("SKU or slug already exists", 409);
    throw err;
  }
}

export async function patchProduct(id: string, body: unknown): Promise<Product> {
  const existing = await requireProduct(id);
  const rec = asRecord(body);

  const name = str(rec, "name") ?? existing.name;
  const sku = str(rec, "sku") ?? existing.sku;
  const slug = str(rec, "slug") ?? existing.slug;
  const brand = await requireBrand(str(rec, "brand") ?? existing.brand);
  const categoryId = str(rec, "categoryId", "category_id") ?? existing.categoryId;
  if (!isUuid(categoryId)) throw new CatalogueError("categoryId must be a UUID", 400);
  const price = int(rec, "price", "price_mwk") ?? existing.priceMwk;
  if (price < 0) throw new CatalogueError("price must be a non-negative integer", 400);
  let compareAt = existing.compareAtPriceMwk;
  if ("compareAtPrice" in rec || "compare_at_price_mwk" in rec) {
    const next = int(rec, "compareAtPrice", "compare_at_price_mwk");
    compareAt = next ?? null;
    if (compareAt != null && compareAt < 0) throw new CatalogueError("compareAtPrice must be non-negative", 400);
  }
  const stockCount = int(rec, "stockCount", "stock_count") ?? existing.stockCount;
  if (stockCount < 0) throw new CatalogueError("stockCount must be >= 0", 400);
  const isPreorder = bool(rec, "isPreorder", "is_preorder") ?? existing.isPreorder;
  const warrantyDays = int(rec, "warrantyDays", "warranty_days") ?? existing.warrantyDays;
  if (warrantyDays < 1) throw new CatalogueError("warrantyDays must be >= 1", 400);
  const description = str(rec, "description") ?? existing.description;
  const icon = rec.icon != null ? asProductIcon(requireStr(rec, "icon")) : asProductIcon(existing.icon);
  const featured = bool(rec, "featured") ?? existing.featured;
  const newArrival = bool(rec, "newArrival", "new_arrival") ?? existing.newArrival;
  let imageUrl = existing.imageUrl;
  if ("imageUrl" in rec || "image_url" in rec) {
    imageUrl = str(rec, "imageUrl", "image_url") ?? null;
  }
  const parsedGallery = "imageUrls" in rec || "image_urls" in rec ? parseImageUrls(rec.imageUrls ?? rec.image_urls) : undefined;
  const images = coverAndGallery(imageUrl, parsedGallery, existing.imageUrls ?? []);
  const specs = "specs" in rec ? parseSpecs(rec.specs) : existing.specs;
  const highlights = "highlights" in rec ? parseHighlights(rec.highlights) : existing.highlights;

  const db = createDb();
  const [category] = await db.select().from(categories).where(eq(categories.id, categoryId)).limit(1);
  if (!category) throw new CatalogueError("Category not found", 400);

  try {
    await db
      .update(products)
      .set({
        sku,
        slug,
        name,
        brand,
        categoryId,
        subCategory: existing.subCategory || "",
        priceMwk: price,
        compareAtPriceMwk: compareAt,
        stockCount,
        isPreorder,
        stockStatus: deriveStockStatus(stockCount, isPreorder),
        warrantyDays,
        description,
        specs,
        highlights,
        icon,
        featured,
        newArrival,
        imageUrl: images.imageUrl,
        imageUrls: images.imageUrls,
      })
      .where(eq(products.id, id));
  } catch (err) {
    if (isUniqueViolation(err)) throw new CatalogueError("SKU or slug already exists", 409);
    throw err;
  }

  const product = await getProductById(id);
  if (!product) throw new CatalogueError("Product not found", 404);
  return product;
}

export async function deleteProduct(id: string): Promise<void> {
  await requireProduct(id);
  const db = createDb();
  try {
    await db.delete(products).where(eq(products.id, id));
  } catch (err) {
    if (isForeignKeyViolation(err)) {
      throw new CatalogueError("Cannot delete a product that is in an order, cart, or bundle", 409);
    }
    throw err;
  }
}

export async function patchProductStock(
  id: string,
  body: unknown
): Promise<Product> {
  const existing = await requireProduct(id);
  const rec = asRecord(body);
  const stockCount = int(rec, "stockCount", "stock_count") ?? existing.stockCount;
  if (stockCount < 0) throw new CatalogueError("stockCount must be >= 0", 400);
  const isPreorder = bool(rec, "isPreorder", "is_preorder") ?? existing.isPreorder;

  const db = createDb();
  await db
    .update(products)
    .set({
      stockCount,
      isPreorder,
      stockStatus: deriveStockStatus(stockCount, isPreorder),
    })
    .where(eq(products.id, id));

  const product = await getProductById(id);
  if (!product) throw new CatalogueError("Product not found", 404);
  return product;
}

export async function attachProductImage(id: string, url: string): Promise<Product> {
  return patchProduct(id, { imageUrl: url });
}

async function replaceBundleItems(bundleId: string, productIds: string[]) {
  const db = createDb();
  if (productIds.length > 0) {
    const found = await db.select({ id: products.id }).from(products);
    const known = new Set(found.map((p) => p.id));
    for (const pid of productIds) {
      if (!known.has(pid)) throw new CatalogueError(`Unknown product ${pid}`, 400);
    }
  }
  await db.delete(bundleItems).where(eq(bundleItems.bundleId, bundleId));
  if (productIds.length > 0) {
    await db.insert(bundleItems).values(productIds.map((productId) => ({ bundleId, productId })));
  }
}

export async function createBundle(body: unknown): Promise<Bundle> {
  const rec = asRecord(body);
  const name = requireStr(rec, "name");
  const slug = str(rec, "slug") ?? slugify(name);
  if (!slug) throw new CatalogueError("slug is required", 400);
  const tagline = requireStr(rec, "tagline");
  const icon = asBundleIcon(requireStr(rec, "icon"));
  const bundlePrice = int(rec, "bundlePrice", "bundle_price_mwk");
  if (bundlePrice == null || bundlePrice < 0) throw new CatalogueError("bundlePrice must be a non-negative integer", 400);
  const audience = requireStr(rec, "audience");
  const productIds = parseProductIds(rec.productIds ?? rec.product_ids);
  if (productIds.length === 0) throw new CatalogueError("productIds must include at least one product", 400);

  const db = createDb();
  try {
    const [inserted] = await db
      .insert(bundles)
      .values({
        name,
        slug,
        tagline,
        icon,
        bundlePriceMwk: bundlePrice,
        audience,
      })
      .returning({ id: bundles.id });
    await replaceBundleItems(inserted.id, productIds);
    const bundle = (await listBundles()).find((b) => b.id === inserted.id);
    if (!bundle) throw new CatalogueError("Bundle create failed", 500);
    return bundle;
  } catch (err) {
    if (err instanceof CatalogueError) throw err;
    if (isUniqueViolation(err)) throw new CatalogueError("Bundle slug already exists", 409);
    throw err;
  }
}

export async function patchBundle(id: string, body: unknown): Promise<Bundle> {
  if (!isUuid(id)) throw new CatalogueError("Bundle not found", 404);
  const db = createDb();
  const [existing] = await db.select().from(bundles).where(eq(bundles.id, id)).limit(1);
  if (!existing) throw new CatalogueError("Bundle not found", 404);
  const rec = asRecord(body);

  const name = str(rec, "name") ?? existing.name;
  const slug = str(rec, "slug") ?? existing.slug;
  const tagline = str(rec, "tagline") ?? existing.tagline;
  const icon = rec.icon != null ? asBundleIcon(requireStr(rec, "icon")) : asBundleIcon(existing.icon);
  const bundlePrice = int(rec, "bundlePrice", "bundle_price_mwk") ?? existing.bundlePriceMwk;
  if (bundlePrice < 0) throw new CatalogueError("bundlePrice must be a non-negative integer", 400);
  const audience = str(rec, "audience") ?? existing.audience;

  try {
    await db
      .update(bundles)
      .set({ name, slug, tagline, icon, bundlePriceMwk: bundlePrice, audience })
      .where(eq(bundles.id, id));
  } catch (err) {
    if (isUniqueViolation(err)) throw new CatalogueError("Bundle slug already exists", 409);
    throw err;
  }

  if ("productIds" in rec || "product_ids" in rec) {
    const productIds = parseProductIds(rec.productIds ?? rec.product_ids);
    if (productIds.length === 0) throw new CatalogueError("productIds must include at least one product", 400);
    await replaceBundleItems(id, productIds);
  }

  const bundle = (await listBundles()).find((b) => b.id === id);
  if (!bundle) throw new CatalogueError("Bundle not found", 404);
  return bundle;
}

function categorySlugFromName(name: string): string {
  const slug = slugify(name);
  if (!slug) throw new CatalogueError("name is required", 400);
  return slug;
}

export async function createCategory(body: unknown): Promise<{ id: string; name: string; slug: string }> {
  const rec = asRecord(body);
  const name = requireStr(rec, "name");
  const slug = categorySlugFromName(name);
  const db = createDb();
  try {
    const [row] = await db.insert(categories).values({ name, slug }).returning();
    return { id: row.id, name: row.name, slug: row.slug };
  } catch (err) {
    if (isUniqueViolation(err)) throw new CatalogueError("A category with that name already exists", 409);
    throw err;
  }
}

export async function patchCategory(id: string, body: unknown): Promise<{ id: string; name: string; slug: string }> {
  if (!isUuid(id)) throw new CatalogueError("Category not found", 404);
  const db = createDb();
  const [existing] = await db.select().from(categories).where(eq(categories.id, id)).limit(1);
  if (!existing) throw new CatalogueError("Category not found", 404);
  const rec = asRecord(body);
  const name = str(rec, "name") ?? existing.name;
  const slug = categorySlugFromName(name);
  try {
    const [row] = await db.update(categories).set({ name, slug }).where(eq(categories.id, id)).returning();
    return { id: row.id, name: row.name, slug: row.slug };
  } catch (err) {
    if (isUniqueViolation(err)) throw new CatalogueError("A category with that name already exists", 409);
    throw err;
  }
}

export async function deleteCategory(id: string): Promise<void> {
  if (!isUuid(id)) throw new CatalogueError("Category not found", 404);
  const db = createDb();
  const [existing] = await db.select().from(categories).where(eq(categories.id, id)).limit(1);
  if (!existing) throw new CatalogueError("Category not found", 404);
  try {
    await db.delete(categories).where(eq(categories.id, id));
  } catch (err) {
    if (isForeignKeyViolation(err)) {
      throw new CatalogueError("Cannot delete a category that still has products", 409);
    }
    throw err;
  }
}

export async function createDeliveryStation(body: unknown): Promise<DeliveryStation> {
  const rec = asRecord(body);
  const district = requireStr(rec, "district");
  if (!isDistrict(district)) throw new CatalogueError("district must be one of the five Kanoka districts", 400);
  const address = requireStr(rec, "address");
  const leadTime = requireStr(rec, "leadTime", "lead_time");
  const phone = requireStr(rec, "phone");
  const db = createDb();
  try {
    const [row] = await db
      .insert(deliveryStations)
      .values({ district, address, leadTime, phone })
      .returning();
    return { id: row.id, district, address: row.address, leadTime: row.leadTime, phone: row.phone };
  } catch (err) {
    if (isUniqueViolation(err)) throw new CatalogueError("A depot already exists for that district", 409);
    throw err;
  }
}

export async function patchDeliveryStation(body: unknown): Promise<DeliveryStation> {
  const rec = asRecord(body);
  const id = requireStr(rec, "id");
  if (!isUuid(id)) throw new CatalogueError("Depot not found", 404);
  const db = createDb();
  const [existing] = await db.select().from(deliveryStations).where(eq(deliveryStations.id, id)).limit(1);
  if (!existing) throw new CatalogueError("Depot not found", 404);
  const address = str(rec, "address") ?? existing.address;
  const leadTime = str(rec, "leadTime", "lead_time") ?? existing.leadTime;
  const phone = str(rec, "phone") ?? existing.phone;
  const [row] = await db
    .update(deliveryStations)
    .set({ address, leadTime, phone })
    .where(eq(deliveryStations.id, id))
    .returning();
  if (!isDistrict(row.district)) throw new CatalogueError("Depot district is invalid", 500);
  return { id: row.id, district: row.district, address: row.address, leadTime: row.leadTime, phone: row.phone };
}
