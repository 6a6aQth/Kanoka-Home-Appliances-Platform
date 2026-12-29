# Kanoka Home Appliances Workstream
This file combines the planned development roadmap and the reactive work log (fixes & debug sessions). It is managed by `@tasklist` (Planned Roadmap section only) and `@intake` (Reactive Log section only — `@tasklist` never writes here). It does not carry its own version number; git history and the `[x]` markers are sufficient. The SDD (`/Docs/SDD.md`) is versioned and is the contract this roadmap implements.

---

## Recent Activity Index

- 29 December 2026 — 31.0 Settled payment stock deduction, timestamped `deposit_paid`, `method = 'manual'`, one-way unlock, and Paychangu inspect prefix fallback (against SDD v1.9 addendum). Tests deferred. See capsule log.
- 22 December 2026 — 30.0 Cloudflare R2 migration + Next.js Image Optimization, Auth/Cart hydration & payment retry fixes, Showroom eBay-style filters, Home/Product UX, and Powered By MidasCreed footer. Tests deferred. See capsule log.
- 16 December 2026 — 29.0 Order stage vs payment status separation (`order_pending`, `settled` unlock, `payment_status_event` audit trail, admin orders UX & mobile filters). Migrations applied. Tests deferred. See capsule log.
- 14 December 2026 — 28.0 Direct Charge X (25% deposit, 1:1 payment, Level 2 scheduling, late-payment review). Tests deferred. Migration pending apply. See capsule log.
- 13 December 2026 — F2.0 Bundle image upload and attachment on Vercel Blob. Tests deferred. See capsule log.
- 13 December 2026 — F1.0 Admin overview dashboard live data and canonical stages. Tests deferred. See capsule log.
- 13 December 2026 — 27.0 Remove showroom Max Price filter (against SDD v1.6 addendum). Not started.
- 13 December 2026 — 26.0 Bundle editor product search and price auto-calculate. Tests deferred. See capsule log.
- 13 December 2026 — 11.4 (and 11.1–11.3) AI Shopping Assistant live catalogue grounding & deterministic matching. Tests deferred. See capsule log.
- 21 October 2026 — 25.0 Recorded Direct Charge (mobile money and bank transfer) against SDD v1.6. Not started.
- 9 October 2026 — 24.0 Admin sidebar logo. Tests deferred. See capsule log.
- 9 October 2026 — 23.0 Admin customers and review blocking. Tests deferred. Migration applied. See capsule log.
- 9 October 2026 — 22.0 Catalogue types. Tests deferred. Migration applied. See capsule log.
- 9 October 2026 — 21.0 Order stage edit and balance proof of payment. Tests deferred. Migration applied. See capsule log.
- 2 October 2026 — 20.0 Account warranties and system collection date. Tests deferred. See capsule log.
- 1 October 2026 — 19.0 Warranty policy copy and collection-only registration. Tests deferred. See capsule log.
- 1 October 2026 — 18.0 Delivery stations, maps, and fees. Tests deferred. Migration applied. See capsule log.
- 1 October 2026 — 17.0 Account reviews after collection. Tests deferred. See capsule log.
- 1 October 2026 — 16.0 Catalogue field cleanup: brand FK, generated SKU, drop compare-at / warranty days / sub-category. Tests deferred. Migration applied. See capsule log.
- 1 October 2026 — 15.0 Order numbers, status events, customer order UX. Tests deferred. See capsule log.
- 1 October 2026 — 18.5 Minimal delivery-fee copy (stations free; address delivery discussable) — SDD v1.4 addendum.
- 1 October 2026 — 15.0–19.0 Pre-launch order UX, catalogue cleanup, reviews, stations, warranty (against SDD v1.4).
- 28 September 2026 — 14.0 Paychangu Direct Charge replaces Standard Checkout (against SDD v1.3). Subtasks 14.1–14.8.
- 28 September 2026 — 13.0 Deposit checkout and eight import stages. Tests deferred. Migration applied. See capsule log.
- 14 September 2026 — 9.0 Admin catalogue, stock, depots, bundles, categories, Blob upload. Tests deferred. See capsule log.
- 14 September 2026 — 8.0 Warranty registration: customer POST, storefront form (no fake email), admin list. Tests deferred. See capsule log.
- 9 September 2026 — Initial roadmap generated (11 parent tasks, against SDD v1.1)
- 9 September 2026 — 1.0 Platform Foundation applied to Neon (migrate + seed). See capsule log for WSL2 IPv6 / Happy Eyeballs gotcha.
- 9 September 2026 — 2.0 Authentication: single admin (password-only at `/dashboard`); customers via Neon Auth + Google. See capsule log.
- 11 September 2026 — 3.0 Catalogue & Delivery APIs live from Neon. Sub-category declined (storefront + public API). See capsule log.
- 14 September 2026 — 4.0 Cart, wishlist, bundle add: signed-in only (no guest cart). See capsule log.
- 14 September 2026 — 6.0 Customer order history + admin fulfilment (dummy dashboard table replaced). See capsule log.
- 14 September 2026 — 12.0 Privacy Policy and Terms of Sale pages (F20). Code already on the storefront; SDD addendum applied.
- 14 September 2026 — SDD: product sub-category removed from F1, ERD, and `GET /api/products` (after 3.0). Leftover DB column is an open item.
- 14 September 2026 — 5.0 Checkout & Paychangu: Standard Checkout + verify-on-redirect + signed webhook. Tests deferred. See capsule log.

---

## Planned Roadmap

### 1.0 Platform Foundation (generated against SDD v1.1)

The prototype has no database, ORM, or env contract. Everything below is required before any API or admin write can be real.

- [x] 1.1 Add a `.env.example` listing Neon connection string, Neon Auth keys, Paychangu keys, Resend API key, and Vercel Blob token. Do not commit real secrets; document that production values live as Vercel environment variables.
- [x] 1.2 Install Drizzle ORM and a Postgres driver (SDD recommended choice). Treat the README's Prisma mention as superseded by the SDD — do not add Prisma unless the SDD is later changed.
- [x] 1.3 Author the Drizzle schema to match the SDD v1.1 ERD: `USER`, `CATEGORY`, `PRODUCT`, `BUNDLE`, `BUNDLE_ITEM`, `ORDER`, `ORDER_ITEM`, `PAYMENT`, `WISHLIST_ITEM`, `REVIEW`, `WARRANTY_REGISTRATION`, `DELIVERY_STATION`. Include FKs and the `PRODUCT.slug` unique constraint.
- [x] 1.4 On `PRODUCT`, include `sku` (required even though the prototype omitted it), merchandising fields (`description`, `highlights`, `compare_at_price_mwk`, `featured`, `new_arrival`, `icon`, `sub_category`), `is_preorder`, and `stock_count`. Implement `stock_status` as derived (application helper or generated column) with `LOW_STOCK_THRESHOLD = 4` and SDD precedence: In Stock → Low Stock → Pre-Order → Out of Stock. [SUPERSEDED BY 16.0]
- [x] 1.5 Generate the initial Drizzle migration and apply it to the existing Neon project.
- [x] 1.6 Seed categories, the current 34-SKU catalogue from `lib/data.ts`, the four Smart Bundles, and the five delivery stations (Lilongwe, Blantyre, Mzuzu, Zomba, Mangochi). Keep placeholder depot addresses until the client confirms real ones (SDD open item). [SUPERSEDED BY 18.0]
- [x] 1.7 Extract a single `deriveStockStatus(stockCount, isPreorder)` helper and use it in seed, stock writes, and product reads so admin and storefront cannot diverge.

