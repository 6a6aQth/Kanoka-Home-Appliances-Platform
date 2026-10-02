import { NextResponse } from "next/server";
import { isAdminGuard, requireAdmin } from "@/lib/auth/require-admin";
import { CatalogueError, deleteBundle, patchBundle } from "@/lib/admin-catalogue";
import { revalidateCatalogue } from "@/lib/revalidate-catalogue";
import { isUuid } from "@/lib/uuid";

export const dynamic = "force-dynamic";

type RouteCtx = { params: { id: string } };

export async function PATCH(request: Request, { params }: RouteCtx) {
  const admin = await requireAdmin();
  if (!isAdminGuard(admin)) return admin;
  if (!isUuid(params.id)) {
    return NextResponse.json({ error: "Bundle not found" }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  try {
    const bundle = await patchBundle(params.id, body);
    revalidateCatalogue();
    return NextResponse.json(bundle);
  } catch (err) {
    if (err instanceof CatalogueError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    throw err;
  }
}

export async function DELETE(_request: Request, { params }: RouteCtx) {
  const admin = await requireAdmin();
  if (!isAdminGuard(admin)) return admin;
  if (!isUuid(params.id)) {
    return NextResponse.json({ error: "Bundle not found" }, { status: 404 });
  }

  try {
    await deleteBundle(params.id);
    revalidateCatalogue();
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof CatalogueError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    throw err;
  }
}
