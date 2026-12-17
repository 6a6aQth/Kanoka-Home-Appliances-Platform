"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Phone, MapPin } from "lucide-react";
import { DISTRICTS } from "@/lib/districts";
import { LinkPreview } from "@/components/ui/link-preview";

export default function Footer() {
  const pathname = usePathname();
  if (pathname?.startsWith("/dashboard")) return null;

  return (
    <footer className="border-t border-indigo-950/10 bg-indigo-950 text-ivory">
      <div className="mx-auto max-w-7xl px-6 pt-16 pb-8 lg:px-10">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-4">
          <div>
            <span className="font-display text-xl tracking-wide text-ivory">KANOKA</span>
            <p className="mt-3 max-w-xs text-sm leading-relaxed text-ivory/60">
              Home appliances, collected from four stations in Malawi. A division of Kanoka Group — trusted quality
              in every dimension of modern living.
            </p>
            <a href="tel:+265984424735" className="mt-5 inline-flex items-center gap-2 text-sm text-gold-300">
              <Phone className="h-3.5 w-3.5" /> +265 (0) 984 424 735
            </a>
          </div>

          <div>
            <p className="eyebrow text-gold-400/80">Showroom</p>
            <ul className="mt-4 space-y-2.5 text-sm text-ivory/70">
              <li><Link href="/products?category=Front+Load+Washing+Machine" className="hover:text-gold-300">Washing Machines</Link></li>
              <li><Link href="/products?category=Smart+TV" className="hover:text-gold-300">Televisions</Link></li>
              <li><Link href="/products?category=Microwave" className="hover:text-gold-300">Microwaves</Link></li>
              <li><Link href="/products?category=Refridgerator" className="hover:text-gold-300">Refrigerators</Link></li>
              <li><Link href="/products?category=Gas+Cooker" className="hover:text-gold-300">Cookers</Link></li>
              <li><Link href="/bundles" className="hover:text-gold-300">Smart Bundles</Link></li>
            </ul>
          </div>

          <div>
            <p className="eyebrow text-gold-400/80">Company</p>
            <ul className="mt-4 space-y-2.5 text-sm text-ivory/70">
              <li><Link href="/delivery" className="hover:text-gold-300">Collection stations</Link></li>
              <li><Link href="/warranty" className="hover:text-gold-300">Warranty Registration</Link></li>
              <li><Link href="/login" className="hover:text-gold-300">My Account</Link></li>
              <li><Link href="/privacy" className="hover:text-gold-300">Privacy Policy</Link></li>
              <li><Link href="/terms" className="hover:text-gold-300">Terms of Sale</Link></li>
            </ul>
          </div>

          <div>
            <p className="eyebrow text-gold-400/80">Collection stations</p>
            <ul className="mt-4 space-y-2 text-sm text-ivory/70">
              {DISTRICTS.map((district) => (
                <li key={district} className="flex items-center gap-2">
                  <MapPin className="h-3.5 w-3.5 text-gold-400/70" /> {district}
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="mt-16 flex flex-col items-center justify-between gap-4 border-t border-ivory/10 pt-8 text-xs text-ivory/40 sm:flex-row">
          <span>© 2026 Kanoka Group. All rights reserved.</span>
          <div className="flex items-center gap-4">
            <Link href="/privacy" className="hover:text-gold-300">Privacy</Link>
            <Link href="/terms" className="hover:text-gold-300">Terms</Link>
            <span>Est. 2026 · Lilongwe, Malawi</span>
          </div>
        </div>
      </div>
      <div
        id="powered-by-midascreed"
        className="flex h-16 flex-col items-center justify-center bg-black text-center text-gray-500"
      >
        <p className="text-xs leading-tight">Powered By</p>
        <LinkPreview
          url="https://www.midascreed.com/"
          imageSrc="/LinkPreview.png"
          isStatic
          className="mt-0.5 inline-block text-sm font-medium leading-tight text-blue-500 hover:text-blue-400"
        >
          MidasCreed
        </LinkPreview>
      </div>
    </footer>
  );
}
