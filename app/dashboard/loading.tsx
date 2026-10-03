import BrandLoader from "@/components/ui/BrandLoader";

export default function DashboardLoading() {
  return (
    <BrandLoader
      label="Loading"
      className="flex min-h-[calc(100dvh-4rem)] items-center justify-center px-6 lg:min-h-screen"
    />
  );
}
