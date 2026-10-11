import { NextResponse } from "next/server";
import { isAdminGuard, requireAdmin } from "@/lib/auth/require-admin";
import { revalidateCatalogue } from "@/lib/revalidate-catalogue";
import { ReviewError, setReviewBlocked } from "@/lib/reviews";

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

  const blocked =
    body && typeof body === "object" && "blocked" in body ? (body as { blocked?: unknown }).blocked : undefined;
  if (typeof blocked !== "boolean") {
    return NextResponse.json({ error: "blocked must be true or false" }, { status: 400 });
  }

  try {
    const review = await setReviewBlocked(params.id, blocked);
    revalidateCatalogue();
    return NextResponse.json({ review });
  } catch (err) {
    if (err instanceof ReviewError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    throw err;
  }
}
