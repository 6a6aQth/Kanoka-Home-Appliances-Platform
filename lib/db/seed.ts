import { createHash } from "node:crypto";
import { config } from "dotenv";
import { eq } from "drizzle-orm";
import { CATALOGUE_BRANDS } from "../catalogue-brands";
import { brandCatalogueTypes, brands, bundleItems, bundles, catalogueTypes, categories, deliveryStations, products } from "./schema";
import { categories as categorySeed, bundles as bundleSeed, deliveryStations as stationSeed, products as productSeed } from "../data";
import { deriveStockStatus } from "../stock";
import { createScriptClient } from "./script-client";

config({ path: ".env.local", quiet: true });
config({ path: ".env", quiet: true });

function seedUuid(kind: string, key: string): string {
  const hex = createHash("sha256").update(`kanoka-seed:${kind}:${key}`).digest("hex");
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    `4${hex.slice(13, 16)}`,
    `8${hex.slice(17, 20)}`,
    hex.slice(20, 32),
  ].join("-");
}

function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function skuFromDummyId(id: string): string {
  return `KNK-P${id.replace(/^p/i, "").padStart(2, "0")}`;
}

async function seed() {
  const { client, db } = await createScriptClient();

  try {

  await db
    .insert(catalogueTypes)
    .values([
      { id: seedUuid("catalogue-type", "home_appliance"), name: "Home Appliances", slug: "home_appliance" },
      { id: seedUuid("catalogue-type", "office"), name: "Office", slug: "office" },
    ])
    .onConflictDoNothing({ target: catalogueTypes.slug });

  const typeRows = await db.select({ id: catalogueTypes.id, slug: catalogueTypes.slug }).from(catalogueTypes);
  const homeTypeId = typeRows.find((row) => row.slug === "home_appliance")?.id;
  if (!homeTypeId) throw new Error("Seed requires the home_appliance catalogue type");

  const categoryRows = categorySeed.map((c) => ({
    id: seedUuid("category", c.name),
    name: c.name,
    slug: slugify(c.name),
    typeId: homeTypeId,
  }));

  for (const row of categoryRows) {
    await db.insert(categories).values(row).onConflictDoUpdate({
      target: categories.slug,
      set: { name: row.name },
    });
  }

  const categoryIdByName = new Map(categoryRows.map((c) => [c.name, c.id]));

  for (const name of CATALOGUE_BRANDS) {
    await db.insert(brands).values({ name }).onConflictDoNothing({ target: brands.name });
  }

  const brandRows = await db.select({ id: brands.id, name: brands.name }).from(brands);
  const linked = await db.select({ brandId: brandCatalogueTypes.brandId }).from(brandCatalogueTypes);
  const linkedIds = new Set(linked.map((row) => row.brandId));
  for (const brand of brandRows) {
    if (linkedIds.has(brand.id)) continue;
    await db.insert(brandCatalogueTypes).values({ brandId: brand.id, typeId: homeTypeId });
  }
  const brandIdByName = new Map(brandRows.map((b) => [b.name.toLowerCase(), b.id]));

  const productRows = productSeed.map((p) => {
    const categoryId = categoryIdByName.get(p.category);
    if (!categoryId) {
      throw new Error(`No category id for product ${p.id} (${p.category})`);
    }
    const brandId = brandIdByName.get(p.brand.toLowerCase());
    if (!brandId) {
      throw new Error(`No brand id for product ${p.id} (${p.brand})`);
    }
    const isPreorder = Boolean(p.isPreorder);
    return {
      id: seedUuid("product", p.id),
      sku: skuFromDummyId(p.id),
      slug: p.slug,
      name: p.name,
      typeId: homeTypeId,
      brandId,
      categoryId,
      priceMwk: p.price,
      stockCount: p.stockCount,
      isPreorder,
      stockStatus: deriveStockStatus(p.stockCount, isPreorder),
      description: p.description,
      specs: p.specs,
      highlights: p.highlights,
      icon: p.icon,
      featured: Boolean(p.featured),
      newArrival: Boolean(p.newArrival),
    };
  });

  for (const row of productRows) {
    await db.insert(products).values(row).onConflictDoUpdate({
      target: products.slug,
      set: {
        sku: row.sku,
        name: row.name,
        typeId: row.typeId,
        brandId: row.brandId,
        categoryId: row.categoryId,
        priceMwk: row.priceMwk,
        stockCount: row.stockCount,
        isPreorder: row.isPreorder,
        stockStatus: row.stockStatus,
        description: row.description,
        specs: row.specs,
        highlights: row.highlights,
        icon: row.icon,
        featured: row.featured,
        newArrival: row.newArrival,
      },
    });
  }

  const dummyIdToUuid = new Map(productSeed.map((p) => [p.id, seedUuid("product", p.id)]));

  const bundleRows = bundleSeed.map((b) => ({
    id: seedUuid("bundle", b.id),
    name: b.name,
    slug: b.slug,
    tagline: b.tagline,
    icon: b.icon,
    bundlePriceMwk: b.bundlePrice,
    audience: b.audience,
  }));

  for (const row of bundleRows) {
    await db.insert(bundles).values(row).onConflictDoUpdate({
      target: bundles.slug,
      set: {
        name: row.name,
        tagline: row.tagline,
        icon: row.icon,
        bundlePriceMwk: row.bundlePriceMwk,
        audience: row.audience,
      },
    });
  }

  for (const b of bundleSeed) {
    const bundleId = seedUuid("bundle", b.id);
    await db.delete(bundleItems).where(eq(bundleItems.bundleId, bundleId));
    const items = b.productIds.map((dummyId) => {
      const productId = dummyIdToUuid.get(dummyId);
      if (!productId) {
        throw new Error(`Bundle ${b.id} references unknown product ${dummyId}`);
      }
      return { bundleId, productId };
    });
    if (items.length > 0) {
      await db.insert(bundleItems).values(items);
    }
  }

  await db.delete(deliveryStations).where(eq(deliveryStations.district, "Zomba"));

  for (const s of stationSeed) {
    const row = {
      id: seedUuid("station", s.district),
      district: s.district,
      address: s.address,
      mapsUrl: s.mapsUrl,
      phone: s.phone,
    };
    await db.insert(deliveryStations).values(row).onConflictDoUpdate({
      target: deliveryStations.district,
      set: { address: row.address, mapsUrl: row.mapsUrl, phone: row.phone },
    });
  }

  console.log(
    `Seeded ${categoryRows.length} categories, ${productRows.length} products, ${bundleRows.length} bundles, ${stationSeed.length} delivery stations.`
  );
  } finally {
    await client.end();
  }
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});
