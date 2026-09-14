import { Product } from "@/lib/types";
import ProductRail from "./ProductRail";

export default function NewArrivals({ products = [] }: { products: Product[] }) {
  return (
    <ProductRail
      eyebrow="Just landed"
      title="New arrivals"
      products={products.slice(0, 4)}
      href="/products"
      hrefLabel="View all"
    />
  );
}
