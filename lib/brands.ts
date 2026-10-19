import { unstable_cache } from "next/cache";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { CATALOGUE_BRANDS } from "@/lib/catalogue-brands";
import { catalogueTypeExists } from "@/lib/catalogue-types";
import { createDb } from "@/lib/db";
import { brandCatalogueTypes, brands, catalogueTypes, products } from "@/lib/db/schema";
import { isForeignKeyViolation, isUniqueViolation } from "@/lib/pg-error";
import { isUuid } from "@/lib/uuid";

export { CATALOGUE_BRANDS };

export type BrandType = {
  id: string;
  name: string;
  slug: string;
};

export type BrandRow = {
  id: string;
  name: string;
  logoUrl: string | null;
  types: BrandType[];
};

export class BrandError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
    this.name = "BrandError";
  }
}

function cleanName(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

export function parseLogoUrl(value: unknown): string | null {
  if (value == null || value === "") return null;
  if (typeof value !== "string") throw new BrandError("logoUrl must be an https URL", 400);
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    throw new BrandError("logoUrl must be an https URL", 400);
  }
  if (url.protocol !== "https:") throw new BrandError("logoUrl must be an https URL", 400);
  return url.toString();
}

async function listBrandsQuery(): Promise<BrandRow[]> {
  const db = createDb();
  const brandRows = await db
    .select({ id: brands.id, name: brands.name, logoUrl: brands.logoUrl })
    .from(brands)
    .orderBy(asc(brands.name));
  if (brandRows.length === 0) return [];
  const links = await db
    .select({
      brandId: brandCatalogueTypes.brandId,
      typeId: catalogueTypes.id,
      typeSlug: catalogueTypes.slug,
      typeName: catalogueTypes.name,
    })
    .from(brandCatalogueTypes)
    .innerJoin(catalogueTypes, eq(brandCatalogueTypes.typeId, catalogueTypes.id))
    .orderBy(asc(catalogueTypes.name));
  const byBrand = new Map<string, BrandType[]>();
  for (const link of links) {
    const list = byBrand.get(link.brandId) ?? [];
    list.push({ id: link.typeId, slug: link.typeSlug, name: link.typeName });
    byBrand.set(link.brandId, list);
  }
  return brandRows.map((brand) => ({
    id: brand.id,
    name: brand.name,
    logoUrl: brand.logoUrl,
    types: byBrand.get(brand.id) ?? [],
  }));
}

export const listBrands = unstable_cache(listBrandsQuery, ["catalogue-brands"], {
  revalidate: 120,
  tags: ["catalogue"],
});

export async function canonicalBrandName(name: string): Promise<string | null> {
  const cleaned = cleanName(name);
  if (!cleaned) return null;
  const db = createDb();
  const [row] = await db
    .select({ name: brands.name })
    .from(brands)
    .where(sql`lower(${brands.name}) = ${cleaned.toLowerCase()}`)
    .limit(1);
  return row?.name ?? null;
}

async function requireTypeIds(typeIds: string[]): Promise<string[]> {
  const unique = [...new Set(typeIds.map((id) => id.trim()).filter(Boolean))];
  if (unique.length === 0) throw new BrandError("Choose at least one catalogue type", 400);
  for (const typeId of unique) {
    if (!isUuid(typeId)) throw new BrandError("Choose a catalogue type", 400);
    if (!(await catalogueTypeExists(typeId))) throw new BrandError("Choose a catalogue type", 400);
  }
  return unique;
}

async function loadBrand(id: string): Promise<BrandRow | null> {
  const rows = await listBrandsQuery();
  return rows.find((row) => row.id === id) ?? null;
}

