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
      className={`relative flex items-center justify-center overflow-hidden rounded-2xl bg-indigo-plinth woven-pattern ${className}`}
    >
      <div className="absolute inset-0 bg-gradient-to-t from-black/30 via-transparent to-transparent" />
      <div className="absolute -top-10 -right-10 h-32 w-32 rounded-full bg-gold-500/20 blur-2xl" />
      <Icon
        className={`relative text-gold-200 ${featured ? "h-28 w-28" : "h-16 w-16"} drop-shadow-[0_8px_24px_rgba(184,154,89,0.35)]`}
        strokeWidth={1.1}
      />
      <span className="absolute bottom-3 right-3 eyebrow text-gold-300/70">KANOKA</span>
    </div>
  );
}
