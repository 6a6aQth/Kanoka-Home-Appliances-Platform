import { unstable_cache } from "next/cache";
import { and, eq, inArray, or, sql, type SQL } from "drizzle-orm";
import { createDb } from "@/lib/db";
import { brands, bundleItems, bundles, catalogueTypes, categories, deliveryStations, products, reviews } from "@/lib/db/schema";
import type { SpecEntry } from "@/lib/db/schema";
import { isDistrict } from "@/lib/districts";
import { deriveStockStatus } from "@/lib/stock";
import { listReviewsForProduct } from "@/lib/reviews";
import { tidyProductName } from "@/lib/product-name";
import { isUuid } from "@/lib/uuid";
import { BUNDLE_ICONS, PRODUCT_ICONS } from "@/lib/catalogue-icons";
import type { Bundle, Category, DeliveryStation, Product, Review } from "@/lib/types";

export { BUNDLE_ICONS, PRODUCT_ICONS } from "@/lib/catalogue-icons";

const CATALOGUE_CACHE = { revalidate: 120, tags: ["catalogue"] };

export type ProductListFilters = {
  category?: string;
  brand?: string;
  /** Catalogue-type slug. Omitted means every type. */
  type?: string;
  featured?: boolean;
  newArrival?: boolean;
};

export type CategoryRow = {
  id: string;
  name: Category;
  slug: string;
  typeId: string;
  typeSlug: string;
  typeName: string;
};

export function parseBoolQuery(value: string | null): boolean | undefined {
  if (value == null || value === "") return undefined;
  if (value === "true" || value === "1") return true;
  if (value === "false" || value === "0") return false;
  return undefined;
}

function asProductIcon(value: string): Product["icon"] {
  return (PRODUCT_ICONS as readonly string[]).includes(value) ? (value as Product["icon"]) : "washer";
}

function asBundleIcon(value: string): Bundle["icon"] {
  return (BUNDLE_ICONS as readonly string[]).includes(value) ? (value as Bundle["icon"]) : "family";
}

function asCategory(name: string): Category {
  return name as Category;
}

function mapProduct(
  row: typeof products.$inferSelect,
  categoryName: string,
  brandName: string,
  typeName: string,
  typeSlug: string,
  stats: { rating: number; reviewCount: number },
  nestedReviews: Review[] = []
): Product {
  return {
    id: row.id,
    slug: row.slug,
    sku: row.sku,
    name: tidyProductName(row.name),
    brand: brandName,
    brandId: row.brandId,
    type: typeName,
    typeId: row.typeId,
    typeSlug,
    category: asCategory(categoryName),
    price: row.priceMwk,
    currency: "MWK",
    stockStatus: deriveStockStatus(row.stockCount, row.isPreorder),
    stockCount: row.stockCount,
    isPreorder: row.isPreorder,
    rating: stats.rating,
    reviewCount: stats.reviewCount,
    icon: asProductIcon(row.icon),
    specs: (row.specs ?? []) as SpecEntry[],
    description: row.description,
    highlights: row.highlights ?? [],
    reviews: nestedReviews,
    featured: row.featured,
    newArrival: row.newArrival,
    imageUrl: row.imageUrl?.trim() || row.imageUrls?.find((url) => url.trim()) || undefined,
    imageUrls: row.imageUrls?.filter((url) => url.trim()).length
      ? row.imageUrls.filter((url) => url.trim())
      : row.imageUrl?.trim()
        ? [row.imageUrl.trim()]
        : [],
    categoryId: row.categoryId,
  };
}

async function reviewStatsByProduct(
  db: ReturnType<typeof createDb>,
  productIds: string[]
): Promise<Map<string, { rating: number; reviewCount: number }>> {
  const map = new Map<string, { rating: number; reviewCount: number }>();
  if (productIds.length === 0) return map;

  const rows = await db
    .select({
      productId: reviews.productId,
      reviewCount: sql<number>`cast(count(*) as int)`,
      rating: sql<number>`coalesce(avg(${reviews.rating}), 0)`,
    })
    .from(reviews)
    .where(and(inArray(reviews.productId, productIds), eq(reviews.blocked, false)))
    .groupBy(reviews.productId);

  for (const row of rows) {
    map.set(row.productId, {
      reviewCount: Number(row.reviewCount),
      rating: Math.round(Number(row.rating) * 10) / 10,
    });
  }
  return map;
}

