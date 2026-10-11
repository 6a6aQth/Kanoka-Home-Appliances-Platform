import Hero from "@/components/home/Hero";
import CategoryGrid from "@/components/home/CategoryGrid";
import FeaturedProducts from "@/components/home/FeaturedProducts";
import NewArrivals from "@/components/home/NewArrivals";
import BundleShowcase from "@/components/home/BundleShowcase";
import DeliveryNetwork from "@/components/home/DeliveryNetwork";
import Testimonials from "@/components/home/Testimonials";
import BrandStrip from "@/components/home/BrandStrip";
import Partners from "@/components/home/Partners";
import PromoBanners from "@/components/home/PromoBanners";
import { listBrands } from "@/lib/brands";
import { listBundles, listDeliveryStations, listProducts } from "@/lib/catalogue";
import { productImageSrc } from "@/lib/product-image";
import type { Product } from "@/lib/types";

function photoFirst(list: Product[]) {
  return [...list].sort((a, b) => {
    const photo = Number(Boolean(productImageSrc(b))) - Number(Boolean(productImageSrc(a)));
    if (photo !== 0) return photo;
    return a.name.localeCompare(b.name);
  });
}

export const revalidate = 120;

export default async function HomePage() {
  const [products, bundles, stations, brandRows] = await Promise.all([
    listProducts(),
    listBundles(),
    listDeliveryStations(),
    listBrands().catch(() => []),
  ]);
  const partners = brandRows.flatMap((brand) =>
    brand.logoUrl ? [{ id: brand.id, name: brand.name, logoUrl: brand.logoUrl }] : []
  );
  const homeAppliances = products.filter((p) => p.typeSlug === "home_appliance");
  const featured = photoFirst(homeAppliances.filter((p) => p.featured));
  const newArrivals = photoFirst(homeAppliances.filter((p) => p.newArrival));

  return (
    <>
      <Hero />
      <CategoryGrid />
      <PromoBanners variant="showroom" />
      <FeaturedProducts products={featured} />
      <Partners brands={partners} />
      <NewArrivals products={newArrivals} />
      <PromoBanners variant="kitchen" />
      <BundleShowcase bundles={bundles} products={products} />
      <DeliveryNetwork stations={stations} />
      <Testimonials />
      <BrandStrip />
    </>
  );
}
