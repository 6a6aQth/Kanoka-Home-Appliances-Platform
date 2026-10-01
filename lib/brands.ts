import { unstable_cache } from "next/cache";
import { asc, eq, sql } from "drizzle-orm";
import { CATALOGUE_BRANDS } from "@/lib/catalogue-brands";
import { createDb } from "@/lib/db";
import { brands, products } from "@/lib/db/schema";
import { isForeignKeyViolation, isUniqueViolation } from "@/lib/pg-error";
import { isUuid } from "@/lib/uuid";

export { CATALOGUE_BRANDS };

export type BrandRow = { id: string; name: string; logoUrl: string | null };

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

const brandColumns = { id: brands.id, name: brands.name, logoUrl: brands.logoUrl };

async function listBrandsQuery(): Promise<BrandRow[]> {
  const db = createDb();
  return db.select(brandColumns).from(brands).orderBy(asc(brands.name));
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

export async function createBrand(name: string, logoUrl?: unknown): Promise<BrandRow> {
  const cleaned = cleanName(name);
  if (!cleaned) throw new BrandError("Brand name is required", 400);
  if (cleaned.length > 80) throw new BrandError("Brand name must be 80 characters or fewer", 400);
  const logo = parseLogoUrl(logoUrl);

  const existing = await canonicalBrandName(cleaned);
  if (existing) throw new BrandError("That brand is already on the list", 409);

  const db = createDb();
  try {
    const [row] = await db.insert(brands).values({ name: cleaned, logoUrl: logo }).returning(brandColumns);
    return row;
  } catch (err) {
    if (isUniqueViolation(err)) throw new BrandError("That brand is already on the list", 409);
    throw err;
  }
}

export async function updateBrand(id: string, input: { name?: string; logoUrl?: unknown }): Promise<BrandRow> {
  if (!isUuid(id)) throw new BrandError("Brand not found", 404);
  const db = createDb();
  const [existing] = await db.select(brandColumns).from(brands).where(eq(brands.id, id)).limit(1);
  if (!existing) throw new BrandError("Brand not found", 404);

  const nextName = input.name === undefined ? existing.name : cleanName(input.name);
  if (!nextName) throw new BrandError("Brand name is required", 400);
  if (nextName.length > 80) throw new BrandError("Brand name must be 80 characters or fewer", 400);
  if (nextName.toLowerCase() !== existing.name.toLowerCase()) {
    const taken = await canonicalBrandName(nextName);
    if (taken) throw new BrandError("That brand is already on the list", 409);
  }

  const logo = input.logoUrl === undefined ? existing.logoUrl : parseLogoUrl(input.logoUrl);

  try {
    const [row] = await db
      .update(brands)
      .set({ name: nextName, logoUrl: logo })
      .where(eq(brands.id, id))
      .returning(brandColumns);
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
  const db = createDb();
  const [existing] = await db.select(brandColumns).from(brands).where(eq(brands.id, id)).limit(1);
  if (!existing) throw new BrandError("Brand not found", 404);
  const [used] = await db.select({ id: products.id }).from(products).where(eq(products.brandId, existing.id)).limit(1);
  if (used) throw new BrandError("Cannot delete a brand that still has products", 409);
  try {
    await db.delete(brands).where(eq(brands.id, id));
  } catch (err) {
    if (isForeignKeyViolation(err)) throw new BrandError("Cannot delete a brand that still has products", 409);
    throw err;
  }
}
