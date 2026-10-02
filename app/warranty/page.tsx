"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ShieldCheck, CheckCircle2 } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { loginHref } from "@/lib/auth/safe-next";
import { ORDER_STATUS_LABEL, type OrderDetail, type OrderSummary } from "@/lib/order-types";
import {
  WARRANTY_COLLECTION_DATE_MISSING,
  WARRANTY_ELIGIBLE_STATUS,
  earliestCollectionDate,
  formatCalendarDate,
} from "@/lib/warranty-policy";
import BrandLoader from "@/components/ui/BrandLoader";

type UnitRow = {
  key: string;
  productId: string;
  name: string;
  unitLabel: string | null;
  serial: string;
  selected: boolean;
};

function unitsFromOrder(detail: OrderDetail): UnitRow[] {
  const units: UnitRow[] = [];
  for (const line of detail.lines) {
    const qty = Math.max(1, line.quantity);
    for (let index = 0; index < qty; index += 1) {
      units.push({
        key: `${line.productId}-${index}`,
        productId: line.productId,
        name: line.name,
        unitLabel: qty > 1 ? `${index + 1} of ${qty}` : null,
        serial: "",
        selected: false,
      });
    }
  }
  return units;
}

export default function WarrantyPage() {
  const router = useRouter();
  const pathname = usePathname();
  const { user, isPending } = useAuth();
  const [ready, setReady] = useState(false);
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [ordersLoaded, setOrdersLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [orderNumber, setOrderNumber] = useState("");
  const [units, setUnits] = useState<UnitRow[]>([]);
  const [loadingOrder, setLoadingOrder] = useState(false);
  const [collectionDate, setCollectionDate] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [registeredCount, setRegisteredCount] = useState(0);

  useEffect(() => {
    if (isPending) return;
    if (!user) {
      router.replace(loginHref(pathname));
      return;
    }
    setReady(true);
  }, [isPending, user, router, pathname]);

  useEffect(() => {
    if (!ready || !user) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/orders");
        const body = (await res.json().catch(() => null)) as { orders?: OrderSummary[]; error?: string } | null;
        if (!res.ok) {
          throw new Error(body?.error ?? "Could not load your orders");
        }
        if (!cancelled) setOrders(body?.orders ?? []);
      } catch (err) {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : "Could not load your orders");
      } finally {
        if (!cancelled) setOrdersLoaded(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [ready, user]);

  const eligible = orders.filter((o) => o.status === WARRANTY_ELIGIBLE_STATUS);

  const onOrderChange = async (nextNumber: string) => {
    setOrderNumber(nextNumber);
    setUnits([]);
    setCollectionDate(null);
    setSubmitError(null);
    if (!nextNumber) return;
    setLoadingOrder(true);
    try {
      const res = await fetch(`/api/orders/${nextNumber}`);
      const body = (await res.json().catch(() => null)) as (OrderDetail & { error?: string }) | null;
      if (!res.ok || !body || !Array.isArray(body.lines)) {
        throw new Error(body?.error ?? "Could not load products on this order");
      }
      setCollectionDate(earliestCollectionDate(body.events ?? []));
      setUnits(unitsFromOrder(body));
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Could not load products on this order");
    } finally {
      setLoadingOrder(false);
    }
  };

  const submit = async (wholeOrder: boolean) => {
    setSubmitError(null);
    const chosen = wholeOrder ? units : units.filter((unit) => unit.selected);
    if (chosen.length === 0) {
      setSubmitError(wholeOrder ? "This order has no products to register." : "Select at least one product.");
      return;
    }
    if (chosen.some((unit) => !unit.serial.trim())) {
      setSubmitError(
        wholeOrder
          ? "Enter a serial number for every appliance on this order."
          : "Enter a serial number for each selected product."
      );
      return;
    }
    if (!collectionDate) {
      setSubmitError(WARRANTY_COLLECTION_DATE_MISSING);
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/warranty", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderNumber,
          wholeOrder,
          items: chosen.map((unit) => ({ productId: unit.productId, serialNumber: unit.serial })),
        }),
      });
      const body = (await res.json().catch(() => null)) as { registrations?: unknown[]; error?: string } | null;
      if (!res.ok) {
        throw new Error(body?.error ?? "Could not register warranty");
      }
      setRegisteredCount(body?.registrations?.length ?? chosen.length);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Could not register warranty");
    } finally {
      setSubmitting(false);
    }
  };

  if (!ready || isPending || !user) {
    return <BrandLoader label="Loading warranty" />;
  }

  return (
    <div className="mx-auto max-w-3xl px-6 py-20">
      <div className="text-center">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-indigo-950">
          <ShieldCheck className="h-6 w-6 text-gold-400" />
        </span>
        <p className="mt-6 eyebrow text-gold-600">Warranty</p>
        <h1 className="mt-3 font-display text-4xl text-indigo-950">Register your appliance</h1>
        <div className="mx-auto mt-6 max-w-lg space-y-3 text-sm leading-relaxed text-indigo-950/70">
          <p>
            Check every item on an order for technical problems in the first 5 days after collection. Registration is
            not required for this.
          </p>
          <p>
            Registering a serial is only for the 3-month technical warranty. It does not cover physical damage.
          </p>
        </div>
        {ordersLoaded && eligible.length > 0 && (
          <p className="mt-4 text-indigo-950/60">
            Choose a ready-for-collection order, then register the products you want covered, or register every product
            on that order.
          </p>
        )}
      </div>

      {registeredCount > 0 ? (
        <div className="mt-12 flex flex-col items-center rounded-3xl bg-moss/10 px-8 py-16 text-center">
          <CheckCircle2 className="h-10 w-10 text-moss" />
          <h2 className="mt-5 font-display text-2xl text-indigo-950">Warranty registered</h2>
          <p className="mt-2 max-w-sm text-sm text-indigo-950/60">
            {registeredCount === 1
              ? "One appliance is on the 3-month technical warranty."
              : `${registeredCount} appliances are on the 3-month technical warranty.`}{" "}
            Physical damage is not covered. We have not sent an email confirmation yet — keep your order number and
            serial numbers for any claim.
          </p>
        </div>
      ) : !ordersLoaded ? (
        <div className="mt-14">
          <BrandLoader compact label="Loading orders" />
        </div>
      ) : loadError ? (
        <p className="mt-14 text-center text-sm text-rust">{loadError}</p>
      ) : eligible.length === 0 ? (
        <div className="mt-12 rounded-3xl bg-stone-150 px-8 py-16 text-center">
          <p className="mx-auto max-w-sm text-sm leading-relaxed text-indigo-950/70">
            You can register a warranty once an order is ready for collection.
          </p>
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submit(false);
          }}
          className="mt-14 space-y-6 rounded-3xl bg-stone-150 p-8"
        >
          {submitError && <p className="text-sm text-rust">{submitError}</p>}

          <div>
            <label
              htmlFor="warranty-order"
              className="mb-2 block text-xs font-medium uppercase tracking-wideish text-indigo-950/50"
            >
              Order number
            </label>
            <select
              id="warranty-order"
              required
              value={orderNumber}
              onChange={(e) => void onOrderChange(e.target.value)}
              className="w-full rounded-xl border border-indigo-950/15 bg-ivory px-4 py-3.5 text-sm outline-none focus:border-gold-500"
            >
              <option value="">Select an order by number</option>
              {eligible.map((o) => (
                <option key={o.id} value={o.orderNumber}>
                  {o.orderNumber} · {ORDER_STATUS_LABEL[o.status]} ·{" "}
                  {new Date(o.createdAt).toLocaleDateString("en-GB")}
                </option>
              ))}
            </select>
          </div>

          {loadingOrder && <BrandLoader compact label="Loading products" />}

          {orderNumber && !loadingOrder && units.length > 0 && (
            <fieldset className="space-y-3">
              <legend className="mb-2 text-xs font-medium uppercase tracking-wideish text-indigo-950/50">
                Products on this order
              </legend>
              {units.map((unit) => (
                <label
                  key={unit.key}
                  className="flex flex-col gap-3 rounded-2xl border border-indigo-950/10 bg-ivory p-4 sm:flex-row sm:items-center"
                >
                  <span className="flex min-w-0 flex-1 items-start gap-3">
                    <input
                      type="checkbox"
                      checked={unit.selected}
                      onChange={(e) =>
                        setUnits((prev) =>
                          prev.map((row) => (row.key === unit.key ? { ...row, selected: e.target.checked } : row))
                        )
                      }
                      className="mt-1"
                    />
                    <span>
                      <span className="block text-sm text-indigo-950">{unit.name}</span>
                      {unit.unitLabel && <span className="block text-xs text-indigo-950/45">{unit.unitLabel}</span>}
                    </span>
                  </span>
                  <input
                    value={unit.serial}
                    onChange={(e) =>
                      setUnits((prev) =>
                        prev.map((row) => (row.key === unit.key ? { ...row, serial: e.target.value } : row))
                      )
                    }
                    placeholder="Serial number"
                    aria-label={`Serial number for ${unit.name}${unit.unitLabel ? `, ${unit.unitLabel}` : ""}`}
                    className="w-full rounded-xl border border-indigo-950/15 bg-white px-3 py-2.5 font-mono text-sm outline-none focus:border-gold-500 sm:max-w-xs"
                  />
                </label>
              ))}
            </fieldset>
          )}

          {orderNumber && !loadingOrder && (
            <div>
              <p className="mb-2 text-xs font-medium uppercase tracking-wideish text-indigo-950/50">
                Collection date
              </p>
              {collectionDate ? (
                <p className="rounded-xl border border-indigo-950/10 bg-ivory px-4 py-3.5 text-sm text-indigo-950">
                  {formatCalendarDate(collectionDate)}
                  <span className="mt-1 block text-xs text-indigo-950/45">
                    Taken from when this order became ready for collection.
                  </span>
                </p>
              ) : (
                <p className="text-sm text-rust">{WARRANTY_COLLECTION_DATE_MISSING}</p>
              )}
            </div>
          )}

          <div className="flex flex-col gap-3 sm:flex-row">
            <button
              type="submit"
              disabled={submitting || eligible.length === 0 || units.length === 0 || !collectionDate}
              className="w-full rounded-full bg-indigo-950 py-4 text-sm font-medium tracking-wide text-ivory transition hover:bg-indigo-900 disabled:opacity-60"
            >
              {submitting ? "Registering…" : "Register selected products"}
            </button>
            <button
              type="button"
              disabled={submitting || eligible.length === 0 || units.length === 0 || !collectionDate}
              onClick={() => void submit(true)}
              className="w-full rounded-full border border-indigo-950/20 py-4 text-sm font-medium tracking-wide text-indigo-950 transition hover:bg-ivory disabled:opacity-60"
            >
              Register whole order
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