async function listCategoriesQuery(): Promise<CategoryRow[]> {
  const db = createDb();
  const rows = await db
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
    .orderBy(categories.name);
  return rows.map((c) => ({
    id: c.id,
    name: asCategory(c.name),
    slug: c.slug,
    typeId: c.typeId,
    typeSlug: c.typeSlug,
    typeName: c.typeName,
  }));
}

export const listCategories = unstable_cache(listCategoriesQuery, ["catalogue-categories"], CATALOGUE_CACHE);

async function listProductsQuery(filterKey: string): Promise<Product[]> {
  const filters = JSON.parse(filterKey) as ProductListFilters;
  const db = createDb();
  const conditions: SQL[] = [];

  if (filters.brand) {
    conditions.push(eq(brands.name, filters.brand));
  }
  if (filters.featured === true) {
    conditions.push(eq(products.featured, true));
  }
  if (filters.newArrival === true) {
    conditions.push(eq(products.newArrival, true));
  }
  if (filters.category) {
    conditions.push(or(eq(categories.name, filters.category), eq(categories.slug, filters.category))!);
  }
  if (filters.type) {
    conditions.push(eq(catalogueTypes.slug, filters.type));
  }

  const query = db
    .select({
      product: products,
      categoryName: categories.name,
      brandName: brands.name,
      typeName: catalogueTypes.name,
      typeSlug: catalogueTypes.slug,
    })
    .from(products)
    .innerJoin(categories, eq(products.categoryId, categories.id))
    .innerJoin(brands, eq(products.brandId, brands.id))
    .innerJoin(catalogueTypes, eq(products.typeId, catalogueTypes.id));

  const rows = conditions.length > 0 ? await query.where(and(...conditions)) : await query;

  const ids = rows.map((r) => r.product.id);
  const stats = await reviewStatsByProduct(db, ids);

  return rows.map(({ product, categoryName, brandName, typeName, typeSlug }) =>
    mapProduct(product, categoryName, brandName, typeName, typeSlug, stats.get(product.id) ?? { rating: 0, reviewCount: 0 })
  );
}

export function listProducts(filters: ProductListFilters = {}): Promise<Product[]> {
  return listProductsCached(
    JSON.stringify({
      category: filters.category ?? "",
      brand: filters.brand ?? "",
      type: filters.type ?? "",
      featured: filters.featured ?? null,
      newArrival: filters.newArrival ?? null,
    })
  );
}

const listProductsCached = unstable_cache(listProductsQuery, ["catalogue-products"], CATALOGUE_CACHE);

async function getProductsByIdsQuery(key: string): Promise<Product[]> {
  const ids = key ? key.split(",") : [];
  if (ids.length === 0) return [];
  const db = createDb();
  const rows = await db
    .select({
      product: products,
      categoryName: categories.name,
      brandName: brands.name,
      typeName: catalogueTypes.name,
      typeSlug: catalogueTypes.slug,
    })
    .from(products)
    .innerJoin(categories, eq(products.categoryId, categories.id))
    .innerJoin(brands, eq(products.brandId, brands.id))
    .innerJoin(catalogueTypes, eq(products.typeId, catalogueTypes.id))
    .where(inArray(products.id, ids));

  const stats = await reviewStatsByProduct(
    db,
    rows.map((r) => r.product.id)
  );

  const mapped = rows.map(({ product, categoryName, brandName, typeName, typeSlug }) =>
    mapProduct(
      product,
      categoryName,
      brandName,
      typeName,
      typeSlug,
      stats.get(product.id) ?? { rating: 0, reviewCount: 0 }
    )
  );
  const byId = new Map(mapped.map((p) => [p.id, p]));
  return ids.flatMap((id) => {
    const p = byId.get(id);
    return p ? [p] : [];
  });
}

