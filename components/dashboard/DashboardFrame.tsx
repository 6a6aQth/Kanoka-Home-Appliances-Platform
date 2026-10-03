"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Menu } from "lucide-react";
import DashboardSidebar from "@/components/dashboard/Sidebar";
import BrandLoader from "@/components/ui/BrandLoader";

export default function DashboardFrame({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [pendingPath, setPendingPath] = useState<string | null>(null);

  useEffect(() => {
    setOpen(false);
    setPendingPath(null);
  }, [pathname]);

  return (
    <div className="min-h-screen bg-ivory lg:flex">
      <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-ivory/10 bg-indigo-950 px-4 py-3 text-ivory lg:hidden">
        <button
          type="button"
          aria-expanded={open}
          aria-label={open ? "Close menu" : "Open menu"}
          onClick={() => setOpen((value) => !value)}
          className="flex h-10 w-10 items-center justify-center rounded-xl hover:bg-ivory/10"
        >
          <Menu className="h-5 w-5" />
        </button>
        <p className="font-display text-sm tracking-wide">Kanoka Admin</p>
      </header>
      {open ? (
        <button
          type="button"
          aria-label="Close menu"
          className="fixed inset-0 z-40 bg-indigo-950/50 lg:hidden"
          onClick={() => setOpen(false)}
        />
      ) : null}
      <DashboardSidebar
        open={open}
        onClose={() => setOpen(false)}
        onNavigate={(href) => setPendingPath(href)}
      />
      <div className="min-w-0 flex-1">
        {pendingPath ? (
          <BrandLoader
            label="Loading"
            className="flex min-h-[calc(100dvh-4rem)] items-center justify-center px-6 lg:min-h-screen"
          />
        ) : (
          children
        )}
      </div>
    </div>
  );
}
