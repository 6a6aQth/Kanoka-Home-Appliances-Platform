import Image from "next/image";

type Partner = { id: string; name: string; logoUrl: string };

export default function Partners({ brands }: { brands: Partner[] }) {
  if (brands.length === 0) return null;

  return (
    <section className="border-y border-indigo-950/10 bg-ivory">
      <div className="mx-auto max-w-7xl px-6 py-16 lg:px-10">
        <p className="text-center eyebrow text-gold-600">Partners</p>
        <h2 className="mt-3 text-center font-display text-3xl tracking-tight text-indigo-950">Brands we carry</h2>
        <ul className="mt-12 flex flex-wrap items-center justify-center gap-x-16 gap-y-10">
          {brands.map((brand) => (
            <li key={brand.id}>
              <Image
                src={brand.logoUrl}
                alt={brand.name}
                width={160}
                height={64}
                className="h-8 w-auto max-w-[9rem] object-contain opacity-70 grayscale transition duration-300 hover:opacity-100 hover:grayscale-0 sm:h-10"
              />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
