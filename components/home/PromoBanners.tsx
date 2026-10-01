import Image from "next/image";
import Link from "next/link";

function Shot({
  src,
  alt,
  className,
}: {
  src: string;
  alt: string;
  className: string;
}) {
  return (
    <div className={`relative ${className}`}>
      <Image src={src} alt={alt} fill className="object-contain drop-shadow-xl" sizes="280px" />
    </div>
  );
}

export default function PromoBanners({ variant }: { variant: "showroom" | "kitchen" }) {
  if (variant === "kitchen") {
    return (
      <section className="bg-[#E7D3B8]">
        <Link
          href="/products?category=Cookers"
          className="mx-auto flex min-h-[240px] max-w-7xl items-center justify-between gap-6 px-6 py-8 lg:px-10"
        >
          <Shot
            src="/Defy 4 Plate Gas Electric Combination Cooker with Eye-Level Grill.png"
            alt="Defy cooker"
            className="hidden h-52 w-44 shrink-0 sm:block"
          />
          <div className="flex-1 text-center text-indigo-950">
            <p className="font-display text-4xl uppercase leading-none tracking-wide sm:text-6xl">Kitchen week</p>
            <p className="mt-3 text-base text-indigo-950/70 sm:text-lg">Cookers, fridges and microwaves, ready to collect.</p>
            <span className="mt-5 inline-flex rounded-full bg-indigo-950 px-5 py-2.5 text-sm font-medium text-ivory">
              Shop the kitchen
            </span>
          </div>
          <div className="hidden items-end gap-3 md:flex">
            <Shot
              src="/Samsung Grill Microwave Oven, Black, 40L.webp"
              alt="Samsung microwave"
              className="h-36 w-28"
            />
            <Shot
              src="/Hisense Single Door Refrigerator with Frost-Free Cooling.jpg"
              alt="Hisense refrigerator"
              className="h-48 w-28"
            />
          </div>
        </Link>
      </section>
    );
  }

  return (
    <section className="bg-[#1473E6]">
      <Link
        href="/bundles"
        className="mx-auto flex min-h-[260px] max-w-7xl items-center justify-between gap-4 px-6 py-8 text-white lg:px-10"
      >
        <Shot
          src="/Samsung 43 inch 4K Crystal UHD Smart TV.jpg"
          alt="Samsung television"
          className="hidden h-44 w-64 shrink-0 sm:block"
        />
        <div className="flex-1 text-center">
          <p className="font-display text-4xl leading-none sm:text-6xl">Showroom days.</p>
          <p className="mt-3 text-base text-white/85 sm:text-lg">Add even more to the house.</p>
          <span className="mt-5 inline-flex rounded-full bg-[#ff5a36] px-5 py-2.5 text-sm font-semibold text-white">
            Bundles priced below the pieces
          </span>
          <p className="mt-3 text-xs uppercase tracking-widest text-white/80">Collect from four stations</p>
        </div>
        <div className="hidden items-end gap-2 md:flex">
          <Shot
            src="/LG 8kg Front Loader, Inverter Direct Drive with Steam, Black Finish.webp"
            alt="LG washing machine"
            className="h-44 w-28"
          />
          <Shot
            src="/Samsung Double Door Fridge Freezer with Digital Inverter.webp"
            alt="Samsung fridge freezer"
            className="h-48 w-24"
          />
        </div>
      </Link>
    </section>
  );
}
