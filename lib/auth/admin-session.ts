import { createHmac, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";

export const ADMIN_COOKIE = "kanoka_admin";
export const ADMIN_SENTINEL_EMAIL = "admin@internal.kanoka";
const COOKIE_MAX_AGE = 60 * 60 * 24 * 7;

type Payload = { sub: string; exp: number };

function adminSecret(): string {
  const secret = process.env.ADMIN_SESSION_SECRET?.trim().replace(/^["']|["']$/g, "");
  if (!secret || secret.length < 32) {
    throw new Error(
      "ADMIN_SESSION_SECRET is missing or shorter than 32 characters. Copy .env.example and run: openssl rand -base64 32"
    );
  }
  return secret;
}

function sign(body: string): string {
  return createHmac("sha256", adminSecret()).update(body).digest("base64url");
}

export function mintAdminToken(userId: string): string {
  const payload: Payload = { sub: userId, exp: Math.floor(Date.now() / 1000) + COOKIE_MAX_AGE };
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${body}.${sign(body)}`;
}

export function readAdminToken(token: string): Payload | null {
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const expected = sign(body);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as Payload;
    if (typeof payload.sub !== "string" || typeof payload.exp !== "number") return null;
    if (payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

export function adminCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: COOKIE_MAX_AGE,
  };
}

export async function getAdminSession(): Promise<{ userId: string } | null> {
  const token = cookies().get(ADMIN_COOKIE)?.value;
  if (!token) return null;
  try {
    const payload = readAdminToken(token);
    return payload ? { userId: payload.sub } : null;
  } catch {
    return null;
  }
}