### 2.0 Authentication & Authorization (generated against SDD v1.1)

Login/signup UI exists but `AuthContext` accepts any email, ignores passwords, hardcodes district `Lilongwe`, and has no `role`. `/dashboard` is publicly reachable.

- [x] 2.1 Enable Neon Auth (Stack Auth) with email/password against the Neon project already named in the SDD.
- [x] 2.2 Enable Google as the social login provider (SDD default for Malawi). Other providers stay out of scope until the SDD says otherwise.
- [x] 2.3 On first sign-in, upsert `USER` with `email`, `name`, `auth_provider`, `role` (`customer` | `admin`), and `created_at`. Provide a documented way to grant the first `admin` role (SQL or env allowlist) — do not leave every user as customer with an ungated dashboard.
- [x] 2.4 Replace simulated `AuthContext.signIn` with the real Neon Auth session. Signup must persist the selected delivery district onto the user (the current `<select>` is unused).
- [x] 2.5 Gate all `/dashboard` routes: unauthenticated users go to `/login`; authenticated non-admins get a forbidden/not-found response. Check `role: admin` on every admin API as well as the page layout.
- [x] 2.6 Require a customer session for cart/wishlist/checkout/warranty/review-submit APIs. Public GETs (products, bundles, delivery stations, reviews) stay public.
- [x] 2.7 Wire navbar account to session state: signed-in users should not be sent to `/login` as if they were guests; include sign-out.

### 3.0 Catalogue & Delivery APIs (generated against SDD v1.1)

Storefront pages already render the showroom from `lib/data.ts`. This parent makes that data live and closes the remaining F1/F2/F17 gaps.

- [x] 3.1 Implement `GET /api/products` with `?category=`, `?brand=`, `?featured=true`, `?newArrival=true`. Return derived `stock_status`. Public. (`?subCategory=` omitted — human declined sub-category.)
- [x] 3.2 Implement `GET /api/products/[slug]` for product detail (specs, highlights, compare-at price, reviews summary). Public. Keep `/products/[slug]` as the page route.
- [x] 3.3 Implement `GET /api/bundles` including `tagline`, `icon`, `audience`, `bundle_price_mwk`, and contained product ids. Public.
- [x] 3.4 Implement `GET /api/delivery-stations` (district, address, lead time, phone). Public.
- [x] 3.5 Point homepage, `/products`, `/products/[slug]`, `/bundles`, `/delivery`, and related components at these APIs (server fetch and/or SWR). `lib/data.ts` must stop being the runtime catalogue.
- [x] 3.6 Sub-category filtering — **declined 11 Sep 2026; SDD updated 14 Sep 2026.** Not a product concept. Leftover `product.sub_category` column is an SDD open item (drop later), not a storefront task.
- [x] 3.7 When `compare_at_price_mwk` is set, render strike-through / discount UI on product cards and `PurchasePanel` (F2). Seed at least one discounted SKU or leave the field null until merchandising needs it — but the UI path must work. [SUPERSEDED BY 16.0]
- [x] 3.8 Add a homepage **New Arrival** rail driven by `new_arrival`, matching the existing Featured rail (F17). Keep the "New" badge on cards.
- [x] 3.9 Either implement navbar catalogue search against `GET /api/products` or remove the dead search control. Do not leave a no-op button.

### 4.0 Cart, Wishlist & Bundle Purchase (generated against SDD v1.1)

Cart and wishlist are signed-in only (navbar + pages). Guests browse/search; they cannot keep a client cart. Bundles add as a unit.

- [x] 4.1 Implement `/api/cart` `GET`, `POST`, `PATCH`, `DELETE` for the authenticated customer. Allow Pre-Order lines. Reject adds when derived status is `Out of Stock`.
- [x] 4.2 Define guest behaviour: **no guest cart**. Navbar cart/wishlist are hidden until sign-in; `/cart` and `/wishlist` redirect to `/login`. Merge rule N/A (nothing to merge). Documented in capsule log. (Workstream originally said client-cart-then-merge; UI later restricted guests to search/browse.)
- [x] 4.3 Implement `/api/wishlist` `GET`, `POST`, `DELETE` keyed to `user_id` + `product_id`.
- [x] 4.4 Replace (or wrap) `CartContext` / `WishlistContext` so the UI reads/writes the APIs and survives reload for signed-in users.
- [x] 4.5 Implement Smart Bundle purchase (F5): adding a bundle puts **one bundle line** in the cart at `bundle_price_mwk` (5.0 stores `unit_price_mwk` snapshots on order items). The bundles page CTA must add the bundle, not navigate to the first SKU.
- [x] 4.6 At cart/checkout, resolve `delivery_station_id` from the customer's district. Do not invent a shipping-fee field in the schema; if the prototype's MWK 25,000 estimate remains on the cart UI, label it as an estimate only until the SDD specifies pricing. [SUPERSEDED BY 18.0]

### 5.0 Checkout & Paychangu (generated against SDD v1.1)

Critical path. Current cart button is `Checkout (demo)` and processes nothing.

- [x] 5.1 Implement `POST /api/checkout`: require customer session, persist `ORDER` with `status = awaiting_payment`, `ORDER_ITEM` rows with `unit_price_mwk` snapshots, `total_mwk`, `district`, and `delivery_station_id`. [SUPERSEDED BY 13.0]
- [x] 5.2 Create a Paychangu Standard Checkout session and return the redirect URL. Kanoka must never collect card or mobile-money credentials. [SUPERSEDED BY 14.0]
- [x] 5.3 Redirect the customer to Paychangu; on cancel/failure send them back to `/cart` with an error state (SDD user flow). [SUPERSEDED BY 14.0]
- [x] 5.4 Implement `POST /api/webhooks/paychangu`: verify the Paychangu signature before trusting the body; upsert `PAYMENT` (`paychangu_ref`, status, `confirmed_at`); set order to `processing` or `payment_failed`. Idempotent on `paychangu_ref` so retries never double-fulfill. [SUPERSEDED BY 13.0]
- [x] 5.5 On successful payment confirmation, decrement stock in the same Postgres transaction as the status update. Pre-Order items with `stock_count = 0` remain orderable and must not be blocked as Out of Stock (F18).
- [x] 5.6 Add `/orders/[id]/confirmation` and poll `GET /api/orders/[id]` with SWR until status leaves `awaiting_payment` (webhook may lag the redirect). [SUPERSEDED BY 14.0]
- [x] 5.7 Add `payment_failed` to the frontend `Order` status union (currently `"Processing" | "Dispatched" | "Delivered" | "Awaiting Payment"`) so failed charges have a UI state.
- [x] 5.8 Wrap outbound Paychangu calls in a simple retry/backoff (SDD Resilience — not a circuit breaker).
- [x] 5.9 Apply basic rate limiting to `POST /api/checkout` and `POST /api/webhooks/paychangu`.

### 6.0 Orders — Customer History & Admin Fulfilment (generated against SDD v1.1)

No customer order pages exist. Admin `/dashboard/orders` is a read-only dummy table with no status controls.

