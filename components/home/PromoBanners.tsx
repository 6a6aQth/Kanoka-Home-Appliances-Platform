import Image from "next/image";
import Link from "next/link";
import KanokaIsland from "@/components/home/KanokaIsland";

export default function PromoBanners({ variant }: { variant: "showroom" | "kitchen" }) {
  if (variant === "kitchen") {
    return (
      <section className="bg-ivory">
        <Link
          href="/products?category=Cookers"
          className="mx-auto flex min-h-[220px] max-w-7xl flex-col items-center justify-center px-6 py-14 text-center lg:px-10"
        >
          <p className="eyebrow text-gold-600">Kitchen</p>
          <p className="mt-3 font-display text-4xl text-indigo-950 sm:text-5xl">Kitchen week</p>
          <p className="mt-3 max-w-lg text-base text-indigo-950/70 sm:text-lg">
            Cookers, fridges and microwaves, ready to collect.
          </p>
          <span className="mt-6 inline-flex rounded-full bg-indigo-950 px-5 py-2.5 text-sm font-medium text-ivory">
            Shop the kitchen
          </span>
        </Link>
      </section>
    );
  }

  return (
    <section className="overflow-hidden bg-indigo-950">
      {/* Mobile: copy at top, then full-width crisp Banner-Image with KanokaIsland overlaid on top */}
      <div className="lg:hidden">
        <div className="px-4 pt-6 pb-4 text-left sm:px-6">
          <p className="eyebrow text-gold-400">Showroom</p>
          <h2 className="mt-2 font-display text-3xl leading-tight text-ivory sm:text-4xl">Add more to the house.</h2>
          <p className="mt-2 max-w-sm text-sm leading-relaxed text-ivory/80">
            Washing machines, televisions, fridges and cookers, ready to collect from four stations.
          </p>
        </div>
        <div className="relative overflow-hidden px-4 pb-8 pt-20 sm:px-6 sm:pb-10 sm:pt-28">
          <div className="pointer-events-none absolute inset-0">
            <Image
              src="/Banner-Image.png"
              alt="Washers, fridges, and kitchen appliances"
              fill
              className="scale-110 object-cover object-center"
              sizes="100vw"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-indigo-950/85 via-indigo-950/35 to-indigo-950/50" />
          </div>
          <div className="relative z-10">
            <KanokaIsland />
          </div>
        </div>
      </div>

      {/* Desktop: 3-column layout */}
      <div className="hidden lg:grid lg:items-center lg:grid-cols-[minmax(0,1.15fr)_minmax(0,24rem)_minmax(16rem,20rem)]">
        <div className="relative mx-auto aspect-[738/338] w-full max-w-3xl">
          <Image
            src="/Banner-Image.png"
            alt="Washers, fridges, and kitchen appliances"
            fill
            className="object-contain object-center"
            sizes="46vw"
          />
        </div>
        <div className="flex min-w-0 flex-col justify-center px-8 py-10 text-left">
          <p className="eyebrow text-gold-400">Showroom</p>
          <h2 className="mt-2 font-display text-4xl leading-tight text-ivory">Add more to the house.</h2>
          <p className="mt-2 max-w-sm text-base leading-relaxed text-ivory/80">
            Washing machines, televisions, fridges and cookers, ready to collect from four stations.
          </p>
        </div>
        <div className="flex min-w-0 items-center px-6 py-8">
          <KanokaIsland />
        </div>
      </div>
    </section>
  );
}
