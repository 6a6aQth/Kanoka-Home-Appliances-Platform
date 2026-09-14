"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Heart, ShoppingBag, User, Menu, X, Loader2 } from "lucide-react";
import CatalogueSearch from "./CatalogueSearch";
import { useCart } from "@/context/CartContext";
import { useWishlist } from "@/context/WishlistContext";
import { useAuth } from "@/context/AuthContext";
import { loginHref } from "@/lib/auth/safe-next";

const links = [
  { href: "/products", label: "Showroom" },
  { href: "/bundles", label: "Bundles" },
  { href: "/delivery", label: "Delivery" },
  { href: "/warranty", label: "Warranty" },
];

export default function Navbar() {
  const pathname = usePathname();
  const { itemCount } = useCart();
  const { items } = useWishlist();
  const { user, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await signOut();
      setAccountOpen(false);
      setOpen(false);
    } finally {
      setSigningOut(false);
    }
  };

  if (pathname?.startsWith("/dashboard")) return null;

  return (
    <header className="sticky top-0 z-50 border-b border-indigo-950/10 bg-ivory/90 backdrop-blur-md">
      <div className="mx-auto flex h-20 max-w-7xl items-center justify-between px-6 lg:px-10">
        <Link href="/" className="flex items-center gap-3">
          <Image
            src="/Actual Logo.png"
            alt="Kanoka Logo"
            width={340}
            height={96}
            className="h-24 w-auto ml-4 object-contain"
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

        <div className="flex items-center gap-2">
          <CatalogueSearch />
          {user ? (
            <div className="relative">
              <button
                type="button"
                aria-label="Account"
                onClick={() => setAccountOpen((v) => !v)}
                className="flex h-10 w-10 items-center justify-center rounded-full text-indigo-950/70 transition hover:bg-indigo-950/5"
              >
                <User className="h-4.5 w-4.5" />
                <span className="sr-only">Signed in as {user.name}</span>
              </button>
              {accountOpen && (
                <div className="absolute right-0 top-12 z-50 w-56 rounded-2xl border border-indigo-950/10 bg-ivory p-4 shadow-lg">
                  <p className="truncate text-sm font-medium text-indigo-950">{user.name}</p>
                  <p className="truncate text-xs text-indigo-950/50">{user.email}</p>
                  <Link
                    href="/orders"
                    onClick={() => setAccountOpen(false)}
                    className="mt-3 block text-sm text-indigo-950/80 hover:text-gold-600"
                  >
                    Orders
                  </Link>
                  <button
                    type="button"
                    disabled={signingOut}
                    onClick={() => void handleSignOut()}
                    className="mt-3 flex w-full items-center justify-center gap-2 rounded-full bg-indigo-950 py-2 text-xs font-medium text-ivory disabled:opacity-60"
                  >
                    {signingOut ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Sign out"}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <Link
              href={loginHref(pathname)}
              className="rounded-full bg-indigo-950 px-5 py-2.5 text-sm font-medium text-ivory transition hover:bg-indigo-900"
            >
              Sign In
            </Link>
          )}
          {user && (
            <>
              <Link
                href="/wishlist"
                aria-label="Wishlist"
                className="relative flex h-10 w-10 items-center justify-center rounded-full text-indigo-950/70 transition hover:bg-indigo-950/5"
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
            className="flex h-10 w-10 items-center justify-center rounded-full text-indigo-950/70 lg:hidden"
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
                {signingOut ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Sign out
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
