import { NextResponse } from "next/server";
import { getOptionalCustomer } from "@/lib/auth/customer";
import { isAdminGuard, requireAdmin } from "@/lib/auth/require-admin";
import { listAllOrders, listOrdersForUser } from "@/lib/orders";

export async function GET(request: Request) {
  const adminView = new URL(request.url).searchParams.get("admin") === "1";
  if (adminView) {
    const admin = await requireAdmin();
    if (!isAdminGuard(admin)) return admin;
    const items = await listAllOrders();
    return NextResponse.json({ orders: items });
  }

  const customer = await getOptionalCustomer();
  if (customer) {
    const items = await listOrdersForUser(customer.id);
    return NextResponse.json({ orders: items });
  }

  const admin = await requireAdmin();
  if (!isAdminGuard(admin)) return admin;
  const items = await listAllOrders();
  return NextResponse.json({ orders: items });
}
