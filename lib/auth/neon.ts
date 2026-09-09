import { createNeonAuth } from "@neondatabase/auth/next/server";

type NeonAuthInstance = ReturnType<typeof createNeonAuth>;

let cached: NeonAuthInstance | null | undefined;

function isConfiguredBaseUrl(url: string): boolean {
  return url.includes("neonauth") && !url.includes("ep-xxx");
}

export function isNeonAuthConfigured(): boolean {
  const baseUrl = process.env.NEON_AUTH_BASE_URL?.trim();
  const secret = process.env.NEON_AUTH_COOKIE_SECRET?.trim();
  return Boolean(baseUrl && isConfiguredBaseUrl(baseUrl) && secret && secret.length >= 32);
}

/** Null until Neon Auth env is filled in (customer login). Admin dashboard does not use this. */
export function getNeonAuth(): NeonAuthInstance | null {
  if (cached !== undefined) return cached;
  const baseUrl = process.env.NEON_AUTH_BASE_URL?.trim();
  const secret = process.env.NEON_AUTH_COOKIE_SECRET?.trim();
  if (!baseUrl || !isConfiguredBaseUrl(baseUrl) || !secret || secret.length < 32) {
    cached = null;
    return null;
  }
  cached = createNeonAuth({
    baseUrl,
    cookies: { secret },
  });
  return cached;
}
