# Neon Auth setup (reusable)

Copy this into any repo. Neon Auth is **identity** (email/password, Google, sessions). It is **not** your app’s `User` table. Pair it with **Prisma** ([`PRISMA_DATABASE_SETUP.md`](./PRISMA_DATABASE_SETUP.md)) or Drizzle — the Auth wiring is the same; only the upsert into your table changes.

Kanoka uses Drizzle + a password-only **admin** that is **not** Neon Auth. Do not copy that admin pattern unless the product needs it. Default for other apps: one Neon Auth session, one Prisma `User` row per customer.

**Current Neon default:** Managed **Better Auth** (`NEON_AUTH_BASE_URL` + cookie secret). **Stack Auth** (`NEXT_PUBLIC_STACK_*`) is legacy — only if the Neon project still shows Stack keys.

---

## 0. Checklist

- [ ] Neon project exists; **Auth** enabled in the console
- [ ] Postgres set up (Prisma: `DATABASE_URL` + `DIRECT_URL` — see Prisma doc)
- [ ] `.env.example` lists `NEON_AUTH_BASE_URL` and `NEON_AUTH_COOKIE_SECRET`
- [ ] Cookie secret ≥ 32 characters (`openssl rand -base64 32`)
- [ ] Every **browser origin** added in Neon Auth **with no trailing slash**
- [ ] Same Auth env vars on Vercel for **Production and Preview**
- [ ] Next.js proxy route `app/api/auth/[...path]/route.ts`
- [ ] Client `createAuthClient()` from `@neondatabase/auth/next`
- [ ] After sign-in, upsert your Prisma (or Drizzle) `User` — never treat Neon Auth as the place `role` / orders live
- [ ] Google: provider enabled in Neon Auth **and** Google Cloud OAuth client, if you need social login

---

## 1. Two stores (do not skip this)

| Store | Who owns it | What you put there |
|---|---|---|
| **Neon Auth** (Better Auth) | Neon | Email, password hash, OAuth accounts, session cookies |
| **Your Postgres** (Prisma/Drizzle) | You | App profile: `role`, district, FKs to orders/cart, etc. |

On first successful Neon session, **upsert** your `User` by `email` (and reuse Neon’s user id as UUID PK when it is a UUID). Never grant `admin` from a public signup form unless the product explicitly wants that.

---

## 2. Neon console

