"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, ReactNode } from "react";
import { Product } from "@/lib/types";
import type { DeliveryStation } from "@/lib/types";
import { useAuth } from "@/context/AuthContext";
import type { CartLine, CartPayload } from "@/lib/cart-types";

export type { CartLine };

interface CartContextValue {
  lines: CartLine[];
  addToCart: (product: Product, qty?: number) => Promise<boolean>;
  addBundle: (bundleId: string) => Promise<boolean>;
  removeFromCart: (lineId: string) => Promise<void>;
  updateQty: (lineId: string, qty: number) => Promise<void>;
  clearCart: () => void;
  refresh: () => Promise<void>;
  subtotal: number;
  itemCount: number;
  lastAdded: string | null;
  addingKey: string | null;
  pendingLineId: string | null;
  deliveryStation: DeliveryStation | null;
  error: string | null;
  isLoading: boolean;
}

const CartContext = createContext<CartContextValue | undefined>(undefined);

function emptyCart(): Pick<CartPayload, "lines" | "subtotal" | "itemCount" | "deliveryStation"> {
  return {
    lines: [],
    subtotal: 0,
    itemCount: 0,
    deliveryStation: null,
  };
}

const CART_COUNT_KEY = "kanoka_cart_count";

function readCartCountHint(): number {
  try {
    const n = Number(window.localStorage.getItem(CART_COUNT_KEY));
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

function writeCartCountHint(count: number) {
  try {
    if (count > 0) window.localStorage.setItem(CART_COUNT_KEY, String(count));
    else window.localStorage.removeItem(CART_COUNT_KEY);
  } catch {}
}

export function CartProvider({ children }: { children: ReactNode }) {
  const { user, isPending } = useAuth();
  const [payload, setPayload] = useState(emptyCart);
  const [countHint, setCountHint] = useState(0);
  const [lastAdded, setLastAdded] = useState<string | null>(null);
  const [addingKey, setAddingKey] = useState<string | null>(null);
  const [pendingLineId, setPendingLineId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    setCountHint(readCartCountHint());
  }, []);

  const apply = useCallback((data: CartPayload) => {
    writeCartCountHint(data.itemCount);
    setCountHint(data.itemCount);
    setPayload({
      lines: data.lines,
      subtotal: data.subtotal,
      itemCount: data.itemCount,
      deliveryStation: data.deliveryStation,
    });
  }, []);

  const refresh = useCallback(async () => {
    if (!user) {
      writeCartCountHint(0);
      setCountHint(0);
      setPayload(emptyCart());
      return;
    }
    setIsLoading(true);
    try {
      const res = await fetch("/api/cart", { cache: "no-store" });
      if (!res.ok) {
        setPayload(emptyCart());
        return;
      }
      apply((await res.json()) as CartPayload);
    } finally {
      setIsLoading(false);
    }
  }, [user, apply]);

  useEffect(() => {
    if (isPending) return;
    void refresh();
  }, [isPending, refresh]);

  const markAdded = useCallback((key: string) => {
    setLastAdded(key);
    window.setTimeout(() => {
      setLastAdded((current) => (current === key ? null : current));
    }, 1600);
  }, []);

  const addToCart = useCallback(
    async (product: Product, qty = 1) => {
      if (!user) return false;
      setError(null);
      setLastAdded(null);
      setAddingKey(product.id);
      try {
        const res = await fetch("/api/cart", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ productId: product.id, qty }),
        });
        const data = (await res.json()) as CartPayload & { error?: string };
        if (!res.ok) {
          setError(data.error ?? "Could not add to cart");
          return false;
        }
        apply(data);
        markAdded(product.id);
        return true;
      } finally {
        setAddingKey((current) => (current === product.id ? null : current));
      }
    },
    [user, apply, markAdded]
  );

  const addBundle = useCallback(
    async (bundleId: string) => {
      if (!user) return false;
      setError(null);
      setLastAdded(null);
      setAddingKey(bundleId);
      try {
        const res = await fetch("/api/cart", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ bundleId }),
        });
        const data = (await res.json()) as CartPayload & { error?: string };
        if (!res.ok) {
          setError(data.error ?? "Could not add bundle");
          return false;
        }
        apply(data);
        markAdded(bundleId);
        return true;
      } finally {
        setAddingKey((current) => (current === bundleId ? null : current));
      }
    },
    [user, apply, markAdded]
  );

  const removeFromCart = useCallback(
    async (lineId: string) => {
      if (!user) return;
      setPendingLineId(lineId);
      try {
        const res = await fetch(`/api/cart?id=${encodeURIComponent(lineId)}`, { method: "DELETE" });
        if (res.ok) apply((await res.json()) as CartPayload);
      } finally {
        setPendingLineId((current) => (current === lineId ? null : current));
      }
    },
    [user, apply]
  );

  const updateQty = useCallback(
    async (lineId: string, qty: number) => {
      if (!user) return;
      const next = Math.max(1, qty);
      setPendingLineId(lineId);
      try {
        const res = await fetch("/api/cart", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: lineId, qty: next }),
        });
        if (res.ok) apply((await res.json()) as CartPayload);
      } finally {
        setPendingLineId((current) => (current === lineId ? null : current));
      }
    },
    [user, apply]
  );

  const clearCart = useCallback(() => setPayload(emptyCart()), []);

  const value = useMemo(
    () => ({
      lines: payload.lines,
      addToCart,
      addBundle,
      removeFromCart,
      updateQty,
      clearCart,
      refresh,
      subtotal: payload.subtotal,
      itemCount: isPending && user ? countHint : payload.itemCount,
      lastAdded,
      addingKey,
      pendingLineId,
      deliveryStation: payload.deliveryStation,
      error,
      isLoading,
    }),
    [
      payload,
      countHint,
      isPending,
      user,
      addToCart,
      addBundle,
      removeFromCart,
      updateQty,
      clearCart,
      refresh,
      lastAdded,
      addingKey,
      pendingLineId,
      error,
      isLoading,
    ]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used within CartProvider");
  return ctx;
}
