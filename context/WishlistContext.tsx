"use client";

import { createContext, useCallback, useContext, useEffect, useState, ReactNode } from "react";
import { Product } from "@/lib/types";
import { useAuth } from "@/context/AuthContext";

interface WishlistContextValue {
  items: Product[];
  toggleWishlist: (product: Product) => Promise<void>;
  isWishlisted: (productId: string) => boolean;
  isLoading: boolean;
}

const WishlistContext = createContext<WishlistContextValue | undefined>(undefined);

export function WishlistProvider({ children }: { children: ReactNode }) {
  const { user, isPending } = useAuth();
  const [items, setItems] = useState<Product[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const refresh = useCallback(async () => {
    if (!user) {
      setItems([]);
      return;
    }
    setIsLoading(true);
    try {
      const res = await fetch("/api/wishlist");
      if (!res.ok) {
        setItems([]);
        return;
      }
      const data = (await res.json()) as { items: Product[] };
      setItems(data.items ?? []);
    } finally {
      setIsLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (isPending) return;
    void refresh();
  }, [isPending, refresh]);

  const toggleWishlist = async (product: Product) => {
    if (!user) return;
    const wishlisted = items.some((p) => p.id === product.id);
    const res = wishlisted
      ? await fetch(`/api/wishlist?productId=${encodeURIComponent(product.id)}`, { method: "DELETE" })
      : await fetch("/api/wishlist", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ productId: product.id }),
        });
    if (!res.ok) return;
    const data = (await res.json()) as { items: Product[] };
    setItems(data.items ?? []);
  };

  const isWishlisted = (productId: string) => items.some((p) => p.id === productId);

  return (
    <WishlistContext.Provider value={{ items, toggleWishlist, isWishlisted, isLoading }}>
      {children}
    </WishlistContext.Provider>
  );
}

export function useWishlist() {
  const ctx = useContext(WishlistContext);
  if (!ctx) throw new Error("useWishlist must be used within WishlistProvider");
  return ctx;
}
