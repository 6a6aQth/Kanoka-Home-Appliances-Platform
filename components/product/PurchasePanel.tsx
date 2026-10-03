"use client";

import { useState } from "react";
import Link from "next/link";
import { Heart, Minus, Plus, ShieldCheck } from "lucide-react";
import NavySpinner from "@/components/ui/NavySpinner";
import { Button as StatefulButton } from "@/components/ui/stateful-button";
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
  const { addToCart, error } = useCart();
  const { toggleWishlist, isWishlisted, pendingId } = useWishlist();
  const wishlisted = isWishlisted(product.id);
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

        <StatefulButton
          onClick={async () => {
            if (!user) {
              router.push(signIn);
              throw new Error("Sign in required");
            }
            const added = await addToCart(product, qty);
            if (!added) throw new Error("Could not add to cart");
          }}
          disabled={outOfStock}
          className="flex-1 bg-indigo-950 py-3.5 tracking-wide text-ivory hover:bg-indigo-900"
        >
          {outOfStock ? "Out of stock" : "Add to cart"}
        </StatefulButton>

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
