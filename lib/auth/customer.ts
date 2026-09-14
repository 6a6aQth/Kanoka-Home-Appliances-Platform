import { eq } from "drizzle-orm";
import { createDb } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { isDistrict } from "@/lib/districts";
import { getNeonAuth } from "@/lib/auth/neon";
import { NextResponse } from "next/server";
import { ADMIN_SENTINEL_EMAIL } from "@/lib/auth/admin-session";

export type CustomerRow = typeof users.$inferSelect;

function pickBetterName(current: string, incoming: string, email: string): string {
  const inc = incoming.trim();
  const cur = current.trim();
  const local = email.split("@")[0]?.toLowerCase() ?? "";
  const score = (n: string) => {
    if (!n) return 0;
    if (n.toLowerCase() === local) return 1;
    return 2 + n.split(/\s+/).filter(Boolean).length * 3 + Math.min(n.length, 48);
  };
  return score(inc) >= score(cur) ? inc || cur : cur || inc || local || "Customer";
}

function neonUserIdToUuid(id: string): string | undefined {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id) ? id : undefined;
}

export async function upsertCustomer(input: {
  authUserId: string;
  email: string;
  name: string;
  authProvider: string;
  district?: string | null;
}): Promise<CustomerRow> {
  const db = createDb();
  const email = input.email.trim().toLowerCase();
  if (email === ADMIN_SENTINEL_EMAIL) {
    throw new Error("This email is reserved");
  }
  const district = input.district && isDistrict(input.district) ? input.district : undefined;

  const [existing] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (existing) {
    if (existing.role === "admin") {
      throw new Error("This email is reserved");
    }
    const [updated] = await db
      .update(users)
      .set({
        name: pickBetterName(existing.name, input.name, email),
        ...(district && !existing.district ? { district } : {}),
      })
      .where(eq(users.id, existing.id))
      .returning();
    return updated;
  }

  const [created] = await db
    .insert(users)
    .values({
      ...(neonUserIdToUuid(input.authUserId) ? { id: input.authUserId } : {}),
      email,
      name: input.name || email.split("@")[0],
      authProvider: input.authProvider,
      role: "customer",
      district: district ?? null,
    })
    .returning();
  return created;
}

export async function setCustomerDistrict(userId: string, district: string): Promise<CustomerRow> {
  if (!isDistrict(district)) {
    throw new Error("Invalid district");
  }
  const db = createDb();
  const [updated] = await db.update(users).set({ district }).where(eq(users.id, userId)).returning();
  return updated;
}

type NeonSessionUser = {
  id: string;
  email?: string | null;
  name?: string | null;
};

function sessionUser(result: unknown): NeonSessionUser | null {
  if (!result || typeof result !== "object") return null;
  const data = "data" in result ? (result as { data?: { user?: NeonSessionUser } }).data : result;
  const user = data && typeof data === "object" && "user" in data ? (data as { user?: NeonSessionUser }).user : undefined;
  if (!user?.id) return null;
  return user;
}

async function customerFromNeonSession(): Promise<CustomerRow | null> {
  const neon = getNeonAuth();
  if (!neon) return null;

  const result = await neon.getSession();
  const authUser = sessionUser(result);
  if (!authUser?.email) return null;

  const user = await upsertCustomer({
    authUserId: authUser.id,
    email: authUser.email,
    name: authUser.name ?? authUser.email.split("@")[0],
    authProvider: "email",
  });

  if (user.role !== "customer") return null;
  return user;
}

/** Present customer only — does not 401. Used when the same route also accepts admin. */
export async function getOptionalCustomer(): Promise<CustomerRow | null> {
  try {
    return await customerFromNeonSession();
  } catch {
    return null;
  }
}

export async function requireCustomer(): Promise<{ user: CustomerRow } | NextResponse> {
  const neon = getNeonAuth();
  if (!neon) {
    return NextResponse.json({ error: "Customer authentication is not configured" }, { status: 503 });
  }

  try {
    const user = await customerFromNeonSession();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return { user };
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
}

export function isCustomerGuard(
  result: { user: CustomerRow } | NextResponse
): result is { user: CustomerRow } {
  return !(result instanceof NextResponse);
}