- [x] 6.1 Implement `GET /api/orders`: customers receive only their orders; admins receive all orders.
- [x] 6.2 Implement `GET /api/orders/[id]`: customer may read own; include line items, status, district, and delivery-station address/lead-time/phone (F19 order-tracking).
- [x] 6.3 Build a customer order-history (and order-detail) view covering `awaiting_payment | processing | dispatched | delivered | payment_failed`. [SUPERSEDED BY 13.0] [SUPERSEDED BY 15.0]
- [x] 6.4 Implement `PATCH /api/orders/[id]` admin-only, allowing `processing → dispatched → delivered` (and visibility of `payment_failed`). Do not allow arbitrary jumps that skip the SDD sequence without an explicit reason in the handler. [SUPERSEDED BY 13.0]
- [x] 6.5 Replace the dashboard orders table dummy data with the API and add status-update controls.

### 7.0 Reviews (generated against SDD v1.1)

Reviews render from nested dummy data. `Write a review` is a dead button. Verified-purchase and district snapshot are display-only.

- [x] 7.1 Implement `GET /api/reviews` (optionally `?product=` / by slug). Public. `district` is the stored snapshot, not a live user join.
- [x] 7.2 Implement `POST /api/reviews` for authenticated customers: require a delivered/processing order containing that product (`verified_purchase`); copy `district` from that `ORDER` server-side; ignore any client-supplied district; set nullable `order_id` for lineage. [SUPERSEDED BY 17.0]
- [x] 7.3 Wire `ReviewsSection` so `Write a review` opens a form that submits to the API and refuses unverified buyers with a clear message.
- [x] 7.4 Rate-limit `POST /api/reviews`.

### 8.0 Warranty Registration (generated against SDD v1.1)

`/warranty` collects order number, serial, and delivery date then sets local `submitted`. No persistence, no admin list, and the success copy claims an email was sent.

- [x] 8.1 Implement `POST /api/warranty` for the authenticated customer: validate order belongs to the user; store `serial_number`, `delivery_date`, `order_id`, `user_id`. [SUPERSEDED BY 19.0] [SUPERSEDED BY 20.0]
- [x] 8.2 Wire the warranty page to the API. Remove the fake “email sent” success unless Resend is actually firing (see 10.x).
- [x] 8.3 Admin: list warranty registrations (F15) — new dashboard view or section, not a storefront page.

### 9.0 Admin Catalogue, Stock & Depots (generated against SDD v1.1)

Dashboard can locally bump stock on a copy of seed data. Pencil is a no-op. No product/category/bundle CRUD. Stock `0` is forced to Out of Stock and drops Pre-Order.

- [x] 9.1 Implement `POST /api/products` (admin) with the full merchandising field set, including `sku`, `slug`, `is_preorder`, flags, and specs JSON. [SUPERSEDED BY 16.0]
- [x] 9.2 Implement `PATCH` and `DELETE` `/api/products/[id]` (admin).
- [x] 9.3 Implement `PATCH /api/products/[id]/stock` (admin): accept `stock_count` and `is_preorder`; recompute `stock_status` via the 1.7 helper. A Pre-Order SKU at count `0` must remain Pre-Order.
- [x] 9.4 Implement admin `POST /api/bundles` (and PATCH as needed) including `tagline` and `icon`.
- [x] 9.5 Implement admin create/update for categories (F12).
- [x] 9.6 Implement `POST` / `PATCH` `/api/delivery-stations` (admin) so depot copy can change without a deploy.
- [x] 9.7 Admin UI: working create/edit product (the pencil), featured / new-arrival / pre-order toggles, bundle editor, depot editor. Edits must be visible on the storefront after revalidation.
- [x] 9.8 Implement `POST /api/upload` (admin) to Vercel Blob and attach the URL to the product. Replace `ProductVisual` placeholders where a real image exists.

### 10.0 Transactional Email & Production Hardening (generated against SDD v1.1)

No Resend, no rate-limit middleware beyond checkout/reviews called out above, no GitHub→Vercel pipeline in-repo.

- [ ] 10.1 Add the Resend client and keep the API key in environment variables only.
- [ ] 10.2 Send an order-confirmation email when a webhook marks an order `processing` (minimum viable event). Warranty-registration and admin low-stock alerts stay follow-ups unless implemented in the same pass — record any skipped events as still-open SDD items, do not pretend they send. [SUPERSEDED BY 13.0 — fire on `deposit_paid`, not `processing`]
- [ ] 10.3 Retry/backoff on outbound Resend calls (same simple wrapper pattern as Paychangu).
- [ ] 10.4 Confirm GitHub → Vercel: feature-branch preview deploys, `main` production. Database migrations remain a manual step before merging schema changes, per SDD.
- [ ] 10.5 Document the client DNS handoff (Kanoka owns the domain; MidasCreed configures it in Vercel once records point here). No IaC in v1.

### 11.0 AI Shopping Assistant — Live Catalogue Grounding (generated against SDD v1.1)

The floating assistant already matches SDD v1 (rule-based). It still imports `lib/data.ts` and will go stale once the catalogue is in Neon.

- [x] 11.1 Keep the assistant rule-based / simulated — do not add a live LLM in this parent (SDD open item, deferred).
- [x] 11.2 Ground stock, bundle, and delivery replies on the live catalogue/delivery-station APIs (or a shared server helper) instead of `lib/data.ts`.
- [x] 11.3 Continue hiding the assistant on `/dashboard`.
- [x] 11.4 Upgrade deterministic matching without an LLM (against SDD v1.6 addendum): match live products and bundles by keywords, category, brand, and budget/price expressions; render clickable bundle cards alongside product cards; replace `"Simulated for demo purposes"` with accurate live-catalogue copy and live starter prompts.

### 12.0 Privacy Policy & Terms of Sale (generated against SDD v1.1 F20 addendum)

Storefront legal pages were implemented ahead of this entry. Scope is F20 only: public `/privacy` and `/terms`, linked from footer/signup/cart. No schema, no API, no dashboard. Counsel review of the copy stays an SDD open item, not a code subtask.

- [x] 12.1 Add public App Router pages at `/privacy` (Privacy Policy) and `/terms` (Terms of Sale), using existing storefront chrome (navbar/footer). Copy must match how the platform operates (Neon Auth including Google, Paychangu-hosted payment, five districts, warranty as stated on product, Malawi governing law). [SUPERSEDED BY 14.0]
- [x] 12.2 Link both pages from the storefront footer, signup, and cart. Cross-link the two pages to each other.
- [x] 12.3 Keep both routes public (no customer or admin session). Do not add a legal CMS or admin editor in v1.

### 13.0 Deposit checkout and import stages (generated against SDD v1.2)

Checkout currently charges the full merchandise total and admin can only step `processing → dispatched → delivered`. v1.2 replaces that with a 20% deposit, a later balance, and eight fixed stages admin can also overwrite.

