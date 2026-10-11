import PromoBanners from "@/components/home/PromoBanners";
import ProductsBrowser from "@/components/product/ProductsBrowser";
import { listBrands } from "@/lib/brands";
import { listCatalogueTypes } from "@/lib/catalogue-types";
import { listCategories, listProducts } from "@/lib/catalogue";

export const revalidate = 120;

export default async function ProductsPage({
  searchParams,
}: {
  searchParams: { category?: string };
}) {
  const [products, categories, types, brands] = await Promise.all([
    listProducts(),
    listCategories(),
    listCatalogueTypes(),
    listBrands(),
  ]);
  return (
    <>
      <PromoBanners variant="showroom" />
      <ProductsBrowser
        products={products}
        categories={categories}
        types={types}
        brands={brands}
        initialCategory={searchParams.category}
      />
    </>
  );
}