export async function createBrand(name: string, logoUrl: unknown, typeIds: string[]): Promise<BrandRow> {
  const cleaned = cleanName(name);
  if (!cleaned) throw new BrandError("Brand name is required", 400);
  if (cleaned.length > 80) throw new BrandError("Brand name must be 80 characters or fewer", 400);
  const logo = parseLogoUrl(logoUrl);
  const nextTypeIds = await requireTypeIds(typeIds);

  const existing = await canonicalBrandName(cleaned);
  if (existing) throw new BrandError("That brand is already on the list", 409);

  const db = createDb();
  try {
    const [inserted] = await db
      .insert(brands)
      .values({ name: cleaned, logoUrl: logo })
      .returning({ id: brands.id });
    await db.insert(brandCatalogueTypes).values(
      nextTypeIds.map((typeId) => ({ brandId: inserted.id, typeId }))
    );
    const row = await loadBrand(inserted.id);
    if (!row) throw new BrandError("Brand create failed", 500);
    return row;
  } catch (err) {
    if (err instanceof BrandError) throw err;
    if (isUniqueViolation(err)) throw new BrandError("That brand is already on the list", 409);
    throw err;
  }
}

export async function updateBrand(
  id: string,
  input: { name?: string; logoUrl?: unknown; typeIds?: string[] }
): Promise<BrandRow> {
  if (!isUuid(id)) throw new BrandError("Brand not found", 404);
  const db = createDb();
  const existing = await loadBrand(id);
  if (!existing) throw new BrandError("Brand not found", 404);

  const nextName = input.name === undefined ? existing.name : cleanName(input.name);
  if (!nextName) throw new BrandError("Brand name is required", 400);
  if (nextName.length > 80) throw new BrandError("Brand name must be 80 characters or fewer", 400);
  if (nextName.toLowerCase() !== existing.name.toLowerCase()) {
    const taken = await canonicalBrandName(nextName);
    if (taken) throw new BrandError("That brand is already on the list", 409);
  }

  const logo = input.logoUrl === undefined ? existing.logoUrl : parseLogoUrl(input.logoUrl);
  const nextTypeIds = input.typeIds === undefined ? existing.types.map((type) => type.id) : await requireTypeIds(input.typeIds);
  const currentIds = new Set(existing.types.map((type) => type.id));
  const nextIdSet = new Set(nextTypeIds);
  const removed = existing.types.filter((type) => !nextIdSet.has(type.id));
  if (removed.length > 0) {
    const used = await db
      .select({ typeId: products.typeId })
      .from(products)
      .where(and(eq(products.brandId, existing.id), inArray(products.typeId, removed.map((type) => type.id))));
    const usedIds = new Set(used.map((row) => row.typeId));
    const blocked = removed.filter((type) => usedIds.has(type.id));
    if (blocked.length > 0) {
      throw new BrandError(
        `This brand still has ${blocked.map((type) => type.name).join(", ")} products, so that type stays`,
        409
      );
    }
  }

  try {
    await db.update(brands).set({ name: nextName, logoUrl: logo }).where(eq(brands.id, id));
    const toAdd = nextTypeIds.filter((typeId) => !currentIds.has(typeId));
    const toRemove = [...currentIds].filter((typeId) => !nextIdSet.has(typeId));
    if (toAdd.length > 0) {
      await db.insert(brandCatalogueTypes).values(toAdd.map((typeId) => ({ brandId: id, typeId })));
    }
    if (toRemove.length > 0) {
      await db
        .delete(brandCatalogueTypes)
        .where(and(eq(brandCatalogueTypes.brandId, id), inArray(brandCatalogueTypes.typeId, toRemove)));
    }
    const row = await loadBrand(id);
    if (!row) throw new BrandError("Brand not found", 404);
    return row;
  } catch (err) {
    if (err instanceof BrandError) throw err;
    if (isUniqueViolation(err)) throw new BrandError("That brand is already on the list", 409);
    throw err;
  }
}

export async function deleteBrand(id: string): Promise<void> {
  if (!isUuid(id)) throw new BrandError("Brand not found", 404);
  const existing = await loadBrand(id);
  if (!existing) throw new BrandError("Brand not found", 404);
  const db = createDb();
  const [used] = await db.select({ id: products.id }).from(products).where(eq(products.brandId, existing.id)).limit(1);
  if (used) throw new BrandError("Cannot delete a brand that still has products", 409);
  try {
    await db.delete(brands).where(eq(brands.id, id));
  } catch (err) {
    if (isForeignKeyViolation(err)) throw new BrandError("Cannot delete a brand that still has products", 409);
    throw err;
  }
}
