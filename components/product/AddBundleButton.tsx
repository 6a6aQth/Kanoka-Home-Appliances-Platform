"use client";

import { usePathname, useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { Button as StatefulButton } from "@/components/ui/stateful-button";
import { useAuth } from "@/context/AuthContext";
import { useCart } from "@/context/CartContext";
import { loginHref } from "@/lib/auth/safe-next";

export default function AddBundleButton({ bundleId }: { bundleId: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user } = useAuth();
  const { addBundle, error } = useCart();

  return (
    <div className="mt-6">
      <StatefulButton
        onClick={async () => {
          if (!user) {
            router.push(loginHref(pathname));
            throw new Error("Sign in required");
          }
          const added = await addBundle(bundleId);
          if (!added) throw new Error("Could not add bundle");
        }}
        className="bg-gold-400 px-7 py-3.5 text-indigo-950 hover:bg-gold-300"
      >
        Add this bundle <ArrowRight className="h-4 w-4" />
      </StatefulButton>
      {error && <p className="mt-2 text-sm text-gold-200">{error}</p>}
    </div>
  );
}
