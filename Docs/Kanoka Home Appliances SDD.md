# Kanoka Home Appliances — System Design Document (SDD)

**Last Updated:** 29 December 2026
**Version:** v1.9 (addendum 29 Dec 2026 — `settled` stock deduction, timestamped `deposit_paid`, `method = 'manual'`, one-way lock)
**Owner / Solo Dev:** MidasCreed Technologies
**Framework:** M.A.S.T.E.R. (Model → Architecture → Scale → Tradeoffs → Execution → Resilience )

**Brief Project Description:**
A digital showroom and e-commerce platform for Kanoka Group. Customers browse a catalogue split by type (Home Appliances and Office today; admin can add further types), buy individually or via curated bundles, pay a 25% deposit by mobile money or bank transfer, upload proof of the remaining 75% balance, track warranty, and leave reviews. Admin staff manage stock, orders, catalogue types, and customers from a dashboard.

> **Note on scope:** This is a living document. As features are added (loyalty program, multi-vendor, SMS notifications, etc.), it is revised in place — later sections are intentionally not exhaustive.

> **Note on scale assumption:** This system is being built and operated by a solo developer for a single Malawian business. All Scale and Resilience decisions below are deliberately right-sized for that reality (hundreds, not millions, of users) — see [S — Scale](#s--scale-the-system-capacity-planning--traffic-model) for the explicit assumption.

### Changelog

- **v1.9 addendum (29 Dec 2026):** Updates **Unlock order stages** (`settled`) so it is used for all offline/non-Paychangu settlements: prompts for an optional `deposit_paid_at` timestamp (defaulting to current time), moves pre-deposit orders to `deposit_paid`, decrements product stock once (guarded by `!deposit_paid_at` to prevent double deduction), updates existing `payment.method` to `'manual'` (preserving `chargeId` so the original channel stays visible, or inserting a `manual-...` row if none exists), and disallows toggling `settled` back off. Admin on-demand Paychangu inspection (`POST /api/admin/payments/[chargeId]`) skips `manual-...` IDs and derives the Paychangu method from the `chargeId` prefix when `method === 'manual'`.

- **v1.9 (22 Dec 2026):** Migrates object storage for product photos, brand logos, bundle photos, collection photos, and balance proofs from **Vercel Blob** to **Cloudflare R2** (`@aws-sdk/client-s3` via `lib/storage.ts`, `R2_BUCKET`, `R2_PUBLIC_URL`), migrating all 1,038 existing Blob assets and enabling **Next.js Image Optimization** (`avif`/`webp`, `minimumCacheTTL: 31536000`, responsive `sizes`) across catalogue, bundle, and cart images. Eliminates the reload **Sign In** hydration flash and sequential cart waterfall (`localStorage` auth/cart hints, navbar skeleton during `isPending`, parallel `/api/cart` fetch with `Cache-Control: no-store`). Fixes `startPayment` to accept `order_pending` orders, keeps `MobileMoneyForm` mounted on `/cart` across order creation (`key={retryKey}`), updates `POST /api/orders/[id]/retry` to wipe and restore the customer's cart + refresh `CartContext`, and adds an order status filter (`All orders` / `Confirmed & active` / `Order Pending`) on `/orders`. Updates homepage promo ordering (`Shop the kitchen` directly below the showroom promo banner), `PromoBanners` + `KanokaIsland` mobile layout (crisp full-bleed `Banner-Image.png` behind solid opaque island, `"tall"` stage removed), footer/homepage category links, product detail layout (price and stock badge directly below product name), and adds the fixed `h-16` `bg-black` **Powered By MidasCreed** (`LinkPreview`) footer strip with `AIAssistant` overlap hiding.

- **v1.8 addendum (17 Dec 2026):** Showroom (`F1`) moves to a category-first layout (**Shop by category** sidebar on desktop; initial 8 categories on mobile) with filter pills for **Type** (defaulting to All Types), **Brand**, and **Price** (discrete MWK price brackets instead of a range slider), plus **Sort** (`Featured`, `Price: Low to High`, `Price: High to Low`, `Highest Rated`). Removes the customer-facing **Availability / stock status** filter.

- **v1.8 (16 Dec 2026):** Separates **Order Stage** (`ORDER.status`) from **Deposit Payment Status** (`PAYMENT.status`). New orders start at `order_pending` (**Order Pending**) instead of `submitted`. Failed or expired deposit payments update `PAYMENT.status` (`failed`/`expired`) without advancing or mislabeling the order stage (`ORDER.status` stays `order_pending` instead of `payment_failed`). Adds `PAYMENT_STATUS_EVENT` to record an audit trail (`previous_status`, `new_status`, `source`, `changed_by_user_id`, `changed_by_name`, `note`, `occurred_at`) for every manual payment status change. Fulfilment stages (`deposit_paid` onward) are locked until `PAYMENT.status` is `success` or `settled`. Adds the `settled` payment status, set exclusively via an **Unlock order stages** toggle in **Edit order** (without automatically changing the order stage). Admin `/dashboard/orders` removes **Sweep now**, **Key check**, and the red `Payment failed` badge from the list view, moves the search bar to the top, introduces a scalable **Filter by** builder (Scope, Payment status, Order stage), and expands the Order Details modal with **Cart Items**, **Deposit Payment Details** (including manual status override + **Payment Audit Trail**), and **Stage timestamps**. Customer order views (`/orders`, `/orders/[id]`) display both the order stage (`Order Pending`, etc.) and the deposit payment status badge.

- **v1.7 (14 Dec 2026):** Adopts `Docs/Direct Charge X.md` for the Paychangu Direct Charge deposit integration. Changes the deposit split from 20%/80% to **25% upfront deposit / 75% remaining balance** (`deposit_mwk` / `balance_mwk`). Enforces a **1:1** `ORDER`–`PAYMENT` relationship (`UNIQUE (order_id)` on `PAYMENT`, storing `amount` as the 25% deposit snapshot); optional extras including **resuming the same payable** and **auto-cleaning old records** are excluded initially (a "Try again" action on failed/expired deposits re-populates the customer's cart for a fresh order). Customer names and email addresses are retrieved from their logged-in accounts. Payment windows stay 5 minutes (mobile money) and 10 minutes (bank transfer), with **late successful payments sent to manual `review`** (`lateSuccess: "review"`) and **failed payments treated as final** (`failedPayments: "final"`, resulting in `payment_failed`). Payment tracking moves from Level 1 to **Level 2** (customer polling, traffic-based `after` sweeps, admin Sweep now, and **one scheduled daily sweep via `cron-job.org`** protected by `CRON_SECRET`, `trackHours: 48`, plus a daily comparison against the Paychangu dashboard). Adds the **Staff Payments dashboard** (look up payments, view a day's transactions, check Paychangu on demand) and quick filters/badges for `review` and `payment_failed` orders. Webhooks use **nudge-and-polling-fallback** (`nudge_with_polling`) once wired in Paychangu (`none` until then), alerts remain disabled, and the payable reference (`order_number`) is displayed on every payment screen. The remaining 75% balance continues to be handled outside Paychangu via independent bank transfer and uploaded Proof of Payment (POP) verified manually by staff.

- **v1.6 addendum (13 Dec 2026):** Showroom (`F1`) drops the Max Price filter (`price` range slider); customers filter by catalogue type, category, brand, and stock status, plus sort. Smart Bundle admin (`F5` / `F12`) adds product search in the bundle editor and auto-calculates the combined item total as a suggested bundle price (admin-overridable). AI Shopping Assistant (`F11`) stays deterministic/rule-based (no live LLM) and upgrades to live-catalogue, bundle, category, brand, and budget matching.

- **v1.6 (21 Oct 2026):** The deposit is a recorded Paychangu Direct Charge for the server-side `deposit_mwk` (not a fixed site price), by Airtel Money, TNM Mpamba, or a one-off bank transfer. `PAYMENT` is rebuilt around the charge id. Order numbers drop the `H`: `KA` plus five digits (for example `KA00006`). There is no cron and no `CRON_SECRET`. Unwatched charges are checked by Level 1 scheduling (a short sweep after payment traffic, plus an admin Sweep now). Each charge stores Paychangu’s reported fee. A paid bank transfer also stores the payer’s bank, account name, and account number on `bank_details`. Import stages, the 20% split, and the balance proof of payment stay. Cards stay out. Field behaviour follows `Docs/Direct Charge IV.md`, with the Kanoka exceptions in [Direct Charge payments](#direct-charge-payments). The app database is the Neon branch on host `ep-purple-flower-azlo0467` (database `KanokaAppliances`).
- **v1.5 (9 Oct 2026):** Catalogue rows belong to a `CATALOGUE_TYPE` (seeded `home_appliance` and `office`; admin may add more). Product, category, and brand each require one type; existing rows are Home Appliances. The showroom’s first filter is type. The remaining balance is no longer a second Paychangu Direct Charge: at `awaiting_balance` the customer uploads a proof-of-payment image, and admin approves or declines it. Order actions are Edit (any stage, plus the current stage message), Update (later stages only; Ready for collection stays disabled until the proof is approved), and Delete. Edit may skip the proof; the customer then sees Ready for collection without an approved message, and the timeline shows the proof was not approved. Admin has a customers list (orders, warranties, reviews) and may block a review from the public catalogue. The dashboard sidebar uses `public/Icon Logo.png`. See [Catalogue types](#catalogue-types), [Balance proof of payment](#balance-proof-of-payment), and [Admin customers and reviews](#admin-customers-and-reviews).
- **v1.4 addendum (2 Oct 2026):** Catalogue photos for products and bundles are Vercel Blob URLs stored on the row (`PRODUCT.image_url` / `image_urls`, `BUNDLE.image_url`). The storefront and admin do not load those from the repo `public` folder. Department photos on the home category grid stay in the codebase, as do the hero, banner, and logo. See [Catalogue images](#catalogue-images).
- **v1.4 addendum (2 Oct 2026):** Warranty registration still opens only at `ready_for_collection`. The customer supplies the serial; the collection date is the server date of that stage, not a form field. Account lists each registration with days left on the 3-month cover, and still links to register. Admin warranty list does not show order stage. See [Warranty policy](#warranty-policy).
- **v1.4 addendum (1 Oct 2026):** Out-of-station delivery has **no published MWK fee**. Station collection remains free of delivery fee. Door or address delivery can be arranged; fees vary by destination and are confirmed with the customer (not a cart line). Minimal storefront copy only — see [Delivery stations, estimates, and fees](#delivery-stations-estimates-and-fees).
- **v1.4 (1 Oct 2026):** Human-readable order numbers (`KAH` + five digits, e.g. `KAH00192`). Customer order list is a summary; full lines and a dated stage timeline live on the order detail page. Every stage change records a timestamp (admin and customer). Product `sku` is server-generated; drop leftover `sub_category`, `compare_at_price_mwk`, and `warranty_days`. Product brand is a FK to `BRAND`. Four collection stations (no Zomba) with Google Maps. Arrival estimate (3–4 days) only after the international warehouse ships. No cart delivery-fee estimate; fees only for delivery outside those stations. Reviews only after `ready_for_collection`, via an Account reviews card. Warranty: 5-day technical inspection for every item on an order; registering a serial opts that unit into a 3-month technical-only warranty (not physical damage). Pre-launch wipe of customers, orders, carts, and wishlists (keep admin and catalogue). See [Order numbers and tracking](#order-numbers-and-tracking), [Warranty policy](#warranty-policy), and [Delivery stations, estimates, and fees](#delivery-stations-estimates-and-fees).
- **v1.3 (28 Sep 2026):** Paychangu **Standard Checkout** (hosted redirect, card + mobile money) is removed. Deposit and balance are collected with Paychangu **Direct Charge** (mobile money only) on Kanoka’s own screen: the customer chooses an operator and enters a mobile number; the PIN prompt is on their phone; Kanoka learns the result by verifying the charge, not from a browser redirect. A pending charge that outlives the tab is resolved by a reconciliation sweep. The webhook remains a backup and must re-verify before it changes an order. Deposit percentage, import stages, stock, warranty, and reviews are unchanged. See [Direct Charge payments](#direct-charge-payments).
- **v1.2 (28 Sep 2026):** Checkout charges a **20% deposit** only. The rest is collected later, when the order is ready for collection. Order progress is a fixed eight-stage import sequence (submitted → deposit paid → awaiting preparation → international warehouse → estimated arrival → customs → awaiting balance → ready for collection with a pickup photo). Stage 1 is set automatically; Paychangu confirms the deposit (and later the balance); admin advances or overwrites the other stages. See [Order stages and deposit](#order-stages-and-deposit).
- **v1.1 addendum (14 Sep 2026):** Removed product **sub-category** as a catalogue dimension. F1 browse is category, brand, price, and stock status only. `PRODUCT.sub_category` is dropped from the contract ERD; `GET /api/products` does not support `?subCategory=`. Load-type / form-factor copy belongs in `specs` or `highlights`, not a second taxonomy. See [PRODUCT Merchandising Fields](#product-merchandising-fields). Decision recorded after roadmap 3.0 (human: no sub-category on products).
- **v1.1 addendum (14 Sep 2026):** Added F20 — public Privacy Policy (`/privacy`) and Terms of Sale (`/terms`). No new actor, table, or API. Compliance NFR clarified: publishing those pages is the v1 storefront obligation; they are not a formal DPA certification or counsel-signed contract. See [Public legal pages (F20)](#public-legal-pages-f20).
- **v1.1 (22 Aug 2026):** Reconciled the Database Schema, API Structure and Functional Requirements against an audit of the existing frontend prototype (built before this SDD existed). The prototype's simulated data models included several fields and concepts the v1.0 schema hadn't captured — `PRODUCT` merchandising fields, `BUNDLE` marketing fields, a `Pre-Order` stock state, per-review `district`, unified `ORDER` status naming, and a `DELIVERY_STATION` entity. See each section below for what changed and why.
- **v1.0 (19 Aug 2026):** Initial base SDD.

---

## M — Model the System (Requirements & Constraints)

### 1. Functional Requirements

| # | Requirement |
|---|---|
| F1 | Browse the showroom via **Shop by category** (sidebar on desktop; initial 8 categories on mobile) and filter pills for **catalogue type** (default All Types), **brand**, and **price brackets** (Under MWK 500k, 500k–1.5M, 1.5M–5M, 5M–10M, Over 10M; no range slider), plus **Sort** (Featured, Price low-to-high / high-to-low, Highest Rated). No availability/stock-status filter and no product sub-category (not a filter, field, or API query). Form-factor details (e.g. front loader vs top loader) live in `specs` / `highlights` only. See [Catalogue types](#catalogue-types) |
| F2 | View product detail via clean slug-based URL (`/products/[slug]`): description, specs, highlights, selling price (no compare-at / strike-through), stock status, images, reviews. `slug` is the public URL key only — it is not a sub-category |
| F3 | Add to cart, adjust quantity, remove |
| F4 | Add/remove wishlist items |
| F5 | Browse and purchase Smart Bundles (Bachelor, Student, Newlywed, Family), each with a marketing tagline, icon, and optional Blob image. Admin bundle creation supports searching products and auto-calculating the combined item total as a suggested bundle price (overridable by admin) |
| F6 | Create account / sign in, including social login |
| F7 | Checkout with Paychangu **Direct Charge** for a **25% deposit** of the order total, paid by **Airtel Money, TNM Mpamba, or bank transfer** on Kanoka’s own screen. The amount is the order’s `deposit_mwk`, computed on the server, with customer name and email retrieved from the logged-in account. Each order has **one** corresponding `PAYMENT` row (`1:1`). The remaining 75% balance (`balance_mwk`) is **not** a Paychangu charge: once the order is `awaiting_balance`, the customer pays independently by bank transfer and uploads a proof-of-payment (POP) image, which staff manually verify before **Update** can set `ready_for_collection` (see [Order stages and deposit](#order-stages-and-deposit) and [Balance proof of payment](#balance-proof-of-payment)). No hosted Paychangu page and no card payment in this version |
| F8 | View order history as a **summary list** (order number, date, district, item count, total, current stage). Open an order to see line items, payments, depot, and a stage timeline with timestamps (see [Order numbers and tracking](#order-numbers-and-tracking)) |
| F9 | Register a purchased unit for the **3-month technical warranty** once the order is `ready_for_collection` (order number and serial number). The collection date is taken from that stage’s timestamp — the customer does not type it. Account lists the customer’s registrations and how many days of cover remain, and still offers registration. The `/warranty` page also states the **5-day technical inspection** that applies to every item on an order without registration (see [Warranty policy](#warranty-policy)) |
| F10 | Leave a product review (verified purchase only) from the Account **Reviews** card, and only after that order has reached `ready_for_collection`. Review displays the district it was placed from, for localized social proof (e.g. "Lilongwe"). Admin may **block** a review so it is omitted from the public catalogue (see [Admin customers and reviews](#admin-customers-and-reviews)) |
| F11 | AI Shopping Assistant answers catalogue/stock/bundle/delivery/warranty questions (rule-based/deterministic grounded on live Neon products, bundles, and delivery stations; no live LLM in v1) |
| F12 | Admin: full CRUD on products — name, **catalogue type**, brand (from `BRAND` of that same type), category (of that same type), price, stock/pre-order, description, highlights, featured/new-arrival flags, icon, images. `sku` and `slug` are generated by the server (admin does not type SKU). No sub-category, compare-at price, or per-product warranty days. Types, categories, brands, and bundles remain admin-managed. A new category or brand must name its type |
| F13 | Admin: adjust stock levels; stock status auto-derives from count, with an explicit **Pre-Order** override (see [Pre-Order Handling](#pre-order-handling) note below) |
| F14 | Admin: view every order by human-readable number and see the timestamp of each stage change. Each order’s menu is **Edit**, **Update**, and **Delete**. **Update** moves only to a later canonical stage; **Ready for collection** stays disabled until the latest balance proof is `approved`. **Edit** can change the customer-visible message on the current stage and can set **any** canonical stage, including a skip or a step backward, even when the proof is not approved. **Delete** removes the order. Admin attaches the collection photo when the order is ready for pickup. See [Order stages and deposit](#order-stages-and-deposit) |
| F15 | Admin: view warranty registrations (customer, order number, product, serial, collection date, when registered). Do not show the order’s current stage |
| F16 | System sends transactional emails via Resend (specific events TBD — see [Open Items](#open-items)) |
| F17 | Homepage surfaces **Featured** and **New Arrival** product rails, driven by admin-toggleable flags on each product |
| F18 | Customers can add a **Pre-Order** product to cart and check out ahead of stock arrival |
| F19 | Customers can view **Delivery Station** (depot) details — address, phone, Google Maps — for the four collection districts, both standalone and on the order. Stations are collection points the client operates, not a door-to-door ETA (see [Delivery stations, estimates, and fees](#delivery-stations-estimates-and-fees)) |
| F20 | Public **Privacy Policy** (`/privacy`) and **Terms of Sale** (`/terms`) on the storefront, linked from the footer, account signup, and cart. Copy must describe how this platform actually operates (accounts via Neon Auth including Google, Paychangu Direct Charge for the **deposit** by mobile money or bank transfer on Kanoka’s screen, PIN only on the phone prompt, the one-off bank account shown for a transfer, storage of the payer’s bank account name and number after a paid bank transfer, the Paychangu fee stored on each charge, no card collection, a 25% deposit at checkout, order numbers as `KA` plus five digits, the **remaining 75% balance as an independent bank transfer with uploaded proof of payment** that Kanoka reviews, four collection stations, the 5-day inspection and 3-month registered technical warranty, Malawi as governing law). Pages are static public routes — no new API or table. |
| F21 | Admin: create catalogue types beyond the seeded Home Appliances and Office types. Every product, category, and brand belongs to exactly one type (see [Catalogue types](#catalogue-types)) |
| F22 | Admin: a **Customers** view listing customer accounts. Opening a customer shows that person’s orders, warranty registrations, and reviews. From there admin can block or unblock a review (F10) |
| F23 | The admin dashboard sidebar mark is the Kanoka icon file `public/Icon Logo.png`, not the woven glyph |

### 2. Non-Functional Requirements

- **Availability:** best-effort high availability via managed platforms (Vercel + Neon), no formal SLA target in v1
- **Scalability:** must comfortably handle small-business traffic today, with a clear path to scale up without a rewrite (see Scale section)
- **Latency:** pages should feel instant on typical Malawian mobile connections — prioritize small payload sizes, edge-cached static content
- **Throughput:** low — see traffic estimation
- **Security:** authenticated sessions for customers and admin; admin routes gated by role; the **deposit** is Paychangu Direct Charge for mobile money or a one-off bank transfer (Kanoka collects the mobile number for mobile money, never the PIN, and never card data; customer name and email come from the logged-in account; for a bank transfer it shows Paychangu’s receiving account and, once paid, stores the payer’s bank, account name, and account number in `bank_details.payer` for admin and refunds). Every terminal **deposit** result comes from Paychangu’s verify API. A timeout, 5xx, or 429 does not change payment state. Signed webhooks use nudge-and-polling-fallback and are re-verified before they change an order. Level 2 scheduling uses one daily cron protected by `CRON_SECRET`. The **remaining 75% balance** is a customer-uploaded image reviewed by admin, not a Paychangu charge. Blocked reviews are excluded from public reads
- **Compliance:** no special regulatory compliance target in v1 (no health data, no card acceptance, so no PCI card scope). The mobile-money PIN is entered on the provider’s phone prompt, not on Kanoka. The storefront **must** publish Privacy Policy and Terms of Sale (F20) so customers can see how personal information and sales are handled. That publication is not a Data Protection Act certification and is not a substitute for independent legal review (see [Open Items](#open-items)).
- **Disaster Recovery:** rely on Neon's automatic backups + point-in-time restore; Vercel redeploys from Git are the recovery path for the application itself
- **Observability:** basic — Vercel's built-in logs/analytics and Neon's built-in monitoring; no dedicated APM in v1
- **Cost:** stay within free/low-cost tiers of Vercel, Neon, Paychangu, Resend for as long as traffic allows

### 3. Constraints

- **Expected traffic:** low hundreds of visitors/day at launch, realistically fewer initially (see Scale section for the explicit assumption)
- **Peak traffic:** promotional spikes possible (e.g. a bundle promoted on social media) but expected to stay in the low thousands of requests/day even at peak
- **Data size:** small — tens of SKUs today, realistically growing to low hundreds over time; product images are the largest storage line item
- **Storage type:** relational (Postgres via Neon) for structured data; object storage (**Cloudflare R2**) for images
- **Budget:** solo-dev/small-business budget — favor managed, usage-based, free-tier-friendly services over anything requiring dedicated infrastructure spend
- **Team skillset:** solo developer, TypeScript/React/Next.js focused
- **Deadlines:** none formally fixed as of this version

### 4. Success Metrics

Deliberately modest and honest for the current scale, not enterprise boilerplate:

- **Latency target:** sub-1s Time to Interactive on product/category pages on a typical connection
- **Uptime target:** whatever Vercel + Neon provide out of the box (no custom infra to fail) — no additional target set in v1
- **Correctness target:** stock counts and order status must never desync between what admin sees and what the database holds — this is the metric that actually matters at this scale, more than raw throughput

---

## A — Architect (High-Level Architecture)

### 1. User Flow Diagram

```mermaid
flowchart TD
    A[Visitor lands on Home] --> B[Showroom: type, then category]
    B --> C[Product Detail Page]
    C --> D{Add to Cart or Wishlist}
    D -->|Cart| E[Cart Page]
    D -->|Wishlist| F[Wishlist Page]
    F --> E
    E --> G{Signed in?}
    G -->|No| H[Sign in / Sign up incl. social login]
    H --> I[Checkout]
    G -->|Yes| I[Checkout]
    I --> J[Kanoka screen: mobile money or bank transfer for 25% deposit]
    J --> K[Phone PIN prompt, or bank details with a 10-minute wait]
    K -->|Verified success on time| L[Order confirmation — deposit paid]
    L --> N[Admin moves later stages]
    K -->|Failed| O[Order marked payment_failed — final; new order to retry]
    K -->|Window ended or cancelled| EX[Payment stays expired and is still checked; late success goes to review]
    EX --> N
    N --> P[Customer may register serials for 3-month technical warranty after collection]
    N --> Q[Customer reviews products only after ready_for_collection]
    N --> R[Customer uploads proof of the remaining balance]
    R --> REV[Admin approves or declines the proof]
    REV --> S[Update sets ready for collection only after approval, with a pickup photo]
    N --> EDIT[Edit may set any stage without that approval]
```

### 2. System Components Diagram

```mermaid
flowchart LR
    subgraph Client
        WEB[Next.js Frontend<br/>App Router, React, Tailwind]
    end

    subgraph Vercel["Vercel Platform"]
        WEB
        API[Next.js Route Handlers<br/>REST API]
        R2[Cloudflare R2<br/>Product images and balance proofs]
    end

    subgraph Neon["Neon (Postgres)"]
        DB[(Postgres Database)]
        AUTH[Neon Auth<br/>Stack Auth — email + social login]
    end

    PAYCHANGU[Paychangu<br/>Direct Charge]
    RESEND[Resend<br/>Transactional Email]

    WEB <-->|SWR fetch/polling| API
    API --> DB
    API --> AUTH
    API --> BLOB
    API -->|initialize + verify| PAYCHANGU
    PAYCHANGU -->|webhook backup| API
    API -->|send email| RESEND
```

### 3. Data Flow Diagram (Checkout — the critical path)

```mermaid
sequenceDiagram
    participant U as Customer
    participant FE as Frontend (Next.js)
    participant API as API Route Handlers
    participant PC as Paychangu
    participant DB as Neon Postgres

    U->>FE: Click "Checkout"
    FE->>API: POST /api/checkout (cart contents)
    API->>DB: Create Order (status: submitted, deposit = 25% of total, balance = 75%)
    API-->>FE: orderId, deposit_mwk, balance_mwk — no redirect
    U->>FE: Choose mobile money or bank transfer
    FE->>API: POST /api/orders/[id]/deposit
    API->>DB: Insert PAYMENT first (charge id PK, unique order_id, amount = deposit_mwk, status pending)
    API->>PC: Initialize mobile-money or bank charge for deposit_mwk
    PC-->>U: PIN prompt, or a one-off bank account
    loop While the customer waits (polling with 15s gap once webhooks active, else 5s)
        FE->>API: GET /api/payments/[chargeId]/status
        API->>PC: Verify, at most once per charge every pageCheckGapMs
        API->>DB: settle — an error does not change state; late success sets order to review
    end
    Note over API,DB: Level 2: after response, traffic sweep checks open charges; daily cron checks all open charges
    Note over PC,API: Webhook nudge answers 200 quickly, then re-verifies and calls settle via after()
    Note over API,DB: Later admin sets stages through to awaiting_balance
    U->>FE: Upload proof of payment for the remaining balance
    FE->>API: POST /api/orders/[id]/balance-proof (image)
    API->>DB: Store BALANCE_PROOF as pending
    Note over API,DB: Admin approves or declines. Update to ready_for_collection requires approved. Edit may skip that gate
    Note over API,DB: Admin sets ready_for_collection and stores the pickup photo
```

### 4. Database Schema / Data Model (v1.1 — reconciled with frontend prototype)

```mermaid
erDiagram
    USER ||--o{ ORDER : places
    USER ||--o{ WISHLIST_ITEM : saves
    USER ||--o{ REVIEW : writes
    USER ||--o{ WARRANTY_REGISTRATION : registers

    PRODUCT ||--o{ ORDER_ITEM : "ordered as"
    PRODUCT ||--o{ WISHLIST_ITEM : "saved as"
    PRODUCT ||--o{ REVIEW : receives
    PRODUCT ||--o{ BUNDLE_ITEM : "included in"
    PRODUCT }o--|| CATEGORY : belongs_to
    PRODUCT }o--|| BRAND : of_brand
    PRODUCT }o--|| CATALOGUE_TYPE : "of type"
    CATEGORY }o--|| CATALOGUE_TYPE : "of type"
    BRAND }o--|| CATALOGUE_TYPE : "of type"

    BUNDLE ||--o{ BUNDLE_ITEM : contains

    ORDER ||--o{ ORDER_ITEM : contains
    ORDER ||--o{ PAYMENT : "deposit"
    ORDER ||--o{ BALANCE_PROOF : "remaining balance"
    ORDER ||--o{ ORDER_STATUS_EVENT : "stage history"
    ORDER ||--o{ WARRANTY_REGISTRATION : "covers item in"
    ORDER }o--|| DELIVERY_STATION : "collected at"

    USER {
        uuid id PK
        string email
        string name
        string auth_provider
        string role "customer | admin"
        timestamp created_at
    }
    CATALOGUE_TYPE {
        uuid id PK
        string name "display, e.g. Home Appliances"
        string slug "unique, e.g. home_appliance | office"
        timestamp created_at
    }
    CATEGORY {
        uuid id PK
        string name
        string slug "URL/filter key, not a sub-category"
        uuid type_id FK "required"
    }
    BRAND {
        uuid id PK
        string name "unique"
        string logo_url "nullable"
        uuid type_id FK "required"
        timestamp created_at
    }
    PRODUCT {
        uuid id PK
        string sku "unique, server-generated — admin does not type it"
        string slug "unique, for /products/[slug] URLs only"
        string name
        uuid type_id FK "required; must match category and brand"
        uuid brand_id FK
        uuid category_id FK
        int price_mwk
        int stock_count
        boolean is_preorder "admin-set; see Pre-Order Handling note"
        string stock_status "derived, includes Pre-Order — see note"
        string description "marketing blurb, separate from specs"
        jsonb specs "structured spec sheet (capacity, energy rating, etc.)"
        text_array highlights "short bullet points"
        string icon "frontend visual-cue key, e.g. 'washer' | 'tv' | 'microwave' | 'fridge' | 'cooker'"
        boolean featured
        boolean new_arrival
        string image_url "nullable — cover photo on Cloudflare R2"
        text_array image_urls "R2 gallery; first entry is the cover"
        timestamp created_at
    }
    BUNDLE {
        uuid id PK
        string name
        string slug
        string tagline "marketing one-liner"
        string icon "frontend visual-cue key"
        int bundle_price_mwk
        string audience
        string image_url "nullable — bundle photo on Cloudflare R2"
    }
    BUNDLE_ITEM {
        uuid bundle_id FK
        uuid product_id FK
    }
    ORDER {
        uuid id PK
        string order_number "unique, KA + 5 digits, e.g. KA00006"
        uuid user_id FK
        string status "see Order stages and deposit"
        int total_mwk
        int deposit_mwk "25% of total, rounded; the charge amount"
        int balance_mwk "total_mwk minus deposit_mwk (75%)"
        string district
        uuid delivery_station_id FK
        timestamp payment_expires_at "nullable — end of the current deposit wait"
        timestamp deposit_paid_at "nullable — when a verified deposit succeeded"
        timestamp shipped_at "nullable — set when estimated_arrival is entered"
        timestamp estimated_ready_at "nullable — 3 to 4 days after shipped_at; shown only from that stage"
        string collection_image_url "nullable — pickup photo on Cloudflare R2"
        timestamp created_at
    }
    ORDER_STATUS_EVENT {
        uuid id PK
        uuid order_id FK
        string status "canonical stage or payment_failed"
        string message "nullable — customer-visible note for this stage"
        timestamp occurred_at
        string source "system | admin | payment"
    }
    ORDER_ITEM {
        uuid order_id FK
        uuid product_id FK
        int quantity
        int unit_price_mwk
    }
    PAYMENT {
        string id PK "charge id: airtel-|tnm-|bank- plus 10 chars"
        uuid order_id FK "unique — 1:1 with ORDER (resume excluded initially)"
        string order_number "copy of ORDER.order_number"
        string customer_name "copy from logged-in account"
        string kind "deposit"
        string method "airtel_money | tnm_mpamba | bank_transfer"
        string mobile "nullable — normalised number, mobile money only"
        int amount "snapshot of ORDER.deposit_mwk sent to Paychangu"
        string status "pending | expired | success | settled | failed | review"
        jsonb ids "ref, trace, receipt"
        jsonb bank_details "ours (receiving account) + payer (once paid)"
        int fee_mwk "nullable — Paychangu transaction_charges.amount as reported"
        string note "nullable — last problem, staff only"
        timestamp last_verified_at "nullable"
        timestamp finalized_at "nullable"
        timestamp created_at
    }
    BALANCE_PROOF {
        uuid id PK
        uuid order_id FK
        string image_url "Cloudflare R2"
        string status "pending | approved | declined"
        string note "nullable — admin note on approve or decline"
        timestamp reviewed_at "nullable"
        timestamp created_at
    }
    WISHLIST_ITEM {
        uuid user_id FK
        uuid product_id FK
    }
    REVIEW {
        uuid id PK
        uuid user_id FK
        uuid product_id FK
        uuid order_id FK "nullable — source order used to snapshot district"
        int rating
        string title
        string body
        string district "snapshotted at creation — see note"
        boolean verified_purchase
        boolean blocked "default false — hidden from public catalogue when true"
        timestamp created_at
    }
    WARRANTY_REGISTRATION {
        uuid id PK
        uuid user_id FK
        uuid order_id FK
        string serial_number
        date delivery_date "calendar date of ready_for_collection — set by the server"
        timestamp registered_at
    }
    DELIVERY_STATION {
        uuid id PK
        string district "unique — Lilongwe, Blantyre, Mzuzu, Mangochi. No Zomba"
        string address
        string phone
        string maps_url "Google Maps place or share URL for embed/link"
    }
```

#### Notes on fields added in this reconciliation pass

#### PRODUCT Merchandising Fields

`slug`, `description`, `highlights`, `featured`, `new_arrival` and `icon` were all present in the frontend's dummy data but missing from the v1.0 schema — the prototype was built before the SDD, so these are being folded in now rather than rebuilt. **`slug` is only the public product URL** (`/products/[slug]`). Category and bundle slugs are the same idea. A slug is not a sub-category and is not typed by the customer.

v1.1 briefly also folded in a prototype `sub_category` string (e.g. "Front Loader" vs "Top Loader") as a plain column rather than a normalized table. That dimension was **removed on 14 Sep 2026**. v1.4 **drops the leftover column** in the same catalogue migration. Do not add `sub_category` to APIs, admin CRUD, or the storefront. Load type and similar facts stay on the spec sheet (`specs`) or as highlight bullets.

v1.4 also **drops `compare_at_price_mwk`** (no strike-through / discount UI) and **`warranty_days`** (warranty is platform-wide — see [Warranty policy](#warranty-policy)). Admin create/edit product forms must not collect those fields.

`sku` is required and unique. **The server generates it on insert** (stable prefix + padded sequence, distinct from `ORDER.order_number`). Admin does not type SKU. Edit shows it read-only.

`BRAND` is a first-class table (admin CRUD already exists). **`PRODUCT.brand_id` is a foreign key** to `BRAND`. Do not store a free-text brand name on the product row. The add/edit product form loads brands from that table.

#### Catalogue types

Kanoka sells more than home appliances. **`CATALOGUE_TYPE`** is the top catalogue grouping. Seed exactly two rows: slug `home_appliance` (name **Home Appliances**) and slug `office` (name **Office**). Admin can create further types (name + slug). Do not hard-code the set as a closed enum in a way that blocks a third type; the two seeds are the starting data, not the limit.

`PRODUCT.type_id`, `CATEGORY.type_id`, and `BRAND.type_id` are required foreign keys. A product’s type must be the same as its category’s type and its brand’s type. The server rejects a mismatch.

Existing products, categories, and brands are backfilled to `home_appliance`. New ones choose a type in the admin form. Category and brand pickers on the product form list only rows of the selected type.

The showroom (`/products`) puts **type first**: Home Appliances and Office (plus any type admin adds later). Default selection is Home Appliances so the current catalogue stays visible. Category chips and the brand list show only rows for that type. Changing type clears the category and brand selection. `GET /api/products` accepts `?type=` (slug). Omitting it returns every type (admin stock still needs the full list, and can filter in the UI).

Homepage **Featured** and **New Arrival** rails list `home_appliance` products only. Office products are reached from the showroom Office filter. Bundles are not typed in v1.5 and stay on `/bundles`.

`icon` is validated at the application layer (e.g. a Zod enum) against a known set of frontend icon keys, rather than as a DB-level constraint, since adding a new icon shouldn't require a migration. `highlights` uses Postgres's native `text[]` array type rather than a child table, since these are simple ordered strings with no other attributes.

#### Catalogue images

Product and bundle photographs live on **Cloudflare R2** (`R2_PUBLIC_URL`, served through Next.js Image Optimization `avif`/`webp`). `PRODUCT.image_url` is the cover; `PRODUCT.image_urls` is the gallery (the cover is the first entry, up to five). `BUNDLE.image_url` is the photo on the home bundle cards, `/bundles`, the cart, and the admin bundle list. Admin product upload (`POST /api/upload`) writes the R2 URL onto the product. Products with no photo yet show the category icon until an admin upload sets one.

Those catalogue files are not served from the repo `public` folder. Department photos on the home category grid (Cookers, Microwaves, Refrigerators, Televisions, Washing Machines) stay in the codebase, as do the hero, the promo banner, and the logo.

#### Pre-Order Handling

The frontend's `StockStatus` type needs a `"Pre-Order"` state that can't be purely derived from `stock_count` alone — a `stock_count` of `0` is ambiguous between "genuinely out of stock" and "not arrived yet, but orderable." This is resolved with an explicit `is_preorder` boolean, admin-set per product (typically used ahead of a new arrival's stock landing). `stock_status` is then derived — recomputed on every write to `stock_count` or `is_preorder`, either in application logic or a Postgres generated column — using this precedence:

1. `stock_count > LOW_STOCK_THRESHOLD` (e.g. 4) → `"In Stock"`
2. `0 < stock_count <= LOW_STOCK_THRESHOLD` → `"Low Stock"`
3. `stock_count == 0 AND is_preorder = true` → `"Pre-Order"`
4. `stock_count == 0 AND is_preorder = false` → `"Out of Stock"`

Pre-order items remain purchasable (F18) — checkout does not block on `stock_count == 0` when `is_preorder = true`, only when the derived status is `"Out of Stock"`.

#### REVIEW District (Social-Proof) Field

The frontend shows a `district` per review (e.g. "Lilongwe") for localized social proof. The chosen approach is a **snapshot on write, not a live join**: when a verified-purchase review is created, `district` is copied from the associated `ORDER.district` at that moment (hence the nullable `order_id` FK on `REVIEW`, used only for this snapshot lineage, not for display). Two reasons this beats joining live to `USER`: (1) a customer's district can change over time, and a review should reflect *where the reviewed delivery actually went*, not the user's current profile; (2) product pages list reviews frequently and read-heavily — a stored string avoids an extra join on every catalogue read, which matters more here than the minor denormalization cost.

#### Order Status Reconciliation

v1.1 unified the prototype labels and the v1.0 backend enum on `awaiting_payment | processing | dispatched | delivered | payment_failed`. **v1.2 replaces that fulfilment vocabulary** with the import stages below. Do not keep both enums. Existing rows are migrated once, to the nearest new stage, in the 13.0 implementation.

#### Order stages and deposit

Checkout creates the order at `order_pending` (**Order Pending**) automatically. The customer pays **25% of `total_mwk`** by Paychangu Direct Charge and nothing else at checkout. `deposit_mwk = round(total_mwk × 0.25)` using half-up rounding to whole kwacha; `balance_mwk = total_mwk − deposit_mwk` (the remaining 75%), so the two amounts always sum to the total. The deposit charge amount is `deposit_mwk` only.

Pre-fulfilment / exception order state: `order_pending` (**Order Pending**) is the generic order stage shown on both the customer dashboard and admin orders whenever `PAYMENT.status` is not `success` or `settled`. Fulfilment stages (`deposit_paid` onward) are locked until `PAYMENT.status` is `success` or `settled`.

Canonical fulfilment stages, in order:

| # | Stored value | Customer label | Who moves it |
|---|---|---|---|
| 1 | `order_pending` | Order Pending | System, when the order row is created (stays here if deposit payment fails/expires) |
| 2 | `deposit_paid` | Deposit paid successfully | Verified Direct Charge success on time (status poll, webhook nudge, traffic sweep, or daily cron sweep), or admin payment override to `success` |
| 3 | `awaiting_preparation` | Order awaiting preparation | Admin. Leave this stage when the goods are dispatched from Takealot |
| 4 | `warehouse_awaiting_shipping` | International warehouse awaiting shipping | Admin, once Takealot has dispatched |
| 5 | `estimated_arrival` | Estimated arrival | Admin, when the international warehouse **departs**. Set `shipped_at` if empty, and `estimated_ready_at` to **3 to 4 days** after `shipped_at` (default 4 days; admin may overwrite within that window). Do not show an arrival date before this stage |
| 6 | `customs_clearance` | Customs clearance processing | Admin |
| 7 | `awaiting_balance` | Awaiting payment, ready for collection | Admin. The customer uploads proof of payment for `balance_mwk`. Admin reviews that proof |
| 8 | `ready_for_collection` | Ready for collection | Admin **Update**, only when the latest proof is `approved`, together with a pickup photo. **Edit** may set this stage without approval. The customer sees that photo on the order |

`review` remains an exception state for late/mismatched deposits. A Paychangu `failed` result is **final**: `PAYMENT.status = failed` while `ORDER.status` stays `order_pending` (no stock decrement, no reopen). Ending the customer’s wait (cancel, or the 5-minute mobile / 10-minute bank window) sets `PAYMENT.status = expired` and leaves `ORDER.status = order_pending`; the order is not reopened on the same payment row (`UNIQUE (order_id)` — resuming the same payable is excluded initially, so trying again starts a new order). A late verified success (completed after the window + 30s grace, or after the order was closed/failed/expired) sets `PAYMENT.status = success` and moves the order to `review` for manual staff review.

Admin order actions, per order, are **Edit**, **Update**, and **Delete** (with fulfilment stage selection gated on `PAYMENT.status IN ('success', 'settled')`):

- **Edit** also includes an **Unlock order stages** action when `PAYMENT.status` is not `success` or `settled` (for payments that do not reflect as `success` in Paychangu, such as offline cash or direct bank transfers). Triggering it prompts for an optional `deposit_paid_at` timestamp (defaulting to current server time if blank), sets `PAYMENT.status = settled` and `PAYMENT.method = 'manual'` (preserving the existing `chargeId` so the original channel remains visible, or inserting a `manual-...` payment row if none exists), appends a `PAYMENT_STATUS_EVENT` audit row, moves pre-deposit orders to `deposit_paid` with that timestamp, and decrements product stock once (guarded by `!deposit_paid_at` to prevent double deduction). Once `settled`, it cannot be toggled back off. `settled` can only be set via this action.

- **Update** offers only canonical stages **after** the current one. **Ready for collection** is shown and **disabled** until the latest `BALANCE_PROOF` for that order is `approved`. Other later stages stay selectable. Entering `estimated_arrival` still sets `shipped_at` when empty and `estimated_ready_at` to 3–4 days after `shipped_at` (default 4). Entering `ready_for_collection` still requires `collection_image_url`.
- **Edit** can rewrite the customer-visible `message` on the **current** stage event without changing the stage, and can set the order to **any** canonical stage, including the last stage from the first and including a step backward. That overwrite is allowed when the proof is missing, pending, or declined. A stage change appends a new `ORDER_STATUS_EVENT` (`source = admin`) and does not delete earlier events. If Edit sets `ready_for_collection` without an approved proof, the proof is **not** marked approved, the customer does not see an approved message (they see Ready for collection), and the timeline shows that the proof was not approved.
- **Delete** removes the order.

Each stage change appends an `ORDER_STATUS_EVENT` with `occurred_at` (server time). System-created `submitted` and payment-driven `deposit_paid` / `payment_failed` also append events (`source = system` or `payment`). The optional `message` is shown on the admin and customer timelines next to that stage. Free-text stage names are not allowed. Stage 8 requires `collection_image_url` (admin upload to Cloudflare R2). The photo is how the customer is told they can collect; a Resend message that links to it remains the email follow-up in [Open Items](#open-items).

A verified on-time deposit success records `PAYMENT.status = success`, sets `deposit_paid` and `deposit_paid_at` when the current stage is `submitted`, decrements stock in that same statement, and is idempotent on the charge id (`PAYMENT.id`). If admin has already moved the order past `deposit_paid`, a later success records the payment and does not pull the stage backward. A **late** verified success (after the window + 30s grace, or on a closed/failed order) records `PAYMENT.status = success` and sets `ORDER.status = review` for manual staff review (`lateSuccess: "review"`). A success whose amount is not `deposit_mwk` (or unexpected currency) sets `PAYMENT.status = review` and `ORDER.status = review` and does not move the order to `deposit_paid`. There is **no balance Direct Charge**. The remaining 75% balance is handled outside Paychangu via independent bank transfer and a proof-of-payment image (see [Balance proof of payment](#balance-proof-of-payment)). The status poll, the webhook nudge, the traffic sweep, and the daily cron sweep all call this same settle path. None of them trusts the browser or the initialize response. Stock is still taken only on an on-time verified success. A `pending` deposit does not reserve stock, so the guide’s “held slot” rule is not used.

#### Balance proof of payment

At `awaiting_balance` the customer uploads one image of proof that they paid `balance_mwk`. The file goes to Cloudflare R2. The row is `BALANCE_PROOF` with `status = pending`. A declined proof may be replaced by a new upload, which becomes the latest proof and is `pending` again.

While the latest proof is `pending`, the admin order **status** control reads **Review POP** instead of the stage badge. Opening it shows the stage timestamps **and** the proof image, with **Approve** and **Decline**. Each action may include an optional note stored on that proof (`note`, `reviewed_at`). Approval and decline are visible on the customer order, including the note when one was saved.

**Update** to `ready_for_collection` is rejected unless the latest proof is `approved`. **Edit** is not subject to that check. If the order reaches `ready_for_collection` without approval, the customer timeline still shows the proof as not approved (pending, declined, or never submitted) and does not show an approved message.

The remaining balance stays a proof-of-payment image. `POST /api/orders/[id]/balance` is not the collection gate. New `PAYMENT` rows are deposit charges only. Do not insert `kind = balance`.

Warranty registration is allowed once the order is `ready_for_collection`. Verified-purchase reviews are allowed only from an order at `ready_for_collection` that contains that product. Both are refused for every earlier stage and for `payment_failed`.

#### Order numbers and tracking

`ORDER.id` stays a UUID for FKs and API paths. Customers and admin **see and search** `order_number`: prefix `KA` plus a zero-padded five-digit sequence, e.g. `KA00006` (the old `KAH` prefix with the `H` removed; the five digits stay). Numbers are assigned at insert from a Postgres sequence and never reused. Warranty lookup accepts `order_number` (and may still accept the UUID). The charge id is not this number. The customer quotes `order_number`.

`GET /api/orders` returns a **summary**: `order_number`, `created_at`, district, item count, totals, current status, and (only from `estimated_arrival` onward) `estimated_ready_at`. It does not list line items.

`GET /api/orders/[id]` (UUID or `order_number`) is the full view: lines (name, qty, unit price), depot (address, phone, maps), deposit payments, pickup photo when present, the latest balance proof (image, status, note) when one exists, and `events[]` (`status`, `message`, `occurred_at`, `source`) so both `/orders/[id]` and admin fulfilment can show **when** each stage happened and any stage message.

The customer `/orders` page is a compact list that links into that detail. It must not be a wide table of every column plus truncated UUIDs.

#### Warranty policy

Two rules, both stated on `/warranty`:

1. **First 5 days — technical inspection.** Applies to **every product on an order**, with or without registration. The customer should report technical problems within five days of collection. This is copy and process, not a separate table.
2. **3-month technical warranty — registration only.** Registering a serial on a `ready_for_collection` order opts **that unit** into a 3-month warranty for **technical issues only**. Physical damage is not covered. Registration is not required for the 5-day inspection.

There is no per-SKU `warranty_days`. Product admin must not collect a warranty length.

The order selector on `/warranty` lists only the customer’s orders at `ready_for_collection`. Earlier stages are omitted. A serial is still required for each unit; registration is refused without one.

`WARRANTY_REGISTRATION.delivery_date` is the calendar date of the earliest `ORDER_STATUS_EVENT` with `status = ready_for_collection` for that order. `POST /api/warranty` sets it. The client does not send a date, and `/warranty` has no delivery-date field (the page may show that date as read-only once an order is selected). If that event is missing, registration is refused.

Cover runs for three calendar months from that collection date (the same day-of-month, or the last day of the target month when that day does not exist). The Account **Warranties** area lists every registration for the signed-in customer: product, serial, order number, collection date, and whole days remaining until the cover end date (for example “48 days remaining”). On the end date the label is “Expires today”. After that date the row stays visible as “Expired”. A **Register warranty** control on Account still opens `/warranty`.

Admin warranty list (F15) shows customer, order number, product, serial, collection date, and registered-at. It does not show the order’s current stage.

#### Admin customers and reviews

Admin **Customers** (`/dashboard/customers`) lists customer accounts (not the admin login). Opening a customer shows that person’s orders, warranty registrations, and reviews.

`REVIEW.blocked` defaults to false. Public `GET /api/reviews` and the product page omit blocked rows. Admin can block or unblock from the customer’s review list. Blocking does not delete the row. The author is not notified in v1.5.

#### Delivery stations, estimates, and fees

Collection stations (seed and admin truth):

| District | Address |
|---|---|
| Blantyre | Clock Tower Mall |
| Lilongwe | Grand Business Park |
| Mzuzu | Clock Tower Mall |
| Mangochi | Bus Station |

**No Zomba.** District enums, signup, cart, seed, copy, and legal pages use these four only. Delete the Zomba station row when migrating.

Each station stores `maps_url` (Google Maps place or share link). `/delivery` and depot cards **embed or link** that map. Admin can edit the URL.

**Arrival estimate:** do not show a delivery/collection date on cart, checkout, or the order list before stage 5. When admin sets `estimated_arrival` (goods have left the international warehouse), set `estimated_ready_at` to 3–4 days after `shipped_at` and show that date on order detail (and optionally as a single field on the summary). The prototype MWK 25,000 “delivery estimate” is **removed**.

**Fees:** Collection at the four stations has **no delivery fee**. Delivery to a **specific address** (outside those stations) can be arranged with Kanoka — prices and fees **vary by destination** and are confirmed in that discussion, not as a fixed MWK figure on the storefront. Cart and checkout show **no shipping line** and no invented fee amount. Tell customers this with **minimal copy** (primary place: `/delivery`; a short note on cart/checkout is optional): station collection is free; ask if they need delivery elsewhere. Do not publish a fee table in v1.

#### Pre-launch commerce wipe

The storefront is not in production. Before the v1.4 schema is treated as live, **delete customer commerce data**: customer `USER` rows (keep the single admin), `ORDER` / `ORDER_ITEM` / `PAYMENT` / `ORDER_STATUS_EVENT`, `CART_ITEM`, `WISHLIST_ITEM`, `REVIEW`, `WARRANTY_REGISTRATION`. Do not delete catalogue (`PRODUCT`, `BRAND`, `CATEGORY`, `BUNDLE`) or delivery stations except the Zomba removal above. Also remove matching Neon Auth customer accounts so they cannot re-upsert a wiped app user. Reset the order-number sequence so the first new order can be `KA00001`.

#### Direct Charge payments

Field reference: `Docs/Direct Charge X.md`. This subsection is how that guide sits on Kanoka (`lib/payments-config.ts`). It does not change import stages or the 75% balance proof. Warranty and review eligibility stay `ready_for_collection` only. **Only the 25% deposit is a Paychangu charge.** The amount is always the order’s `deposit_mwk` (custom mode, stored on `PAYMENT.amount` when the charge starts). Customer names and email addresses are required and retrieved from their logged-in accounts (`users`).

Kanoka does not redirect to Paychangu. After `POST /api/checkout` creates the `submitted` order, the customer pays the 25% deposit on Kanoka’s screen. They choose **Airtel Money**, **TNM Mpamba**, or **bank transfer**. The payable reference (`order_number`, e.g. `KA00006`) is displayed on **every payment screen** (waiting, confirmed, failed, expired, cancelled, and generic start error).

Mobile money: the number is normalised in one helper. `09` is Airtel Money (`airtel_money`), `08` is TNM Mpamba (`tnm_mpamba`). The prefix must match the operator sent to Paychangu. The customer waits **5 minutes** for the PIN prompt on their phone. Kanoka never sees the PIN.

Bank transfer: there is no phone number. Paychangu returns a one-off account. The screen shows the bank, account name, account number, the exact `deposit_mwk`, and the order number `KA#####`, with a **10-minute** countdown from the server’s `payment_expires_at`. A “Verify Payment” / “I’ve paid” button only triggers a check. Cancel closes Kanoka’s wait. It cannot recall the account Paychangu already issued.

Each order has **one** corresponding `PAYMENT` row (`UNIQUE (order_id)`). Optional extras — **resuming the same payable** and **auto-cleaning old records** — are excluded initially.

The charge id is generated by Kanoka and is `PAYMENT.id`: `airtel-`, `tnm-`, or `bank-`, plus 10 lowercase characters from an alphabet with no look-alike characters. It is saved **before** Paychangu is called. A collision retries a new id. Customers never see it. A reused id is a start failure, stored in `note`, and the customer sees a generic message.

Payment status is `pending`, `expired`, `success`, `settled`, `failed`, or `review`. `expired` means Kanoka stopped waiting. It does **not** mean checking stopped. Open rows (`pending` and `expired`) keep being verified for **48 hours** (`trackHours: 48`, per Level 2 daily-cron guidance) after `created_at`. Paychangu `success` is stored as `success`. Paychangu `pending` stays `pending`. A provider decline is **final** (`failedPayments: "final"`): `PAYMENT.status = failed` while `ORDER.status` stays `order_pending`; failed payments are not reopened. A verified success in a currency other than `MK` or `MWK`, or for an amount other than `PAYMENT.amount` / `deposit_mwk`, sets `review` and does not fulfill. A later failure does not undo a `success`. Every manual admin payment status change (including unlocking stages to `settled`) requires/records a `PAYMENT_STATUS_EVENT` audit entry (`previous_status`, `new_status`, `source`, `changed_by_user_id`, `changed_by_name`, `note`, `occurred_at`).

`bank_details` follows `Direct Charge X.md` (`{ ours, payer }`): `ours` (`bank`, `name`, `number`) is saved when a bank charge is accepted because Paychangu stops returning that account once paid. When a bank transfer verifies as paid, `payer` (`bank`, `name`, `number`) is filled in from the verify response. `payer` fields are personal data for admin and manual refunds and are never shown publicly.

`fee_mwk` stores `transaction_charges.amount` as an integer number of kwacha whenever Paychangu returns it, including on a failed charge. It is a snapshot and is not recomputed from a rate card.

`ids` stores `ref` and `trace` from the start response, and `receipt` from a successful verify (the operator transaction id, or the bank receipt number). `note` is the last problem, for staff. Customers never see Paychangu’s messages.

The initialize response is not a payment result. Mobile money is verified at `GET /mobile-money/payments/{chargeId}/verify`. A bank transfer is verified at `GET /direct-charge/transactions/{chargeId}/details`. An error (timeout, 5xx, 429) changes nothing. The server enforces `pageCheckGapMs()` per charge (15 seconds when `webhooks: "nudge_with_polling"` is active; 5 seconds when `none`).

The countdown uses `payment_expires_at`, not a browser timer. Cancel runs one last verify first. If that verify is a matching on-time success, the deposit is fulfilled and the route answers `already_paid`. Otherwise the payment becomes `expired` and stays in the 48-hour check set.

Scheduling is **Level 2**:
1. **Customer polling** while the payment screen is open.
2. **Traffic-based sweeps**: after a deposit start or status response is sent, `after(() => reconcile(3))` checks up to three other open charges, and admin has **Sweep now**.
3. **One scheduled daily sweep**: `GET /api/cron/reconcile` (protected by `CRON_SECRET`, triggered once daily by **`cron-job.org`** — `vercel.json` stays without Vercel Crons) sweeps all due open charges (`trackHours: 48`).
4. **Daily comparison**: a named staff member uses the **Staff Payments dashboard** (`/dashboard/payments`) to look up payments, view a day's transactions, check Paychangu on demand, and compare today’s Paychangu dashboard transactions against Kanoka daily.

A **late successful payment** (completed after the window + 30s grace, or after the order was expired/cancelled/failed) records `PAYMENT.status = success` and moves the order to `review` (`lateSuccess: "review"`) for manual staff review. Order statuses `refund` and `refunded` are not added in v1.7; staff handle any refund or honouring decision manually from `review` (confirming to `deposit_paid` with stock decrement, or closing after a manual refund). Admin `/dashboard/orders` provides a quick filter/badge for `review` and `payment_failed` orders.

**Webhooks** use **nudge-and-polling-fallback** (`webhooks: "nudge_with_polling"`) once registered in the Paychangu dashboard (and `webhooks: "none"` until then): `POST /api/webhooks/paychangu` verifies the `Signature` header, answers `200` quickly, and runs `after(() => settle(chargeId))` to re-verify with Paychangu and settle. It never trusts `status` in the webhook body. **Alerts remain disabled** (`alerts: { console: false, notify: false }` — `ALERT_WEBHOOK_URL` is not used; staff inspect the database/dashboard directly).

`PAYCHANGU_SECRET_KEY` and `PAYCHANGU_WEBHOOK_SECRET` are required Paychangu secrets, and `CRON_SECRET` protects the daily cron sweep. `PAYCHANGU_PUBLIC_KEY` and a payment return URL are not used. A bad secret key is checked by asking for a charge that does not exist: 404 means the key works, 403 means it does not.

`DELIVERY_STATION` remains the customer's collection district. These stages describe the import path (Takealot → international warehouse → customs → collection). They do not add a new depot table.

#### DELIVERY_STATION Entity

Depots are first-class rows so admin can change address, phone, and Google Maps URL without a deploy. `ORDER.delivery_station_id` is the **collection station** for the customer's district at checkout. Order tracking shows that address, phone, and map — not a door-to-door lead-time string. `lead_time` is dropped from the contract. There is no fifth station.



### 5. API Structure (REST, Next.js Route Handlers)

| Route | Method | Purpose | Auth |
|---|---|---|---|
| `/api/products` | GET | List/filter products — supports `?category=`, `?brand=`, `?type=` (catalogue-type slug), `?featured=true`, `?newArrival=true`. No `?subCategory=` | Public |
| `/api/products/[slug]` | GET | Product detail, resolved by slug (matches frontend routing) | Public |
| `/api/products` | POST | Create product. Server generates `sku` and `slug` (slug from name if omitted). Requires `type_id` that matches the chosen category and brand. Brand must be an existing `BRAND` id. No compare-at, warranty days, or sub-category | Admin |
| `/api/products/[id]` | PATCH, DELETE | Admin edit / delete. `sku` is not writable. Brand is `brand_id`. Type must still match category and brand | Admin |
| `/api/products/[id]/stock` | PATCH | Adjust `stock_count` / toggle `is_preorder`; `stock_status` recomputed server-side | Admin |
| `/api/bundles` | GET, POST | List / create bundles (incl. `tagline`, `icon`) | GET public, POST admin |
| `/api/cart` | GET, POST, PATCH, DELETE | Cart operations (pre-order items allowed) | Customer |
| `/api/wishlist` | GET, POST, DELETE | Wishlist operations | Customer |
| `/api/checkout` | POST | Create order at `order_pending` with `deposit_mwk` / `balance_mwk`. Does not call Paychangu and does not return a redirect URL | Customer |
| `/api/paychangu/operators` | GET | Mobile-money operators for the checkout screen (`name`, `ref_id`, `short_code`). The secret key stays on the server | Customer |
| `/api/orders/[id]/deposit` | POST | Start a deposit Direct Charge (25% `deposit_mwk`). Body is either mobile money (`mobile`) or `method: bank_transfer`. Customer name and email are retrieved from the logged-in account. Inserts `PAYMENT` (`UNIQUE (order_id)`) before calling Paychangu. Allowed only when status is `order_pending` (or legacy `submitted`) and no `PAYMENT` row exists yet for that order (1:1; resume excluded initially) | Customer (own order) |
| `/api/orders/[id]/deposit/cancel` | POST | One last verify, then either fulfill (if on time), move to `review` (if late), or mark the open deposit `expired` | Customer (own order) |
| `/api/orders/[id]/balance-proof` | POST | Upload a proof-of-payment image for the remaining 75% `balance_mwk` to Cloudflare R2 and insert `BALANCE_PROOF` as `pending`. Allowed only while status is `awaiting_balance`. A new upload after `declined` becomes the latest proof | Customer (own order) |
| `/api/orders/[id]/balance-proof` | PATCH | Approve or decline the latest proof. Optional `note`. Admin only | Admin |
| `/api/payments/[chargeId]/status` | GET | Poll. Verifies that deposit charge (mobile-money or bank endpoint), enforces `pageCheckGapMs()` (15s with nudge webhook, 5s without), then settles. After the response, checks up to three other open charges (`after`) | Customer (own order) |
| `/api/orders` | GET | List own orders as **summaries** (customer) / all orders (admin). Include `order_number` and current status; omit line items | Customer / Admin |
| `/api/orders/[id]` | GET, PATCH | Full order (UUID or `order_number`). GET includes lines, depot+maps, deposit payments, latest balance proof, `events[]` with timestamps and `message`. PATCH = admin only. Body distinguishes **Update** (later stage only; `ready_for_collection` requires an `approved` proof and a pickup photo) from **Edit** (optional current-stage `message`, and/or any canonical stage, including when the proof is not approved). Records `ORDER_STATUS_EVENT`. See [Order stages and deposit](#order-stages-and-deposit) | Customer read own / Admin update |
| `/api/catalogue-types` | GET, POST | List types / create a type (`name`, `slug`) | GET public, POST admin |
| `/api/customers` | GET | List customer accounts | Admin |
| `/api/customers/[id]` | GET | That customer’s orders, warranties, and reviews | Admin |
| `/api/reviews/[id]` | PATCH | Set `blocked` true or false | Admin |
| `/api/webhooks/paychangu` | POST | **Deposit** nudge webhook (`nudge_with_polling`). Verifies the `Signature` header, answers `200` quickly, and runs `after(() => settle(chargeId))` to re-verify and apply [Direct Charge payments](#direct-charge-payments). Does not trust the body status. Not used for the remaining 75% balance | Verified via signature, not user auth |
| `/api/cron/reconcile` | GET | Level 2 daily scheduled sweep, protected by `CRON_SECRET` (`Authorization: Bearer`). Re-verifies open deposit charges (`pending` or `expired`, created within 48 hours) with `settle` | `CRON_SECRET` bearer |
| `/api/admin/payments/sweep` | POST | Admin sweep endpoint. Re-verifies open deposit charges (`pending` or `expired`, created within 48 hours) with the same settle path | Admin |
| `/api/admin/payments/[chargeId]/status` | PATCH | Admin manual payment status override (`pending`, `success`, `failed`, `expired`, `review`) with mandatory `note` written to `PAYMENT_STATUS_EVENT` audit trail | Admin |
| `/api/admin/orders/[id]/unlock-stages` | POST | Admin **Edit order** action to mark `PAYMENT.status = settled` and `method = 'manual'` (creating a `manual-...` row if none exists), advance pre-deposit orders to `deposit_paid` with an optional `deposit_paid_at` timestamp (defaulting to now), and deduct stock once (`!deposit_paid_at`). One-way (cannot be toggled off) | Admin |
| `/api/warranty` | POST | Register a serial on the caller’s `ready_for_collection` order. Server sets `delivery_date` from that order’s collection event. The client does not send a date | Customer |
| `/api/account/warranties` | GET | The caller’s registrations with collection date, cover end, and days remaining (Account Warranties) | Customer |
| `/api/reviews` | GET, POST | List/submit reviews — `district` snapshotted server-side from a `ready_for_collection` source order, not client-supplied. Public GET omits `blocked` rows | GET public, POST customer |
| `/api/account/reviews` | GET | Products on the caller's `ready_for_collection` orders that are not yet reviewed (Account Reviews card) | Customer |
| `/api/upload` | POST | Upload product, brand, bundle, or collection image to Cloudflare R2 | Admin |
| `/api/delivery-stations` | GET | List depots (district, address, phone, `maps_url`) | Public |
| `/api/delivery-stations` | POST, PATCH | Admin manage depot info including Google Maps URL | Admin |

#### Public legal pages (F20)

These are App Router pages, not REST endpoints. They ship with the Next.js frontend, are public (no session), and must stay reachable at stable paths on the production host (`appliances.kanokagroup.com` once DNS is live):

| Path | Page | Linked from |
|---|---|---|
| `/privacy` | Privacy Policy | Footer, signup, cart, sibling link on `/terms` |
| `/terms` | Terms of Sale | Footer, signup, cart, sibling link on `/privacy` |

No dedicated legal CMS in v1 — copy lives in the app. Updating the policy is a code change and deploy. Admin dashboard does not need these pages.

### 6. Deployment Architecture

```mermaid
flowchart TD
    DEV[Solo Dev — local machine] -->|git push| GH[GitHub Repository]
    GH -->|auto-deploy on push| VERCEL[Vercel Project]
    VERCEL --> PROD[Production — kanoka domain]
    VERCEL --> PREVIEW[Preview Deployments — per PR/branch]
    VERCEL <--> NEON[(Neon Postgres + Neon Auth)]
    VERCEL <--> R2[Cloudflare R2 Storage]
    VERCEL <--> PAYCHANGU[Paychangu API]
    VERCEL <--> RESEND[Resend API]
```

---

## S — Scale the System (Capacity Planning & Traffic Model)

> **Explicit assumption:** this is a single-business e-commerce platform run by a solo developer, not a high-growth startup. The design below is intentionally scoped to hundreds–low thousands of daily requests, not millions. Re-visit this section (sharding, read replicas, dedicated caching layer, queues) only once real traffic data justifies it — building for hypothetical scale now would waste solo-dev time better spent on features.

### 1. Traffic Estimation

- **Daily Active Users:** tens to low hundreds at launch
- **Peak RPS:** well under 10 req/s even during a promotional spike
- **Burst traffic:** possible around bundle promotions on social media — Vercel's serverless functions auto-scale per request, so this is absorbed without any manual intervention
- **Upload/download sizes:** product images, bundle photos, one pickup photo per order (admin-uploaded), and a customer balance-proof image (via Cloudflare R2 + Next.js Image Optimization). Department, hero, banner, and logo files stay in the repo. The admin sidebar logo is `public/Icon Logo.png`.
- **Read/write ratio:** heavily read-dominant (browsing catalogue) with occasional writes (checkout, review, warranty registration)

### 2. Capacity Planning

- **Compute:** Vercel serverless functions — no provisioning needed, scales to zero when idle
- **Database capacity:** Neon's smallest/free-to-low compute tier is more than sufficient for tens of SKUs and low order volume; Neon autoscaling handles occasional spikes
- **Cache:** none required in v1 — Next.js built-in caching (static generation for product pages, revalidation on stock change) covers this at current scale
- **Storage throughput:** trivial — a few hundred product images at most
- **Network bandwidth:** trivial at this traffic level; Vercel's CDN handles static asset delivery globally

### 3. Scalability Design (v1 posture)

- **Horizontal scaling:** automatic and free via Vercel serverless — no action needed
- **Vertical scaling:** Neon compute size can be bumped from the dashboard if ever needed — no code change required
- **Database sharding / partitioning:** **not needed at this scale** — explicitly deferred
- **Read replicas:** **not needed at this scale** — Neon supports adding them later without a schema change if read load ever becomes a bottleneck
- **CDN caching:** handled automatically by Vercel's edge network for static assets and cached pages
- **API gateway throttling / rate limiting:** basic rate limiting on `/api/checkout`, `/api/orders/[id]/deposit`, `/api/orders/[id]/deposit/cancel`, `/api/orders/[id]/balance-proof`, `/api/payments/[chargeId]/status`, `/api/paychangu/operators`, `/api/admin/payments/sweep`, and `/api/webhooks/paychangu` — lightweight middleware-based limiter, not a dedicated gateway. Paychangu itself is also limited: the server enforces `pageCheckGapMs()` per charge (15s when `nudge_with_polling` webhooks are active, 5s otherwise)

### 4. Bottleneck Identification

At current scale, the realistic bottleneck is not infrastructure — it's **data correctness under concurrency**: two admins editing stock at once, or the status poll, the webhook nudge, the traffic sweep, and the daily cron sweep all observing the same charge. Fulfillment is **idempotent** (keyed on the charge id) rather than trusting which path arrives first. Revisit this section once real usage data exists; today it would be premature to optimize for a database or network bottleneck that traffic doesn't come close to triggering.

---

## T — Tradeoffs (Technology & Architecture Decisions)

| Decision | Choice | Why |
|---|---|---|
| Frontend | Next.js (App Router) + React + TypeScript + Tailwind CSS | Already built as v1 frontend demo; matches solo-dev skillset |
| Backend | Next.js Route Handlers (same repo/deployment as frontend) | Monolith is the right call for solo-dev velocity — no separate backend service to operate, deploy, or pay for |
| Database | Postgres via **Neon** | Relational data (orders, stock, users, reviews) has real relationships and needs transactional integrity (e.g. stock decrement + order creation) — SQL is the better fit over NoSQL here |
| ORM | Drizzle ORM (recommended) | Lightweight, edge/serverless-friendly, low cold-start overhead on Vercel functions — Prisma is a valid alternative if the dev prefers its DX, noted as an open choice |
| Auth | **Neon Auth** (built on Stack Auth) — email/password + social login | Ships auth + user table integrated directly with the Neon database, avoiding a separate auth vendor and separate user sync problem |
| API Protocol | REST via Route Handlers | Simplest option for a solo dev; GraphQL/gRPC would add complexity with no benefit at this scale |
| Payments | **Paychangu — Direct Charge** for the **25% deposit** (`deposit_mwk`), by Airtel Money, TNM Mpamba, or bank transfer, on Kanoka’s screen. The **remaining 75% balance** is an independent bank transfer with customer-uploaded proof of payment that admin approves or declines before the order can be updated to ready for collection. Each order has one `PAYMENT` row (`1:1`, PK is charge id, `amount` snapshot). The reported Paychangu fee is stored on that row. A paid bank transfer stores `ours` and `payer` on `bank_details` | The browser never decides that a deposit is paid. Cards stay out (see [Open Items](#open-items)). Level 2 scheduling (customer polling + traffic sweeps + daily cron + daily dashboard comparison) and `nudge_with_polling` webhooks cover unwatched charges; late successes go to `review`; failed payments are final |
| Real-time strategy | **SWR polling** (not WebSockets/SSE) | Solves the exact problem the dev flagged (order/stock status not reflecting live) with a simple, well-understood pattern — no persistent connection infrastructure to operate. WebSockets would be over-engineering at this scale and adds real operational cost on serverless (connection state doesn't fit the model well) |
| Image storage | **Cloudflare R2** + Next.js Image Optimization | Zero egress fees on public reads, S3-compatible uploads via `@aws-sdk/client-s3`, and compressed `avif`/`webp` delivery cached by Vercel CDN |
| Email | **Resend** | Modern, developer-friendly transactional email API; specific trigger events to be defined (see Open Items) |
| Deployment | **Vercel** | Zero-config Next.js hosting, automatic preview deployments per PR, generous free tier |
| Version control | Git + GitHub | Standard; GitHub → Vercel integration gives CI/CD "for free" |

### Cache Strategy
No dedicated cache layer (Redis) in v1 — Next.js's built-in data cache + SWR client-side revalidation is sufficient at current traffic. Revisit if/when read load grows materially.

### Consistency
Strong consistency preferred over eventual consistency for stock counts and order status — Postgres transactions handle this correctly by default; this is more important than raw latency at this scale.

---

## E — Execution Plan (DevOps, Hosting, Domains, CI/CD)

### Hosting Plan
- **Frontend + Backend:** Vercel (single Next.js deployment)
- **Database + Auth:** Neon (project already created, Neon Auth already enabled)
- **Object storage:** Cloudflare R2 (`appliances` bucket)

### Domain & DNS
- Domain purchase and ownership: **client's responsibility** (Kanoka Group), per commercial agreement
- DNS: client points their domain's A/CNAME records at Vercel once purchased; MidasCreed configures the domain inside the Vercel project once access is granted

### CI/CD Pipeline
- **GitHub → Vercel** native integration:
  - Push to a feature branch → Vercel preview deployment (shareable link for client review)
  - Merge to `main` → automatic production deployment
- No separate staging environment in v1 — preview deployments serve that purpose at this scale
- Database migrations run via Drizzle/Prisma migration command as a manual step before merging schema changes (Neon's branching feature can be used to test migrations on a branch database before applying to production — worth adopting once schema changes become frequent)

### Infrastructure as Code
Not used in v1 — nothing to codify beyond what Vercel/Neon project settings already capture in their dashboards. Revisit only if infrastructure complexity grows meaningfully.

### Security
- Secrets (`PAYCHANGU_SECRET_KEY`, `PAYCHANGU_WEBHOOK_SECRET`, `CRON_SECRET`, Resend API key, Neon connection string) stored as **Vercel environment variables**, never committed to Git. `PAYCHANGU_PUBLIC_KEY` is not a payment secret. `ALERT_WEBHOOK_URL` is not used (alerts disabled)
- Paychangu webhook requests verified via the `Signature` header, then re-verified against Paychangu, before being trusted
- Admin routes protected by role check against Neon Auth session (`role: admin`)
- HTTPS enforced by default on Vercel
- Basic rate limiting on public mutation endpoints (checkout, review submission) to reduce abuse risk

---

## R — Resilience (Reliability Engineering & Observability)

> Kept intentionally lightweight for v1 — full chaos engineering, multi-AZ failover design, and formal SLOs are **enterprise-scale concerns not applicable to a solo-dev / single-business system on managed platforms**. What follows is the right-sized version.

### Reliability
- Vercel and Neon both handle their own infrastructure-level failover — nothing for the solo dev to build here
- **Idempotent fulfillment** for Paychangu (keyed on charge id) so a poll, a retried webhook nudge, a traffic sweep, and the daily cron sweep never double-fulfill an order. The initialize call is not treated as success or failure. A failed verify does not expire or fail the payment
- Unwatched charges are re-checked via Level 2 scheduling: traffic sweeps (`after`), admin Sweep now, and one daily scheduled cron (`GET /api/cron/reconcile`) for 48 hours after the charge is created (`trackHours: 48`), backed by a daily human comparison against the Paychangu dashboard
- Retry/backoff on outbound calls to Paychangu (operators, initialize, verify) and Resend — simple retry wrapper, not a full circuit breaker at this scale. A 403 on the secret key is not retried

### Observability
- Vercel's built-in request logs and analytics
- Neon's built-in query/connection monitoring dashboard
- No dedicated APM/tracing tool in v1 (e.g. Sentry, Datadog) — worth adding once the system has paying customers depending on uptime, noted as a future item

### Disaster Recovery
- **Database:** Neon automatic backups + point-in-time restore (no custom backup scripting needed)
- **Application:** stateless — recovery is redeploying from the last good Git commit via Vercel
- No formal RTO/RPO targets set in v1; Neon's point-in-time restore capability is the de facto recovery mechanism

### Chaos Engineering
Not applicable at this stage — explicitly deferred.

---

## Open Items

- [ ] Define the exact Resend email trigger events (order confirmation, warranty registration, admin low-stock alert, etc.)
- [ ] Decide ORM: Drizzle (recommended) vs Prisma
- [ ] Confirm which social login providers to enable in Neon Auth (Google is the obvious default for Malawi)
- [ ] Define rate-limit thresholds for public endpoints
- [ ] Decide whether the AI Shopping Assistant stays rule-based or moves to a live LLM integration in a future version
- [x] Order status vocabulary — closed by v1.2. Implement the stages in [Order stages and deposit](#order-stages-and-deposit), not the retired `awaiting_payment | processing | dispatched | delivered` set (`payment_failed` remains for a failed deposit)
- [x] Balance collection — closed by v1.5. The remaining balance is an uploaded proof of payment, not a second Direct Charge. `POST /api/orders/[id]/balance` is not the collection gate
- [ ] Resend (or in-app only for v1) when a pickup photo is attached at `ready_for_collection` — the photo on the order page is required either way
- [ ] Decide the `LOW_STOCK_THRESHOLD` value used to derive `"Low Stock"` (proposed default: 4, matching the current frontend dummy data's implicit threshold)
- [x] Confirm collection stations: Blantyre Clock Tower Mall, Lilongwe Grand Business Park, Mzuzu Clock Tower Mall, Mangochi Bus Station. Zomba is not a station. Google Maps URLs are required on each row (v1.4)
- [ ] Counsel review of `/privacy` and `/terms` copy (v1 text is an operational draft aligned to how the platform works; it is not independently signed legal advice)
- [ ] Card Direct Charge. Bank transfer is in v1.6. Cards stay out until a later version, and Standard Checkout stays removed
- [x] Bank-transfer Direct Charge — closed by v1.6. One-off account on Kanoka’s deposit screen. Payer account name and number are stored on `bank_details` when the transfer is verified paid
- [x] Out-of-station delivery fee — **no fixed MWK amount**. Station collection is free of delivery fee; address delivery is discussable and location-dependent. Closed 1 Oct 2026 (v1.4 addendum). Show with minimal copy only; no shipping line
- [x] Drop leftover `product.sub_category` (and `compare_at_price_mwk`, `warranty_days`) — contracted in v1.4, implemented with roadmap 16.0
