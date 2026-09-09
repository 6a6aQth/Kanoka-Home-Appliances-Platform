import { lookup } from "node:dns/promises";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import * as schema from "./schema";
import { requireDatabaseUrl } from "./env";

/**
 * TCP client for local scripts (migrate/seed).
 * Pins IPv4 so WSL2 does not happy-eyeball Neon AAAA records (fetch failed / ETIMEDOUT).
 * Neon pooler is PgBouncer — prepared statements must be off.
 */
export async function createScriptClient() {
  const connectionString = requireDatabaseUrl();
  const parsed = new URL(connectionString);
  const { address } = await lookup(parsed.hostname, { family: 4 });

  const client = postgres({
    host: address,
    port: Number(parsed.port || 5432),
    database: decodeURIComponent(parsed.pathname.replace(/^\//, "")),
    username: decodeURIComponent(parsed.username),
    password: decodeURIComponent(parsed.password),
    ssl: { rejectUnauthorized: true, servername: parsed.hostname },
    max: 1,
    prepare: false,
    connect_timeout: 30,
  });

  return { client, db: drizzle(client, { schema }) };
}
