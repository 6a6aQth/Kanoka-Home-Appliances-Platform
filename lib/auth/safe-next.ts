/** Only in-app paths. Reject protocol-relative and dashboard/API. */
export function safeInternalPath(value: string | null | undefined): string {
  if (!value) return "/";
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return "/";
  if (value.startsWith("/dashboard") || value.startsWith("/api")) return "/";
  return value;
}

export function loginHref(next?: string | null): string {
  const path = safeInternalPath(next);
  if (path === "/") return "/login";
  return `/login?next=${encodeURIComponent(path)}`;
}
