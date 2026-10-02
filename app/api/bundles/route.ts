import { NextResponse } from "next/server";
import { isAdminGuard, requireAdmin } from "@/lib/auth/require-admin";
import { CatalogueError, createBundle } from "@/lib/admin-catalogue";
import { listBundles } from "@/lib/catalogue";
import { publicDbError } from "@/lib/public-db-error";
import { revalidateCatalogue } from "@/lib/revalidate-catalogue";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const rows = await listBundles();
    return NextResponse.json(
      rows.map((b) => ({
        id: b.id,
        slug: b.slug,
        name: b.name,
        tagline: b.tagline,
        icon: b.icon,
        audience: b.audience,
        bundle_price_mwk: b.bundlePrice,
        productIds: b.productIds,
        imageUrl: b.imageUrl ?? null,
      }))
    );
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
    const bundle = await createBundle(body);
    revalidateCatalogue();
    return NextResponse.json(bundle, { status: 201 });
  } catch (err) {
    if (err instanceof CatalogueError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    throw err;
  }
}
