"use client";

import { usePathname, useRouter } from "next/navigation";
import { ArrowRight, Check } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useCart } from "@/context/CartContext";
import { loginHref } from "@/lib/auth/safe-next";

export default function AddBundleButton({ bundleId }: { bundleId: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user } = useAuth();
  const { addBundle, lastAdded, addingKey, error } = useCart();
  const adding = addingKey === bundleId;
  const justAdded = !adding && lastAdded === bundleId;

  return (
    <div className="mt-6">
      <button
        type="button"
        disabled={adding}
        onClick={() => {
          if (!user) {
            router.push(loginHref(pathname));
            return;
          }
          void addBundle(bundleId);
        }}
        className="inline-flex items-center gap-2 rounded-full bg-gold-400 px-7 py-3.5 text-sm font-medium text-indigo-950 transition hover:bg-gold-300 disabled:opacity-60"
      >
        {adding ? (
          "Adding"
        ) : justAdded ? (
          <>
            <Check className="h-4 w-4" /> Added
          </>
        ) : (
          <>
            Add this bundle <ArrowRight className="h-4 w-4" />
          </>
        )}
      </button>
      {error && <p className="mt-2 text-sm text-gold-200">{error}</p>}
    </div>
  );
}
