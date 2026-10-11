import { NextResponse } from "next/server";
import { isAdminGuard, requireAdmin } from "@/lib/auth/require-admin";
import { CatalogueError, createProduct } from "@/lib/admin-catalogue";
import { listProducts, parseBoolQuery } from "@/lib/catalogue";
import { publicDbError } from "@/lib/public-db-error";
import { revalidateCatalogue } from "@/lib/revalidate-catalogue";

export const dynamic = "force-dynamic";

function catalogueError(err: unknown) {
  if (err instanceof CatalogueError) {
    return NextResponse.json({ error: err.message }, { status: err.status });
  }
  throw err;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  try {
    const products = await listProducts({
      category: url.searchParams.get("category") ?? undefined,
      brand: url.searchParams.get("brand") ?? undefined,
      type: url.searchParams.get("type") ?? undefined,
      featured: parseBoolQuery(url.searchParams.get("featured")),
      newArrival: parseBoolQuery(url.searchParams.get("newArrival")),
    });
    return NextResponse.json(products);
  } catch (err) {
    const { message, status } = publicDbError(err, "Catalogue unavailable");
    return NextResponse.json({ error: message }, { status });
  }
}

export async function POST(request: Request) {
  const admin = await requireAdmin();
  if (!isAdminGuard(admin)) return admin;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  try {
    const product = await createProduct(body);
    revalidateCatalogue();
    return NextResponse.json(product, { status: 201 });
  } catch (err) {
    return catalogueError(err);
  }
}
