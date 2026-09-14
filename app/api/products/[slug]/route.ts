import { NextResponse } from "next/server";
import { isAdminGuard, requireAdmin } from "@/lib/auth/require-admin";
import { CatalogueError, deleteProduct, patchProduct } from "@/lib/admin-catalogue";
import { getProductBySlugOrId } from "@/lib/catalogue";
import { publicDbError } from "@/lib/public-db-error";
import { revalidateCatalogue } from "@/lib/revalidate-catalogue";
import { isUuid } from "@/lib/uuid";

export const dynamic = "force-dynamic";

type RouteCtx = { params: { slug: string } };

function catalogueError(err: unknown) {
  if (err instanceof CatalogueError) {
    return NextResponse.json({ error: err.message }, { status: err.status });
  }
  throw err;
}

export async function GET(_request: Request, { params }: RouteCtx) {
  try {
    const product = await getProductBySlugOrId(params.slug);
    if (!product) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }
    return NextResponse.json({
      ...product,
      reviewsSummary: { rating: product.rating, reviewCount: product.reviewCount },
    });
  } catch (err) {
    const { message, status } = publicDbError(err, "Catalogue unavailable");
    return NextResponse.json({ error: message }, { status });
  }
}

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
    const product = await patchProduct(params.slug, body);
    revalidateCatalogue();
    return NextResponse.json(product);
  } catch (err) {
    return catalogueError(err);
  }
}

export async function DELETE(_request: Request, { params }: RouteCtx) {
  const admin = await requireAdmin();
  if (!isAdminGuard(admin)) return admin;
  if (!isUuid(params.slug)) {
    return NextResponse.json({ error: "Product not found" }, { status: 404 });
  }

  try {
    await deleteProduct(params.slug);
    revalidateCatalogue();
    return NextResponse.json({ ok: true });
  } catch (err) {
    return catalogueError(err);
  }
}
