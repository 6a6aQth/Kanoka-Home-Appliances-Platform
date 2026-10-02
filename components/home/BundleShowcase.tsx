import Link from "next/link";
import Image from "next/image";
import { ArrowRight, PackageCheck } from "lucide-react";
import { OrganicButton } from "@/components/ui/organic-button";
import type { Bundle, Product } from "@/lib/types";
import { isRemoteImageSrc } from "@/lib/product-image";
import { formatMWK } from "@/lib/format";

export default function BundleShowcase({ bundles = [], products = [] }: { bundles: Bundle[]; products: Product[] }) {
  const byId = new Map(products.map((p) => [p.id, p]));

  return (
    <section className="bg-stone-150">
      <div className="mx-auto max-w-7xl px-6 py-24 lg:px-10">
        <div className="mb-12 flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0 max-w-3xl">
            <p className="eyebrow text-gold-600">Smart Bundles</p>
            <h2 className="mt-3 font-display text-3xl text-indigo-950 sm:text-4xl">Furnish a life stage, not just a room</h2>
          </div>
          <OrganicButton href="/bundles" label="All bundles" size="sm" />
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {bundles.map((b) => {
            const items = b.productIds.map((id) => byId.get(id)).filter((p): p is Product => Boolean(p));
            const listPrice = items.reduce((sum, p) => sum + p.price, 0);
            const savings = listPrice - b.bundlePrice;
            return (
              <Link
                key={b.id}
                href={`/bundles`}
                className="group relative flex flex-col overflow-hidden rounded-3xl bg-indigo-950 transition hover:bg-indigo-900"
              >
                {b.imageUrl && (
                  <div className="relative aspect-video w-full overflow-hidden bg-ivory/5">
                    <Image
                      src={b.imageUrl}
                      alt={b.name}
                      fill
                      unoptimized={isRemoteImageSrc(b.imageUrl)}
                      className="object-cover transition duration-700 group-hover:scale-105"
                    />
                  </div>
                )}

                <div className="relative flex flex-1 flex-col p-8">
                  <div className="woven-pattern absolute inset-0 opacity-20" />
                  <div className="relative flex flex-1 flex-col">
                    <div className="mb-4">
                      <span className="inline-flex items-center gap-2 rounded-full bg-gold-500/15 px-3 py-1 text-[0.7rem] font-mono uppercase tracking-wideish text-gold-300">
                        <PackageCheck className="h-3.5 w-3.5" /> {b.audience}
                      </span>
                    </div>
                    <h3 className="font-display text-2xl text-ivory">{b.name}</h3>
                    <p className="mt-2 max-w-sm text-sm text-ivory/60">{b.tagline}</p>

                    <div className="mt-6 flex flex-wrap gap-2">
                      {items.map((p) => (
                        <span key={p.id} className="rounded-full border border-ivory/15 bg-indigo-950/40 px-3 py-1 text-xs text-ivory/90 backdrop-blur-sm">
                          {p.category}
                        </span>
                      ))}
                    </div>

                    <div className="mt-auto pt-8 border-t border-ivory/10 flex items-end justify-between">
                      <div>
                        <p className="font-display text-2xl text-gold-400">{formatMWK(b.bundlePrice)}</p>
                        {savings > 0 && (
                          <p className="mt-1 text-xs text-ivory/50">
                            <span className="line-through">{formatMWK(listPrice)}</span> · <span className="text-gold-200">save {formatMWK(savings)}</span>
                          </p>
                        )}
                      </div>
                      <ArrowRight className="h-5 w-5 text-gold-400 transition group-hover:translate-x-1" />
                    </div>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
