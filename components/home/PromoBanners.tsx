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
      <div className="grid items-center lg:grid-cols-[minmax(0,1.15fr)_minmax(0,24rem)_minmax(16rem,20rem)]">
        <div className="relative mx-auto h-36 w-full max-w-3xl sm:aspect-[738/338] sm:h-auto">
          <Image
            src="/Banner-Image.png"
            alt="Washers, fridges, and kitchen appliances"
            fill
            className="object-contain object-center"
            sizes="(min-width: 1024px) 46vw, 100vw"
          />
        </div>
        <div className="flex min-w-0 flex-col justify-center px-4 py-5 text-left sm:px-6 sm:py-8 lg:px-8 lg:py-10">
          <p className="eyebrow text-gold-400">Showroom</p>
          <h2 className="mt-2 font-display text-3xl leading-tight text-ivory sm:text-4xl">Add more to the house.</h2>
          <p className="mt-2 max-w-sm text-sm leading-relaxed text-ivory/80 lg:text-base">
            Washing machines, televisions, fridges and cookers, ready to collect from four stations.
          </p>
        </div>
        <div className="flex min-w-0 items-center px-4 pb-6 sm:px-6 sm:pb-8 lg:px-6 lg:py-8">
          <KanokaIsland />
        </div>
      </div>
    </section>
  );
}
