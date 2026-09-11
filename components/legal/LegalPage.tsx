import Link from "next/link";

export type LegalSection = {
  id: string;
  title: string;
  paragraphs: string[];
  bullets?: string[];
};

type LegalPageProps = {
  eyebrow: string;
  title: string;
  updated: string;
  intro: string;
  sections: LegalSection[];
  siblingHref: string;
  siblingLabel: string;
};

export default function LegalPage({
  eyebrow,
  title,
  updated,
  intro,
  sections,
  siblingHref,
  siblingLabel,
}: LegalPageProps) {
  return (
    <div>
      <section className="relative overflow-hidden bg-indigo-950">
        <div className="woven-pattern absolute inset-0 opacity-30" />
        <div className="relative mx-auto max-w-4xl px-6 py-20 lg:px-10">
          <p className="eyebrow text-gold-400">{eyebrow}</p>
          <h1 className="mt-3 font-display text-4xl text-ivory sm:text-5xl">{title}</h1>
          <p className="mt-5 max-w-2xl text-ivory/60">{intro}</p>
          <p className="mt-6 text-xs uppercase tracking-wideish text-ivory/40">Last updated {updated}</p>
        </div>
      </section>

      <div className="mx-auto grid max-w-7xl gap-12 px-6 py-16 lg:grid-cols-[240px_1fr] lg:px-10">
        <nav className="h-fit lg:sticky lg:top-28" aria-label="On this page">
          <p className="eyebrow text-gold-600">Contents</p>
          <ul className="mt-4 space-y-2 text-sm text-indigo-950/60">
            {sections.map((section) => (
              <li key={section.id}>
                <a href={`#${section.id}`} className="hover:text-gold-600">
                  {section.title}
                </a>
              </li>
            ))}
          </ul>
          <p className="mt-8 text-sm text-indigo-950/50">
            Also see{" "}
            <Link href={siblingHref} className="font-medium text-indigo-950 hover:text-gold-600">
              {siblingLabel}
            </Link>
            .
          </p>
        </nav>

        <article className="max-w-3xl space-y-12">
          {sections.map((section) => (
            <section key={section.id} id={section.id} className="scroll-mt-28">
              <h2 className="font-display text-2xl text-indigo-950">{section.title}</h2>
              {section.paragraphs.map((p, i) => (
                <p key={`${section.id}-${i}`} className="mt-4 text-sm leading-relaxed text-indigo-950/70">
                  {p}
                </p>
              ))}
              {section.bullets && (
                <ul className="mt-4 list-disc space-y-2 pl-5 text-sm leading-relaxed text-indigo-950/70">
                  {section.bullets.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              )}
            </section>
          ))}

          <p className="rounded-3xl bg-stone-150 px-6 py-5 text-xs leading-relaxed text-indigo-950/50">
            These pages describe how this website actually operates today. They are not a substitute for
            independent legal advice. Kanoka Group may update them as the platform, payment rails, or
            Malawian law change.
          </p>
        </article>
      </div>
    </div>
  );
}
