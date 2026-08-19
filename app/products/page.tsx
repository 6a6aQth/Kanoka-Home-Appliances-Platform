import { products } from "@/lib/data";
import ProductsBrowser from "@/components/product/ProductsBrowser";

export default function ProductsPage({
  searchParams,
}: {
  searchParams: { category?: string };
}) {
  return <ProductsBrowser products={products} initialCategory={searchParams.category} />;
}
