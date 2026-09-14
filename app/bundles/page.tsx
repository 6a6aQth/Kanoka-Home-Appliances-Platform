import Link from "next/link";
import Image from "next/image";
import { ArrowRight, PackageCheck } from "lucide-react";
import { productImageMap } from "@/lib/imageMap";
import { formatMWK } from "@/lib/format";
import ProductVisual from "@/components/product/ProductVisual";
import { listBundles, listProducts } from "@/lib/catalogue";
import type { Product } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function BundlesPage() {
  const [bundles, products] = await Promise.all([listBundles(), listProducts()]);
  const byId = new Map(products.map((p) => [p.id, p]));

  return (
    <div>
      <section className="bg-indigo-950">
        <div className="woven-pattern absolute inset-0 opacity-30" />
        <div className="relative mx-auto max-w-7xl px-6 py-20 lg:px-10">
          <p className="eyebrow text-gold-400">Smart Bundles</p>
          <h1 className="mt-3 max-w-2xl font-display text-4xl text-ivory sm:text-5xl">
            Curated for the life you're setting up
          </h1>
          <p className="mt-5 max-w-xl text-ivory/60">
            Every bundle pairs appliances that are actually bought together — priced below
            what you'd pay item by item.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-7xl space-y-16 px-6 py-16 lg:px-10">
        {bundles.map((b) => {
          const items = b.productIds.map((id) => byId.get(id)).filter((p): p is Product => Boolean(p));
          const listPrice = items.reduce((sum, p) => sum + p.price, 0);
          const savings = listPrice - b.bundlePrice;
          return (
            <div key={b.id} id={b.slug} className="grid grid-cols-1 gap-10 border-b border-indigo-950/10 pb-16 last:border-0 lg:grid-cols-[1fr_1.4fr]">
              <div>
                <span className="inline-flex items-center gap-2 rounded-full bg-gold-50 px-3 py-1 text-[0.7rem] font-mono uppercase tracking-wideish text-gold-700">
                  <PackageCheck className="h-3.5 w-3.5" /> {b.audience}
                </span>
                <h2 className="mt-4 font-display text-3xl text-indigo-950">{b.name}</h2>
                <p className="mt-2 text-indigo-950/60">{b.tagline}</p>

                <div className="mt-8">
                  <p className="font-display text-3xl text-indigo-950">{formatMWK(b.bundlePrice)}</p>
                  {savings > 0 && (
                    <p className="mt-1 text-sm text-indigo-950/50">
                      <span className="line-through">{formatMWK(listPrice)}</span>{" "}
                      <span className="text-moss">save {formatMWK(savings)}</span>
                    </p>
                  )}
                </div>

                <Link
                  href={`/products/${items[0]?.slug ?? ""}`}
                  className="mt-8 inline-flex items-center gap-2 rounded-full bg-indigo-950 px-7 py-3.5 text-sm font-medium text-ivory transition hover:bg-indigo-900"
                >
                  Build this bundle <ArrowRight className="h-4 w-4" />
                </Link>
              </div>

              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                {items.map((p) => {
                  const imageSrc = productImageMap[p.name];
                  return (
                    <Link key={p.id} href={`/products/${p.slug}`} className="group">
                      {imageSrc ? (
                        <div className="relative aspect-square w-full overflow-hidden rounded-2xl bg-indigo-plinth transition-transform duration-500 group-hover:-translate-y-1">
                          <Image src={imageSrc} alt={p.name} fill className="object-cover" />
                        </div>
                      ) : (
                        <ProductVisual icon={p.icon} className="aspect-square w-full transition-transform duration-500 group-hover:-translate-y-1" />
                      )}
                      <p className="mt-3 text-xs font-medium text-indigo-950 line-clamp-2">{p.name}</p>
                      <p className="mt-1 font-mono text-xs text-indigo-950/50">{formatMWK(p.price)}</p>
                    </Link>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
