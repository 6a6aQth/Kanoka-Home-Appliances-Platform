type Partner = { id: string; name: string; logoUrl: string };

export default function Partners({ brands }: { brands: Partner[] }) {
  if (brands.length === 0) return null;

  return (
    <section className="overflow-hidden bg-indigo-950 py-12 sm:py-14" aria-label="Trusted by the World's Leading Brands">
      <div className="mx-auto max-w-3xl px-6 text-center">
        <h2 className="font-display text-3xl font-bold tracking-tight text-gold-400 sm:text-4xl">
          Trusted by the World&apos;s Leading Brands
        </h2>
        <p className="mt-3 text-lg font-medium text-ivory/75 sm:text-xl">
          The ultimate appliance makers supporting our vision from day one.
        </p>
      </div>
      <div className="relative mt-10 overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_8%,black_92%,transparent)]">
        <div className="partners-marquee flex w-max items-center">
          {[0, 1].map((copy) => (
            <ul
              key={copy}
              className="flex shrink-0 items-center gap-12 px-6 sm:gap-16 sm:px-8"
              aria-hidden={copy === 1 || undefined}
            >
              {brands.map((brand) => (
                <li key={`${copy}-${brand.id}`} className="flex items-center gap-4">
                  <span className="flex h-20 items-center justify-center rounded-2xl bg-ivory px-4 sm:h-24 sm:px-5">
                    {/* Logos may be SVG from Blob, which next/image will not render. */}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={brand.logoUrl} alt="" className="h-12 w-auto max-w-[11rem] object-contain sm:h-14" />
                  </span>
                  <span className="whitespace-nowrap text-xl font-medium uppercase tracking-tight text-ivory sm:text-2xl">
                    {brand.name}
                  </span>
                </li>
              ))}
            </ul>
          ))}
        </div>
      </div>
    </section>
  );
}