- [x] 13.1 Extend the Drizzle schema and migrate: order `status` becomes `submitted | deposit_paid | awaiting_preparation | warehouse_awaiting_shipping | estimated_arrival | customs_clearance | awaiting_balance | ready_for_collection | payment_failed`; add `deposit_mwk`, `balance_mwk`, `shipped_at`, `estimated_ready_at`, `collection_image_url`; add `PAYMENT.kind` (`deposit | balance`). Map existing rows to the nearest new stage and record the mapping in the capsule log.
- [x] 13.2 `POST /api/checkout` creates the order as `submitted` and opens Paychangu for `deposit_mwk` only (`round(total × 0.20)`, balance is the remainder). Cart and confirmation copy show deposit due now and balance due later. [SUPERSEDED BY 14.0]
- [x] 13.3 Deposit webhook: signature check, idempotent on `paychangu_ref`, `kind = deposit`. Success from `submitted` or `payment_failed` sets `deposit_paid` and decrements stock in one transaction. Failure sets `payment_failed`. A late success does not move an order already past `deposit_paid` backward. [SUPERSEDED BY 14.0]
- [x] 13.4 `POST /api/orders/[id]/balance` for the owning customer, only at `awaiting_balance` with no confirmed balance payment. Webhook records `kind = balance`. A failed balance payment stays on `awaiting_balance`. [SUPERSEDED BY 14.0] [SUPERSEDED BY 21.0]
- [x] 13.5 Admin order screen: show the fixed next stage, and a control that can set any canonical stage (overwrite). Entering `estimated_arrival` sets `shipped_at` when empty and `estimated_ready_at = shipped_at + 3 days`; admin can edit that date. `ready_for_collection` requires a Blob pickup photo. [SUPERSEDED BY 15.0] [SUPERSEDED BY 21.0]
- [x] 13.6 Customer order list and detail use the new labels, show the estimate date from stage 5 onward, and show the pickup photo at `ready_for_collection`. [SUPERSEDED BY 15.0]
- [x] 13.7 Warranty and verified-purchase reviews accept `deposit_paid` and every later canonical stage, and reject `submitted` and `payment_failed`. [SUPERSEDED BY 17.0] [SUPERSEDED BY 19.0]
- [x] 13.8 Update Terms of Sale and Privacy Policy so they describe the deposit, the balance, and collection — not a single charge for the full total.

### 14.0 Paychangu Direct Charge (generated against SDD v1.3)

Standard Checkout (redirect, checkout URL, card + mobile money) is removed. Deposit and balance use Paychangu Direct Charge on Kanoka’s own screen, as specified in SDD v1.3 (Direct Charge payments) and `Docs/Paychangu-Direct-Charge-Guide II.md`. Deposit math, the eight import stages, stock decrement, warranty eligibility, reviews, admin stage controls, and the pickup photo stay as 13.0 left them. Stage rules run from one fulfillment path, whether the caller is the status poll, the webhook, or the sweep. When 10.2 is built, the deposit email hooks that shared success, not the webhook alone. [SUPERSEDED BY 25.0]

- [x] 14.1 Replace the Standard Checkout client with `lib/paychangu-direct.ts`: list operators, initialize a mobile-money charge (`amount` as a string, fresh charge id per attempt), and verify by charge id. Keep the existing retry/backoff wrapper. Remove `/payment` session creation, checkout URLs, return/callback URLs, and any use of `PAYCHANGU_PUBLIC_KEY`.
- [x] 14.2 `POST /api/checkout` still creates the order as `submitted` with `deposit_mwk = round(total × 0.20)` and `balance_mwk` as the remainder, snapshots line prices, district, and delivery station, and clears the cart. It does not call Paychangu and does not return `checkoutUrl`. Cart copy still shows deposit due now and balance due later.
- [x] 14.3 `GET /api/paychangu/operators` for a signed-in customer. `POST /api/orders/[id]/deposit` and `POST /api/orders/[id]/balance` take `mobile` and the operator ref, generate a new charge id, insert `PAYMENT` as `pending` (`confirmed_at` null), and call initialize. Deposit is allowed only from `submitted` or `payment_failed` with no completed deposit. Balance is allowed only at `awaiting_balance` with no completed balance. Rate-limit both, plus the operators route. [SUPERSEDED BY 21.0 for the balance Direct Charge only; deposit Direct Charge stays]
- [x] 14.4 `GET /api/payments/[chargeId]/status` for the owning customer. Call Paychangu verify. Leave `pending` as `pending` and do not move the order. Map Paychangu `success` to stored `completed`, and any other terminal status to `failed`. Refuse a success whose currency is not MWK or whose amount is not exactly `deposit_mwk` or `balance_mwk`. On a real terminal result, apply the v1.2 stage rules: deposit success from `submitted` or `payment_failed` sets `deposit_paid` and decrements stock in one transaction; a late success does not move an order already past `deposit_paid` backward; deposit failure sets `payment_failed` and does not decrement stock; balance success records `kind = balance` and does not attach the photo or skip admin; balance failure stays on `awaiting_balance`. A later failure does not undo a completed payment. Idempotent on `paychangu_ref`. Do not treat the initialize response as final. Poll about every 4 seconds. [SUPERSEDED BY 25.0]
- [x] 14.5 `POST /api/webhooks/paychangu` stays the backup. Verify the `Signature` header (not `x-paychangu-signature`); reject a missing secret or a bad signature; re-verify the charge; then call the same fulfillment as 14.4. Do not trust the body status. Keep the rate limit.
- [x] 14.6 `GET /api/cron/reconcile-payments`, protected by `CRON_SECRET`, re-verifies `PAYMENT` rows still `pending` for more than a few minutes and runs the same fulfillment, so a charge completed after the tab closed is still recorded. Register it as a Vercel cron. [SUPERSEDED BY 25.0]
- [x] 14.7 Storefront uses the guide’s Direct Charge screen for the deposit after checkout and again for the balance on the order: operator, mobile number, “check your phone”, success, and retry (retry starts a new charge id). Remove the redirect to Paychangu and the redirect-back error state on `/cart`. Success continues to the existing order confirmation. [SUPERSEDED BY 21.0 for the balance screen only; the deposit screen stays] [SUPERSEDED BY 25.0]
- [x] 14.8 Update `/privacy` and `/terms` to describe Direct Charge (mobile number and operator on this site, PIN only on the phone prompt, no card collection, deposit then balance). Update `.env.example` to `PAYCHANGU_SECRET_KEY`, `PAYCHANGU_WEBHOOK_SECRET`, and `CRON_SECRET`, and drop `PAYCHANGU_PUBLIC_KEY` as a payment requirement.

### 15.0 Order numbers, status timestamps, and customer order UX (generated against SDD v1.4)

Customers currently see truncated UUIDs in a wide account table. v1.4 requires `KAH#####` numbers, a summary list, a full detail page, and a timestamp on every stage (admin and customer). Wipe test commerce data first because the site is not live.

- [x] 15.1 Schema: unique `orders.order_number` (`KAH` + 5-digit sequence), `ORDER_STATUS_EVENT` (`order_id`, `status`, `occurred_at`, `source`). Backfill is unnecessary if 15.8 runs first; still write events on create and every later status change (checkout, payment fulfillment, admin PATCH). [SUPERSEDED BY 25.0 for the `KAH` prefix only; events stay]
- [x] 15.2 `GET /api/orders` returns summaries only (`order_number`, date, district, item count, totals, current status; arrival date only from `estimated_arrival`). `GET /api/orders/[id]` accepts UUID or `order_number` and returns lines, depot, payments, pickup photo, and `events[]`.
- [x] 15.3 Replace customer `/orders` with a compact list (number, date, status, total, open link). Remove the UUID-truncation table and the always-visible Estimate column.
- [x] 15.4 Customer `/orders/[id]` shows full contents, a dated stage timeline, and the 3–4 day arrival date only after stage 5. Admin `/dashboard/orders` shows `order_number` and the timestamp of the current (and prior) stages when admin updates status.
- [x] 15.5 Warranty and other copy that tell the customer to use an “order id” must use `order_number`.
- [x] 15.6 Default `estimated_ready_at` on entering `estimated_arrival` to `shipped_at + 4 days` (admin may set 3 or 4). Do not surface that date before stage 5.
- [x] 15.7 One-shot wipe: delete customer users (keep the single admin), orders, payments, status events, cart items, wishlist items, reviews, warranty rows. Reset the order-number sequence. Remove matching Neon Auth customer accounts if a supported API exists; document if Auth users must be deleted in the Neon dashboard.
- [x] 15.8 Update `/privacy` and `/terms` where they mention order ids, five districts, or warranty-as-stated-on-product so they match v1.4.

