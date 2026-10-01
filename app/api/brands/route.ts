import { NextResponse } from "next/server";
import { isAdminGuard, requireAdmin } from "@/lib/auth/require-admin";
import { BrandError, createBrand, listBrands } from "@/lib/brands";
import { publicDbError } from "@/lib/public-db-error";
import { revalidateCatalogue } from "@/lib/revalidate-catalogue";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json(await listBrands());
  } catch (err) {
    const { message, status } = publicDbError(err, "Brands unavailable");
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

  const rec = body && typeof body === "object" ? (body as { name?: unknown; logoUrl?: unknown }) : {};
  const name = typeof rec.name === "string" ? rec.name : "";

  try {
    const brand = await createBrand(name, rec.logoUrl);
    revalidateCatalogue();
    return NextResponse.json(brand, { status: 201 });
  } catch (err) {
    if (err instanceof BrandError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    throw err;
  }
}
