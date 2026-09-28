import { NextResponse } from "next/server";
import { getOptionalCustomer } from "@/lib/auth/customer";
import { isAdminGuard, requireAdmin } from "@/lib/auth/require-admin";
import { getOrderDetail, OrderError, patchOrderStage } from "@/lib/orders";
import { isCanonicalStage } from "@/lib/order-types";
import { isUuid } from "@/lib/uuid";

type RouteCtx = { params: { id: string } };

function stripOwner(detail: NonNullable<Awaited<ReturnType<typeof getOrderDetail>>>) {
  const { userId: _userId, ...rest } = detail;
  return rest;
}

export async function GET(_request: Request, { params }: RouteCtx) {
  if (!isUuid(params.id)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const customer = await getOptionalCustomer();
  if (customer) {
    const detail = await getOrderDetail(params.id);
    if (!detail || detail.userId !== customer.id) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    return NextResponse.json(stripOwner(detail));
  }

  const admin = await requireAdmin();
  if (!isAdminGuard(admin)) return admin;

  const detail = await getOrderDetail(params.id);
  if (!detail) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  return NextResponse.json(stripOwner(detail));
}

export async function PATCH(request: Request, { params }: RouteCtx) {
  const admin = await requireAdmin();
  if (!isAdminGuard(admin)) return admin;

  if (!isUuid(params.id)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  let body: { status?: string; estimatedReadyAt?: string | null; collectionImageUrl?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (body.status && !isCanonicalStage(body.status)) {
    return NextResponse.json({ error: "status must be one of the eight import stages" }, { status: 400 });
  }
  const status = body.status && isCanonicalStage(body.status) ? body.status : undefined;

  try {
    const detail = await patchOrderStage(params.id, {
      status,
      estimatedReadyAt: body.estimatedReadyAt,
      collectionImageUrl: body.collectionImageUrl,
    });
    return NextResponse.json(detail);
  } catch (err) {
    if (err instanceof OrderError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    throw err;
  }
}
