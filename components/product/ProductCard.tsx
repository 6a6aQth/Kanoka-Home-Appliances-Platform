"use client";

import Link from "next/link";
import { Heart, Plus, Check } from "lucide-react";
import { Product } from "@/lib/types";
import { formatMWK } from "@/lib/format";
import { hasDiscount } from "@/lib/price";
import CatalogueImage from "./CatalogueImage";
import StockBadge from "@/components/ui/StockBadge";
import RatingStars from "@/components/ui/RatingStars";
import { useCart } from "@/context/CartContext";
import { useWishlist } from "@/context/WishlistContext";
import { useAuth } from "@/context/AuthContext";
import { usePathname, useRouter } from "next/navigation";
import { loginHref } from "@/lib/auth/safe-next";

import { productImageSrc } from "@/lib/product-image";

export default function ProductCard({ product }: { product: Product }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user } = useAuth();
  const { addToCart, lastAdded } = useCart();
  const { toggleWishlist, isWishlisted } = useWishlist();
  const wishlisted = isWishlisted(product.id);
  const justAdded = lastAdded === product.id;
  const imageSrc = productImageSrc(product);
  const signIn = loginHref(pathname);

  return (
    <div className="group relative flex h-full flex-col">
      <div className="relative">
        <Link href={`/products/${product.slug}`} className="block">
          <CatalogueImage
            src={imageSrc}
            alt={product.name}
            icon={product.icon}
            className="aspect-square w-full transition-transform duration-500 group-hover:scale-[1.02]"
          />
        </Link>
        <button
          onClick={() => {
            if (!user) {
              router.push(signIn);
              return;
            }
            void toggleWishlist(product);
          }}
          aria-label={wishlisted ? "Remove from wishlist" : "Add to wishlist"}
          aria-pressed={wishlisted}
          className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-ivory/90 text-indigo-950 shadow-plinth backdrop-blur transition hover:bg-ivory"
        >
          <Heart className={`h-4 w-4 ${wishlisted ? "fill-rust text-rust" : ""}`} />
        </button>
        {product.newArrival && (
          <span className="absolute left-3 top-3 rounded-full bg-gold-500 px-2.5 py-1 text-[0.65rem] font-mono uppercase tracking-wideish text-indigo-950">
            New
          </span>
        )}
      </div>

      <div className="mt-3 flex flex-1 flex-col">
        <p className="eyebrow block truncate text-indigo-950/50">{product.brand}</p>
        <Link
          href={`/products/${product.slug}`}
          className="mt-1 line-clamp-2 min-h-[2.75rem] font-display text-base leading-snug text-indigo-950 hover:text-indigo-700"
        >
          {product.name}
        </Link>
        <div className="mt-2">
          <RatingStars rating={product.rating} reviewCount={product.reviewCount} />
        </div>

        <div className="mt-auto pt-4">
          <div className="flex items-center justify-between gap-3">
            <p className="font-display text-base leading-none text-indigo-950">{formatMWK(product.price)}</p>
            <StockBadge status={product.stockStatus} />
          </div>
          <p
            className={`mt-1.5 h-4 font-mono text-xs leading-none ${
              hasDiscount(product.price, product.compareAtPrice) ? "text-indigo-950/40 line-through" : "invisible"
            }`}
          >
            {hasDiscount(product.price, product.compareAtPrice) ? formatMWK(product.compareAtPrice!) : "MWK 0"}
          </p>
        <button
          onClick={() => {
            if (!user) {
              router.push(signIn);
              return;
            }
            void addToCart(product);
          }}
          disabled={product.stockStatus === "Out of Stock"}
          className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-full border border-indigo-950 py-2.5 text-sm font-medium tracking-wide text-indigo-950 transition hover:bg-indigo-950 hover:text-ivory disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-indigo-950"
        >
          {justAdded ? (
            <>
              <Check className="h-4 w-4" /> Added to cart
            </>
          ) : (
            <>
              <Plus className="h-4 w-4" /> Add to cart
            </>
          )}
        </button>
        </div>
      </div>
    </div>
  );
}