### 16.0 Catalogue field cleanup (generated against SDD v1.4)

Admin still types SKU, compare-at, and warranty days; `product.brand` is text (dropdown is fed by `BRAND` but not a FK); leftover `sub_category` remains on the table.

- [x] 16.1 Migrate `PRODUCT`: add `brand_id` FK, backfill from `BRAND.name`, drop `brand` text, `sub_category`, `compare_at_price_mwk`, `warranty_days`. Server-generate unique `sku` on insert; `sku` is read-only after that. Keep `slug` as the `/products/[slug]` key (auto from name); it is not a sub-category.
- [x] 16.2 Admin add/edit product: brand select from `/api/brands` sending `brand_id`; remove SKU/compare-at/warranty-days/sub-category inputs; show generated SKU read-only on edit.
- [x] 16.3 Storefront: remove strike-through / compare-at UI from cards and `PurchasePanel`. Product APIs stop returning those dropped fields.
- [x] 16.4 Seed and `lib/data.ts` stop requiring `subCategory`, `compareAtPrice`, `warrantyDays`. Existing SKUs may keep their current sku strings; only new products use the generator.

### 17.0 Account reviews after collection (generated against SDD v1.4)

Reviews currently allow any post-deposit order. The Account page has no reviews card.

- [x] 17.1 `POST /api/reviews` requires a `ready_for_collection` order that contains the product. Reject earlier stages with a clear message.
- [x] 17.2 `GET /api/account/reviews` returns that customer's unreviewed products from `ready_for_collection` orders.
- [x] 17.3 Account page Reviews card: list those products with star rating + short form. Empty state when nothing is eligible. Do not show in-progress order lines.

### 18.0 Delivery stations, maps, estimates, and fees (generated against SDD v1.4)

Five placeholder depots including Zomba; cart still shows MWK 25,000; no maps.

- [x] 18.1 Districts are Lilongwe, Blantyre, Mzuzu, Mangochi only. Delete Zomba from enum, seed, signup, dashboard, legal copy, assistant, testimonials.
- [x] 18.2 Seed/update stations: Blantyre Clock Tower Mall; Lilongwe Grand Business Park; Mzuzu Clock Tower Mall; Mangochi Bus Station. Add `maps_url`; drop `lead_time` from the contract and customer ETA copy. Admin depot form edits maps URL.
- [x] 18.3 `/delivery` (and homepage depot cards) embed or link Google Maps for each station. Copy is four collection points, not “five districts delivered to your door.”
- [x] 18.4 Remove `DELIVERY_ESTIMATE_MWK` / fake shipping line from cart and checkout. Collection at a station has no fee. Do not add a fee amount until the SDD open item is closed; copy may say fees apply only outside these stations.
- [x] 18.5 Minimal fee copy (generated against SDD v1.4 addendum): on `/delivery` (and optionally one short cart/checkout note), state that collection at the four stations has no delivery fee, and that delivery to a specific address can be arranged — fees vary by location and are confirmed with Kanoka. No MWK amount, no fee table, no shipping line. Replace any “outside these districts / extended lead time at checkout” copy that implies a fixed door-to-door product.

### 19.0 Warranty policy copy and eligibility (generated against SDD v1.4)

- [x] 19.1 `/warranty` states: (1) technical problems should be checked in the first 5 days for every item on an order, registration not required; (2) registering a serial is only for the 3-month technical warranty, not physical damage.
- [x] 19.2 Registration APIs accept only `ready_for_collection` orders owned by the customer; lookup by `order_number`. Remove any UI that implies per-product warranty days.

### 20.0 Account warranties and system collection date (generated against SDD v1.4 addendum)

Registration already lists only `ready_for_collection` orders (19.2). The customer still types a delivery date, Account’s Warranties card only links to `/warranty`, and admin warranty rows show the order’s current stage. v1.4 addendum (2 Oct 2026) keeps eligibility as it is, stores the collection date from the stage event, lists the customer’s cover on Account with days remaining, and drops order stage from the admin list.

- [x] 20.1 `POST /api/warranty` ignores any client delivery date. Set `delivery_date` to the calendar date of the earliest `ORDER_STATUS_EVENT` with `status = ready_for_collection` on that owned order. Refuse registration if that event is missing. Serial is still required. Eligibility stays `ready_for_collection` only — do not reopen 19.2.
- [x] 20.2 Remove the delivery-date input from `/warranty`. After an order is selected, show that collection date as read-only. The order selector continues to list only `ready_for_collection` orders.
- [x] 20.3 `GET /api/account/warranties` for the signed-in customer: each of their registrations with product, serial, order number, collection date, cover end (three calendar months from the collection date), and whole days remaining. After the end date, mark the row expired.
- [x] 20.4 Account page: list those warranties with the countdown (for example “48 days remaining”, “Expires today”, or “Expired”). Keep a Register warranty control that opens `/warranty`. Empty state when the customer has none.
- [x] 20.5 Admin `/dashboard/warranty`: remove the Order status column. That view does not need the order’s current stage.

### 21.0 Order stage edit and balance proof of payment (generated against SDD v1.5 )

The orders menu is Update and Delete, and Update can move to any later stage with no proof check. v1.5 splits Edit from Update, stores a customer-visible message on the current stage, and replaces the balance Direct Charge with an uploaded proof that admin approves or declines. Deposit Direct Charge stays.

- [x] 21.1 Schema: nullable `message` on `ORDER_STATUS_EVENT`. New `BALANCE_PROOF` (`order_id`, Blob `image_url`, `status` `pending | approved | declined`, nullable `note`, nullable `reviewed_at`, `created_at`). Migrate.
- [x] 21.2 At `awaiting_balance`, the owning customer can upload one proof image (`POST /api/orders/[id]/balance-proof`). Rate-limit it. A new upload after `declined` becomes the latest proof and is `pending`. Deposit charge routes stay as they are.
- [x] 21.3 While the latest proof is `pending`, the admin status control reads **Review POP**. Opening it shows the stage timestamps, the proof image, **Approve**, and **Decline**, each with an optional note. Store the outcome. The customer order shows approved or declined, including the note when one was saved.
- [x] 21.4 Order menu is **Edit**, **Update**, and **Delete**. Update lists only later stages. **Ready for collection** is visible and disabled until the latest proof is `approved`; the server rejects that Update otherwise. Other later stages stay selectable. Stage 8 still requires the pickup photo. Arrival window behaviour is unchanged.
- [x] 21.5 Edit can change the message on the current stage event, and can set any canonical stage, including a skip from the first stage to the last and a step backward. Edit to `ready_for_collection` does not mark the proof approved. The customer sees Ready for collection and does not see an approved message. The timeline shows the proof was not approved (pending, declined, or never submitted) and shows the stage message when one exists.
- [x] 21.6 Remove the balance Direct Charge screen and stop using `POST /api/orders/[id]/balance` as the way to unlock collection. Update `/privacy` and `/terms` so the balance is a reviewed proof of payment, not a second mobile-money charge.

### 22.0 Catalogue types (generated against SDD v1.5)

Products, categories, and brands have no type. The showroom filters by category and brand only. v1.5 adds an open-ended type, seeds Home Appliances and Office, and makes type the showroom’s first filter.

