import { NextResponse } from "next/server";
import { getOptionalCustomer } from "@/lib/auth/customer";
import { cancelPayment } from "@/lib/payments";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const customer = await getOptionalCustomer();
  if (!customer) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: { chargeId?: unknown; paymentId?: unknown };
  try {
    body = (await request.json()) as { chargeId?: unknown; paymentId?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const id = typeof body.chargeId === "string" ? body.chargeId : typeof body.paymentId === "string" ? body.paymentId : "";
  if (!id) {
    return NextResponse.json({ error: "chargeId required" }, { status: 400 });
  }

  const result = await cancelPayment(id, customer.id);
  if (result === "forbidden") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  return NextResponse.json({ result });
}

