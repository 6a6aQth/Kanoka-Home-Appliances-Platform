import { NextResponse } from "next/server";
import { isAdminGuard, requireAdmin } from "@/lib/auth/require-admin";
import { CatalogueTypeError, createCatalogueType, listCatalogueTypes } from "@/lib/catalogue-types";
import { publicDbError } from "@/lib/public-db-error";
import { revalidateCatalogue } from "@/lib/revalidate-catalogue";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json(await listCatalogueTypes());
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

  const rec = body && typeof body === "object" ? (body as { name?: unknown; slug?: unknown }) : {};
  const name = typeof rec.name === "string" ? rec.name : "";
  const slug = typeof rec.slug === "string" ? rec.slug : undefined;

  try {
    const type = await createCatalogueType(name, slug);
    revalidateCatalogue();
    return NextResponse.json(type, { status: 201 });
  } catch (err) {
    if (err instanceof CatalogueTypeError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    throw err;
  }
}
