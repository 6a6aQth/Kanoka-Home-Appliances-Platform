import { unstable_cache } from "next/cache";
import { asc, eq } from "drizzle-orm";
import { createDb } from "@/lib/db";
import { catalogueTypes } from "@/lib/db/schema";
import { isUniqueViolation } from "@/lib/pg-error";
import { slugify } from "@/lib/slugify";

export type CatalogueTypeRow = {
  id: string;
  name: string;
  slug: string;
};

export class CatalogueTypeError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
    this.name = "CatalogueTypeError";
  }
}

const TYPE_SLUG = /^[a-z0-9]+(?:[-_][a-z0-9]+)*$/;

function cleanName(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

export function catalogueTypeSlug(name: string, slug?: string): string {
  const raw = (slug?.trim() || slugify(name)).toLowerCase();
  if (!raw || raw.length > 60 || !TYPE_SLUG.test(raw)) {
    throw new CatalogueTypeError("Slug must use lowercase letters, numbers, hyphens, or underscores", 400);
  }
  return raw;
}

async function listCatalogueTypesQuery(): Promise<CatalogueTypeRow[]> {
  const db = createDb();
  return db
    .select({ id: catalogueTypes.id, name: catalogueTypes.name, slug: catalogueTypes.slug })
    .from(catalogueTypes)
    .orderBy(asc(catalogueTypes.name));
}

export const listCatalogueTypes = unstable_cache(listCatalogueTypesQuery, ["catalogue-types"], {
  revalidate: 120,
  tags: ["catalogue"],
});

export async function createCatalogueType(name: string, slug?: string): Promise<CatalogueTypeRow> {
  const cleaned = cleanName(name);
  if (!cleaned) throw new CatalogueTypeError("Type name is required", 400);
  if (cleaned.length > 80) throw new CatalogueTypeError("Type name must be 80 characters or fewer", 400);
  const nextSlug = catalogueTypeSlug(cleaned, slug);

  const db = createDb();
  try {
    const [row] = await db
      .insert(catalogueTypes)
      .values({ name: cleaned, slug: nextSlug })
      .returning({ id: catalogueTypes.id, name: catalogueTypes.name, slug: catalogueTypes.slug });
    return row;
  } catch (err) {
    if (isUniqueViolation(err)) throw new CatalogueTypeError("That type slug is already in use", 409);
    throw err;
  }
}

export async function catalogueTypeExists(id: string): Promise<boolean> {
  const db = createDb();
  const [row] = await db.select({ id: catalogueTypes.id }).from(catalogueTypes).where(eq(catalogueTypes.id, id)).limit(1);
  return Boolean(row);
}
