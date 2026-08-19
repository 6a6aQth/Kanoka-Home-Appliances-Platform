import { Product } from "@/lib/types";
import { products } from "@/lib/data";
import ProductCard from "./ProductCard";

export default function RelatedProducts({ product }: { product: Product }) {
  const related = products.filter((p) => p.category === product.category && p.id !== product.id).slice(0, 4);
  if (related.length === 0) return null;

  return (
    <section className="border-t border-indigo-950/10 pt-14">
      <p className="eyebrow text-gold-600">You may also like</p>
      <h2 className="mt-3 font-display text-2xl text-indigo-950">More {product.category}</h2>
      <div className="mt-10 grid grid-cols-1 gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-4">
        {related.map((p) => (
          <ProductCard key={p.id} product={p} />
        ))}
      </div>
    </section>
  );
}
