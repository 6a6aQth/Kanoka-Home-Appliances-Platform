"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { ArrowLeft } from "lucide-react";
import AccountReviews from "@/components/account/AccountReviews";
import BrandLoader from "@/components/ui/BrandLoader";
import { useAuth } from "@/context/AuthContext";
import { loginHref } from "@/lib/auth/safe-next";

export default function AccountReviewsPage() {
  const router = useRouter();
  const pathname = usePathname();
  const { user, isPending } = useAuth();

  useEffect(() => {
    if (isPending || user) return;
    router.replace(loginHref(pathname));
  }, [isPending, user, router, pathname]);

  if (isPending || !user) {
    return <BrandLoader label="Loading reviews" />;
  }

  return (
    <div className="mx-auto max-w-xl px-6 py-14 lg:px-10">
      <Link href="/account" className="inline-flex items-center gap-2 text-sm text-indigo-950/60 hover:text-gold-600">
        <ArrowLeft className="h-4 w-4" /> Your account
      </Link>
      <p className="mt-8 eyebrow text-gold-600">Reviews</p>
      <h1 className="mt-3 font-display text-4xl text-indigo-950">Your reviews</h1>
      <p className="mt-3 text-sm text-indigo-950/60">
        Choose a product you have bought. It appears once the order is ready for collection, the same stage that starts the warranty count and opens warranty registration.
      </p>
      <AccountReviews />
    </div>
  );
}
