"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { ArrowLeft } from "lucide-react";
import AccountWarranties from "@/components/account/AccountWarranties";
import BrandLoader from "@/components/ui/BrandLoader";
import { useAuth } from "@/context/AuthContext";
import { loginHref } from "@/lib/auth/safe-next";

export default function AccountWarrantiesPage() {
  const router = useRouter();
  const pathname = usePathname();
  const { user, isPending } = useAuth();

  useEffect(() => {
    if (isPending || user) return;
    router.replace(loginHref(pathname));
  }, [isPending, user, router, pathname]);

  if (isPending || !user) {
    return <BrandLoader label="Loading warranties" />;
  }

  return (
    <div className="mx-auto max-w-xl px-6 py-14 lg:px-10">
      <Link href="/account" className="inline-flex items-center gap-2 text-sm text-indigo-950/60 hover:text-gold-600">
        <ArrowLeft className="h-4 w-4" /> Your account
      </Link>
      <p className="mt-8 eyebrow text-gold-600">Warranties</p>
      <h1 className="mt-3 font-display text-4xl text-indigo-950">Your warranties</h1>
      <p className="mt-3 text-sm text-indigo-950/60">
        The 3-month technical warranty starts when an order is ready for collection. You can register a serial from that point, and after the order is collected. Physical damage is not covered.
      </p>
      <AccountWarranties />
    </div>
  );
}
