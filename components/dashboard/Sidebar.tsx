"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { LayoutGrid, Boxes, ClipboardList, ShieldCheck, ArrowLeft, Loader2, Package, Tags, MapPin } from "lucide-react";
import { WovenMarkGlyph } from "@/components/brand/WovenMark";

const groups = [
  {
    label: null as string | null,
    links: [{ href: "/dashboard", label: "Overview", icon: LayoutGrid }],
  },
  {
    label: "Catalogue",
    links: [
      { href: "/dashboard/products", label: "Stock & Products", icon: Boxes },
      { href: "/dashboard/categories", label: "Categories", icon: Tags },
      { href: "/dashboard/bundles", label: "Bundles", icon: Package },
    ],
  },
  {
    label: "Fulfilment",
    links: [
      { href: "/dashboard/depots", label: "Depots", icon: MapPin },
      { href: "/dashboard/orders", label: "Orders", icon: ClipboardList },
      { href: "/dashboard/warranty", label: "Warranty", icon: ShieldCheck },
    ],
  },
];

export default function DashboardSidebar() {
  const pathname = usePathname();
  const [signingOut, setSigningOut] = useState(false);

  return (
    <aside className="sticky top-0 flex h-screen w-64 shrink-0 flex-col justify-between overflow-y-auto bg-indigo-950 px-5 py-8">
      <div>
        <div className="flex items-center gap-3 px-2">
          <WovenMarkGlyph className="h-8 w-8" />
          <div className="leading-none">
            <p className="font-display text-sm text-ivory">KANOKA</p>
            <p className="eyebrow text-ivory/40">Admin</p>
          </div>
        </div>

        <nav className="mt-10 space-y-6">
          {groups.map((group) => (
            <div key={group.label ?? "overview"}>
              {group.label && (
                <p className="mb-2 px-3 text-[0.65rem] font-mono uppercase tracking-wideish text-ivory/35">
                  {group.label}
                </p>
              )}
              <div className="space-y-1">
                {group.links.map((l) => {
                  const Icon = l.icon;
                  const active =
                    l.href === "/dashboard" ? pathname === l.href : pathname === l.href || pathname.startsWith(`${l.href}/`);
                  return (
                    <Link
                      key={l.href}
                      href={l.href}
                      className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition ${
                        active ? "bg-gold-500/15 text-gold-300" : "text-ivory/60 hover:bg-ivory/5 hover:text-ivory"
                      }`}
                    >
                      <Icon className="h-4.5 w-4.5" />
                      {l.label}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </div>

      <div className="mt-8 space-y-1">
        <Link href="/" className="flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm text-ivory/50 hover:bg-ivory/5 hover:text-ivory">
          <ArrowLeft className="h-4 w-4" /> Back to storefront
        </Link>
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
          className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left text-sm text-ivory/50 hover:bg-ivory/5 hover:text-ivory disabled:opacity-60"
        >
          {signingOut ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Sign out
        </button>
      </div>
    </aside>
  );
}
