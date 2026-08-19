"use client";

import { useState } from "react";
import { ShieldCheck, CheckCircle2 } from "lucide-react";
import { products } from "@/lib/data";

export default function WarrantyPage() {
  const [submitted, setSubmitted] = useState(false);

  return (
    <div className="mx-auto max-w-3xl px-6 py-20">
      <div className="text-center">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-indigo-950">
          <ShieldCheck className="h-6 w-6 text-gold-400" />
        </span>
        <p className="mt-6 eyebrow text-gold-600">Warranty</p>
        <h1 className="mt-3 font-display text-4xl text-indigo-950">Register your appliance</h1>
        <p className="mt-4 text-indigo-950/60">
          Every Kanoka appliance is covered by a 6 day warranty from date of delivery.
          Register below to activate cover and speed up any future claim.
        </p>
      </div>

      {submitted ? (
        <div className="mt-12 flex flex-col items-center rounded-3xl bg-moss/10 px-8 py-16 text-center">
          <CheckCircle2 className="h-10 w-10 text-moss" />
          <h2 className="mt-5 font-display text-2xl text-indigo-950">Warranty registered</h2>
          <p className="mt-2 max-w-sm text-sm text-indigo-950/60">
            A confirmation has been sent to your email with your 6-day cover window and claim reference.
          </p>
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setSubmitted(true);
          }}
          className="mt-14 space-y-6 rounded-3xl bg-stone-150 p-8"
        >
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
            <div>
              <label className="mb-2 block text-xs font-medium uppercase tracking-wideish text-indigo-950/50">Full name</label>
              <input required placeholder="Chikondi Banda" className="w-full rounded-xl border border-indigo-950/15 bg-ivory px-4 py-3.5 text-sm outline-none focus:border-gold-500" />
            </div>
            <div>
              <label className="mb-2 block text-xs font-medium uppercase tracking-wideish text-indigo-950/50">Order number</label>
              <input required placeholder="KG-10482" className="w-full rounded-xl border border-indigo-950/15 bg-ivory px-4 py-3.5 text-sm outline-none focus:border-gold-500" />
            </div>
          </div>

          <div>
            <label className="mb-2 block text-xs font-medium uppercase tracking-wideish text-indigo-950/50">Product</label>
            <select required className="w-full rounded-xl border border-indigo-950/15 bg-ivory px-4 py-3.5 text-sm outline-none focus:border-gold-500">
              <option value="">Select the appliance you purchased</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
            <div>
              <label className="mb-2 block text-xs font-medium uppercase tracking-wideish text-indigo-950/50">Serial number</label>
              <input required placeholder="e.g. KN-2026-XXXXX" className="w-full rounded-xl border border-indigo-950/15 bg-ivory px-4 py-3.5 text-sm outline-none focus:border-gold-500" />
            </div>
            <div>
              <label className="mb-2 block text-xs font-medium uppercase tracking-wideish text-indigo-950/50">Delivery date</label>
              <input required type="date" className="w-full rounded-xl border border-indigo-950/15 bg-ivory px-4 py-3.5 text-sm outline-none focus:border-gold-500" />
            </div>
          </div>

          <button type="submit" className="w-full rounded-full bg-indigo-950 py-4 text-sm font-medium tracking-wide text-ivory transition hover:bg-indigo-900">
            Register warranty
          </button>
        </form>
      )}
    </div>
  );
}
