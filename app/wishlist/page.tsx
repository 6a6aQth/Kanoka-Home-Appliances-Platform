"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowRight, Heart } from "lucide-react";
import { useWishlist } from "@/context/WishlistContext";
import { useAuth } from "@/context/AuthContext";
import { loginHref } from "@/lib/auth/safe-next";
import ProductCard from "@/components/product/ProductCard";

export default function WishlistPage() {
  const router = useRouter();
  const pathname = usePathname();
  const { user, isPending } = useAuth();
  const { items, isLoading } = useWishlist();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (isPending) return;
    if (!user) {
      router.replace(loginHref(pathname));
      return;
    }
    setReady(true);
  }, [isPending, user, router, pathname]);

  if (!ready || isPending || !user) {
    return (
      <div className="mx-auto max-w-7xl px-6 py-32 text-center text-sm text-indigo-950/50">Loading wishlist…</div>
    );
  }

  if (!isLoading && items.length === 0) {
    return (
      <div className="mx-auto flex max-w-7xl flex-col items-center px-6 py-32 text-center">
        <span className="flex h-16 w-16 items-center justify-center rounded-full bg-stone-150">
          <Heart className="h-6 w-6 text-indigo-950/40" />
        </span>
        <h1 className="mt-6 font-display text-3xl text-indigo-950">Your wishlist is empty</h1>
        <p className="mt-2 text-indigo-950/50">Save appliances here while you compare and decide.</p>
        <Link href="/products" className="mt-8 inline-flex items-center gap-2 rounded-full bg-indigo-950 px-7 py-3.5 text-sm font-medium text-ivory hover:bg-indigo-900">
          Enter the showroom <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-6 py-14 lg:px-10">
      <p className="eyebrow text-gold-600">Saved</p>
      <h1 className="mt-3 font-display text-4xl text-indigo-950">Your wishlist · {items.length} items</h1>
      <div className="mt-12 grid grid-cols-1 gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-4">
        {items.map((p) => (
          <ProductCard key={p.id} product={p} />
        ))}
      </div>
    </div>
  );
}
