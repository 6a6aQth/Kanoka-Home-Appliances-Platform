"use client";

import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ArrowRight, Check, Loader2 } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useCart } from "@/context/CartContext";
import { loginHref } from "@/lib/auth/safe-next";

export default function AddBundleButton({ bundleId }: { bundleId: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user } = useAuth();
  const { addBundle, lastAdded, error } = useCart();
  const [busy, setBusy] = useState(false);
  const justAdded = lastAdded === bundleId;

  return (
    <div className="mt-8">
      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          if (!user) {
            router.push(loginHref(pathname));
            return;
          }
          setBusy(true);
          try {
            await addBundle(bundleId);
          } finally {
            setBusy(false);
          }
        }}
        className="inline-flex items-center gap-2 rounded-full bg-indigo-950 px-7 py-3.5 text-sm font-medium text-ivory transition hover:bg-indigo-900 disabled:opacity-60"
      >
        {busy ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : justAdded ? (
          <>
            <Check className="h-4 w-4" /> Added to cart
          </>
        ) : (
          <>
            Add this bundle <ArrowRight className="h-4 w-4" />
          </>
        )}
      </button>
      {error && <p className="mt-2 text-sm text-rust">{error}</p>}
    </div>
  );
}
