import { NextResponse } from "next/server";
import {
  ADMIN_COOKIE,
  adminCookieOptions,
  mintAdminToken,
} from "@/lib/auth/admin-session";
import { createSoleAdmin } from "@/lib/auth/admin-user";
import { MIN_ADMIN_PASSWORD_LENGTH } from "@/lib/auth/password";

export async function POST(request: Request) {
  let body: { password?: string; confirmPassword?: string };
  try {
    body = (await request.json()) as { password?: string; confirmPassword?: string };
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const password = body.password ?? "";
  const confirmPassword = body.confirmPassword ?? "";
  if (password.length < MIN_ADMIN_PASSWORD_LENGTH) {
    return NextResponse.json(
      { error: `Password must be at least ${MIN_ADMIN_PASSWORD_LENGTH} characters` },
      { status: 400 }
    );
  }
  if (password !== confirmPassword) {
    return NextResponse.json({ error: "Passwords do not match" }, { status: 400 });
  }

  const created = await createSoleAdmin(password);
  if (!created.ok) {
    return NextResponse.json({ error: "Admin already exists" }, { status: 409 });
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set(ADMIN_COOKIE, mintAdminToken(created.admin.id), adminCookieOptions());
  return response;
}
