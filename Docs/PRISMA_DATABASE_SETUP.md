# Prisma + Postgres database setup (reusable)

Copy this into any repo. It is **not** Kanoka’s runtime ORM (Kanoka uses Drizzle). Use it as the standard way to stand up Prisma + Postgres (Neon or otherwise) on a new project.

**Auth:** identity is separate. After this file, use [`NEON_AUTH_SETUP.md`](./NEON_AUTH_SETUP.md) (Prisma `User` upsert included). Do not put passwords in Prisma if Neon Auth owns login.

---

## 0. Checklist

- [ ] Postgres reachable (Neon project created, or local Postgres)
- [ ] `.gitignore` ignores `.env` / `.env.*` and **keeps** `.env.example`
- [ ] `.env.example` lists `DATABASE_URL` (and `DIRECT_URL` if using Neon pooler)
- [ ] Real secrets only in `.env` / `.env.local` (never committed)
- [ ] `prisma/schema.prisma` exists with `provider = "postgresql"`
- [ ] First migration applied (`migrate dev` locally, `migrate deploy` in production)
- [ ] `prisma generate` runs after install (`postinstall`)
- [ ] Client is a singleton in Next.js / serverless
- [ ] WSL2: IPv6 / Happy Eyeballs handled (see §8)
- [ ] If the app has login: [`NEON_AUTH_SETUP.md`](./NEON_AUTH_SETUP.md) (Auth env + origins + Prisma upsert)

---

## 1. Ignore secrets

```gitignore
node_modules
.env
.env.*
!.env.example
```

Do **not** ignore `.env.example`. Do **not** commit `.env` or `.env.local`.

Production values live on the host (Vercel → Project → Settings → Environment Variables), not in git.

---

## 2. Env contract

`.env.example` (committed):

```env
# Runtime (app queries). Neon: use the pooled URL (-pooler host).
DATABASE_URL="postgresql://USER:PASSWORD@HOST/dbname?sslmode=require"

# Migrations / introspect. Neon: use the DIRECT (non-pooler) URL.
# PgBouncer (pooler) cannot run some DDL / advisory locks Prisma migrate needs.
DIRECT_URL="postgresql://USER:PASSWORD@HOST-without-pooler/dbname?sslmode=require"
```

Copy to `.env` (or `.env.local` for Next.js):

```bash
cp .env.example .env
# paste real URLs from the Neon console (Connection string)
```

If the console URL includes `channel_binding=require` and a client fails to connect, drop that query param. Node drivers often cannot satisfy it.

**Neon URL rules**

| Use | Host | Prisma field |
|---|---|---|
| App queries (Vercel, `prisma db execute` that are not migrate) | `ep-….neon.tech` **or** `-pooler` | `DATABASE_URL` |
| `prisma migrate`, `db pull`, `db push` | **direct**, no `-pooler` | `DIRECT_URL` |

---

## 3. Install

```bash
pnpm add prisma @prisma/client --save-exact
# or: npm install prisma @prisma/client --save-exact
pnpm exec prisma init --datasource-provider postgresql
```

`prisma init` creates `prisma/schema.prisma` and may add `DATABASE_URL` to `.env`. Reconcile with `.env.example`; do not commit the filled `.env`.

`package.json`:

```json
{
  "scripts": {
    "postinstall": "prisma generate",
    "db:generate": "prisma generate",
    "db:migrate": "prisma migrate dev",
    "db:deploy": "prisma migrate deploy",
    "db:push": "prisma db push",
    "db:studio": "prisma studio",
    "db:seed": "prisma db seed"
  },
  "prisma": {
    "seed": "tsx prisma/seed.ts"
  }
}
```

`db:push` is for prototypes only. **Shipped apps use migrate** (`migrate dev` locally, `migrate deploy` in CI/production).

---

