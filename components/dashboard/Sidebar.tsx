"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { LayoutGrid, Boxes, ClipboardList, ShieldCheck, Loader2, Package, Tags, MapPin, Users, CreditCard } from "lucide-react";

const groups = [
  {
    label: null as string | null,
    links: [{ href: "/dashboard", label: "Overview", icon: LayoutGrid }],
  },
  {
    label: "Catalogue",
    links: [
      { href: "/dashboard/products", label: "Stock & Products", icon: Boxes },
      { href: "/dashboard/categories", label: "Organisation", icon: Tags },
      { href: "/dashboard/bundles", label: "Bundles", icon: Package },
    ],
  },
  {
    label: "Fulfilment",
    links: [
      { href: "/dashboard/depots", label: "Depots", icon: MapPin },
      { href: "/dashboard/orders", label: "Orders", icon: ClipboardList },
      { href: "/dashboard/payments", label: "Payments", icon: CreditCard },
      { href: "/dashboard/warranty", label: "Warranty", icon: ShieldCheck },
      { href: "/dashboard/customers", label: "Customers", icon: Users },
    ],
  },
];

export default function DashboardSidebar({
  open,
  onClose,
  onNavigate,
}: {
  open: boolean;
  onClose: () => void;
  onNavigate?: (href: string) => void;
}) {
  const pathname = usePathname();
  const [signingOut, setSigningOut] = useState(false);

  return (
    <aside
      className={`fixed inset-y-0 left-0 z-50 flex h-screen w-64 shrink-0 flex-col overflow-y-auto bg-indigo-950 px-5 py-6 transition-transform duration-200 lg:sticky lg:top-0 lg:z-auto lg:translate-x-0 ${
        open ? "translate-x-0" : "-translate-x-full"
      }`}
    >
      <Link
        href="/"
        aria-label="Back to storefront"
        className="flex items-center gap-3 px-2 text-ivory transition hover:text-gold-300"
      >
        <Image
          src="/Icon Logo.png"
          alt=""
          width={543}
          height={460}
          className="h-14 w-auto shrink-0 object-contain"
        />
        <div className="leading-none">
          <p className="font-display text-sm">KANOKA</p>
          <p className="eyebrow text-ivory/40">Admin</p>
        </div>
      </Link>

      <nav className="mt-7 flex-1 space-y-4">
        {groups.map((group) => (
          <div key={group.label ?? "overview"}>
            {group.label && (
              <p className="mb-1 px-3 text-[0.65rem] font-mono uppercase tracking-wideish text-ivory/35">
                {group.label}
              </p>
            )}
            <div className="space-y-0.5">
              {group.links.map((l) => {
                const Icon = l.icon;
                const active =
                  l.href === "/dashboard" ? pathname === l.href : pathname === l.href || pathname.startsWith(`${l.href}/`);
                return (
                  <Link
                    key={l.href}
                    href={l.href}
                    onClick={() => {
                      onClose();
                      if (!active) onNavigate?.(l.href);
                    }}
                    className={`flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition ${
                      active ? "bg-gold-500/15 text-gold-300" : "text-ivory/60 hover:bg-ivory/5 hover:text-ivory"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {l.label}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <button
        type="button"
        disabled={signingOut}
        onClick={async () => {
          if (signingOut) return;
          setSigningOut(true);
          try {
            await fetch("/api/admin/logout", { method: "POST" });
            window.location.assign("/dashboard");
          } finally {
            setSigningOut(false);
          }
        }}
        className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm text-ivory/50 hover:bg-ivory/5 hover:text-ivory disabled:opacity-60"
      >
        {signingOut ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        Sign out
      </button>
    </aside>
  );
}