- [x] 22.1 Add `CATALOGUE_TYPE` (`name`, unique `slug`). Seed `home_appliance` / Home Appliances and `office` / Office. Required `type_id` on category, brand, and product. Backfill every existing row to `home_appliance`. Migrate.
- [x] 22.2 Admin can add a type. Creating or editing a category, brand, or product requires a type. A product’s type must match its category and its brand; the server rejects a mismatch. Category and brand pickers on the product form list only rows of the selected type.
- [x] 22.3 Showroom (`/products`): type is the top filter, default Home Appliances. Category chips and the brand list are limited to that type. Changing type clears category and brand. `GET /api/products` accepts `?type=` (slug). Omitting `type` still returns every type for admin stock.
- [x] 22.4 Homepage Featured and New Arrival rails list `home_appliance` products only. Bundles stay untyped.

### 23.0 Admin customers and review blocking (generated against SDD v1.5)

There is no customer directory. Reviews are always public once submitted.

- [x] 23.1 Add `REVIEW.blocked`, default false. Public review reads and the product page omit blocked rows. Migrate.
- [x] 23.2 Admin **Customers** page lists customer accounts. Opening one shows that person’s orders, warranty registrations, and reviews. Admin can block or unblock a review from that list. Blocking hides it; it does not delete it.

### 24.0 Admin sidebar logo (generated against SDD v1.5)

The dashboard sidebar uses the woven mark.

- [x] 24.1 Replace that glyph with `public/Icon Logo.png` in the admin sidebar. Leave the storefront logo as it is.

### 25.0 Recorded Direct Charge — mobile money, bank transfer, and `KA` order numbers (generated against SDD v1.6) [SUPERSEDED BY 28.0]

14.0 records a mobile-money deposit as a UUID in `paychangu_ref`, treats Paychangu `success` as `completed`, and relies on a Vercel cron. v1.6 replaces that payment record with `Docs/Direct Charge IV.md`, adds bank transfer on the same deposit screen, stores the reported fee and the payer’s bank account on a paid transfer, drops the cron, and changes `order_number` from `KAH#####` to `KA#####`. Deposit math, import stages, stock-on-success, balance proof, warranty, and reviews stay as 21.0 left them. The payable is still `orders`. Guide statuses `confirmed`, `refund`, and `refunded` are not order stages.

- [x] 25.1 Point local `DATABASE_URL` at the Neon branch host `ep-purple-flower-azlo0467`, database `KanokaAppliances`, and copy the current public data from host `ep-weathered-rice-azau655x` into it. Do not commit the connection string. Leave `NEON_AUTH_BASE_URL` on the old auth host until the Neon console shows an auth URL for the new branch. Done 21 Oct 2026: public and drizzle schemas replaced on the new branch; table counts match. Do not drop that branch again.
- [x] 25.2 Replace `payment`: primary key is the charge id (`airtel-`, `tnm-`, or `bank-` plus 10 characters), saved before Paychangu is called. Columns: `order_id` (not unique), copied `order_number` and `customer_name`, `kind = deposit`, `method`, `mobile`, `status` (`pending | expired | success | failed | review`), `ids`, `bank_details`, `fee_mwk`, `note`, `last_verified_at`, `finalized_at`, `created_at`. Partial index on open statuses. On `orders`, add `payment_expires_at` and `deposit_paid_at`. Change the order-number default and check from `KAH` to `KA` plus five digits (`KA00001`). Rewrite existing `KAH` numbers by removing the `H` only. Drop `paychangu_ref` and the UUID payment id.
- [x] 25.3 Rewrite `lib/paychangu-direct.ts` to the guide’s client: mobile-money initialize and verify, a separate bank-transfer initialize and verify, charge-id generator, `MK` and `MWK` both accepted, `transaction_charges.amount` returned as `fee_mwk`, bank receiving account returned at start, and payer bank, account name, and account number returned on a paid bank verify. A timeout or HTTP error is a result the caller can ignore. Do not treat initialize `success` as paid. Customers never receive Paychangu’s message text.
- [x] 25.4 One settle function used by the status route, the webhook, cancel, and the sweep. Insert the payment row first. Amount is `deposit_mwk` from the order, never from the browser. Matching verified success from `submitted` or `payment_failed` sets `deposit_paid`, `deposit_paid_at`, and decrements stock in one statement. Wrong amount or unexpected currency is `review` and does not move the order. Paychangu `failed` sets the payment `failed` and the order `payment_failed`. Cancel and the 5-minute (mobile) or 10-minute (bank) window set the payment `expired` and leave the order `submitted`. `expired` and `pending` stay eligible for checks for 24 hours from `created_at`. A verify error changes nothing. A late success on `submitted` or `payment_failed` still fulfills. A success after the order is already past `deposit_paid` is recorded and does not move the stage backward. At most one Paychangu call per charge every 4 seconds. At most one open deposit charge per order.
- [x] 25.5 Remove `app/api/cron/reconcile-payments`, the `crons` entry in `vercel.json`, and `CRON_SECRET` from `.env.example`. After the deposit start and the status response, call the sweep for up to three other open charges with Next.js `after`. Add admin `POST /api/admin/payments/sweep` (Sweep now on the orders screen). Keep the signed webhook; it re-verifies, then settles.
- [x] 25.6 Deposit screen: mobile money (existing number field, prefix-checked) and bank transfer. Bank state shows bank, account name, account number with copy, exact amount, order number, 10-minute countdown from `payment_expires_at`, “I’ve paid”, and Cancel. Poll every 5 seconds for 2 minutes, then every 10 seconds. Generic customer copy only. On a paid bank transfer, merge `payer_bank`, `payer_account_name`, and `payer_account_number` into `bank_details` without dropping the receiving account. Store `fee_mwk` whenever Paychangu reports `transaction_charges`.
- [x] 25.7 Order number `KA` + five digits everywhere the customer or admin sees it: schema default, check constraint, `lib/order-number.ts`, warranty example, privacy, and terms. `KAH00006` becomes `KA00006`. Charge ids stay off those screens.
- [x] 25.8 Admin order detail shows method, status, fee, `ids.ref`, `ids.trace`, `note`, and, for a paid bank transfer, the payer account name and number. Add a key check an admin can run: a missing charge returns 404 for a good key and 403 for a bad one.

### 26.0 Bundle editor product search and price auto-calculate (generated against SDD v1.6 addendum)

Admin currently scrolls an unfiltered list of all products in Step 3 of `BundleEditor` (`app/dashboard/bundles/page.tsx`) and enters the bundle price manually in Step 2 without seeing the combined item total.

- [x] 26.1 In `BundleEditor` (`app/dashboard/bundles/page.tsx`), add a search input in the product-selection step that filters products by name, brand, category, or SKU, while keeping already-selected items visible/easy to review.
- [x] 26.2 Compute the combined price of the selected products in `BundleEditor` and display it in the price step/preview, with an auto-calculate / apply-total control (and auto-fill when creating a new bundle or toggling items unless the admin has manually overridden the price).

### 27.0 Remove showroom Max Price filter (generated against SDD v1.6 addendum)

The showroom (`components/product/ProductsBrowser.tsx`) currently renders a `Max Price` range slider (`maxPrice`) that filters out products above the slider value.

- [ ] 27.1 Remove the `Max Price` slider, `maxPrice` state, and price-cap filtering from `components/product/ProductsBrowser.tsx` (and any mobile filter drawer / reset state referencing it), keeping catalogue type, category, brand, stock status, and sort intact.

