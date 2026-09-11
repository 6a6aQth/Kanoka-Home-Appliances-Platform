import { isAuthApiError } from "@neondatabase/auth/next";

function statusOf(error: unknown): number | undefined {
  if (isAuthApiError(error)) return error.status;
  if (error && typeof error === "object" && "status" in error && typeof error.status === "number") {
    return error.status;
  }
  return undefined;
}

function messageOf(error: unknown): string | undefined {
  if (error && typeof error === "object" && "message" in error && typeof error.message === "string" && error.message) {
    return error.message;
  }
  return undefined;
}

export function authFailureMessage(error: unknown, fallback: string): string {
  const status = statusOf(error);
  const message = messageOf(error);

  if (status === 403 || (message && /forbidden|invalid origin|trusted origin/i.test(message))) {
    return "This domain is not allowed by Neon Auth. In the Neon console, add this site’s URL (and the Vercel URL) to Auth allowed origins / redirect URLs. Localhost is already allowed, which is why it works there.";
  }
  if (status === 401) return "Incorrect email or password.";
  if (status === 503) return "Customer auth is not configured on this deployment. Set NEON_AUTH_BASE_URL and NEON_AUTH_COOKIE_SECRET on Vercel.";
  return message || fallback;
}
