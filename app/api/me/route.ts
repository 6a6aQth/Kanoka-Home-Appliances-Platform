import { NextResponse } from "next/server";
import { isCustomerGuard, requireCustomer, setCustomerDistrict, upsertCustomer } from "@/lib/auth/customer";
import { isDistrict } from "@/lib/districts";
import { getNeonAuth } from "@/lib/auth/neon";

export async function GET() {
  const result = await requireCustomer();
  if (!isCustomerGuard(result)) return result;
  const { user } = result;
  return NextResponse.json({
    id: user.id,
    email: user.email,
    name: user.name,
    district: user.district,
    role: "customer",
  });
}

export async function POST(request: Request) {
  const neon = getNeonAuth();
  if (!neon) {
    return NextResponse.json({ error: "Customer authentication is not configured" }, { status: 503 });
  }

  let body: { district?: string; authProvider?: string } = {};
  try {
    body = (await request.json()) as { district?: string; authProvider?: string };
  } catch {
    body = {};
  }

  const session = await neon.getSession();
  const data = session && typeof session === "object" && "data" in session ? session.data : session;
  const authUser =
    data && typeof data === "object" && "user" in data
      ? (data as { user?: { id: string; email?: string | null; name?: string | null } }).user
      : undefined;

  if (!authUser?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const district = body.district && isDistrict(body.district) ? body.district : undefined;
  const provider = body.authProvider === "google" ? "google" : "email";

  try {
    const user = await upsertCustomer({
      authUserId: authUser.id,
      email: authUser.email,
      name: authUser.name ?? authUser.email.split("@")[0],
      authProvider: provider,
      district,
    });

    if (user.role !== "customer") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    return NextResponse.json({
      id: user.id,
      email: user.email,
      name: user.name,
      district: user.district,
      role: "customer",
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not save profile";
    const status = message.includes("reserved") ? 403 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}

export async function PATCH(request: Request) {
  const result = await requireCustomer();
  if (!isCustomerGuard(result)) return result;

  let body: { district?: string };
  try {
    body = (await request.json()) as { district?: string };
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  if (!body.district || !isDistrict(body.district)) {
    return NextResponse.json({ error: "Choose a delivery district" }, { status: 400 });
  }

  const user = await setCustomerDistrict(result.user.id, body.district);

  return NextResponse.json({
    id: user.id,
    email: user.email,
    name: user.name,
    district: user.district,
    role: "customer",
  });
}
