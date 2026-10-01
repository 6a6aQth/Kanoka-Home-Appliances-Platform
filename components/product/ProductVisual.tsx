import { WashingMachine, Tv, Microwave, Refrigerator, Flame } from "lucide-react";
import { Product } from "@/lib/types";

const iconMap = {
  washer: WashingMachine,
  tv: Tv,
  microwave: Microwave,
  fridge: Refrigerator,
  cooker: Flame,
};

export default function ProductVisual({
  icon,
  featured = false,
  className = "",
}: {
  icon: Product["icon"];
  featured?: boolean;
  className?: string;
}) {
  const Icon = iconMap[icon];
  return (
    <div
      className={`relative flex items-center justify-center overflow-hidden rounded-xl bg-[#F3F1EA] ${className}`}
    >
      <Icon
        className={`relative text-indigo-950/25 ${featured ? "h-24 w-24" : "h-14 w-14"}`}
        strokeWidth={1.1}
      />
    </div>
  );
}
