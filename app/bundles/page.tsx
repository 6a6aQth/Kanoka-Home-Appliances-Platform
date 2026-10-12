import Link from "next/link";
import Image from "next/image";
import { PackageCheck } from "lucide-react";
import CatalogueImage from "@/components/product/CatalogueImage";
import { isRemoteImageSrc, productImageSrc } from "@/lib/product-image";
import { listBundles, listProducts } from "@/lib/catalogue";
import type { Product } from "@/lib/types";
import AddBundleButton from "@/components/product/AddBundleButton";
import { formatMWK } from "@/lib/format";

export const revalidate = 120;

/** Column count that leaves no empty cell. A short set is one full row; four is a 2×2. */
function productGridClass(count: number): string {
  if (count <= 1) return "grid-cols-1";
  if (count === 2 || count === 4) return "grid-cols-2";
  if (count === 5) return "grid-cols-6";
  return "grid-cols-2 sm:grid-cols-3";
}

/** Five products use a 6-track grid so the last two share the bottom row. */
function productSpanClass(index: number, count: number): string {
  if (count !== 5) return "";
  return index < 3 ? "col-span-2" : "col-span-3";
}

export default async function BundlesPage() {
  const [bundles, products] = await Promise.all([listBundles(), listProducts()]);
  const byId = new Map(products.map((p) => [p.id, p]));

  return (
    <div>
      <section className="relative overflow-hidden bg-indigo-950">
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
            <div key={b.id} id={b.slug} className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-[1fr_1.4fr] lg:gap-10">
              <article className="overflow-hidden rounded-3xl bg-indigo-950">
                {b.imageUrl && (
                  <div className="relative aspect-video w-full overflow-hidden bg-ivory/5">
                    <Image
                      src={b.imageUrl}
                      alt={b.name}
                      fill
                      unoptimized={isRemoteImageSrc(b.imageUrl)}
                      className="object-cover"
                    />
                  </div>
                )}
                <div className="relative p-8">
                  <div className="woven-pattern absolute inset-0 opacity-20" />
                  <div className="relative">
                    <span className="inline-flex items-center gap-2 rounded-full bg-gold-500/15 px-3 py-1 text-[0.7rem] font-mono uppercase tracking-wideish text-gold-300">
                      <PackageCheck className="h-3.5 w-3.5" /> {b.audience}
                    </span>
                    <h2 className="mt-4 font-display text-3xl text-ivory">{b.name}</h2>
                    <p className="mt-2 max-w-sm text-sm text-ivory/60">{b.tagline}</p>
                    <div className="mt-8 border-t border-ivory/10 pt-6">
                      <p className="font-display text-3xl text-gold-400">{formatMWK(b.bundlePrice)}</p>
                      {savings > 0 && (
                        <p className="mt-1 text-sm text-ivory/50">
                          <span className="line-through">{formatMWK(listPrice)}</span>
                          <span className="text-gold-200"> · save {formatMWK(savings)}</span>
                        </p>
                      )}
                      <AddBundleButton bundleId={b.id} />
                    </div>
                  </div>
                </div>
              </article>

              <div className={`grid content-center gap-4 self-center ${productGridClass(items.length)}`}>
                {items.map((p, index) => (
                    <Link
                      key={p.id}
                      href={`/products/${p.slug}`}
                      className={`flex flex-col ${productSpanClass(index, items.length)}`}
                    >
                      <CatalogueImage
                        src={productImageSrc(p)}
                        alt={p.name}
                        icon={p.icon}
                        contain
                        className="aspect-square w-full"
                      />
                      <p className="mt-3 text-xs font-medium text-indigo-950 line-clamp-2">{p.name}</p>
                      <p className="mt-1 font-mono text-xs text-indigo-950/50">{formatMWK(p.price)}</p>
                    </Link>
                  ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
