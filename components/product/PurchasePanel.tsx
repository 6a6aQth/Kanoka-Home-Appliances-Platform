"use client";

import { useState } from "react";
import Link from "next/link";
import { Heart, Minus, Plus, ShieldCheck, Check } from "lucide-react";
import NavySpinner from "@/components/ui/NavySpinner";
import { Product } from "@/lib/types";
import { formatMWK } from "@/lib/format";
import { useCart } from "@/context/CartContext";
import { useWishlist } from "@/context/WishlistContext";
import { useAuth } from "@/context/AuthContext";
import { usePathname, useRouter } from "next/navigation";
import { loginHref } from "@/lib/auth/safe-next";
import StockBadge from "@/components/ui/StockBadge";

export default function PurchasePanel({ product }: { product: Product }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user } = useAuth();
  const [qty, setQty] = useState(1);
  const { addToCart, lastAdded, addingKey, error } = useCart();
  const { toggleWishlist, isWishlisted, pendingId } = useWishlist();
  const wishlisted = isWishlisted(product.id);
  const adding = addingKey === product.id;
  const justAdded = !adding && lastAdded === product.id;
  const savingWish = pendingId === product.id;
  const outOfStock = product.stockStatus === "Out of Stock";
  const signIn = loginHref(pathname);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <span className="font-display text-4xl text-indigo-950">{formatMWK(product.price)}</span>
        </div>
        <StockBadge status={product.stockStatus} count={product.stockCount} />
      </div>

      <div className="flex items-center gap-4">
        <div className="flex items-center rounded-full border border-indigo-950/15">
          <button
            onClick={() => setQty((q) => Math.max(1, q - 1))}
            className="flex h-11 w-11 items-center justify-center text-indigo-950/70 hover:text-indigo-950"
            aria-label="Decrease quantity"
          >
            <Minus className="h-4 w-4" />
          </button>
          <span className="w-8 text-center font-mono text-sm text-indigo-950">{qty}</span>
          <button
            onClick={() => setQty((q) => q + 1)}
            className="flex h-11 w-11 items-center justify-center text-indigo-950/70 hover:text-indigo-950"
            aria-label="Increase quantity"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>

        <button
          onClick={() => {
            if (!user) {
              router.push(signIn);
              return;
            }
            void addToCart(product, qty);
          }}
          disabled={outOfStock || adding}
          className={`flex-1 rounded-full bg-indigo-950 py-3.5 text-sm font-medium tracking-wide text-ivory transition hover:bg-indigo-900 disabled:cursor-not-allowed ${
            outOfStock ? "opacity-40" : ""
          }`}
        >
          {outOfStock ? "Out of stock" : adding ? "Adding" : justAdded ? (
            <span className="inline-flex items-center justify-center gap-2"><Check className="h-4 w-4" /> Added</span>
          ) : (
            "Add to cart"
          )}
        </button>

        <button
          onClick={() => {
            if (!user) {
              router.push(signIn);
              return;
            }
            void toggleWishlist(product);
          }}
          aria-label={wishlisted ? "Remove from wishlist" : "Add to wishlist"}
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-indigo-950/15 text-indigo-950 transition hover:border-rust"
        >
          {savingWish ? (
            <NavySpinner className="h-4 w-4" />
          ) : (
            <Heart className={`h-4.5 w-4.5 ${wishlisted ? "fill-rust text-rust" : ""}`} />
          )}
        </button>
      </div>

      {user && error && <p className="text-sm text-rust">{error}</p>}

      <div className="flex items-center gap-2.5 rounded-2xl bg-gold-50 px-4 py-3.5 text-sm text-gold-700">
        <ShieldCheck className="h-4.5 w-4.5 shrink-0" />
        <span>
          Check technical problems in the first 5 days. Register a serial after collection for the 3-month technical warranty.{" "}
          <Link href="/warranty" className="underline">
            Warranty page
          </Link>
        </span>
      </div>
    </div>
  );
}
