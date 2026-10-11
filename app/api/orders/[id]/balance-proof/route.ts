import { put } from "@vercel/blob";
import { NextResponse } from "next/server";
import { getOptionalCustomer } from "@/lib/auth/customer";
import { isAdminGuard, requireAdmin } from "@/lib/auth/require-admin";
import { OrderError, reviewBalanceProof, submitBalanceProof } from "@/lib/orders";
import { parseOrderKey } from "@/lib/order-number";
import { rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

type RouteCtx = { params: { id: string } };

const MAX_BYTES = 4 * 1024 * 1024;
const RASTER = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const EXT_TYPE: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
};

function blobToken() {
  return process.env["BLOB_READ_WRITE_TOKEN"]?.trim().replace(/^["']|["']$/g, "") ?? "";
}

function imageType(file: File) {
  const fromName = EXT_TYPE[file.name.split(".").pop()?.toLowerCase() ?? ""] ?? "";
  const type = RASTER.has(file.type) ? file.type : fromName;
  return RASTER.has(type) ? type : "";
}

export async function POST(request: Request, { params }: RouteCtx) {
  const customer = await getOptionalCustomer();
  if (!customer) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!parseOrderKey(params.id)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const limited = rateLimit(`balance-proof:${customer.id}`, { limit: 6, windowMs: 10 * 60 * 1000 });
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
  const type = imageType(file);
  if (!type) {
    return NextResponse.json({ error: "Use JPEG, PNG, WebP, or GIF" }, { status: 400 });
  }

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]+/g, "-").slice(0, 80) || "proof";
  let blob: { url: string };
  try {
    blob = await put(`balance-proofs/${Date.now()}-${safeName}`, file, {
      access: "public",
      token,
      addRandomSuffix: true,
      contentType: type,
    });
  } catch (err) {
    console.error("balance proof upload failed", err instanceof Error ? err.name : "error");
    return NextResponse.json({ error: "Could not store the image. Try again in a moment." }, { status: 502 });
  }

  try {
    const proof = await submitBalanceProof(customer.id, params.id, blob.url);
    return NextResponse.json({ proof }, { status: 201 });
  } catch (err) {
    if (err instanceof OrderError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    throw err;
  }
}

export async function PATCH(request: Request, { params }: RouteCtx) {
  const admin = await requireAdmin();
  if (!isAdminGuard(admin)) return admin;
  if (!parseOrderKey(params.id)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  let body: { status?: unknown; note?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  if (body.status !== "approved" && body.status !== "declined") {
    return NextResponse.json({ error: "status must be approved or declined" }, { status: 400 });
  }
  const note = typeof body.note === "string" ? body.note.trim() : "";

  try {
    const proof = await reviewBalanceProof(params.id, body.status, note.length > 0 ? note : null);
    return NextResponse.json({ proof });
  } catch (err) {
    if (err instanceof OrderError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    throw err;
  }
}
