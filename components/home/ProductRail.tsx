import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Product } from "@/lib/types";
import ProductCard from "@/components/product/ProductCard";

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
    <section className="mx-auto max-w-7xl px-6 py-24 lg:px-10">
      <div className="mb-12 flex items-end justify-between">
        <div>
          <p className="eyebrow text-gold-600">{eyebrow}</p>
          <h2 className="mt-3 font-display text-3xl text-indigo-950 sm:text-4xl">{title}</h2>
        </div>
        <Link href={href} className="hidden items-center gap-1.5 text-sm font-medium text-indigo-950 hover:text-gold-600 sm:flex">
          {hrefLabel} <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
      <div className="grid grid-cols-1 gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-4">
        {products.map((p) => (
          <ProductCard key={p.id} product={p} />
        ))}
      </div>
    </section>
  );
}
