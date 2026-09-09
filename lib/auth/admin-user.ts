import { eq } from "drizzle-orm";
import { createDb } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { ADMIN_SENTINEL_EMAIL } from "@/lib/auth/admin-session";
import { hashPassword, verifyPassword } from "@/lib/auth/password";

export async function findAdmin() {
  const db = createDb();
  const [admin] = await db.select().from(users).where(eq(users.role, "admin")).limit(1);
  return admin ?? null;
}

export async function adminExists(): Promise<boolean> {
  return Boolean(await findAdmin());
}

export async function createSoleAdmin(password: string) {
  const db = createDb();
  const existing = await findAdmin();
  if (existing) {
    return { ok: false as const, reason: "exists" as const };
  }

  const passwordHash = await hashPassword(password);
  try {
    const [created] = await db
      .insert(users)
      .values({
        email: ADMIN_SENTINEL_EMAIL,
        name: "Admin",
        authProvider: "password",
        role: "admin",
        passwordHash,
      })
      .returning();
    return { ok: true as const, admin: created };
  } catch {
    const raced = await findAdmin();
    if (raced) return { ok: false as const, reason: "exists" as const };
    throw new Error("Could not create admin");
  }
}

export async function verifyAdminPassword(password: string) {
  const admin = await findAdmin();
  if (!admin?.passwordHash) return null;
  const match = await verifyPassword(password, admin.passwordHash);
  return match ? admin : null;
}
