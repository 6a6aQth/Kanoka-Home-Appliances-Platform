import { put } from "@vercel/blob";
import { NextResponse } from "next/server";
import { isAdminGuard, requireAdmin } from "@/lib/auth/require-admin";
import { CatalogueError, attachProductImage, patchBundle } from "@/lib/admin-catalogue";
import "@/lib/db/env";
import { rateLimit } from "@/lib/rate-limit";
import { revalidateCatalogue } from "@/lib/revalidate-catalogue";
import { isUuid } from "@/lib/uuid";

export const dynamic = "force-dynamic";

const MAX_BYTES = 4 * 1024 * 1024;
const RASTER = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const EXT_TYPE: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  svg: "image/svg+xml",
};

function blobToken() {
  // Dynamic lookup so a token added to .env.local is read at request time.
  return process.env["BLOB_READ_WRITE_TOKEN"]?.trim().replace(/^["']|["']$/g, "") ?? "";
}

function imageType(file: File, brandLogo: boolean) {
  const fromName = EXT_TYPE[file.name.split(".").pop()?.toLowerCase() ?? ""] ?? "";
  const type = RASTER.has(file.type) || file.type === "image/svg+xml" ? file.type : fromName;
  if (type === "image/svg+xml") return brandLogo ? type : "";
  return RASTER.has(type) ? type : "";
}

export async function POST(request: Request) {
  const admin = await requireAdmin();
  if (!isAdminGuard(admin)) return admin;

  const limited = rateLimit(`upload:${admin.admin.id}`, { limit: 20, windowMs: 10 * 60 * 1000 });
  if (!limited.ok) {
    return NextResponse.json(
      { error: "Too many uploads. Try again shortly." },
      { status: 429, headers: { "Retry-After": String(limited.retryAfterSec) } }
    );
  }

  const token = blobToken();
  if (!token) {
    return NextResponse.json({ error: "Image upload is not configured" }, { status: 503 });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Expected multipart form data" }, { status: 400 });
  }

  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "file is required" }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: "Image must be 4MB or smaller" }, { status: 400 });
  }
  const purpose = form.get("purpose");
  const brandLogo = purpose === "brand";
  const bundlePhoto = purpose === "bundle";
  const type = imageType(file, brandLogo);
  if (!type) {
    return NextResponse.json(
      { error: brandLogo ? "Use JPEG, PNG, WebP, GIF, or SVG" : "Use JPEG, PNG, WebP, or GIF" },
      { status: 400 }
    );
  }

  const productIdRaw = form.get("productId");
  const productId = typeof productIdRaw === "string" ? productIdRaw.trim() : "";
  if (productId && !isUuid(productId)) {
    return NextResponse.json({ error: "productId must be a UUID" }, { status: 400 });
  }
  const bundleIdRaw = form.get("bundleId");
  const bundleId = typeof bundleIdRaw === "string" ? bundleIdRaw.trim() : "";
  if (bundleId && !isUuid(bundleId)) {
    return NextResponse.json({ error: "bundleId must be a UUID" }, { status: 400 });
  }

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]+/g, "-").slice(0, 80) || "image";
  const folder = brandLogo ? "brands" : bundlePhoto || bundleId ? "bundles" : "products";
  let blob: { url: string };
  try {
    blob = await put(`${folder}/${Date.now()}-${safeName}`, file, {
      access: "public",
      token,
      addRandomSuffix: true,
      contentType: type,
    });
  } catch (err) {
    console.error("blob upload failed", err instanceof Error ? err.name : "error");
    return NextResponse.json({ error: "Could not store the image. Try again in a moment." }, { status: 502 });
  }

  if (productId) {
    try {
      const product = await attachProductImage(productId, blob.url);
      revalidateCatalogue();
      return NextResponse.json({ url: blob.url, product });
    } catch (err) {
      if (err instanceof CatalogueError) {
        return NextResponse.json({ error: err.message, url: blob.url }, { status: err.status });
      }
      throw err;
    }
  }

  if (bundleId) {
    try {
      const bundle = await patchBundle(bundleId, { imageUrl: blob.url });
      revalidateCatalogue();
      return NextResponse.json({ url: blob.url, bundle });
    } catch (err) {
      if (err instanceof CatalogueError) {
        return NextResponse.json({ error: err.message, url: blob.url }, { status: err.status });
      }
      throw err;
    }
  }

  return NextResponse.json({ url: blob.url });
}
