import { NextResponse } from "next/server";
import { isAdminGuard, requireAdmin } from "@/lib/auth/require-admin";
import { CatalogueError, createDeliveryStation, patchDeliveryStation } from "@/lib/admin-catalogue";
import { listDeliveryStations } from "@/lib/catalogue";
import { publicDbError } from "@/lib/public-db-error";
import { revalidateCatalogue } from "@/lib/revalidate-catalogue";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json(await listDeliveryStations());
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
    const station = await createDeliveryStation(body);
    revalidateCatalogue();
    return NextResponse.json(station, { status: 201 });
  } catch (err) {
    if (err instanceof CatalogueError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    throw err;
  }
}

export async function PATCH(request: Request) {
  const admin = await requireAdmin();
  if (!isAdminGuard(admin)) return admin;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  try {
    const station = await patchDeliveryStation(body);
    revalidateCatalogue();
    return NextResponse.json(station);
  } catch (err) {
    if (err instanceof CatalogueError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    throw err;
  }
}
