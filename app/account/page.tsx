"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ClipboardList, MapPin, ShieldCheck } from "lucide-react";
import AccountReviews from "@/components/account/AccountReviews";
import AccountWarranties from "@/components/account/AccountWarranties";
import BrandLoader from "@/components/ui/BrandLoader";
import NavySpinner from "@/components/ui/NavySpinner";
import { useAuth } from "@/context/AuthContext";
import { loginHref } from "@/lib/auth/safe-next";

const cards = [
  {
    href: "/orders",
    title: "Orders",
    description: "Track an order, or open one you already placed.",
    icon: ClipboardList,
  },
  {
    href: "/warranty",
    title: "Warranties",
    description: "Register a serial for the 3-month technical warranty once the order is ready for collection.",
    icon: ShieldCheck,
  },
  {
    href: "/account/address",
    title: "Your address",
    description: "The station you collect from.",
    icon: MapPin,
  },
];

export default function AccountPage() {
  const router = useRouter();
  const pathname = usePathname();
  const { user, isPending, signOut } = useAuth();
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    if (isPending || user) return;
    router.replace(loginHref(pathname));
  }, [isPending, user, router, pathname]);

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await signOut();
      router.push("/");
    } finally {
      setSigningOut(false);
    }
  };

  if (isPending || !user) {
    return <BrandLoader label="Loading account" />;
  }

  return (
    <div className="mx-auto max-w-5xl px-6 py-14 lg:px-10">
      <p className="eyebrow text-gold-600">Account</p>
      <h1 className="mt-3 font-display text-4xl text-indigo-950">Your account</h1>
      <p className="mt-2 text-sm text-indigo-950/60">
        {user.name}
        <span className="text-indigo-950/40"> · {user.email}</span>
      </p>

      <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.href}
              href={card.href}
              className="rounded-2xl border border-indigo-950/10 bg-white p-6 transition hover:border-gold-500"
            >
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-stone-150 text-indigo-950">
                <Icon className="h-5 w-5" />
              </span>
              <p className="mt-4 font-display text-xl text-indigo-950">{card.title}</p>
              <p className="mt-1 text-sm text-indigo-950/55">{card.description}</p>
            </Link>
          );
        })}
      </div>

      <AccountWarranties />

      <AccountReviews />

      <div className="mt-12 border-t border-indigo-950/10 pt-8">
        <button
          type="button"
          disabled={signingOut}
          onClick={() => void handleSignOut()}
          className="inline-flex items-center gap-2 rounded-full border border-indigo-950/15 px-6 py-3 text-sm font-medium text-indigo-950 transition hover:border-indigo-950/40 disabled:opacity-60"
        >
          {signingOut ? <NavySpinner className="h-4 w-4" /> : null}
          {signingOut ? "Signing out" : "Sign out"}
        </button>
      </div>
    </div>
  );
}
