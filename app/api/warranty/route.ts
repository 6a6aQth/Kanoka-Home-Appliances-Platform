import { NextResponse } from "next/server";
import { isCustomerGuard, requireCustomer } from "@/lib/auth/customer";
import { isAdminGuard, requireAdmin } from "@/lib/auth/require-admin";
import { rateLimit } from "@/lib/rate-limit";
import { WarrantyError, listWarrantyRegistrations, registerWarranty, registerWarrantySelection } from "@/lib/warranty";

export const dynamic = "force-dynamic";

function warrantyError(err: unknown) {
  if (err instanceof WarrantyError) {
    return NextResponse.json({ error: err.message }, { status: err.status });
  }
  throw err;
}

export async function GET() {
  const admin = await requireAdmin();
  if (!isAdminGuard(admin)) return admin;

  try {
    const registrations = await listWarrantyRegistrations();
    return NextResponse.json({ registrations });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Warranty list unavailable";
    const status = message.includes("DATABASE_URL") ? 503 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}

export async function POST(request: Request) {
  const result = await requireCustomer();
  if (!isCustomerGuard(result)) return result;

  const limited = rateLimit(`warranty:${result.user.id}`, { limit: 8, windowMs: 10 * 60 * 1000 });
  if (!limited.ok) {
    return NextResponse.json(
      { error: "Too many warranty submissions. Try again shortly." },
      { status: 429, headers: { "Retry-After": String(limited.retryAfterSec) } }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  try {
    if (Array.isArray(body.items) || body.wholeOrder === true) {
      const registrations = await registerWarrantySelection(result.user.id, {
        orderId: body.orderId,
        orderNumber: body.orderNumber,
        deliveryDate: body.deliveryDate,
        wholeOrder: body.wholeOrder,
        items: body.items,
      });
      return NextResponse.json({ registrations }, { status: 201 });
    }

    const registration = await registerWarranty(result.user.id, {
      orderId: body.orderId,
      orderNumber: body.orderNumber,
      serialNumber: body.serialNumber,
      deliveryDate: body.deliveryDate,
      productId: body.productId,
    });
    return NextResponse.json({ registration }, { status: 201 });
  } catch (err) {
    return warrantyError(err);
  }
}
