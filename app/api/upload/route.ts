import { put } from "@vercel/blob";
import { NextResponse } from "next/server";
import { isAdminGuard, requireAdmin } from "@/lib/auth/require-admin";
import { CatalogueError, attachProductImage } from "@/lib/admin-catalogue";
import { rateLimit } from "@/lib/rate-limit";
import { revalidateCatalogue } from "@/lib/revalidate-catalogue";
import { isUuid } from "@/lib/uuid";

export const dynamic = "force-dynamic";

const MAX_BYTES = 4 * 1024 * 1024;
const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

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

  const token = process.env.BLOB_READ_WRITE_TOKEN;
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
  const type = file.type || "application/octet-stream";
  if (!ALLOWED.has(type)) {
    return NextResponse.json({ error: "Use JPEG, PNG, WebP, or GIF" }, { status: 400 });
  }

  const productIdRaw = form.get("productId");
  const productId = typeof productIdRaw === "string" ? productIdRaw.trim() : "";
  if (productId && !isUuid(productId)) {
    return NextResponse.json({ error: "productId must be a UUID" }, { status: 400 });
  }

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]+/g, "-").slice(0, 80) || "image";
  const blob = await put(`products/${Date.now()}-${safeName}`, file, {
    access: "public",
    token,
    addRandomSuffix: true,
    contentType: type,
  });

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

  return NextResponse.json({ url: blob.url });
}
