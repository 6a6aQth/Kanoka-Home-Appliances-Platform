import { Product } from "@/lib/types";
import ProductCard from "./ProductCard";

export default function RelatedProducts({ product, related }: { product: Product; related: Product[] }) {
  const items = related.filter((p) => p.id !== product.id).slice(0, 4);
  if (items.length === 0) return null;

  return (
    <section className="border-t border-indigo-950/10 pt-14">
      <p className="eyebrow text-gold-600">You may also like</p>
      <h2 className="mt-3 font-display text-2xl text-indigo-950">More {product.category}</h2>
      <div className="mt-8 grid grid-cols-2 gap-x-4 gap-y-8 lg:grid-cols-4">
        {items.map((p) => (
          <ProductCard key={p.id} product={p} />
        ))}
      </div>
    </section>
  );
}
