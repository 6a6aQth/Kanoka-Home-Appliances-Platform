# Kanoka Home Appliances — Frontend (v1 Demo)

A high-end digital showroom + sales platform frontend for **Kanoka Group's Home Appliances
division**, built with Next.js (App Router), TypeScript and Tailwind CSS.

This is a **frontend-only demo**: all data (products, orders, reviews, stock) is dummy data
living in `lib/data.ts`, and all "actions" (add to cart, checkout, sign in, warranty
registration, stock edits) are simulated in local React state. Nothing persists after a
page reload, and there is no real backend, database, or auth — that's intentional for this
version.

## Getting started

```bash
npm install
npm run dev
```

Then open [http://localhost:3000](http://localhost:3000).

- Storefront: `/`
- Full catalogue: `/products` (filter by category via `?category=Televisions` etc.)
- Product detail: `/products/[slug]`
- Smart bundles: `/bundles`
- Cart: `/cart`
- Wishlist: `/wishlist`
- Login / Signup: `/login`, `/signup`
- Warranty registration: `/warranty`
- Delivery network: `/delivery`
- **Admin dashboard**: `/dashboard` (overview, stock management, orders)

## Design system

Brand tokens live in `tailwind.config.ts`, pulled from Kanoka Group's brand guidelines:

- `indigo-950` (`#0A0630`) — primary dark background / brand indigo
- `gold-500` (`#B89A59`) — primary accent
- `ivory` (`#F7F4EC`) — warm off-white background
- Display type: Space Grotesk · Body: Manrope · Data/spec accents: IBM Plex Mono

Product photography is intentionally replaced with a stylised "plinth" treatment
(`components/product/ProductVisual.tsx`) — a gold-lit icon on an indigo woven-pattern
background — so the catalogue looks intentional and premium without real product photos.
Swap in real photography later by replacing `ProductVisual` usage with `<Image>`.

## Structure

```
app/                  Routes (App Router)
components/
  layout/              Navbar, Footer
  home/                Hero, category grid, bundles, delivery network, testimonials
  product/             ProductCard, ProductsBrowser (filters), detail page pieces
  dashboard/           Admin sidebar, stat cards
  ai/                  Floating AI shopping assistant (simulated replies)
  brand/               Woven-K signature motif components
  ui/                  StockBadge, RatingStars
context/               CartContext, WishlistContext, AuthContext (all client-side, simulated)
lib/                   types.ts, data.ts (dummy catalog), format.ts
```

## What's simulated vs. real

| Feature | Status |
|---|---|
| Product catalog, pricing, stock | Dummy data, matches real Kanoka price lists |
| Cart / Wishlist | Real client-side state (React Context), resets on reload |
| Login / Signup | Simulated — any email "signs in", no validation |
| Checkout | Button only, no payment flow |
| AI Assistant | Rule-based canned responses, not a live LLM |
| Admin stock edits | Local state only, resets on reload |
| Warranty registration | Form submits to local state, no backend |

## Next steps (v2)

- Wire up a real backend (auth, orders, inventory) — Postgres/Prisma or a headless CMS
- Replace `ProductVisual` with real product photography
- Connect the AI assistant to a live model with real catalog grounding
- Persist cart/wishlist (localStorage or server-side per authenticated user)
- Real payment integration for Malawian payment rails (mobile money, card)
