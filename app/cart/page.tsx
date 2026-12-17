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
import { DISTRICTS } from "@/lib/districts";
import { loginHref } from "@/lib/auth/safe-next";
import type { DeliveryStation } from "@/lib/types";
import CatalogueImage from "@/components/product/CatalogueImage";
import { PillSelect } from "@/components/ui/PillSelect";
import { isRemoteImageSrc, productImageSrc } from "@/lib/product-image";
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
    refresh,
  } = useCart();
  const [ready, setReady] = useState(false);
  const [stations, setStations] = useState<DeliveryStation[]>([]);
  const [stationId, setStationId] = useState("");
  const [stationsError, setStationsError] = useState<string | null>(null);
  const [placed, setPlaced] = useState<{
    orderId: string;
    orderNumber: string;
    depositMwk: number;
    balanceMwk: number;
    itemCount: number;
  } | null>(null);
  const [retryKey, setRetryKey] = useState(0);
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

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/delivery-stations");
        const body = (await res.json().catch(() => null)) as DeliveryStation[] | { error?: string } | null;
        if (!res.ok || !Array.isArray(body)) {
          throw new Error(body && !Array.isArray(body) ? body.error ?? "Could not load delivery stations" : "Could not load delivery stations");
        }
        if (!cancelled) {
          setStations(
            [...body].filter((station) => station.id).sort((a, b) => DISTRICTS.indexOf(a.district) - DISTRICTS.indexOf(b.district))
          );
        }
      } catch (err) {
        if (!cancelled) setStationsError(err instanceof Error ? err.message : "Could not load delivery stations");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [ready]);

  useEffect(() => {
    if (stationId || !deliveryStation?.id) return;
    setStationId(deliveryStation.id);
  }, [deliveryStation, stationId]);

  const blocked = lines.some((l) =>
    l.kind === "bundle" ? l.products.some((p) => p.stockStatus === "Out of Stock") : l.product.stockStatus === "Out of Stock"
  );

  async function startDepositCharge(input: { channel: "mobile" | "bank"; mobile?: string }) {
    let order = placedRef.current;
    if (!order) {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deliveryStationId: stationId }),
      });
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
        itemCount,
      };
      placedRef.current = order;
      setPlaced(order);
      clearCart();
    }

    const res = await fetch(`/api/orders/${order.orderId}/deposit`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ channel: input.channel, mobile: input.mobile }),
    });
    const body = (await res.json().catch(() => null)) as {
      chargeId?: string;
      method?: string;
      expiresAt?: string;
      account?: { bank: string; name: string; number: string };
      error?: string;
      message?: string;
    } | null;
    if (!res.ok || !body?.chargeId) {
      throw new Error(body?.error ?? body?.message ?? "Could not start the payment");
    }
    return {
      chargeId: body.chargeId,
      method: body.method,
      expiresAt: body.expiresAt,
      account: body.account,
    };
  }

  if (!ready || isPending || !user || (isLoading && lines.length === 0 && !placed)) {
    return <BrandLoader label="Loading cart" />;
  }

  const selectedStation = stations.find((station) => station.id === stationId) ?? null;
  const quoted = splitDeposit(subtotal);
  const depositMwk = placed?.depositMwk ?? quoted.depositMwk;
  const balanceMwk = placed?.balanceMwk ?? quoted.balanceMwk;
  const summaryCount = lines.length > 0 ? itemCount : placed?.itemCount ?? itemCount;
  const orderTotal = depositMwk + balanceMwk;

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

      <div className="mt-10 flex flex-col items-start gap-6 lg:flex-row lg:gap-8">
        {lines.length > 0 && (
        <section className="w-full min-h-0 min-w-0 flex-1 rounded-3xl border border-indigo-950/10 bg-white lg:sticky lg:top-28 lg:max-h-[calc(100dvh-8rem)] lg:overflow-y-auto">
          <div className="divide-y divide-indigo-950/10 px-5 sm:px-6">
          {lines.map((l) => {
            if (l.kind === "bundle") {
              const imageSrc = l.bundle.imageUrl;
              const lineTotal = l.unitPriceMwk * l.qty;
              const listTotal = l.listPriceMwk * l.qty;
              const blocked = l.products.some((p) => p.stockStatus === "Out of Stock");
              return (
                <div key={l.id} className="flex items-center gap-4 py-5">
                  <Link href={`/bundles#${l.bundle.slug}`} className="relative h-24 w-24 shrink-0">
                    {imageSrc ? (
                      <Image
                        src={imageSrc}
                        alt={l.bundle.name}
                        fill
                        unoptimized={isRemoteImageSrc(imageSrc)}
                        className="rounded-xl object-contain"
                      />
                    ) : (
                      <span className="flex h-full min-h-24 items-center justify-center rounded-xl bg-[#F3F1EA] text-indigo-950/30">
                        <ShoppingBag className="h-8 w-8" />
                      </span>
                    )}
                  </Link>
                  <div className="flex min-w-0 flex-1 flex-col gap-3">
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
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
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
                      <span className="ml-auto whitespace-nowrap text-right">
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
              <div key={l.id} className="flex items-center gap-4 py-5">
                <Link href={`/products/${l.product.slug}`} className="shrink-0">
                  <CatalogueImage
                    src={imageSrc}
                    alt={l.product.name}
                    icon={l.product.icon}
                    contain
                    className="h-24 w-24"
                  />
                </Link>
                <div className="flex min-w-0 flex-1 flex-col gap-3">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="brand-label text-indigo-950/40">{l.product.brand}</p>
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
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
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
                    <span className="ml-auto whitespace-nowrap font-display text-base text-indigo-950">{formatMWK(lineTotal)}</span>
                  </div>
                </div>
              </div>
            );
          })}
          </div>
        </section>
        )}

        <aside className={`w-full shrink-0 lg:sticky lg:top-28 ${lines.length === 0 ? "lg:mx-auto lg:w-[440px]" : "lg:w-[380px]"}`}>
        <div className="rounded-3xl bg-indigo-950 p-8 text-ivory">
          <p className="font-display text-lg">Order Summary</p>
          <div className="mt-6 space-y-3 text-sm">
            <div className="flex justify-between gap-4 text-ivory/70">
              <span>Items ({summaryCount}):</span>
              <span className="font-mono text-ivory">--</span>
            </div>
            <div className="flex justify-between gap-4 text-ivory/70">
              <span>Shipping & handling:</span>
              <span className="text-ivory">Free</span>
            </div>
            <div className="flex justify-between gap-4 text-ivory/70">
              <span>Estimated tax to be collected:*</span>
              <span className="font-mono text-ivory">--</span>
            </div>
            <div className="flex justify-between gap-4 border-t border-ivory/15 pt-3 text-base text-ivory">
              <span className="font-medium">Order total:</span>
              <span className="font-display">{formatMWK(orderTotal)}</span>
            </div>
            <div className="flex justify-between gap-4 text-ivory/70">
              <span>Deposit (25%):</span>
              <span className="font-mono text-gold-300">{formatMWK(depositMwk)}</span>
            </div>
          </div>
          <div className="mt-6">
            <p id="checkout-station-label" className="text-sm text-ivory/80">
              Delivery station
            </p>
            <div className="mt-2">
              <PillSelect
                id="checkout-station"
                ariaLabel="Delivery station"
                fullWidth
                disabled={Boolean(placed) || stations.length === 0}
                value={stationId}
                onChange={setStationId}
                options={[
                  { value: "", label: stations.length === 0 ? "Loading stations" : "Select a station" },
                  ...stations.flatMap((station) =>
                    station.id
                      ? [{ value: station.id, label: `${station.district} — ${station.address}` }]
                      : []
                  ),
                ]}
              />
            </div>
          </div>
          {selectedStation && (
            <p className="mt-2 text-xs leading-relaxed text-ivory/55">
              Collect from {selectedStation.address}. Phone {selectedStation.phone}.
            </p>
          )}
          {stationsError && <p className="mt-2 text-xs text-gold-300">{stationsError}</p>}
          <MobileMoneyForm
            key={retryKey}
            payLabel="Pay deposit"
            fieldId="cart-mobile"
            disabled={!placed && (!stationId || blocked || lines.length === 0)}
            disabledReason={
              !stationId
                ? "Choose a delivery station for this order."
                : blocked
                  ? "Remove out-of-stock items before paying."
                  : undefined
            }
            orderNumber={placed?.orderNumber}
            exactAmountMwk={depositMwk}
            startCharge={startDepositCharge}
            onSuccess={() => {
              const orderNumber = placedRef.current?.orderNumber;
              if (orderNumber) router.push(`/orders/${orderNumber}/confirmation`);
            }}
            onRetryNewOrder={
              placed
                ? async () => {
                    const orderNumber = placedRef.current?.orderNumber;
                    if (!orderNumber) return;
                    const res = await fetch(`/api/orders/${orderNumber}/retry`, { method: "POST" });
                    if (res.ok) {
                      await refresh();
                      placedRef.current = null;
                      setPlaced(null);
                      setRetryKey((k) => k + 1);
                    }
                  }
                : undefined
            }
            tone="navy"
            onCancel={
              placed
                ? () => {
                    const orderNumber = placedRef.current?.orderNumber;
                    if (orderNumber) router.push(`/orders/${orderNumber}`);
                  }
                : undefined
            }
          />
          <p className="mt-4 text-center text-xs text-ivory/40">
            <Link href="/terms" className="hover:text-gold-300">
              Terms
            </Link>
            {" · "}
            <Link href="/privacy" className="hover:text-gold-300">
              Privacy
            </Link>
          </p>
        </div>
        </aside>
      </div>
    </div>
  );
}
