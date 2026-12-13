import { eq } from "drizzle-orm";
import { createDb } from "@/lib/db";
import { catalogueTypeExists } from "@/lib/catalogue-types";
import {
  brandCatalogueTypes,
  brands,
  bundleItems,
  bundles,
  cartItems,
  catalogueTypes,
  categories,
  deliveryStations,
  orderItems,
  products,
  warrantyRegistrations,
  type SpecEntry,
} from "@/lib/db/schema";
import { getProductById, listBundles } from "@/lib/catalogue";
import { BUNDLE_ICONS, PRODUCT_ICONS } from "@/lib/catalogue-icons";
import { isDistrict } from "@/lib/districts";
import { isGoogleMapsUrl } from "@/lib/maps-url";
import { isForeignKeyViolation, isUniqueViolation } from "@/lib/pg-error";
import { revalidateCatalogue } from "@/lib/revalidate-catalogue";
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

function rejectRetiredProductFields(body: Record<string, unknown>) {
  const retired: [string, string][] = [
    ["sku", "sku is assigned by the server"],
    ["compareAtPrice", "compare-at price is not a product field"],
    ["compare_at_price_mwk", "compare-at price is not a product field"],
    ["warrantyDays", "warranty days is not a product field"],
    ["warranty_days", "warranty days is not a product field"],
    ["subCategory", "sub-category is not a product field"],
    ["sub_category", "sub-category is not a product field"],
    ["brand", "Send brandId, not a brand name"],
  ];
  for (const [key, message] of retired) {
    if (!(key in body)) continue;
    const value = body[key];
    if (value == null || value === "") continue;
    throw new CatalogueError(message, 400);
  }
}

async function requireTypeId(id: string): Promise<string> {
  if (!isUuid(id)) throw new CatalogueError("typeId must be a UUID", 400);
  if (!(await catalogueTypeExists(id))) throw new CatalogueError("Choose a catalogue type", 400);
  return id;
}

async function assertProductType(typeId: string, categoryId: string, brandId: string) {
  const db = createDb();
  const [category] = await db.select({ typeId: categories.typeId }).from(categories).where(eq(categories.id, categoryId)).limit(1);
  if (!category) throw new CatalogueError("Category not found", 400);
  const [brand] = await db.select({ id: brands.id }).from(brands).where(eq(brands.id, brandId)).limit(1);
  if (!brand) {
    throw new CatalogueError("Choose a brand from the list. Add a new brand on the Categories page first.", 400);
  }
  if (category.typeId !== typeId) {
    throw new CatalogueError("That category belongs to a different catalogue type", 400);
  }
  const links = await db
    .select({ typeId: brandCatalogueTypes.typeId })
    .from(brandCatalogueTypes)
    .where(eq(brandCatalogueTypes.brandId, brandId));
  if (!links.some((link) => link.typeId === typeId)) {
    throw new CatalogueError("That brand is not listed for this catalogue type", 400);
  }
}

async function requireBrandId(id: string): Promise<string> {
  if (!isUuid(id)) throw new CatalogueError("brandId must be a UUID", 400);
  const db = createDb();
  const [row] = await db.select({ id: brands.id }).from(brands).where(eq(brands.id, id)).limit(1);
  if (!row) {
    throw new CatalogueError("Choose a brand from the list. Add a new brand on the Categories page first.", 400);
  }
  return row.id;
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

function requireHttpsUrl(entry: unknown, label: string): string {
  if (typeof entry !== "string") throw new CatalogueError(`${label} must be an https URL`, 400);
  const trimmed = entry.trim();
  if (!trimmed) throw new CatalogueError(`${label} must be an https URL`, 400);
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    throw new CatalogueError(`${label} must be an https URL`, 400);
  }
  if (url.protocol !== "https:") throw new CatalogueError(`${label} must be an https URL`, 400);
  return url.toString();
}

