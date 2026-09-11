"use client";

import Link from "next/link";
import Image from "next/image";
import { Minus, Plus, X, ArrowRight, ShoppingBag } from "lucide-react";
import { useCart } from "@/context/CartContext";
import { formatMWK } from "@/lib/format";
import ProductVisual from "@/components/product/ProductVisual";
import { productImageMap } from "@/lib/imageMap";

export default function CartPage() {
  const { lines, removeFromCart, updateQty, subtotal, itemCount } = useCart();
  const deliveryEstimate = subtotal > 0 ? 25000 : 0;

  if (lines.length === 0) {
    return (
      <div className="mx-auto flex max-w-7xl flex-col items-center px-6 py-32 text-center">
        <span className="flex h-16 w-16 items-center justify-center rounded-full bg-stone-150">
          <ShoppingBag className="h-6 w-6 text-indigo-950/40" />
        </span>
        <h1 className="mt-6 font-display text-3xl text-indigo-950">Your cart is empty</h1>
        <p className="mt-2 text-indigo-950/50">Browse the showroom to find something for the house.</p>
        <Link href="/products" className="mt-8 inline-flex items-center gap-2 rounded-full bg-indigo-950 px-7 py-3.5 text-sm font-medium text-ivory hover:bg-indigo-900">
          Enter the showroom <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-6 py-14 lg:px-10">
      <p className="eyebrow text-gold-600">Cart</p>
      <h1 className="mt-3 font-display text-4xl text-indigo-950">Your cart · {itemCount} items</h1>

      <div className="mt-12 grid grid-cols-1 gap-14 lg:grid-cols-[1fr_380px]">
        <div className="space-y-8">
          {lines.map((l) => {
            const imageSrc = productImageMap[l.product.name];
            return (
              <div key={l.product.id} className="flex gap-5 border-b border-indigo-950/10 pb-8">
                <Link href={`/products/${l.product.slug}`} className="shrink-0">
                  {imageSrc ? (
                    <div className="relative h-28 w-28 overflow-hidden rounded-2xl bg-indigo-plinth">
                      <Image src={imageSrc} alt={l.product.name} fill className="object-cover" />
                    </div>
                  ) : (
                    <ProductVisual icon={l.product.icon} className="h-28 w-28" />
                  )}
                </Link>
                <div className="flex flex-1 flex-col justify-between">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="eyebrow text-indigo-950/40">{l.product.brand}</p>
                      <Link href={`/products/${l.product.slug}`} className="font-display text-base text-indigo-950 hover:text-indigo-700">
                        {l.product.name}
                      </Link>
                    </div>
                    <button onClick={() => removeFromCart(l.product.id)} aria-label="Remove item" className="text-indigo-950/40 hover:text-rust">
                      <X className="h-4.5 w-4.5" />
                    </button>
                  </div>
                  <div className="flex items-end justify-between">
                    <div className="flex items-center rounded-full border border-indigo-950/15">
                      <button onClick={() => updateQty(l.product.id, l.qty - 1)} className="flex h-9 w-9 items-center justify-center text-indigo-950/70" aria-label="Decrease quantity">
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="w-7 text-center font-mono text-sm">{l.qty}</span>
                      <button onClick={() => updateQty(l.product.id, l.qty + 1)} className="flex h-9 w-9 items-center justify-center text-indigo-950/70" aria-label="Increase quantity">
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <span className="font-display text-lg text-indigo-950">{formatMWK(l.product.price * l.qty)}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="h-fit rounded-3xl bg-stone-150 p-8">
          <p className="font-display text-lg text-indigo-950">Order Summary</p>
          <div className="mt-6 space-y-3 text-sm">
            <div className="flex justify-between text-indigo-950/70">
              <span>Subtotal</span>
              <span className="font-mono">{formatMWK(subtotal)}</span>
            </div>
            <div className="flex justify-between text-indigo-950/70">
              <span>Estimated delivery</span>
              <span className="font-mono">{formatMWK(deliveryEstimate)}</span>
            </div>
          </div>
          <div className="mt-6 flex justify-between border-t border-indigo-950/10 pt-6 font-display text-xl text-indigo-950">
            <span>Total</span>
            <span>{formatMWK(subtotal + deliveryEstimate)}</span>
          </div>
          <button className="mt-8 w-full rounded-full bg-indigo-950 py-4 text-sm font-medium tracking-wide text-ivory transition hover:bg-indigo-900">
            Checkout (demo)
          </button>
          <p className="mt-4 text-center text-xs text-indigo-950/40">
            Checkout is simulated in this preview — no payment is processed. Live orders will be subject to our{" "}
            <Link href="/terms" className="text-indigo-950/70 hover:text-gold-600">
              Terms of Sale
            </Link>{" "}
            and{" "}
            <Link href="/privacy" className="text-indigo-950/70 hover:text-gold-600">
              Privacy Policy
            </Link>
            .
          </p>
        </div>
      </div>
    </div>
  );
}
