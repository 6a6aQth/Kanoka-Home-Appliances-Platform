import { NextResponse } from "next/server";
import { isAdminGuard, requireAdmin } from "@/lib/auth/require-admin";
import { BrandError, deleteBrand, updateBrand } from "@/lib/brands";
import { revalidateCatalogue } from "@/lib/revalidate-catalogue";

export const dynamic = "force-dynamic";

type RouteCtx = { params: { id: string } };

export async function PATCH(request: Request, { params }: RouteCtx) {
  const admin = await requireAdmin();
  if (!isAdminGuard(admin)) return admin;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const rec =
    body && typeof body === "object"
      ? (body as { name?: unknown; logoUrl?: unknown; typeId?: unknown; type_id?: unknown })
      : {};
  if (!("name" in rec) && !("logoUrl" in rec) && !("typeId" in rec) && !("type_id" in rec)) {
    return NextResponse.json({ error: "Nothing to update" }, { status: 400 });
  }

  const input: { name?: string; logoUrl?: unknown; typeId?: string } = {};
  if ("name" in rec) {
    if (typeof rec.name !== "string") {
      return NextResponse.json({ error: "Brand name is required" }, { status: 400 });
    }
    input.name = rec.name;
  }
  if ("logoUrl" in rec) input.logoUrl = rec.logoUrl;
  if ("typeId" in rec || "type_id" in rec) {
    const typeId = rec.typeId ?? rec.type_id;
    if (typeof typeId !== "string" || !typeId.trim()) {
      return NextResponse.json({ error: "typeId is required" }, { status: 400 });
    }
    input.typeId = typeId;
  }

  try {
    const brand = await updateBrand(params.id, input);
    revalidateCatalogue();
    return NextResponse.json(brand);
  } catch (err) {
    if (err instanceof BrandError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    throw err;
  }
}

export async function DELETE(_request: Request, { params }: RouteCtx) {
  const admin = await requireAdmin();
  if (!isAdminGuard(admin)) return admin;

  try {
    await deleteBrand(params.id);
    revalidateCatalogue();
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof BrandError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    throw err;
  }
}
