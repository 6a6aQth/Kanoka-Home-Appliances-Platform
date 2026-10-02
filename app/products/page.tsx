import PromoBanners from "@/components/home/PromoBanners";
import ProductsBrowser from "@/components/product/ProductsBrowser";
import { listCategories, listProducts } from "@/lib/catalogue";

export const revalidate = 120;

export default async function ProductsPage({
  searchParams,
}: {
  searchParams: { category?: string };
}) {
  const [products, categories] = await Promise.all([listProducts(), listCategories()]);
  return (
    <>
      <PromoBanners variant="showroom" />
      <ProductsBrowser products={products} categories={categories} initialCategory={searchParams.category} />
    </>
  );
}