### 28.0 Direct Charge X — 25% deposit, 1:1 payment, Level 2 scheduling, and late-payment review (generated against SDD v1.7)

Supersedes `25.0` where payment behaviour, deposit percentage, scheduling, and order-payment cardinality change to match `Docs/Direct Charge X.md` and SDD v1.7. `KA#####` order numbers, import stages, stock-on-success, warranty, reviews, and the manual 75% POP workflow stay.

- [x] 28.1 Add `lib/payments-config.ts` matching `Docs/Direct Charge X.md` (`methods`: Airtel Money, TNM Mpamba, bank transfer; `amount.mode: "custom"`; `contact`: name and email required; `windowMinutes: { mobile: 5, bank: 10 }`; `trackHours: 48`; `lateSuccess: "review"`; `failedPayments: "final"`; `webhooks: "nudge_with_polling"`; `alerts: { console: false, notify: false }`) and update `lib/deposit.ts` (`splitDeposit`) to compute a **25% deposit** (`round(total × 0.25)`) and **75% balance** (`total - deposit`).
- [x] 28.2 Drizzle schema & migration: enforce `UNIQUE (order_id)` on `payment` (1:1 order-to-payment; resuming the same payable is excluded initially), add `payment.amount` integer snapshot (`deposit_mwk` at charge start), update `bank_details` shape to `{ ours, payer }`, and add `review` to `order_status` enum so late successful payments and amount mismatches move the order to `review`.
- [x] 28.3 Update `lib/paychangu-direct.ts` and `lib/payments.ts` (`startPayment`, `settle`, `reconcile`): retrieve customer name and email from the logged-in `users` row (required); block starting a second payment on an order that already has a `payment` row (new attempt starts a new order); send late verified successes (completed after window + 30s grace or on closed/expired/failed orders) to `ORDER.status = review` while recording `PAYMENT.status = success`; treat Paychangu `failed` as final (`PAYMENT.status = failed`, `ORDER.status = payment_failed`, no reopen); enforce `pageCheckGapMs()` (15s with `nudge_with_polling`, 5s without); disable alerts (`alerts` disabled).
- [x] 28.4 Implement Level 2 scheduling and nudge webhooks: add `GET /api/cron/reconcile` (protected by `CRON_SECRET`, triggered once daily by `cron-job.org` — keep `vercel.json` without Vercel Crons) alongside existing `after(() => reconcile(3))` traffic sweeps and admin `POST /api/admin/payments/sweep`; update `POST /api/webhooks/paychangu` to verify `Signature`, answer `200` quickly, and run `after(() => settle(chargeId))` (keeping `OPTIONS.webhooks` as `"none"` until Paychangu webhook registration is wired, then `"nudge_with_polling"`); add `CRON_SECRET` to `.env.example`.
- [x] 28.5 Update storefront, admin, and legal copy: show 25% deposit / 75% balance across cart, checkout, order detail, `/privacy`, and `/terms`; display the payable reference (`order_number`) on every payment screen (waiting, confirmed, failed, expired, cancelled, generic start error); add a "Try again" action on failed/expired deposits that re-populates the customer's cart from the order's items for a fresh order; add a quick filter/badge and manual resolution controls for `review` and `payment_failed` orders on `/dashboard/orders`; add the Staff Payments dashboard (`/dashboard/payments`, plus `/api/admin/payments` lookup/day-list/on-demand Paychangu check) to look up payments, see a day's transactions, and check Paychangu on demand. Exclude auto-cleaning of old records initially.

### 29.0 Order stage vs payment status separation, payment audit trail, and admin orders UX (generated against SDD v1.8)

Separates Order Stage (`orders.status`) from Deposit Payment Status (`payment.status`) so unpaid, failed, or expired orders stay at `order_pending` (**Order Pending**) rather than mislabeling fulfilment stages, adds a `payment_status_event` audit trail for manual payment updates, adds the `settled` unlock toggle in Edit Order, and cleans up `/dashboard/orders` and customer order views.

- [x] 29.1 Schema & migrations (`0023_order_pending_enum.sql`, `0024_payment_status_audit.sql`): add `order_pending` to `order_status` enum and set it as default on `orders.status`, create `payment_status_event` audit table, and migrate existing `submitted`/`payment_failed` and unpaid orders to `order_pending`.
- [x] 29.2 Types, checkout, and payment settle logic (`lib/order-types.ts`, `lib/checkout.ts`, `lib/payments.ts`, `lib/orders.ts`): create new orders at `order_pending`, keep `orders.status` at `order_pending` when `payment.status` fails, add `settled` payment status + `isPaymentClearedForStages`, guard `patchOrderStage` so fulfilment stages require `paymentStatus` in `('success', 'settled')`, and expose `paymentStatus`, `paymentMethod`, `unitPriceMwk` on previews, and `paymentEvents` on `OrderDetail`.
- [x] 29.3 Admin payment & unlock APIs (`app/api/admin/payments/[chargeId]/status/route.ts`, `app/api/admin/orders/[id]/unlock-stages/route.ts`, `app/api/admin/orders/[id]/resolve-review/route.ts`, `app/api/orders/[id]/route.ts`): add `PATCH /api/admin/payments/[chargeId]/status` with mandatory audit note, add `POST /api/admin/orders/[id]/unlock-stages` to toggle `settled` in Edit Order without changing `orders.status`, and fix `GET /api/orders/[id]` so `?admin=1` and admin fallback work even when an admin also holds a customer session cookie.
- [x] 29.4 Admin Orders UI & mobile layout (`app/dashboard/orders/page.tsx`): remove Sweep now, Key check, red `Payment failed` pill, and list-row payment status pills; place the search bar at top with a scalable **Filter by** builder (Scope, Payment, Stage) and removable filter chips; expand Order Details modal with **Cart Items**, **Deposit Payment Details** (with loading state, manual status override, and **Payment Audit Trail**), and **Stage timestamps**; add **Unlock order stages** toggle in Edit Order and lock notice in Update/Edit when payment is not `success` or `settled`.
- [x] 29.5 Customer order views (`components/order/OrderStatusBadge.tsx`, `components/order/PaymentStatusBadge.tsx`, `app/orders/page.tsx`, `app/orders/[id]/page.tsx`): display `Order Pending` and the `Deposit: <status>` badge on customer order list and detail pages.

### 30.0 Cloudflare R2 storage, Image Optimization, Auth/Cart & Payment UX, Showroom eBay-style filters, and Powered By MidasCreed (generated against SDD v1.9)

Bundles all storefront, storage, auth/cart hydration, payment retry, and branding updates implemented after `29.0`.

