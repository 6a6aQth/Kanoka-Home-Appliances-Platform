import { NextResponse } from "next/server";
import { getOptionalCustomer } from "@/lib/auth/customer";
import { markOrderCollected, OrderError } from "@/lib/orders";
import { parseOrderKey } from "@/lib/order-number";

export const dynamic = "force-dynamic";

type RouteCtx = { params: { id: string } };

export async function POST(_request: Request, { params }: RouteCtx) {
  const customer = await getOptionalCustomer();
  if (!customer) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!parseOrderKey(params.id)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  try {
    const detail = await markOrderCollected(customer.id, params.id);
    return NextResponse.json(detail);
  } catch (err) {
    if (err instanceof OrderError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    throw err;
  }
}
