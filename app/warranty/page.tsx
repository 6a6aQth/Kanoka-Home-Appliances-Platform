"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ShieldCheck, CheckCircle2 } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { loginHref } from "@/lib/auth/safe-next";
import { ORDER_STATUS_LABEL, type OrderStatus, type OrderSummary } from "@/lib/order-types";

const ELIGIBLE: OrderStatus[] = ["processing", "dispatched", "delivered"];

export default function WarrantyPage() {
  const router = useRouter();
  const pathname = usePathname();
  const { user, isPending } = useAuth();
  const [ready, setReady] = useState(false);
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [orderId, setOrderId] = useState("");
  const [serialNumber, setSerialNumber] = useState("");
  const [deliveryDate, setDeliveryDate] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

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
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [ready, user]);

  const eligible = orders.filter((o) => ELIGIBLE.includes(o.status));

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/warranty", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId, serialNumber, deliveryDate }),
      });
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) {
        throw new Error(body?.error ?? "Could not register warranty");
      }
      setSubmitted(true);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Could not register warranty");
    } finally {
      setSubmitting(false);
    }
  };

  if (!ready || isPending || !user) {
    return (
      <div className="mx-auto max-w-3xl px-6 py-32 text-center text-sm text-indigo-950/50">Loading warranty…</div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-6 py-20">
      <div className="text-center">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-indigo-950">
          <ShieldCheck className="h-6 w-6 text-gold-400" />
        </span>
        <p className="mt-6 eyebrow text-gold-600">Warranty</p>
        <h1 className="mt-3 font-display text-4xl text-indigo-950">Register your appliance</h1>
        <p className="mt-4 text-indigo-950/60">
          Every Kanoka appliance is covered by a 6 day warranty from date of delivery. Register below after your
          order is paid so we can match the serial to your purchase.
        </p>
      </div>

      {submitted ? (
        <div className="mt-12 flex flex-col items-center rounded-3xl bg-moss/10 px-8 py-16 text-center">
          <CheckCircle2 className="h-10 w-10 text-moss" />
          <h2 className="mt-5 font-display text-2xl text-indigo-950">Warranty registered</h2>
          <p className="mt-2 max-w-sm text-sm text-indigo-950/60">
            This registration is saved on your account. We have not sent an email confirmation yet — keep your order
            id and serial number for any claim.
          </p>
        </div>
      ) : (
        <form onSubmit={(e) => void onSubmit(e)} className="mt-14 space-y-6 rounded-3xl bg-stone-150 p-8">
          {loadError && <p className="text-sm text-rust">{loadError}</p>}
          {submitError && <p className="text-sm text-rust">{submitError}</p>}

          <div>
            <label
              htmlFor="warranty-order"
              className="mb-2 block text-xs font-medium uppercase tracking-wideish text-indigo-950/50"
            >
              Order
            </label>
            <select
              id="warranty-order"
              required
              value={orderId}
              onChange={(e) => setOrderId(e.target.value)}
              className="w-full rounded-xl border border-indigo-950/15 bg-ivory px-4 py-3.5 text-sm outline-none focus:border-gold-500"
            >
              <option value="">Select a paid order</option>
              {eligible.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.id.slice(0, 8)} · {ORDER_STATUS_LABEL[o.status]} ·{" "}
                  {new Date(o.createdAt).toLocaleDateString("en-GB")}
                </option>
              ))}
            </select>
            {eligible.length === 0 && !loadError && (
              <p className="mt-2 text-xs text-indigo-950/50">
                Warranty registration is available once an order is paid and in fulfilment. Unpaid or failed orders
                cannot be registered.
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
            <div>
              <label
                htmlFor="warranty-serial"
                className="mb-2 block text-xs font-medium uppercase tracking-wideish text-indigo-950/50"
              >
                Serial number
              </label>
              <input
                id="warranty-serial"
                required
                value={serialNumber}
                onChange={(e) => setSerialNumber(e.target.value)}
                placeholder="e.g. KN-2026-XXXXX"
                className="w-full rounded-xl border border-indigo-950/15 bg-ivory px-4 py-3.5 text-sm outline-none focus:border-gold-500"
              />
            </div>
            <div>
              <label
                htmlFor="warranty-delivery"
                className="mb-2 block text-xs font-medium uppercase tracking-wideish text-indigo-950/50"
              >
                Delivery date
              </label>
              <input
                id="warranty-delivery"
                required
                type="date"
                value={deliveryDate}
                onChange={(e) => setDeliveryDate(e.target.value)}
                className="w-full rounded-xl border border-indigo-950/15 bg-ivory px-4 py-3.5 text-sm outline-none focus:border-gold-500"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || eligible.length === 0}
            className="w-full rounded-full bg-indigo-950 py-4 text-sm font-medium tracking-wide text-ivory transition hover:bg-indigo-900 disabled:opacity-60"
          >
            {submitting ? "Registering…" : "Register warranty"}
          </button>
        </form>
      )}
    </div>
  );
}
