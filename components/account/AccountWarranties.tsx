"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import BrandLoader from "@/components/ui/BrandLoader";
import { formatCalendarDate, warrantyCountdownLabel } from "@/lib/warranty-policy";

type AccountWarranty = {
  id: string;
  serialNumber: string;
  orderNumber: string;
  collectionDate: string;
  coverEnd: string;
  daysRemaining: number;
  expired: boolean;
  product: { id: string; name: string } | null;
};

export default function AccountWarranties() {
  const [warranties, setWarranties] = useState<AccountWarranty[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/account/warranties");
        const data = (await res.json()) as { warranties?: AccountWarranty[]; error?: string };
        if (cancelled) return;
        if (!res.ok || !data.warranties) {
          setLoadError(data.error ?? "Could not load warranties.");
          setWarranties([]);
          return;
        }
        setWarranties(data.warranties);
      } catch {
        if (!cancelled) {
          setLoadError("Could not load warranties.");
          setWarranties([]);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <section className="mt-10 rounded-2xl border border-indigo-950/10 bg-white p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="font-display text-xl text-indigo-950">Warranties</p>
          <p className="mt-1 text-sm text-indigo-950/55">
            Three-month technical cover from the collection date. Physical damage is not covered.
          </p>
        </div>
        <Link
          href="/warranty"
          className="inline-flex shrink-0 items-center justify-center rounded-full bg-indigo-950 px-5 py-2.5 text-sm font-medium text-ivory transition hover:bg-indigo-900"
        >
          Register warranty
        </Link>
      </div>

      {warranties === null && <BrandLoader compact label="Loading warranties" />}

      {loadError && <p className="mt-6 text-sm text-rust">{loadError}</p>}

      {warranties && warranties.length === 0 && !loadError && (
        <p className="mt-6 text-sm text-indigo-950/50">You have no registered warranties.</p>
      )}

      {warranties && warranties.length > 0 && (
        <ul className="mt-6 space-y-4">
          {warranties.map((row) => {
            const label = warrantyCountdownLabel(row);
            return (
              <li key={row.id} className="border-t border-indigo-950/10 pt-4 first:border-t-0 first:pt-0">
                <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
                  <p className="text-sm text-indigo-950">{row.product?.name ?? "Appliance"}</p>
                  <p className={`text-sm ${row.expired ? "text-indigo-950/45" : "text-indigo-950"}`}>{label}</p>
                </div>
                <p className="mt-1 font-mono text-xs text-indigo-950/45">{row.serialNumber}</p>
                <p className="mt-1 text-xs text-indigo-950/50">
                  {row.orderNumber} · Collected {formatCalendarDate(row.collectionDate)} · Cover ends{" "}
                  {formatCalendarDate(row.coverEnd)}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
