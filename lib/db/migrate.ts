import { config } from "dotenv";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { createScriptClient } from "./script-client";

config({ path: ".env.local", quiet: true });
config({ path: ".env", quiet: true });

async function main() {
  const { client, db } = await createScriptClient();
  try {
    await migrate(db, { migrationsFolder: "./drizzle" });
    console.log("Migrations applied.");
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