function parseImageUrls(raw: unknown): string[] | undefined {
  if (raw == null) return undefined;
  if (!Array.isArray(raw)) throw new CatalogueError("imageUrls must be an array", 400);
  if (raw.length > MAX_PRODUCT_IMAGES) {
    throw new CatalogueError(`A product can have at most ${MAX_PRODUCT_IMAGES} images`, 400);
  }
  return raw.map((entry, i) => requireHttpsUrl(entry, `imageUrls[${i}]`));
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
  rejectRetiredProductFields(rec);
  const name = requireStr(rec, "name");
  const slug = str(rec, "slug") || slugify(name);
  if (!slug) throw new CatalogueError("slug is required", 400);
  const typeId = await requireTypeId(requireStr(rec, "typeId", "type_id"));
  const brandId = await requireBrandId(requireStr(rec, "brandId", "brand_id"));
  const categoryId = requireStr(rec, "categoryId", "category_id");
  if (!isUuid(categoryId)) throw new CatalogueError("categoryId must be a UUID", 400);
  const price = int(rec, "price", "price_mwk");
  if (price == null || price < 0) throw new CatalogueError("price must be a non-negative integer", 400);
  const stockCount = int(rec, "stockCount", "stock_count") ?? 0;
  if (stockCount < 0) throw new CatalogueError("stockCount must be >= 0", 400);
  const isPreorder = bool(rec, "isPreorder", "is_preorder") ?? false;
  const description = requireStr(rec, "description");
  const icon = asProductIcon(requireStr(rec, "icon"));
  const featured = bool(rec, "featured") ?? false;
  const newArrival = bool(rec, "newArrival", "new_arrival") ?? false;
  const imageUrl = str(rec, "imageUrl", "image_url") ?? null;
  const images = coverAndGallery(imageUrl, parseImageUrls(rec.imageUrls ?? rec.image_urls));
  const specs = parseSpecs(rec.specs);
  const highlights = parseHighlights(rec.highlights);

  await assertProductType(typeId, categoryId, brandId);

  const db = createDb();
  try {
    const [inserted] = await db
      .insert(products)
      .values({
        slug,
        name,
        typeId,
        brandId,
        categoryId,
        priceMwk: price,
        stockCount,
        isPreorder,
        stockStatus: deriveStockStatus(stockCount, isPreorder),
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

    revalidateCatalogue();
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
  rejectRetiredProductFields(rec);

  const name = str(rec, "name") ?? existing.name;
  const slug = str(rec, "slug") ?? existing.slug;
  const typeId =
    "typeId" in rec || "type_id" in rec
      ? await requireTypeId(requireStr(rec, "typeId", "type_id"))
      : existing.typeId;
  const brandId =
    "brandId" in rec || "brand_id" in rec
      ? await requireBrandId(requireStr(rec, "brandId", "brand_id"))
      : existing.brandId;
  const categoryId = str(rec, "categoryId", "category_id") ?? existing.categoryId;
  if (!isUuid(categoryId)) throw new CatalogueError("categoryId must be a UUID", 400);
  const price = int(rec, "price", "price_mwk") ?? existing.priceMwk;
  if (price < 0) throw new CatalogueError("price must be a non-negative integer", 400);
  const stockCount = int(rec, "stockCount", "stock_count") ?? existing.stockCount;
  if (stockCount < 0) throw new CatalogueError("stockCount must be >= 0", 400);
  const isPreorder = bool(rec, "isPreorder", "is_preorder") ?? existing.isPreorder;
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

  await assertProductType(typeId, categoryId, brandId);

  const db = createDb();
  try {
    await db
      .update(products)
      .set({
        slug,
        name,
        typeId,
        brandId,
        categoryId,
        priceMwk: price,
        stockCount,
        isPreorder,
        stockStatus: deriveStockStatus(stockCount, isPreorder),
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

  revalidateCatalogue();
  const product = await getProductById(id);
  if (!product) throw new CatalogueError("Product not found", 404);
  return product;
}

export async function deleteProduct(id: string): Promise<void> {
  await requireProduct(id);
  const db = createDb();

  const [ordered] = await db.select({ id: orderItems.productId }).from(orderItems).where(eq(orderItems.productId, id)).limit(1);
  if (ordered) {
    throw new CatalogueError("This product is on a customer order, so it stays in the catalogue.", 409);
  }

  const [warranted] = await db
    .select({ id: warrantyRegistrations.id })
    .from(warrantyRegistrations)
    .where(eq(warrantyRegistrations.productId, id))
    .limit(1);
  if (warranted) {
    throw new CatalogueError("This product has a warranty registration, so it stays in the catalogue.", 409);
  }

  // Carts and bundles are merchandising. Take the product out of them, then delete it.
  await db.delete(bundleItems).where(eq(bundleItems.productId, id));
  await db.delete(cartItems).where(eq(cartItems.productId, id));

  try {
    await db.delete(products).where(eq(products.id, id));
  } catch (err) {
    if (isForeignKeyViolation(err)) {
      throw new CatalogueError("This product is on an order or has a warranty, so it stays in the catalogue.", 409);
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

  revalidateCatalogue();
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
  const rawImageUrl = str(rec, "imageUrl", "image_url");
  const imageUrl = rawImageUrl ? requireHttpsUrl(rawImageUrl, "imageUrl") : null;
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
        imageUrl,
      })
      .returning({ id: bundles.id });
    await replaceBundleItems(inserted.id, productIds);
    revalidateCatalogue();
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
  let imageUrl = existing.imageUrl;
  if ("imageUrl" in rec || "image_url" in rec) {
    const rawImageUrl = str(rec, "imageUrl", "image_url");
    imageUrl = rawImageUrl ? requireHttpsUrl(rawImageUrl, "imageUrl") : null;
  }

  try {
    await db
      .update(bundles)
      .set({ name, slug, tagline, icon, bundlePriceMwk: bundlePrice, audience, imageUrl })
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

  revalidateCatalogue();
  const bundle = (await listBundles()).find((b) => b.id === id);
  if (!bundle) throw new CatalogueError("Bundle not found", 404);
  return bundle;
}

export async function deleteBundle(id: string): Promise<void> {
  if (!isUuid(id)) throw new CatalogueError("Bundle not found", 404);
  const db = createDb();
  const [existing] = await db.select({ id: bundles.id }).from(bundles).where(eq(bundles.id, id)).limit(1);
  if (!existing) throw new CatalogueError("Bundle not found", 404);
  try {
    await db.delete(bundles).where(eq(bundles.id, id));
  } catch (err) {
    if (isForeignKeyViolation(err)) {
      throw new CatalogueError("Cannot delete a bundle that is still attached to an order", 409);
    }
    throw err;
  }
}

function categorySlugFromName(name: string): string {
  const slug = slugify(name);
  if (!slug) throw new CatalogueError("name is required", 400);
  return slug;
}

type CategoryRecord = {
  id: string;
  name: string;
  slug: string;
  typeId: string;
  typeSlug: string;
  typeName: string;
};

async function loadCategory(id: string): Promise<CategoryRecord | null> {
  const db = createDb();
  const [row] = await db
    .select({
      id: categories.id,
      name: categories.name,
      slug: categories.slug,
      typeId: categories.typeId,
      typeSlug: catalogueTypes.slug,
      typeName: catalogueTypes.name,
    })
    .from(categories)
    .innerJoin(catalogueTypes, eq(categories.typeId, catalogueTypes.id))
    .where(eq(categories.id, id))
    .limit(1);
  return row ?? null;
}

export async function createCategory(body: unknown): Promise<CategoryRecord> {
  const rec = asRecord(body);
  const name = requireStr(rec, "name");
  const slug = categorySlugFromName(name);
  const typeId = await requireTypeId(requireStr(rec, "typeId", "type_id"));
  const db = createDb();
  try {
    const [row] = await db.insert(categories).values({ name, slug, typeId }).returning({ id: categories.id });
    const created = await loadCategory(row.id);
    if (!created) throw new CatalogueError("Category create failed", 500);
    return created;
  } catch (err) {
    if (err instanceof CatalogueError) throw err;
    if (isUniqueViolation(err)) throw new CatalogueError("A category with that name already exists", 409);
    throw err;
  }
}

export async function patchCategory(id: string, body: unknown): Promise<CategoryRecord> {
  if (!isUuid(id)) throw new CatalogueError("Category not found", 404);
  const db = createDb();
  const [existing] = await db.select().from(categories).where(eq(categories.id, id)).limit(1);
  if (!existing) throw new CatalogueError("Category not found", 404);
  const rec = asRecord(body);
  const name = str(rec, "name") ?? existing.name;
  const slug = categorySlugFromName(name);
  const typeId =
    "typeId" in rec || "type_id" in rec ? await requireTypeId(requireStr(rec, "typeId", "type_id")) : existing.typeId;
  if (typeId !== existing.typeId) {
    const [used] = await db.select({ id: products.id }).from(products).where(eq(products.categoryId, id)).limit(1);
    if (used) throw new CatalogueError("This category still has products, so its type stays as it is", 409);
  }
  try {
    await db.update(categories).set({ name, slug, typeId }).where(eq(categories.id, id));
    const updated = await loadCategory(id);
    if (!updated) throw new CatalogueError("Category not found", 404);
    return updated;
  } catch (err) {
    if (err instanceof CatalogueError) throw err;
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

function rejectLeadTime(rec: Record<string, unknown>) {
  if ("leadTime" in rec || "lead_time" in rec) {
    throw new CatalogueError("Lead time is not stored on a delivery station", 400);
  }
}

function mapsUrlFrom(rec: Record<string, unknown>, fallback?: string): string {
  const mapsUrl = str(rec, "mapsUrl", "maps_url") ?? fallback;
  if (!mapsUrl) throw new CatalogueError("mapsUrl is required", 400);
  if (!isGoogleMapsUrl(mapsUrl)) {
    throw new CatalogueError("mapsUrl must be an https Google Maps link", 400);
  }
  return mapsUrl;
}

function toDeliveryStation(row: {
  id: string;
  district: string;
  address: string;
  mapsUrl: string;
  phone: string;
}): DeliveryStation {
  if (!isDistrict(row.district)) throw new CatalogueError("Depot district is invalid", 500);
  return {
    id: row.id,
    district: row.district,
    address: row.address,
    mapsUrl: row.mapsUrl,
    phone: row.phone,
  };
}

export async function createDeliveryStation(body: unknown): Promise<DeliveryStation> {
  const rec = asRecord(body);
  rejectLeadTime(rec);
  const district = requireStr(rec, "district");
  if (!isDistrict(district)) throw new CatalogueError("district must be one of the four collection districts", 400);
  const address = requireStr(rec, "address");
  const mapsUrl = mapsUrlFrom(rec);
  const phone = requireStr(rec, "phone");
  const db = createDb();
  try {
    const [row] = await db
      .insert(deliveryStations)
      .values({ district, address, mapsUrl, phone })
      .returning();
    return toDeliveryStation(row);
  } catch (err) {
    if (isUniqueViolation(err)) throw new CatalogueError("A depot already exists for that district", 409);
    throw err;
  }
}

export async function patchDeliveryStation(body: unknown): Promise<DeliveryStation> {
  const rec = asRecord(body);
  rejectLeadTime(rec);
  const id = requireStr(rec, "id");
  if (!isUuid(id)) throw new CatalogueError("Depot not found", 404);
  const db = createDb();
  const [existing] = await db.select().from(deliveryStations).where(eq(deliveryStations.id, id)).limit(1);
  if (!existing) throw new CatalogueError("Depot not found", 404);
  const address = str(rec, "address") ?? existing.address;
  const mapsUrl = mapsUrlFrom(rec, existing.mapsUrl);
  const phone = str(rec, "phone") ?? existing.phone;
  const [row] = await db
    .update(deliveryStations)
    .set({ address, mapsUrl, phone })
    .where(eq(deliveryStations.id, id))
    .returning();
  return toDeliveryStation(row);
}

export async function deleteDeliveryStation(id: string): Promise<void> {
  if (!isUuid(id)) throw new CatalogueError("Depot not found", 404);
  const db = createDb();
  const [existing] = await db.select({ id: deliveryStations.id }).from(deliveryStations).where(eq(deliveryStations.id, id)).limit(1);
  if (!existing) throw new CatalogueError("Depot not found", 404);
  try {
    await db.delete(deliveryStations).where(eq(deliveryStations.id, id));
  } catch (err) {
    if (isForeignKeyViolation(err)) {
      throw new CatalogueError("Cannot delete a depot that already has orders", 409);
    }
    throw err;
  }
}