## 4. `schema.prisma` datasource

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider  = "postgresql"
  url       = env("DATABASE_URL")
  directUrl = env("DIRECT_URL")
}
```

If you are **not** on Neon pooler, you can omit `directUrl` and use a single `DATABASE_URL`.

Then model tables as usual (`model User { … }`).

---

## 5. First migration (empty or with models)

```bash
pnpm exec prisma migrate dev --name init
```

That:

1. Creates `prisma/migrations/<timestamp>_init/migration.sql`
2. Applies it to the database in `DIRECT_URL` / `DATABASE_URL`
3. Runs `prisma generate`

Commit **`prisma/schema.prisma` and `prisma/migrations/`**. Never apply schema-only drift in production (`db push` on prod).

**Production / Vercel / CI**

```bash
pnpm exec prisma migrate deploy
```

`migrate deploy` applies pending SQL only. It does not prompt for a name and does not generate a new migration. Run it as a release step **before** (or at the start of) the app boot that expects the new tables.

---

## 6. Client usage (Next.js / serverless)

Do not `new PrismaClient()` in every file. Serverless will exhaust connections.

`lib/db.ts` (or `src/lib/prisma.ts`):

```ts
import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
```

Import `prisma` only from server code (Route Handlers, Server Components, `tsx` scripts). Never from a Client Component.

---

## 7. Seed (optional)

`prisma/seed.ts`:

```ts
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  // upserts keyed on unique fields so re-seed is safe
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
```

```bash
pnpm add -D tsx
pnpm db:seed
```

---

## 8. WSL2: IPv6 / Node Happy Eyeballs

Neon hostnames return **A + AAAA**. WSL2 often has **no working IPv6 route**. Node 20+ Happy Eyeballs then hangs on IPv6.

**Symptoms**

- `TypeError: fetch failed` / `AggregateError`
- `ETIMEDOUT` with several inner errors
- Prisma: `P1001` / “Can't reach database server” from WSL only (macOS/Vercel fine)

**This is not an ORM bug.** Prisma’s **default Rust engine** talks TCP (not Node `fetch`), but WSL can still try IPv6 first. Prisma **Neon HTTP adapter** (`@prisma/adapter-neon`) uses Node `fetch` and hits the same bug as Drizzle `neon-http`.

**What to do (pick one, in order of “fixes this repo” vs “fixes this shell”)**

1. **Prefer IPv4 for Node processes** (scripts, Next, `prisma` CLI if it is Node-wrapped):

   ```bash
   NODE_OPTIONS='--dns-result-order=ipv4first --no-network-family-autoselection' pnpm exec prisma migrate dev
   ```

   Do not use `--no-network-family-autoselection` **alone** if DNS returns AAAA first — Node will stick to dead IPv6 with no fallback. Pair with `ipv4first`.

2. **Durable in-repo (Node clients / adapters):** at process start:

   ```ts
   import { setDefaultResultOrder } from "node:dns";
   import { setDefaultAutoSelectFamily } from "node:net";

   setDefaultResultOrder("ipv4first");
   setDefaultAutoSelectFamily(false);
   ```

   For TCP clients, resolving `{ family: 4 }` and connecting to that address (TLS `servername` = hostname) is stronger than remembering `NODE_OPTIONS`.

3. **Prisma Rust engine still failing:** pin IPv4 in `/etc/hosts`, use Neon’s IPv4-only connection if offered, or disable IPv6 in that WSL distro. `NODE_OPTIONS` does **not** always apply to the Rust query engine.

4. **Do not rotate the database password first.** Confirm `dns.lookup(host, { all: true })` shows AAAA records, then pin IPv4.

Vercel usually has working dual-stack; this is a **local WSL** problem.

---

## 9. Day-to-day commands

| Intent | Command |
|---|---|
| Change models, create + apply a migration | `pnpm db:migrate` → `prisma migrate dev --name describe_change` |
| Apply existing migrations (prod/CI) | `pnpm db:deploy` |
| Regenerate client after schema pull | `pnpm db:generate` |
| Prototype only, no migration files | `pnpm db:push` |
| Browse data | `pnpm db:studio` |
| Seed | `pnpm db:seed` |

After every schema change: commit `schema.prisma` **and** the new folder under `prisma/migrations/`.

---

## 10. New-project copy sequence

```bash
pnpm add prisma @prisma/client --save-exact
pnpm add -D tsx
pnpm exec prisma init --datasource-provider postgresql

# fill .env from Neon (DATABASE_URL + DIRECT_URL)
# add models to prisma/schema.prisma
# add singleton client (section 6)
# add scripts + prisma.seed (section 3)

pnpm exec prisma migrate dev --name init
pnpm db:seed   # if you have a seed
```

Ship: `prisma migrate deploy` on the host that owns production Postgres, then deploy the app.
