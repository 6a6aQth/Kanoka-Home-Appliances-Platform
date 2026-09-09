import { setDefaultResultOrder } from "node:dns";
import { setDefaultAutoSelectFamily } from "node:net";

/**
 * WSL2 typically has AAAA records for Neon hosts but no working IPv6 route.
 * Node 20+ Happy Eyeballs (autoSelectFamily) tries IPv6 first and can hang /
 * AggregateError instead of falling back to IPv4 — that was the migrate
 * `fetch failed` / ETIMEDOUT.
 */
setDefaultResultOrder("ipv4first");
setDefaultAutoSelectFamily(false);

export function requireDatabaseUrl(): string {
  const raw = process.env.DATABASE_URL?.trim().replace(/^["']|["']$/g, "");
  if (!raw || raw.includes("USER:PASSWORD@HOST")) {
    throw new Error(
      "DATABASE_URL is missing or still a placeholder. Copy .env.example to .env.local and paste the Neon connection string."
    );
  }

  const url = new URL(raw);
  // Neon console appends this; Node drivers commonly fail handshake with it required.
  url.searchParams.delete("channel_binding");
  return url.toString();
}
