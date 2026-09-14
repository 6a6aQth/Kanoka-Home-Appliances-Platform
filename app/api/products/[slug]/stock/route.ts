import { NextResponse } from "next/server";
import { isAdminGuard, requireAdmin } from "@/lib/auth/require-admin";
import { CatalogueError, patchProductStock } from "@/lib/admin-catalogue";
import { revalidateCatalogue } from "@/lib/revalidate-catalogue";
import { isUuid } from "@/lib/uuid";

export const dynamic = "force-dynamic";

type RouteCtx = { params: { slug: string } };

export async function PATCH(request: Request, { params }: RouteCtx) {
  const admin = await requireAdmin();
  if (!isAdminGuard(admin)) return admin;
  if (!isUuid(params.slug)) {
    return NextResponse.json({ error: "Product not found" }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  try {
    const product = await patchProductStock(params.slug, body);
    revalidateCatalogue();
    return NextResponse.json(product);
  } catch (err) {
    if (err instanceof CatalogueError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    throw err;
  }
}