1. [console.neon.tech](https://console.neon.tech) → project → **Auth** (enable if needed).
2. Copy the **Auth base URL**. It looks like:

   ```text
   https://ep-xxxxx.neonauth.<region>.aws.neon.tech/<dbname>/auth
   ```

   That is `NEON_AUTH_BASE_URL`. It is **not** `DATABASE_URL`.
3. Email/password: leave on unless the product is Google-only.
4. **Google:** Auth → providers → Google. Create an OAuth client in Google Cloud (Web application). Authorized redirect URIs are whatever Neon shows (usually on the Auth host). Add the **same browser origins** as in §4.
5. Ignore Stack project id / publishable / secret unless this project is still on Stack.

---

## 3. Env contract

`.env.example` (committed):

```env
# Neon Postgres — see PRISMA_DATABASE_SETUP.md
DATABASE_URL="postgresql://USER:PASSWORD@HOST-pooler/dbname?sslmode=require"
DIRECT_URL="postgresql://USER:PASSWORD@HOST/dbname?sslmode=require"

# Neon Auth (Managed Better Auth)
NEON_AUTH_BASE_URL="https://ep-xxx.neonauth.REGION.aws.neon.tech/neondb/auth"
# openssl rand -base64 32
NEON_AUTH_COOKIE_SECRET="generate-with-openssl-rand-base64-32"
```

Local (Next.js): `.env.local`. Production: Vercel → Environment Variables → Production **and** Preview.

If `DATABASE_URL` has `channel_binding=require` and Node fails handshake, strip that param (Prisma/Node often cannot satisfy it).

---

## 4. Allowed origins (production 403)

Neon Auth checks the browser **Origin**. Localhost is usually allowed. **Vercel is not** until you add it.

Add each origin **exactly**, **no trailing slash**:

```text
http://localhost:3000
https://YOUR-PROJECT.vercel.app
https://www.your-domain.com
```

Wrong: `https://www.your-domain.com/`  
Symptom: localhost sign-in works; production `POST /api/auth/sign-in/email` returns **403**. The UI may lie (“check env keys”) if the app treats any thrown error as “not configured.” **403 = Auth is configured; origin is rejected.**

After changing origins, retry a hard refresh. Redeploy the app only if env vars changed.

---

## 5. Install (Next.js App Router)

```bash
pnpm add @neondatabase/auth
```

Peer: React 18+. The package advertises Next 16; it still works on Next 14 if the catch-all `params` are wrapped in `Promise.resolve` (below).

Cookie secret **must** be ≥ 32 characters or `createNeonAuth` throws at runtime.

---

## 6. Next.js wiring

### Server singleton — `lib/auth/neon.ts`

```ts
import { createNeonAuth } from "@neondatabase/auth/next/server";

type NeonAuthInstance = ReturnType<typeof createNeonAuth>;

let cached: NeonAuthInstance | null | undefined;

export function getNeonAuth(): NeonAuthInstance | null {
  if (cached !== undefined) return cached;
  const baseUrl = process.env.NEON_AUTH_BASE_URL?.trim();
  const secret = process.env.NEON_AUTH_COOKIE_SECRET?.trim();
  const ok =
    Boolean(baseUrl) &&
    Boolean(baseUrl?.includes("neonauth")) &&
    !baseUrl?.includes("ep-xxx") &&
    Boolean(secret && secret.length >= 32);
  if (!ok) {
    cached = null;
    return null;
  }
  cached = createNeonAuth({
    baseUrl: baseUrl!,
    cookies: { secret: secret! },
  });
  return cached;
}
```

Restart `pnpm dev` after changing env. This module caches the client.

### Proxy — `app/api/auth/[...path]/route.ts`

The browser talks to **your** origin (`/api/auth/...`). The handler proxies to Neon Auth and sets cookies.

```ts
import { NextResponse } from "next/server";
import { getNeonAuth } from "@/lib/auth/neon";

type Params = { path: string[] };

async function handle(
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE",
  request: Request,
  context: { params: Params | Promise<Params> }
) {
  const neon = getNeonAuth();
  if (!neon) {
    return NextResponse.json(
      { error: "Neon Auth is not configured. Set NEON_AUTH_BASE_URL and NEON_AUTH_COOKIE_SECRET." },
      { status: 503 }
    );
  }
  const handlers = neon.handler();
  const params = Promise.resolve(context.params);
  return handlers[method](request, { params });
}

export const GET = (req: Request, ctx: { params: Params | Promise<Params> }) => handle("GET", req, ctx);
export const POST = (req: Request, ctx: { params: Params | Promise<Params> }) => handle("POST", req, ctx);
export const PUT = (req: Request, ctx: { params: Params | Promise<Params> }) => handle("PUT", req, ctx);
export const PATCH = (req: Request, ctx: { params: Params | Promise<Params> }) => handle("PATCH", req, ctx);
export const DELETE = (req: Request, ctx: { params: Params | Promise<Params> }) => handle("DELETE", req, ctx);
```

**503** = missing/placeholder env. **403** = origin (see §4).

### Browser — `lib/auth/client.ts`

```ts
"use client";

import { createAuthClient } from "@neondatabase/auth/next";

export const authClient = createAuthClient();
```

Usage:

```ts
await authClient.signUp.email({ email, password, name });
await authClient.signIn.email({ email, password });
await authClient.signIn.social({ provider: "google", callbackURL: "/" });
await authClient.signOut();
const session = authClient.useSession(); // { data, isPending }
```

Call these only from Client Components or event handlers.

---

## 7. Prisma: app `User` after sign-in

Auth does not replace Prisma. Follow [`PRISMA_DATABASE_SETUP.md`](./PRISMA_DATABASE_SETUP.md) for migrate/deploy/singleton.

Minimal model (adjust fields to the product):

```prisma
model User {
  id           String   @id @default(uuid()) @db.Uuid
  email        String   @unique
  name         String
  authProvider String   @map("auth_provider")
  createdAt    DateTime @default(now()) @map("created_at")

  @@map("users")
}
```

Optional: `neonAuthId String? @unique` if Neon’s user id is **not** a UUID and you keep your own `id`.

Upsert after `signIn` / `signUp` / `getSession()` (server Route Handler with `getNeonAuth()?.getSession()`):

```ts
import { prisma } from "@/lib/db";

function asUuid(id: string): string | undefined {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
    ? id
    : undefined;
}

export async function upsertAppUser(input: {
  authUserId: string;
  email: string;
  name: string;
  authProvider: string;
}) {
  const email = input.email.trim().toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    return prisma.user.update({
      where: { id: existing.id },
      data: { name: input.name || existing.name },
    });
  }
  return prisma.user.create({
    data: {
      ...(asUuid(input.authUserId) ? { id: input.authUserId } : {}),
      email,
      name: input.name || email.split("@")[0],
      authProvider: input.authProvider,
    },
  });
}
```

Gate APIs with: Neon session present **and** Prisma `User` row. Do not authorize from email in the client body.

`getSession()` shape: treat as `{ data?: { user?: { id, email, name } } }` or a user hanging off the result — normalize once in a helper.

---

## 8. Drizzle

Same Auth files as §6. Replace the Prisma upsert with `insert … onConflict` / `update` on your `users` table. Kanoka: `lib/auth/customer.ts` + `lib/db/schema.ts`.

---

## 9. Vercel

| Variable | Production | Preview |
|---|---|---|
| `DATABASE_URL` / `DIRECT_URL` | yes | yes (or a branch DB) |
| `NEON_AUTH_BASE_URL` | yes | yes |
| `NEON_AUTH_COOKIE_SECRET` | yes (≥ 32) | yes |

Add **each** Preview URL you actually open (`https://<project>-git-<branch>-<team>.vercel.app`) to Neon origins if you test Auth on previews — or expect 403 there.

Prisma: `prisma migrate deploy` against production **before** the app assumes new columns. Auth tables live in Neon Auth, not in your `schema.prisma`, unless you later sync identities yourself.

---

## 10. UI you should ship

- Sign-in/up: loading spinner while the request runs; map **403** to “add this origin in Neon,” **401** to bad password, **503** to missing env.
- Password: your own show/hide control. Browser “eye” icons are inconsistent (often localhost-only).
- Neon origins: never add a trailing `/`.

---

## 11. Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| `POST /api/auth/sign-in/email` **403** | Origin missing or trailing `/` | §4 |
| Redirect to `/?error=account_not_linked` | Same email already exists as **email/password**; Google is not auto-linked | Delete the old Neon Auth user (Users tab → ⋮) **and** the matching `users` row if it is a customer. Storefront is Google-only; `/dashboard` admin is still password-only. |
| **503** from `/api/auth` | Placeholder URL (`ep-xxx`) or short cookie secret | Env + restart |
| Works locally, not on Vercel | Env only on Preview, or origin not listed | Vercel Production env + §4 |
| Session null after sign-in | Cookies blocked / `Secure` on http | HTTPS in prod; same site |
| Google redirect fails | Provider or Google client URIs | §2 step 4 |
| WSL `fetch failed` to Neon | IPv6 / Happy Eyeballs | Prisma doc §8 — same class of bug for HTTP clients |

Do **not** rotate the database password because Auth 403’d.

---

## 11b. Wipe test customers (two places)

There are **two** user lists. The screenshot **Users** tab is **Neon Auth**, not `public.users`.

**1. Neon Auth** (the 3 Gmails): Auth → Users → each row **⋮ → Delete**. Or delete all three. That is what unblocks Google after `account_not_linked`.

**2. App table `users`** (SQL Editor). **Do not delete `role = 'admin'`** — that is `/dashboard` password login.

```sql
BEGIN;

DELETE FROM payment
WHERE order_id IN (
  SELECT id FROM orders WHERE user_id IN (SELECT id FROM users WHERE role = 'customer')
);

DELETE FROM warranty_registration
WHERE user_id IN (SELECT id FROM users WHERE role = 'customer');

DELETE FROM review
WHERE user_id IN (SELECT id FROM users WHERE role = 'customer');

DELETE FROM orders
WHERE user_id IN (SELECT id FROM users WHERE role = 'customer');

DELETE FROM users WHERE role = 'customer';

COMMIT;
```

Cart/wishlist rows cascade when the customer `users` row goes. Catalogue, bundles, depots stay.

---

## 12. New-project copy sequence

```bash
# 1. Postgres + Prisma (or Drizzle)
#    follow PRISMA_DATABASE_SETUP.md through first migrate

# 2. Auth
pnpm add @neondatabase/auth

# 3. Enable Auth in Neon console; paste NEON_AUTH_BASE_URL
#    openssl rand -base64 32 → NEON_AUTH_COOKIE_SECRET
#    add origins with no trailing slash

# 4. Add lib/auth/neon.ts, lib/auth/client.ts, app/api/auth/[...path]/route.ts

# 5. Prisma User model + migrate + upsert after sign-in

# 6. Vercel: same Auth env; add https://….vercel.app to Neon origins
```

Ship order: Postgres migrations → Auth env + origins → deploy app.
