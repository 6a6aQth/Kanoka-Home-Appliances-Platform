import { Product } from "@/lib/types";
import ProductCard from "@/components/product/ProductCard";
import { OrganicButton } from "@/components/ui/organic-button";

export default function ProductRail({
  eyebrow,
  title,
  products,
  href = "/products",
  hrefLabel = "View all",
}: {
  eyebrow: string;
  title: string;
  products: Product[];
  href?: string;
  hrefLabel?: string;
}) {
  if (products.length === 0) return null;

  return (
    <section className="mx-auto max-w-7xl px-6 py-16 lg:px-10">
      <div className="mb-12 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow text-gold-600">{eyebrow}</p>
          <h2 className="mt-3 font-display text-3xl text-indigo-950 sm:text-4xl">{title}</h2>
        </div>
        <OrganicButton href={href} label={hrefLabel} size="sm" />
      </div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-8 lg:grid-cols-4">
        {products.map((p) => (
          <ProductCard key={p.id} product={p} />
        ))}
      </div>
    </section>
  );
}
