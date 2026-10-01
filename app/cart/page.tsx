"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Minus, Plus, X, ArrowRight, ShoppingBag } from "lucide-react";
import { useCart } from "@/context/CartContext";
import { useAuth } from "@/context/AuthContext";
import { formatMWK } from "@/lib/format";
import { splitDeposit } from "@/lib/deposit";
import { loginHref } from "@/lib/auth/safe-next";
import type { DeliveryStation } from "@/lib/types";
import { COLLECTION_FEE_NOTE } from "@/lib/districts";
import { StationMapLink } from "@/components/delivery/StationMap";
import CatalogueImage from "@/components/product/CatalogueImage";
import { productImageMap } from "@/lib/imageMap";
import { productImageSrc } from "@/lib/product-image";
import { MobileMoneyForm } from "@/components/paychangu/MobileMoneyForm";
import BrandLoader from "@/components/ui/BrandLoader";
import NavySpinner from "@/components/ui/NavySpinner";

export default function CartPage() {
  const router = useRouter();
  const pathname = usePathname();
  const { user, isPending } = useAuth();
  const {
    lines,
    removeFromCart,
    updateQty,
    subtotal,
    itemCount,
    deliveryStation,
    error,
    isLoading,
    pendingLineId,
    clearCart,
  } = useCart();
  const [ready, setReady] = useState(false);
  const [placed, setPlaced] = useState<{
    orderId: string;
    orderNumber: string;
    depositMwk: number;
    balanceMwk: number;
    station: DeliveryStation | null;
  } | null>(null);
  const placedRef = useRef(placed);
  placedRef.current = placed;

  useEffect(() => {
    if (isPending) return;
    if (!user) {
      router.replace(loginHref(pathname));
      return;
    }
    setReady(true);
  }, [isPending, user, router, pathname]);

  const blocked = lines.some((l) =>
    l.kind === "bundle" ? l.products.some((p) => p.stockStatus === "Out of Stock") : l.product.stockStatus === "Out of Stock"
  );

  async function startDepositCharge(input: { mobile: string }) {
    let order = placedRef.current;
    if (!order) {
      const res = await fetch("/api/checkout", { method: "POST" });
      const body = (await res.json().catch(() => null)) as {
        orderId?: string;
        orderNumber?: string;
        depositMwk?: number;
        balanceMwk?: number;
        error?: string;
      } | null;
      if (!res.ok || !body?.orderId || !body.orderNumber || body.depositMwk == null || body.balanceMwk == null) {
        throw new Error(body?.error ?? "Could not start the payment");
      }
      order = {
        orderId: body.orderId,
        orderNumber: body.orderNumber,
        depositMwk: body.depositMwk,
        balanceMwk: body.balanceMwk,
        station: deliveryStation,
      };
      placedRef.current = order;
      setPlaced(order);
      clearCart();
    }

    const res = await fetch(`/api/orders/${order.orderId}/deposit`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mobile: input.mobile }),
    });
    const body = (await res.json().catch(() => null)) as { chargeId?: string; error?: string; message?: string } | null;
    if (!res.ok || !body?.chargeId) {
      throw new Error(body?.error ?? body?.message ?? "Could not start the payment");
    }
    return { chargeId: body.chargeId };
  }

  if (!ready || isPending || !user || (isLoading && lines.length === 0 && !placed)) {
    return <BrandLoader label="Loading cart" />;
  }

  const quoted = splitDeposit(subtotal);
  const depositMwk = placed?.depositMwk ?? quoted.depositMwk;
  const balanceMwk = placed?.balanceMwk ?? quoted.balanceMwk;
  const station = placed?.station ?? deliveryStation;

  if (!isLoading && lines.length === 0 && !placed) {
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
      <h1 className="mt-3 font-display text-4xl text-indigo-950">
        {placed ? `Deposit · ${placed.orderNumber}` : `Your cart · ${itemCount} items`}
      </h1>
      {error && <p className="mt-4 text-sm text-rust">{error}</p>}

      <div className="mt-12 grid grid-cols-1 gap-14 lg:grid-cols-[1fr_380px]">
        {lines.length > 0 && (
        <div className="space-y-8">
          {lines.map((l) => {
            if (l.kind === "bundle") {
              const imageSrc = productImageMap[l.bundle.name];
              const lineTotal = l.unitPriceMwk * l.qty;
              const listTotal = l.listPriceMwk * l.qty;
              const blocked = l.products.some((p) => p.stockStatus === "Out of Stock");
              return (
                <div key={l.id} className="flex gap-5 border-b border-indigo-950/10 pb-8">
                  <Link href={`/bundles#${l.bundle.slug}`} className="shrink-0">
                    {imageSrc ? (
                      <div className="relative h-24 w-24 overflow-hidden rounded-xl bg-[#F3F1EA]">
                        <Image src={imageSrc} alt={l.bundle.name} fill className="object-cover" />
                      </div>
                    ) : (
                      <div className="flex h-24 w-24 items-center justify-center rounded-xl bg-[#F3F1EA] text-indigo-950/30">
                        <ShoppingBag className="h-8 w-8" />
                      </div>
                    )}
                  </Link>
                  <div className="flex flex-1 flex-col justify-between">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <p className="eyebrow text-gold-600">Smart Bundle</p>
                        <Link href={`/bundles#${l.bundle.slug}`} className="font-display text-base text-indigo-950 hover:text-indigo-700">
                          {l.bundle.name}
                        </Link>
                        <p className="mt-1 text-xs text-indigo-950/50">{l.products.map((p) => p.name).join(" · ")}</p>
                        {blocked && (
                          <p className="mt-1 text-xs text-rust">A product in this bundle is out of stock</p>
                        )}
                      </div>
                      <button onClick={() => void removeFromCart(l.id)} aria-label="Remove bundle" className="text-indigo-950/40 hover:text-rust">
                        <X className="h-4.5 w-4.5" />
                      </button>
                    </div>
                    <div className="flex items-end justify-between">
                      <div className="flex items-center rounded-full border border-indigo-950/15">
                        <button
                          onClick={() => void updateQty(l.id, l.qty - 1)}
                          className="flex h-9 w-9 items-center justify-center text-indigo-950/70"
                          aria-label="Decrease quantity"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="flex w-7 items-center justify-center font-mono text-sm">
                          {pendingLineId === l.id ? <NavySpinner className="h-3.5 w-3.5" /> : l.qty}
                        </span>
                        <button
                          onClick={() => void updateQty(l.id, l.qty + 1)}
                          disabled={blocked}
                          className="flex h-9 w-9 items-center justify-center text-indigo-950/70 disabled:opacity-30"
                          aria-label="Increase quantity"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <span className="text-right">
                        {listTotal > lineTotal && (
                          <span className="mr-2 font-mono text-xs text-indigo-950/40 line-through">{formatMWK(listTotal)}</span>
                        )}
                        <span className="font-display text-lg text-indigo-950">{formatMWK(lineTotal)}</span>
                      </span>
                    </div>
                  </div>
                </div>
              );
            }

            const imageSrc = productImageSrc(l.product);
            const lineTotal = l.unitPriceMwk * l.qty;
            return (
              <div key={l.id} className="flex gap-5 border-b border-indigo-950/10 pb-8">
                <Link href={`/products/${l.product.slug}`} className="shrink-0">
                  <CatalogueImage
                    src={imageSrc}
                    alt={l.product.name}
                    icon={l.product.icon}
                    className="h-24 w-24"
                  />
                </Link>
                <div className="flex flex-1 flex-col justify-between">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="eyebrow text-indigo-950/40">{l.product.brand}</p>
                      <Link href={`/products/${l.product.slug}`} className="font-display text-base text-indigo-950 hover:text-indigo-700">
                        {l.product.name}
                      </Link>
                      {l.product.stockStatus === "Out of Stock" && (
                        <p className="mt-1 text-xs text-rust">Out of stock — remove or wait for restock</p>
                      )}
                    </div>
                    <button onClick={() => void removeFromCart(l.id)} aria-label="Remove item" className="text-indigo-950/40 hover:text-rust">
                      <X className="h-4.5 w-4.5" />
                    </button>
                  </div>
                  <div className="flex items-end justify-between">
                    <div className="flex items-center rounded-full border border-indigo-950/15">
                      <button
                        onClick={() => void updateQty(l.id, l.qty - 1)}
                        className="flex h-9 w-9 items-center justify-center text-indigo-950/70"
                        aria-label="Decrease quantity"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="flex w-7 items-center justify-center font-mono text-sm">
                        {pendingLineId === l.id ? <NavySpinner className="h-3.5 w-3.5" /> : l.qty}
                      </span>
                      <button
                        onClick={() => void updateQty(l.id, l.qty + 1)}
                        disabled={l.product.stockStatus === "Out of Stock"}
                        className="flex h-9 w-9 items-center justify-center text-indigo-950/70 disabled:opacity-30"
                        aria-label="Increase quantity"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <span className="font-display text-lg text-indigo-950">{formatMWK(lineTotal)}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        )}

        <div className={`h-fit rounded-3xl bg-stone-150 p-8 ${lines.length === 0 ? "lg:col-start-2" : ""}`}>
          <p className="font-display text-lg text-indigo-950">Order Summary</p>
          <div className="mt-6 space-y-3 text-sm">
            <div className="flex justify-between text-indigo-950/70">
              <span>Deposit due now (20%)</span>
              <span className="font-mono">{formatMWK(depositMwk)}</span>
            </div>
            <div className="flex justify-between text-indigo-950/70">
              <span>Balance Upon Collection</span>
              <span className="font-mono">{formatMWK(balanceMwk)}</span>
            </div>
          </div>
          {station ? (
            <div className="mt-5 rounded-2xl bg-ivory/70 p-4 text-xs text-indigo-950/70">
              <p className="font-medium text-indigo-950">Collect at {station.district}</p>
              <p className="mt-1">{station.address}</p>
              <p className="mt-1">{station.phone}</p>
              <StationMapLink mapsUrl={station.mapsUrl} className="mt-2 inline-block text-gold-700 hover:text-gold-600" />
            </div>
          ) : (
            <p className="mt-5 text-xs text-indigo-950/50">
              Choose a collection district on your account so we can show the station for this order.
            </p>
          )}
          <p className="mt-4 text-xs text-indigo-950/50">{COLLECTION_FEE_NOTE}</p>
          <MobileMoneyForm
            payLabel="Pay deposit"
            reassurance={`20% Deposit ${formatMWK(depositMwk)}`}
            fieldId="cart-mobile"
            disabled={!placed && (!deliveryStation || blocked || lines.length === 0)}
            disabledReason={
              !deliveryStation
                ? "Choose a collection district on your account to pay."
                : blocked
                  ? "Remove out-of-stock items before paying."
                  : undefined
            }
            startCharge={startDepositCharge}
            onSuccess={() => {
              const orderNumber = placedRef.current?.orderNumber;
              if (orderNumber) router.push(`/orders/${orderNumber}/confirmation`);
            }}
            onCancel={
              placed
                ? () => {
                    const orderNumber = placedRef.current?.orderNumber;
                    if (orderNumber) router.push(`/orders/${orderNumber}`);
                  }
                : undefined
            }
          />
          <p className="mt-4 text-center text-xs text-indigo-950/40">
            <Link href="/terms" className="hover:text-gold-600">
              Terms
            </Link>
            {" · "}
            <Link href="/privacy" className="hover:text-gold-600">
              Privacy
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
