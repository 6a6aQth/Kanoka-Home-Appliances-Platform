import { NextResponse } from "next/server";
import { isAdminGuard, requireAdmin } from "@/lib/auth/require-admin";
import { CatalogueError, deleteDeliveryStation } from "@/lib/admin-catalogue";
import { revalidateCatalogue } from "@/lib/revalidate-catalogue";
import { isUuid } from "@/lib/uuid";

export const dynamic = "force-dynamic";

type RouteCtx = { params: { id: string } };

export async function DELETE(_request: Request, { params }: RouteCtx) {
  const admin = await requireAdmin();
  if (!isAdminGuard(admin)) return admin;
  if (!isUuid(params.id)) {
    return NextResponse.json({ error: "Depot not found" }, { status: 404 });
  }

  try {
    await deleteDeliveryStation(params.id);
    revalidateCatalogue();
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof CatalogueError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    throw err;
  }
}
