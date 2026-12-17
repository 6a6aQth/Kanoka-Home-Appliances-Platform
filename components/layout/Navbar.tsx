"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { Heart, ShoppingBag, User, Menu, X } from "lucide-react";
import NavySpinner from "@/components/ui/NavySpinner";
import { Button as StatefulButton } from "@/components/ui/stateful-button";
import CatalogueSearch from "./CatalogueSearch";
import { useCart } from "@/context/CartContext";
import { useWishlist } from "@/context/WishlistContext";
import { useAuth } from "@/context/AuthContext";
import { loginHref } from "@/lib/auth/safe-next";

const links = [
  { href: "/products", label: "Showroom" },
  { href: "/bundles", label: "Bundles" },
  { href: "/delivery", label: "Stations" },
  { href: "/warranty", label: "Warranty" },
];

function openSignIn(router: ReturnType<typeof useRouter>, href: string) {
  const target = href.split("?")[0] || "/login";
  router.push(href);
  return new Promise<void>((resolve, reject) => {
    const start = Date.now();
    const tick = () => {
      if (window.location.pathname === target) {
        resolve();
        return;
      }
      if (Date.now() - start > 8000) {
        reject(new Error("Could not open sign in"));
        return;
      }
      window.setTimeout(tick, 50);
    };
    tick();
  });
}

export default function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { itemCount } = useCart();
  const { items } = useWishlist();
  const { user, isPending, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await signOut();
      setOpen(false);
    } finally {
      setSigningOut(false);
    }
  };

  if (pathname?.startsWith("/dashboard")) return null;

  return (
    <header className="sticky top-0 z-50 border-b border-indigo-950/10 bg-ivory/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-4 sm:h-20 sm:gap-4 sm:px-6 lg:h-24 lg:gap-6 lg:px-10">
        <Link href="/" className="flex min-w-0 shrink items-center">
          <Image
            src="/Actual Logo.png"
            alt="Kanoka"
            width={340}
            height={96}
            className="h-10 w-auto max-w-[6.25rem] object-contain object-left sm:h-14 sm:max-w-none lg:h-16"
            priority
          />
        </Link>

        <nav className="hidden items-center gap-9 lg:flex">
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className={`text-sm tracking-wide transition hover:text-gold-600 ${pathname === l.href ? "text-indigo-950 font-medium" : "text-indigo-950/60"
                }`}
            >
              {l.label}
            </Link>
          ))}
        </nav>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <CatalogueSearch />
          {user ? (
            <Link
              href="/account"
              aria-label="Account"
              className="flex h-10 w-10 items-center justify-center rounded-full text-indigo-950/70 transition hover:bg-indigo-950/5"
            >
              <User className="h-4.5 w-4.5" />
              <span className="sr-only">Signed in as {user.name}</span>
            </Link>
          ) : isPending ? (
            <div className="hidden h-10 w-24 animate-pulse rounded-full bg-indigo-950/10 lg:block" aria-hidden="true" />
          ) : (
            <div className="hidden lg:block">
              <StatefulButton
                type="button"
                className="bg-indigo-950 px-5 py-2.5 text-sm font-medium text-ivory hover:bg-indigo-900"
                onClick={() => openSignIn(router, loginHref(pathname))}
              >
                Sign In
              </StatefulButton>
            </div>
          )}
          {user && (
            <>
              <Link
                href="/wishlist"
                aria-label="Wishlist"
                className="relative hidden h-10 w-10 items-center justify-center rounded-full text-indigo-950/70 transition hover:bg-indigo-950/5 lg:flex"
              >
                <Heart className="h-4.5 w-4.5" />
                {items.length > 0 && (
                  <span className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-rust text-[0.6rem] text-ivory">
                    {items.length}
                  </span>
                )}
              </Link>
              <Link
                href="/cart"
                aria-label="Cart"
                className="relative flex h-10 w-10 items-center justify-center rounded-full text-indigo-950/70 transition hover:bg-indigo-950/5"
              >
                <ShoppingBag className="h-4.5 w-4.5" />
                {itemCount > 0 && (
                  <span className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-gold-500 text-[0.6rem] text-indigo-950">
                    {itemCount}
                  </span>
                )}
              </Link>
            </>
          )}
          <button
            aria-label="Open menu"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-indigo-950/70 lg:hidden"
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {open && (
        <nav className="flex flex-col gap-1 border-t border-indigo-950/10 bg-ivory px-6 py-4 lg:hidden">
          {links.map((l) => (
            <Link key={l.href} href={l.href} onClick={() => setOpen(false)} className="rounded-lg px-2 py-3 text-sm text-indigo-950/80 hover:bg-indigo-950/5">
              {l.label}
            </Link>
          ))}
          {user ? (
            <>
              <Link href="/account" onClick={() => setOpen(false)} className="rounded-lg px-2 py-3 text-sm text-indigo-950/80 hover:bg-indigo-950/5">
                Account
              </Link>
              <Link href="/orders" onClick={() => setOpen(false)} className="rounded-lg px-2 py-3 text-sm text-indigo-950/80 hover:bg-indigo-950/5">
                Orders
              </Link>
              <Link href="/wishlist" onClick={() => setOpen(false)} className="rounded-lg px-2 py-3 text-sm text-indigo-950/80 hover:bg-indigo-950/5">
                Wishlist
              </Link>
              <Link href="/cart" onClick={() => setOpen(false)} className="rounded-lg px-2 py-3 text-sm text-indigo-950/80 hover:bg-indigo-950/5">
                Cart
              </Link>
              <button
                type="button"
                disabled={signingOut}
                onClick={() => void handleSignOut()}
                className="flex items-center gap-2 rounded-lg px-2 py-3 text-left text-sm text-indigo-950/80 hover:bg-indigo-950/5 disabled:opacity-60"
              >
                {signingOut ? <NavySpinner className="h-4 w-4" /> : null}
                {signingOut ? "Signing out" : "Sign out"}
              </button>
            </>
          ) : (
            <Link
              href={loginHref(pathname)}
              onClick={() => setOpen(false)}
              className="mt-2 rounded-full bg-indigo-950 px-4 py-3 text-center text-sm font-medium text-ivory"
            >
              Sign In
            </Link>
          )}
        </nav>
      )}
    </header>
  );
}
