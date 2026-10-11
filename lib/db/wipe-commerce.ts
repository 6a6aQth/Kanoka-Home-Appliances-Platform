import { config } from "dotenv";
import { eq } from "drizzle-orm";
import { createScriptClient } from "./script-client";
import { users } from "./schema";

config({ path: ".env.local", quiet: true });
config({ path: ".env", quiet: true });

/**
 * One-shot pre-launch wipe (15.7). Keeps the single admin and the catalogue.
 * Neon Auth customer accounts are a separate store — delete them in the Neon Auth
 * Users tab (no delete API is wired in this app).
 *
 * Usage: pnpm db:wipe-commerce -- --yes
 */
async function main() {
  if (!process.argv.includes("--yes")) {
    console.error("Refusing to wipe. Re-run with --yes after you have a backup.");
    process.exit(1);
  }

  const { client, db } = await createScriptClient();
  try {
    await client`DELETE FROM balance_proof`;
    await client`DELETE FROM payment`;
    await client`DELETE FROM order_status_event`;
    await client`DELETE FROM review`;
    await client`DELETE FROM warranty_registration`;
    await client`DELETE FROM order_item`;
    await client`DELETE FROM orders`;
    await client`DELETE FROM cart_item`;
    await client`DELETE FROM wishlist_item`;

    const customers = await db.select({ id: users.id, email: users.email }).from(users).where(eq(users.role, "customer"));
    if (customers.length > 0) {
      await db.delete(users).where(eq(users.role, "customer"));
    }

    await client`ALTER SEQUENCE IF EXISTS order_number_seq RESTART WITH 1`;

    const remaining = await db.select({ role: users.role, email: users.email }).from(users);
    console.log("Commerce wipe complete.");
    console.log(`Deleted ${customers.length} customer user row(s).`);
    console.log("Remaining users:", remaining);
    console.log(
      "Neon Auth: delete matching customer accounts in the Neon console (Auth → Users). There is no supported delete API in this repo. If those Auth users remain, they can sign in and re-upsert a wiped app user."
    );
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