- [x] 30.1 Showroom eBay-style layout & card alignment (`components/product/ProductsBrowser.tsx`, `components/product/ProductCard.tsx`): replace Availability & Max Price slider with **Shop by category** (sidebar on desktop, 8 initial categories + See all on mobile), **Type** (default All Types), **Brand**, and **Price** (5 MWK brackets) filter pills, `N filters applied` dropdown with Clear All, **Sort** bar, centered mobile filter modals, hidden mobile scrollbar, and equal-height `Add to cart` button alignment.
- [x] 30.2 Homepage promo, category links, & `KanokaIsland` (`app/page.tsx`, `components/home/PromoBanners.tsx`, `components/home/KanokaIsland.tsx`, `components/ui/dynamic-island.tsx`, `components/home/CategoryGrid.tsx`, `components/layout/Footer.tsx`): move **Shop the kitchen** below the showroom promo banner; render full-bleed crisp `Banner-Image.png` behind solid opaque `bg-indigo-900` `KanokaIsland` on mobile and remove `"tall"` stage; align homepage/footer `?category=` links with exact DB category names.
- [x] 30.3 Powered By MidasCreed footer strip (`components/ui/link-preview.tsx`, `components/layout/Footer.tsx`, `components/ai/AIAssistant.tsx`, `Docs/Powered-By-MidasCreed-Guide.md`): install `@radix-ui/react-hover-card` and `qss`; add fixed `h-16` edge-to-edge `bg-black` `#powered-by-midascreed` strip with blue `MidasCreed` hover preview; hide `AIAssistant` floating trigger when `#powered-by-midascreed` intersects the viewport.
- [x] 30.4 Auth hydration flash, cart persistence, & payment retry fixes (`context/AuthContext.tsx`, `context/CartContext.tsx`, `components/layout/Navbar.tsx`, `app/api/cart/route.ts`, `lib/payments.ts`, `app/cart/page.tsx`, `components/paychangu/DirectChargeForm.tsx`, `app/api/orders/[id]/retry/route.ts`, `app/orders/[id]/page.tsx`, `app/orders/page.tsx`): eliminate reload `Sign In` flash and sequential cart waterfall (`localStorage` hints + skeleton + `no-store` `/api/cart`); allow `startPayment` on `order_pending`; fix `MobileMoneyForm` `key={retryKey}` remount bug on `/cart`; update `retry` to wipe & restore cart + `refreshCart()` before navigating; update bank loading copy and `Verify` button; add status filter on `/orders`.
- [x] 30.5 Cloudflare R2 migration & Next.js Image Optimization (`lib/storage.ts`, `app/api/upload/route.ts`, `app/api/orders/[id]/balance-proof/route.ts`, `lib/orders.ts`, `next.config.mjs`, `.env.example`, `scripts/migrate-blob-to-r2.ts`, `components/product/CatalogueImage.tsx`, `components/home/BundleShowcase.tsx`, `app/bundles/page.tsx`): switch uploads/deletes to Cloudflare R2 (`@aws-sdk/client-s3`), migrate 1,038 existing Blob images to R2 (`0` failures), enable `avif`/`webp` Next.js Image Optimization (`minimumCacheTTL: 31536000`) with responsive `sizes`.
- [x] 30.6 Product detail price placement (`app/products/[slug]/page.tsx`, `components/product/PurchasePanel.tsx`): move product price and `StockBadge` directly below the product name, above rating and description.

### 31.0 Settled payment stock deduction, timestamped `deposit_paid`, and `manual` method handling (generated against SDD v1.9 addendum)

Aligns **Unlock order stages** (`settled`) with offline/non-Paychangu settlement so it deducts stock once, records `deposit_paid` with an admin-supplied or current timestamp, marks `payment.method = 'manual'` while preserving the original `chargeId`, disallows toggling back off, and keeps on-demand Paychangu inspection working via `chargeId` prefix.

- [x] 31.1 Update `POST /api/admin/orders/[id]/unlock-stages` (`app/api/admin/orders/[id]/unlock-stages/route.ts`): reject `settled: false` (one-way lock); accept optional `depositPaidAt` timestamp (validate ISO/date or default to `now()`); set `payment.status = 'settled'` and `payment.method = 'manual'` on existing rows (or insert a `manual-...` row if none exists) with `payment_status_event` audit row; advance pre-deposit orders (`order_pending`, `submitted`, `payment_failed`, `review`) to `deposit_paid` with `deposit_paid_at = COALESCE(deposit_paid_at, <timestamp>)` and `order_status_event`; deduct product stock only when `!order.deposit_paid_at` (preventing double deduction) and revalidate catalogue.
- [x] 31.2 Update `POST /api/admin/payments/[chargeId]` (`app/api/admin/payments/[chargeId]/route.ts`): skip `getChargeStatus` when `chargeId` starts with `manual-` (return `{ ok: false, message: "Manual payment — no Paychangu charge" }`); when `before.method === 'manual'` on a `bank-` / `airtel-` / `tnm-` `chargeId`, derive the Paychangu `Method` from the `chargeId` prefix so on-demand Paychangu inspection still hits the right endpoint.
- [x] 31.3 Update Edit Order **Unlock order stages** UI (`app/dashboard/orders/page.tsx`): when unlocking stages (`Settled`), prompt the admin for an optional `deposit_paid_at` date/time (defaulting to current time if left blank), pass `depositPaidAt` to `POST /api/admin/orders/[id]/unlock-stages`, disable/prevent toggling `Settled` back off once active, and refresh order stage/payment state.

---

## Reactive Log

### 14 September 2026 — SDD contract: no product sub-category

- **Source:** Human via `@intake` (follow-up to roadmap 3.0). Not a defect — the storefront already omitted sub-category; the SDD still described it.
- **Change applied:** `Docs/Kanoka Home Appliances SDD.md` v1.1 addendum — F1, PRODUCT ERD, merchandising note, `GET /api/products` query params. SDD not previously edited from 3.0 (setup reports deviations; intake writes the contract).
- **Not in this pass:** No schema migration, no seed rewrite, no new capsule. Neon may still have `product.sub_category` (notNull, still seeded). Tracked as an SDD open item.
- **Roadmap:** 3.6 marked declined/complete relative to the new contract. Run `@tasklist` if a numeric maint item is wanted to `DROP COLUMN`.
- **Next:** Implementers follow the addendum. Do not add `?subCategory=` or admin sub-category fields in 9.0.

### F1.0 — 13 December 2026 — Admin overview dashboard uses static seed data and obsolete order statuses [RESOLVED]

- **Symptom:** `/dashboard` (`components/dashboard/Overview.tsx`) displays hardcoded prototype numbers (`"Good Evening, Gift Saka"`, `"+12.4% vs last week"`, `"Across 34 SKUs"`, `"3 dispatched today"`), static seed `products` and `orders` from `lib/data.ts`, and checks `o.status !== "Delivered"` instead of canonical v1.6 order stages.
- **Affected Area:** `components/dashboard/Overview.tsx`, `app/dashboard/page.tsx` (and live data fetching from Neon / `lib/catalogue` + orders).
- **Root Cause:** `Overview.tsx` was never migrated off `lib/data.ts` when catalogue and orders moved to Neon in `3.0`, `6.0`, and `13.0`–`25.0`.
- **Security-relevant:** No
- **Priority:** High
- **Capsule Log:** `F1.0-admin-overview-live-data.md`

### F2.0 — 13 December 2026 — Bundle image upload and attachment missing in admin and API [RESOLVED]

- **Symptom:** Admin cannot upload or attach an image when creating or editing a Smart Bundle, even though `BUNDLE.image_url` is in the schema, SDD v1.4 addendum, and `GET /api/bundles` / bundle list display.
- **Affected Area:** `app/dashboard/bundles/page.tsx` (`BundleEditor`), `app/api/upload/route.ts`, `lib/admin-catalogue.ts` (`createBundle`, `patchBundle`, `attachBundleImage`).
- **Root Cause:** `createBundle` and `patchBundle` do not accept/persist `imageUrl`, `/api/upload` only handles `productId` and `purpose=brand`, and `BundleEditor` has no image upload field.
- **Security-relevant:** No
- **Priority:** Medium
- **Capsule Log:** `F2.0-bundle-image-upload.md`
