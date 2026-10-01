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
    <section className="relative overflow-hidden bg-indigo-950">
      <div className="pointer-events-none absolute inset-0 lg:hidden" aria-hidden>
        <Image
          src="/Banner-Image.png"
          alt=""
          fill
          className="object-cover object-center"
          sizes="100vw"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-indigo-950/50 via-indigo-950/40 to-indigo-950/65" />
      </div>
      <div className="relative z-10 grid items-center gap-6 px-6 py-8 lg:grid-cols-[minmax(0,1fr)_max-content_360px] lg:gap-10 lg:py-2 lg:pl-4 lg:pr-12">
        <div className="hidden lg:block">
          <Image
            src="/Banner-Image.png"
            alt="Washers, fridges, and kitchen appliances"
            width={738}
            height={338}
            className="h-auto w-full"
            sizes="(min-width: 1280px) 720px, 50vw"
          />
        </div>
        <div className="min-w-0 text-left lg:pr-2">
          <p className="eyebrow text-gold-400">Showroom</p>
          <h2 className="mt-2 font-display text-3xl leading-tight text-ivory sm:text-4xl">Add more to the house.</h2>
          <p className="mt-2 max-w-sm text-sm leading-relaxed text-ivory/80 lg:text-base">
            Washing machines, televisions, fridges and cookers, ready to collect from four stations.
          </p>
        </div>
        <KanokaIsland />
      </div>
    </section>
  );
}