const getProductsByIdsCached = unstable_cache(getProductsByIdsQuery, ["catalogue-products-by-ids"], CATALOGUE_CACHE);

export function getProductsByIds(ids: string[]): Promise<Product[]> {
  if (ids.length === 0) return Promise.resolve([]);
  return getProductsByIdsCached([...ids].sort().join(","));
}

async function loadProductWhere(where: SQL): Promise<Product | null> {
  const db = createDb();
  const [row] = await db
    .select({
      product: products,
      categoryName: categories.name,
      brandName: brands.name,
      typeName: catalogueTypes.name,
      typeSlug: catalogueTypes.slug,
    })
    .from(products)
    .innerJoin(categories, eq(products.categoryId, categories.id))
    .innerJoin(brands, eq(products.brandId, brands.id))
    .innerJoin(catalogueTypes, eq(products.typeId, catalogueTypes.id))
    .where(where)
    .limit(1);

  if (!row) return null;

  const stats = await reviewStatsByProduct(db, [row.product.id]);
  const nested = await listReviewsForProduct(row.product.id);
  return mapProduct(
    row.product,
    row.categoryName,
    row.brandName,
    row.typeName,
    row.typeSlug,
    stats.get(row.product.id) ?? { rating: 0, reviewCount: 0 },
    nested
  );
}

const getProductByIdCached = unstable_cache(
  async (id: string) => loadProductWhere(eq(products.id, id)),
  ["catalogue-product-id"],
  CATALOGUE_CACHE
);

const getProductBySlugCached = unstable_cache(
  async (slug: string) => loadProductWhere(eq(products.slug, slug)),
  ["catalogue-product-slug"],
  CATALOGUE_CACHE
);

export function getProductById(id: string): Promise<Product | null> {
  if (!isUuid(id)) return Promise.resolve(null);
  return getProductByIdCached(id);
}

export function getProductBySlug(slug: string): Promise<Product | null> {
  return getProductBySlugCached(slug);
}

export async function getProductBySlugOrId(key: string): Promise<Product | null> {
  if (isUuid(key)) return getProductById(key);
  return getProductBySlug(key);
}

async function listBundlesQuery(): Promise<Bundle[]> {
  const db = createDb();
  const bundleRows = await db.select().from(bundles);
  const itemRows = await db.select().from(bundleItems);
  const itemsByBundle = new Map<string, string[]>();
  for (const item of itemRows) {
    const list = itemsByBundle.get(item.bundleId) ?? [];
    list.push(item.productId);
    itemsByBundle.set(item.bundleId, list);
  }

  return bundleRows.map((b) => ({
    id: b.id,
    slug: b.slug,
    name: b.name,
    tagline: b.tagline,
    audience: b.audience,
    productIds: itemsByBundle.get(b.id) ?? [],
    bundlePrice: b.bundlePriceMwk,
    icon: asBundleIcon(b.icon),
    imageUrl: b.imageUrl?.trim() || undefined,
  }));
}

export const listBundles = unstable_cache(listBundlesQuery, ["catalogue-bundles"], CATALOGUE_CACHE);

export async function getBundleById(id: string): Promise<Bundle | null> {
  const all = await listBundles();
  return all.find((b) => b.id === id) ?? null;
}

async function listDeliveryStationsQuery(): Promise<DeliveryStation[]> {
  const db = createDb();
  const rows = await db.select().from(deliveryStations);
  return rows.flatMap((s) =>
    isDistrict(s.district)
      ? [
          {
            id: s.id,
            district: s.district,
            address: s.address,
            mapsUrl: s.mapsUrl,
            phone: s.phone,
          },
        ]
      : []
  );
}

export const listDeliveryStations = unstable_cache(
  listDeliveryStationsQuery,
  ["catalogue-stations"],
  CATALOGUE_CACHE
);
