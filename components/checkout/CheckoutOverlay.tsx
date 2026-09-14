"use client";

import { LoaderCircle } from "lucide-react";

export default function CheckoutOverlay({
  title,
  detail,
}: {
  title: string;
  detail: string;
}) {
  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-ivory/85 px-6 backdrop-blur-sm">
      <div className="max-w-md rounded-3xl border border-indigo-950/10 bg-white p-8 text-center shadow-lg">
        <LoaderCircle className="mx-auto h-8 w-8 animate-spin text-gold-600" />
        <p className="mt-5 font-display text-2xl text-indigo-950">{title}</p>
        <p className="mt-2 text-sm text-indigo-950/60">{detail}</p>
      </div>
    </div>
  );
}
