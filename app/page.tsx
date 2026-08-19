import Hero from "@/components/home/Hero";
import CategoryGrid from "@/components/home/CategoryGrid";
import FeaturedProducts from "@/components/home/FeaturedProducts";
import BundleShowcase from "@/components/home/BundleShowcase";
import DeliveryNetwork from "@/components/home/DeliveryNetwork";
import Testimonials from "@/components/home/Testimonials";
import BrandStrip from "@/components/home/BrandStrip";

export default function HomePage() {
  return (
    <>
      <Hero />
      <CategoryGrid />
      <FeaturedProducts />
      <BundleShowcase />
      <DeliveryNetwork />
      <Testimonials />
      <BrandStrip />
    </>
  );
}
