import { readFile, unlink } from "node:fs/promises";
import path from "node:path";
import { config } from "dotenv";
import { eq } from "drizzle-orm";
import { put } from "@vercel/blob";
import { createScriptClient } from "../lib/db/script-client";
import { bundles, products } from "../lib/db/schema";

config({ path: ".env.local", quiet: true });
config({ path: ".env", quiet: true });

const PUBLIC = path.join(process.cwd(), "public");

/** Catalogue photos that used to be served from public/. Department, hero, banner, and logo stay. */
const FILES: { kind: "product" | "bundle"; name: string; file: string }[] = [
  { kind: "product", name: "Defy 9kg Front Loader Washing Machine, SteamCure A+++", file: "Defy 9kg Front Loader Washing Machine, SteamCure A.webp" },
  { kind: "product", name: "Defy 4 Plate Gas/Electric Combination Cooker with Eye-Level Grill", file: "Defy 4 Plate Gas Electric Combination Cooker with Eye-Level Grill.png" },
  { kind: "product", name: "Hisense Single Door Refrigerator with Frost-Free Cooling", file: "Hisense Single Door Refrigerator with Frost-Free Cooling.jpg" },
  { kind: "product", name: "LG 8kg Front Loader, Inverter Direct Drive with Steam, Black Finish", file: "LG 8kg Front Loader, Inverter Direct Drive with Steam, Black Finish.webp" },
  { kind: "product", name: "LG Built-In Electric Oven with Fan-Assisted Convection", file: "LG Built-In Electric Oven with Fan-Assisted Convection.jpg" },
  { kind: "product", name: 'Samsung 32" HD Tizen Smart TV with Smart Sound & Knox Security', file: "Samsung 32 HD Tizen Smart TV with Smart Sound & Knox Security.jpg" },
  { kind: "product", name: 'Samsung 43" 4K Crystal UHD Smart TV', file: "Samsung 43 inch 4K Crystal UHD Smart TV.jpg" },
  { kind: "product", name: 'Samsung 85" Neo QLED 4K MiniLED Vision AI Smart TV, 100Hz, HDR10+', file: "Samsung 85 inch Neo QLED 4K MiniLED Vision AI Smart TV, 100Hz, HDR10+.webp" },
  { kind: "product", name: "Samsung Double Door Fridge Freezer with Digital Inverter", file: "Samsung Double Door Fridge Freezer with Digital Inverter.webp" },
  { kind: "product", name: "Samsung Grill Microwave Oven, Black, 40L", file: "Samsung Grill Microwave Oven, Black, 40L.webp" },
  { kind: "product", name: "Samsung LED Display Solo Microwave Oven, Silver, 32L", file: "Samsung LED Display Solo Microwave Oven, Silver, 32L.webp" },
  { kind: "bundle", name: "Bachelor Bundle", file: "Bachelor Bundle.jpg" },
  { kind: "bundle", name: "Student Bundle", file: "Student bundle.webp" },
  { kind: "bundle", name: "Newlywed Bundle", file: "Newlywed bundle.jpg" },
  { kind: "bundle", name: "Family Starter Bundle", file: "Family Starter bundle.png" },
];

const EXTRA_PUBLIC = ["Newlywed bundle.webp"];

function blobToken() {
  return process.env.BLOB_READ_WRITE_TOKEN?.trim().replace(/^["']|["']$/g, "") ?? "";
}

function contentType(file: string) {
  const ext = file.split(".").pop()?.toLowerCase();
  if (ext === "png") return "image/png";
  if (ext === "jpg" || ext === "jpeg") return "image/jpeg";
  if (ext === "webp") return "image/webp";
  throw new Error(`Unsupported image type: ${file}`);
}

function onBlob(url: string | null | undefined) {
  return Boolean(url && url.startsWith("https://"));
}

async function uploadFile(file: string, folder: string, token: string) {
  const abs = path.join(PUBLIC, file);
  const bytes = await readFile(abs);
  const safe = file.replace(/[^a-zA-Z0-9._-]+/g, "-").slice(0, 80);
  const blob = await put(`${folder}/${Date.now()}-${safe}`, bytes, {
    access: "public",
    token,
    addRandomSuffix: true,
    contentType: contentType(file),
  });
  return blob.url;
}

async function removePublic(file: string) {
  await unlink(path.join(PUBLIC, file)).catch((err: NodeJS.ErrnoException) => {
    if (err.code !== "ENOENT") throw err;
  });
}

async function main() {
  const token = blobToken();
  if (!token) throw new Error("BLOB_READ_WRITE_TOKEN is missing");

  const { client, db } = await createScriptClient();
  try {
    const productRows = await db.select({ id: products.id, name: products.name, imageUrl: products.imageUrl }).from(products);
    const bundleRows = await db.select({ id: bundles.id, name: bundles.name, imageUrl: bundles.imageUrl }).from(bundles);
    const productByName = new Map(productRows.map((row) => [row.name, row]));
    const bundleByName = new Map(bundleRows.map((row) => [row.name, row]));

    for (const item of FILES) {
      const row = item.kind === "product" ? productByName.get(item.name) : bundleByName.get(item.name);
      if (!row) {
        console.log(`missing ${item.kind}: ${item.name}`);
        continue;
      }
      if (onBlob(row.imageUrl)) {
        await removePublic(item.file);
        console.log(`kept existing blob ${item.kind}: ${item.name}`);
        continue;
      }
      const url = await uploadFile(item.file, item.kind === "product" ? "products" : "bundles", token);
      if (item.kind === "product") {
        await db.update(products).set({ imageUrl: url, imageUrls: [url] }).where(eq(products.id, row.id));
      } else {
        await db.update(bundles).set({ imageUrl: url }).where(eq(bundles.id, row.id));
      }
      await removePublic(item.file);
      console.log(`uploaded ${item.kind}: ${item.name}`);
    }

    for (const file of EXTRA_PUBLIC) await removePublic(file);

    const afterProducts = await db.select({ name: products.name, imageUrl: products.imageUrl }).from(products);
    const withImage = afterProducts.filter((row) => onBlob(row.imageUrl)).map((row) => row.name).sort();
    const withoutImage = afterProducts.filter((row) => !onBlob(row.imageUrl)).map((row) => row.name).sort();
    console.log(`products with a blob photo: ${withImage.length}`);
    for (const name of withImage) console.log(`  photo: ${name}`);
    console.log(`products still without a photo: ${withoutImage.length}`);
    for (const name of withoutImage) console.log(`  none: ${name}`);
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
