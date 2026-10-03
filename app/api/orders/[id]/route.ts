import { NextResponse } from "next/server";
import { getOptionalCustomer } from "@/lib/auth/customer";
import { isAdminGuard, requireAdmin } from "@/lib/auth/require-admin";
import { deleteOrder, getOrderDetail, OrderError, parseArrivalWindowDays, patchOrderStage } from "@/lib/orders";
import { parseOrderKey } from "@/lib/order-number";
import { isCanonicalStage } from "@/lib/order-types";

type RouteCtx = { params: { id: string } };

function stripOwner(detail: NonNullable<Awaited<ReturnType<typeof getOrderDetail>>>) {
  const { userId: _userId, ...rest } = detail;
  return rest;
}

export async function GET(_request: Request, { params }: RouteCtx) {
  if (!parseOrderKey(params.id)) {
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

  if (!parseOrderKey(params.id)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  let body: {
    status?: string;
    estimatedReadyAt?: string | null;
    arrivalWindowDays?: unknown;
    collectionImageUrl?: string;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (body.status && !isCanonicalStage(body.status)) {
    return NextResponse.json({ error: "status must be one of the eight import stages" }, { status: 400 });
  }
  const status = body.status && isCanonicalStage(body.status) ? body.status : undefined;
  const arrivalWindowDays = parseArrivalWindowDays(body.arrivalWindowDays);
  if (body.arrivalWindowDays != null && arrivalWindowDays == null) {
    return NextResponse.json({ error: "arrivalWindowDays must be 3 or 4" }, { status: 400 });
  }

  try {
    const detail = await patchOrderStage(params.id, {
      status,
      estimatedReadyAt: body.estimatedReadyAt,
      arrivalWindowDays,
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

export async function DELETE(_request: Request, { params }: RouteCtx) {
  const admin = await requireAdmin();
  if (!isAdminGuard(admin)) return admin;

  if (!parseOrderKey(params.id)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  try {
    await deleteOrder(params.id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof OrderError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    throw err;
  }
}
