# Kanoka Home Appliances — System Design Document (SDD)

**Last Updated:** 14 September 2026
**Version:** v1.1 (Reconciled with prototype audit; F20 legal-pages addendum; product sub-category removed)
**Owner / Solo Dev:** MidasCreed Technologies
**Framework:** M.A.S.T.E.R. (Model → Architecture → Scale → Tradeoffs → Execution → Resilience )

**Brief Project Description:**
A digital showroom and e-commerce platform for Kanoka Group's Home Appliances division. Customers browse a full product catalogue (washing machines, TVs, microwaves, refrigerators, cookers), buy individually or via curated bundles, pay online, track warranty, and leave reviews. Admin staff manage stock, orders and the catalogue from a dashboard.

> **Note on scope:** This is a living document. As features are added (loyalty program, multi-vendor, SMS notifications, etc.), it is revised in place — later sections are intentionally not exhaustive.

> **Note on scale assumption:** This system is being built and operated by a solo developer for a single Malawian business. All Scale and Resilience decisions below are deliberately right-sized for that reality (hundreds, not millions, of users) — see [S — Scale](#s--scale-the-system-capacity-planning--traffic-model) for the explicit assumption.

### Changelog

- **v1.1 addendum (14 Sep 2026):** Removed product **sub-category** as a catalogue dimension. F1 browse is category, brand, price, and stock status only. `PRODUCT.sub_category` is dropped from the contract ERD; `GET /api/products` does not support `?subCategory=`. Load-type / form-factor copy belongs in `specs` or `highlights`, not a second taxonomy. See [PRODUCT Merchandising Fields](#product-merchandising-fields). Decision recorded after roadmap 3.0 (human: no sub-category on products).
- **v1.1 addendum (14 Sep 2026):** Added F20 — public Privacy Policy (`/privacy`) and Terms of Sale (`/terms`). No new actor, table, or API. Compliance NFR clarified: publishing those pages is the v1 storefront obligation; they are not a formal DPA certification or counsel-signed contract. See [Public legal pages (F20)](#public-legal-pages-f20).
- **v1.1 (22 Aug 2026):** Reconciled the Database Schema, API Structure and Functional Requirements against an audit of the existing frontend prototype (built before this SDD existed). The prototype's simulated data models included several fields and concepts the v1.0 schema hadn't captured — `PRODUCT` merchandising fields, `BUNDLE` marketing fields, a `Pre-Order` stock state, per-review `district`, unified `ORDER` status naming, and a `DELIVERY_STATION` entity. See each section below for what changed and why.
- **v1.0 (19 Aug 2026):** Initial base SDD.

---

## M — Model the System (Requirements & Constraints)

### 1. Functional Requirements

| # | Requirement |
|---|---|
| F1 | Browse product catalogue by category (Washing Machines, TVs, Microwaves, Refrigerators, Cookers), brand, price, stock status. There is no product sub-category (not a filter, field, or API query). Form-factor details (e.g. front loader vs top loader) live in `specs` / `highlights` only. |
| F2 | View product detail via clean slug-based URL (`/products/[slug]`): description, specs, highlights, price (with compare-at/strike-through price when discounted), stock status, images, reviews |
| F3 | Add to cart, adjust quantity, remove |
| F4 | Add/remove wishlist items |
| F5 | Browse and purchase Smart Bundles (Bachelor, Student, Newlywed, Family), each with a marketing tagline and icon |
| F6 | Create account / sign in, including social login |
| F7 | Checkout with full online payment via Paychangu |
| F8 | View order history and order status (`Awaiting Payment`, `Processing`, `Dispatched`, `Delivered` — see [Order Status Reconciliation](#order-status-reconciliation) note below) |
| F9 | Register product warranty (order number, serial number, delivery date) |
| F10 | Leave a product review (verified purchase only); review displays the district it was placed from, for localized social proof (e.g. "Lilongwe") |
| F11 | AI Shopping Assistant answers catalogue/stock/bundle/delivery questions (v1: rule-based/simulated per current frontend; upgrade path to live LLM in a later version) |
| F12 | Admin: full CRUD on products (SKUs) — including merchandising fields (description, highlights, compare-at price, featured/new-arrival flags, icon) — plus categories and bundles |
| F13 | Admin: adjust stock levels; stock status auto-derives from count, with an explicit **Pre-Order** override (see [Pre-Order Handling](#pre-order-handling) note below) |
| F14 | Admin: view and update order status (`Awaiting Payment` → `Processing` → `Dispatched` → `Delivered`, or `Payment Failed`) |
| F15 | Admin: view warranty registrations |
| F16 | System sends transactional emails via Resend (specific events TBD — see [Open Items](#open-items)) |
| F17 | Homepage surfaces **Featured** and **New Arrival** product rails, driven by admin-toggleable flags on each product |
| F18 | Customers can add a **Pre-Order** product to cart and check out ahead of stock arrival |
| F19 | Customers can view **Delivery Station** (depot) details — address, lead time, phone — per district, both standalone and reflected in order tracking |
| F20 | Public **Privacy Policy** (`/privacy`) and **Terms of Sale** (`/terms`) on the storefront, linked from the footer, account signup, and cart. Copy must describe how this platform actually operates (accounts via Neon Auth including Google, Paychangu-hosted payment so Kanoka never collects card or mobile-money credentials, five delivery districts, warranty as stated on the product, Malawi as governing law). Pages are static public routes — no new API or table. |

### 2. Non-Functional Requirements

- **Availability:** best-effort high availability via managed platforms (Vercel + Neon), no formal SLA target in v1
- **Scalability:** must comfortably handle small-business traffic today, with a clear path to scale up without a rewrite (see Scale section)
- **Latency:** pages should feel instant on typical Malawian mobile connections — prioritize small payload sizes, edge-cached static content
- **Throughput:** low — see traffic estimation
- **Security:** authenticated sessions for customers and admin; admin routes gated by role; payment handled entirely by Paychangu (Kanoka/MidasCreed never touch card/mobile-money credentials directly); signed/verified payment webhooks
- **Compliance:** no special regulatory compliance target in v1 (no health data, no PCI scope since Paychangu hosts the checkout page). The storefront **must** publish Privacy Policy and Terms of Sale (F20) so customers can see how personal information and sales are handled. That publication is not a Data Protection Act certification and is not a substitute for independent legal review (see [Open Items](#open-items)).
- **Disaster Recovery:** rely on Neon's automatic backups + point-in-time restore; Vercel redeploys from Git are the recovery path for the application itself
- **Observability:** basic — Vercel's built-in logs/analytics and Neon's built-in monitoring; no dedicated APM in v1
- **Cost:** stay within free/low-cost tiers of Vercel, Neon, Paychangu, Resend for as long as traffic allows

### 3. Constraints

- **Expected traffic:** low hundreds of visitors/day at launch, realistically fewer initially (see Scale section for the explicit assumption)
- **Peak traffic:** promotional spikes possible (e.g. a bundle promoted on social media) but expected to stay in the low thousands of requests/day even at peak
- **Data size:** small — tens of SKUs today, realistically growing to low hundreds over time; product images are the largest storage line item
- **Storage type:** relational (Postgres via Neon) for structured data; object storage (Vercel Blob) for images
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
    A[Visitor lands on Home] --> B[Browse Catalogue / Category]
    B --> C[Product Detail Page]
    C --> D{Add to Cart or Wishlist}
    D -->|Cart| E[Cart Page]
    D -->|Wishlist| F[Wishlist Page]
    F --> E
    E --> G{Signed in?}
    G -->|No| H[Sign in / Sign up incl. social login]
    H --> I[Checkout]
    G -->|Yes| I[Checkout]
    I --> J[Redirect to Paychangu Standard Checkout]
    J --> K{Payment result}
    K -->|Success| L[Redirect back to Order Confirmation]
    L --> M[SWR polls order status until webhook confirms]
    M --> N[Order Confirmed — email via Resend]
    K -->|Failure/Cancel| O[Return to Cart with error state]
    N --> P[Customer registers warranty]
    N --> Q[Customer leaves review later]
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
        BLOB[Vercel Blob<br/>Product Images]
    end

    subgraph Neon["Neon (Postgres)"]
        DB[(Postgres Database)]
        AUTH[Neon Auth<br/>Stack Auth — email + social login]
    end

    PAYCHANGU[Paychangu<br/>Standard Checkout]
    RESEND[Resend<br/>Transactional Email]

    WEB <-->|SWR fetch/polling| API
    API --> DB
    API --> AUTH
    API --> BLOB
    API -->|create checkout session| PAYCHANGU
    PAYCHANGU -->|webhook: payment result| API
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
    API->>DB: Create Order (status: awaiting_payment)
    API->>PC: Create checkout session
    PC-->>API: Checkout URL
    API-->>FE: Redirect URL
    FE->>PC: Redirect customer to Paychangu
    U->>PC: Completes payment
    PC-->>FE: Redirect back to /orders/[id]/confirmation
    PC->>API: Webhook — payment result (async, may lag)
    API->>DB: Update Order status (processing / payment_failed) — idempotent on webhook ID
    FE->>API: SWR polls GET /api/orders/[id] every few seconds
    API-->>FE: Order status
    FE->>U: Shows "Confirmed" once status flips
    API->>API: Trigger Resend email (order confirmation) — event TBD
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

    BUNDLE ||--o{ BUNDLE_ITEM : contains

    ORDER ||--o{ ORDER_ITEM : contains
    ORDER ||--o| PAYMENT : "paid via"
    ORDER ||--o{ WARRANTY_REGISTRATION : "covers item in"
    ORDER }o--|| DELIVERY_STATION : "ships from"

    USER {
        uuid id PK
        string email
        string name
        string auth_provider
        string role "customer | admin"
        timestamp created_at
    }
    CATEGORY {
        uuid id PK
        string name
        string slug
    }
    PRODUCT {
        uuid id PK
        string sku
        string slug "unique, for clean product URLs"
        string name
        string brand
        uuid category_id FK
        int price_mwk
        int compare_at_price_mwk "nullable — drives strike-through/discount UI"
        int stock_count
        boolean is_preorder "admin-set; see Pre-Order Handling note"
        string stock_status "derived, includes Pre-Order — see note"
        int warranty_days
        string description "marketing blurb, separate from specs"
        jsonb specs "structured spec sheet (capacity, energy rating, etc.)"
        text_array highlights "short bullet points"
        string icon "frontend visual-cue key, e.g. 'washer' | 'tv' | 'microwave' | 'fridge' | 'cooker'"
        boolean featured
        boolean new_arrival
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
    }
    BUNDLE_ITEM {
        uuid bundle_id FK
        uuid product_id FK
    }
    ORDER {
        uuid id PK
        uuid user_id FK
        string status "awaiting_payment | processing | dispatched | delivered | payment_failed"
        int total_mwk
        string district
        uuid delivery_station_id FK
        timestamp created_at
    }
    ORDER_ITEM {
        uuid order_id FK
        uuid product_id FK
        int quantity
        int unit_price_mwk
    }
    PAYMENT {
        uuid id PK
        uuid order_id FK
        string paychangu_ref
        string status
        timestamp confirmed_at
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
        timestamp created_at
    }
    WARRANTY_REGISTRATION {
        uuid id PK
        uuid user_id FK
        uuid order_id FK
        string serial_number
        date delivery_date
        timestamp registered_at
    }
    DELIVERY_STATION {
        uuid id PK
        string district "unique — Lilongwe, Blantyre, Mzuzu, Zomba, Mangochi"
        string address
        string lead_time "descriptive string, e.g. 'Next-day delivery'"
        string phone
    }
```

#### Notes on fields added in this reconciliation pass

#### PRODUCT Merchandising Fields

`slug`, `description`, `highlights`, `compare_at_price_mwk`, `featured`, `new_arrival` and `icon` were all present in the frontend's dummy data but missing from the v1.0 schema — the prototype was built before the SDD, so these are being folded in now rather than rebuilt. v1.1 briefly also folded in a prototype `sub_category` string (e.g. "Front Loader" vs "Top Loader") as a plain column rather than a normalized table. That dimension was **removed on 14 Sep 2026**: Kanoka does not browse or manage products by sub-category. Do not add `sub_category` to APIs, admin CRUD, or the storefront. Load type and similar facts stay on the spec sheet (`specs`) or as highlight bullets. `icon` is validated at the application layer (e.g. a Zod enum) against a known set of frontend icon keys, rather than as a DB-level constraint, since adding a new icon shouldn't require a migration. `highlights` uses Postgres's native `text[]` array type rather than a child table, since these are simple ordered strings with no other attributes. The prototype's dummy data omitted `sku` — it's retained here regardless, since it's a real backend/inventory requirement independent of what the UI happened to simulate.

Neon may still have a leftover `product.sub_category` column from the 1.0 migration. It is not part of this contract: do not expose it; drop it in a later schema migration (see [Open Items](#open-items)).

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

The prototype's frontend TypeScript type (`"Awaiting Payment" | "Processing" | "Dispatched" | "Delivered"`) and the v1.0 SDD's backend enum (`"pending" | "paid" | "dispatched" | "delivered" | "failed"`) named the same states differently. Rather than keep two vocabularies and a translation layer between them (a durable source of bugs — it's easy for a mapping table to silently drift out of sync), **v1.1 unifies on one canonical enum, worded to match the customer-facing labels directly**: `awaiting_payment | processing | dispatched | delivered | payment_failed`. Mapping from the old backend terms: `pending → awaiting_payment`, `paid → processing`, `failed → payment_failed`; `dispatched`/`delivered` were already aligned. One gap surfaced by this exercise: the original frontend type had no state for a failed payment at all. `payment_failed` is added here as a recommended frontend type addition (tracked in [Open Items](#open-items)) so a failed charge has somewhere to go other than sitting silently in `awaiting_payment`.

#### DELIVERY_STATION Entity

The frontend's hardcoded depot list (district, address, lead time, phone) is promoted to a first-class `DELIVERY_STATION` table so admin can manage it without a code deploy. `ORDER.delivery_station_id` links each order to the depot it ships from (resolved from the customer's `district` at checkout time), which is what allows the order-tracking view to show real depot/lead-time info rather than just a district name.



### 5. API Structure (REST, Next.js Route Handlers)

| Route | Method | Purpose | Auth |
|---|---|---|---|
| `/api/products` | GET | List/filter products — supports `?category=`, `?brand=`, `?featured=true`, `?newArrival=true`. No `?subCategory=` | Public |
| `/api/products/[slug]` | GET | Product detail, resolved by slug (matches frontend routing) | Public |
| `/api/products/[id]` | PATCH, DELETE | Admin edit / delete (full field set incl. merchandising fields) | Admin |
| `/api/products` | POST | Create product (full field set incl. merchandising fields) | Admin |
| `/api/products/[id]/stock` | PATCH | Adjust `stock_count` / toggle `is_preorder`; `stock_status` recomputed server-side | Admin |
| `/api/bundles` | GET, POST | List / create bundles (incl. `tagline`, `icon`) | GET public, POST admin |
| `/api/cart` | GET, POST, PATCH, DELETE | Cart operations (pre-order items allowed) | Customer |
| `/api/wishlist` | GET, POST, DELETE | Wishlist operations | Customer |
| `/api/checkout` | POST | Create order + Paychangu session | Customer |
| `/api/orders` | GET | List own orders (customer) / all orders (admin) | Customer / Admin |
| `/api/orders/[id]` | GET, PATCH | Order detail/status (PATCH = admin only) — status values per [reconciled enum](#4-database-schema--data-model-v11--reconciled-with-frontend-prototype) | Customer read own / Admin update |
| `/api/webhooks/paychangu` | POST | Payment confirmation webhook — updates `ORDER.status` (`awaiting_payment` → `processing` or `payment_failed`) | Verified via signature, not user auth |
| `/api/warranty` | POST | Register warranty | Customer |
| `/api/reviews` | GET, POST | List/submit reviews — `district` snapshotted server-side from the review's source order, not client-supplied | GET public, POST customer |
| `/api/upload` | POST | Upload product image to Vercel Blob | Admin |
| `/api/delivery-stations` | GET | List depot info (district, address, lead time, phone) | Public |
| `/api/delivery-stations` | POST, PATCH | Admin manage depot info | Admin |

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
    VERCEL <--> BLOB[Vercel Blob Storage]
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
- **Upload/download sizes:** product images only (admin-uploaded, via Vercel Blob) — no user-generated large files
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
- **API gateway throttling / rate limiting:** basic rate limiting recommended on `/api/checkout` and `/api/webhooks/paychangu` to prevent abuse — lightweight middleware-based limiter, not a dedicated gateway

### 4. Bottleneck Identification

At current scale, the realistic bottleneck is not infrastructure — it's **data correctness under concurrency**: two admins editing stock at once, or a webhook arriving out of order relative to the redirect-back flow. This is why the webhook handler is designed to be **idempotent** (keyed on Paychangu's payment reference) rather than trusting request order. Revisit this section once real usage data exists; today it would be premature to optimize for a database or network bottleneck that traffic doesn't come close to triggering.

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
| Payments | **Paychangu — Standard Checkout** (redirect-based) | Malawian payment rails (mobile money + card) without handling card data directly — PCI scope stays with Paychangu |
| Real-time strategy | **SWR polling** (not WebSockets/SSE) | Solves the exact problem the dev flagged (order/stock status not reflecting live) with a simple, well-understood pattern — no persistent connection infrastructure to operate. WebSockets would be over-engineering at this scale and adds real operational cost on serverless (connection state doesn't fit the model well) |
| Image storage | **Vercel Blob** | Same platform as deployment — no extra vendor, works natively with `next/image` |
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
- **Object storage:** Vercel Blob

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
- Secrets (Paychangu API keys, Resend API key, Neon connection string) stored as **Vercel environment variables**, never committed to Git
- Paychangu webhook requests verified via signature before being trusted
- Admin routes protected by role check against Neon Auth session (`role: admin`)
- HTTPS enforced by default on Vercel
- Basic rate limiting on public mutation endpoints (checkout, review submission) to reduce abuse risk

---

## R — Resilience (Reliability Engineering & Observability)

> Kept intentionally lightweight for v1 — full chaos engineering, multi-AZ failover design, and formal SLOs are **enterprise-scale concerns not applicable to a solo-dev / single-business system on managed platforms**. What follows is the right-sized version.

### Reliability
- Vercel and Neon both handle their own infrastructure-level failover — nothing for the solo dev to build here
- **Idempotent webhook handling** for Paychangu (keyed on payment reference) so retried webhooks never double-charge or double-fulfill an order
- Retry/backoff on outbound calls to Paychangu and Resend (both can have transient failures) — simple retry wrapper, not a full circuit breaker at this scale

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
- [ ] Update the frontend's `StockStatus`/`OrderStatus` TypeScript types to match the reconciled backend enums exactly (`awaiting_payment | processing | dispatched | delivered | payment_failed`), including adding the previously-missing `payment_failed` state to the UI
- [ ] Decide the `LOW_STOCK_THRESHOLD` value used to derive `"Low Stock"` (proposed default: 4, matching the current frontend dummy data's implicit threshold)
- [ ] Confirm the initial seed list for `DELIVERY_STATION` matches the five current depots (Lilongwe, Blantyre, Mzuzu, Zomba, Mangochi) with real addresses/phone numbers rather than placeholder copy
- [ ] Counsel review of `/privacy` and `/terms` copy (v1 text is an operational draft aligned to how the platform works; it is not independently signed legal advice)
- [ ] Drop leftover `product.sub_category` column (present from the 1.0 Drizzle migration; removed from this contract on 14 Sep 2026). Do not re-expose it on APIs or UI.
