import Image from "next/image";

export default function BrandLoader({ label = "Loading", compact = false }: { label?: string; compact?: boolean }) {
  const mark = (
    <div className={`relative flex items-center justify-center ${compact ? "h-16 w-28" : "h-28 w-44"}`}>
      <span className="absolute inset-0 animate-spin rounded-full border-[3px] border-indigo-950/15 border-t-indigo-950" />
      <Image src="/Actual Logo.png" alt="" width={140} height={40} className={compact ? "h-6 w-auto" : "h-9 w-auto"} priority />
    </div>
  );

  return (
    <div
      className={compact ? "flex flex-col items-center gap-3 py-4" : "flex min-h-[52vh] flex-col items-center justify-center gap-6 px-6 py-24"}
      role="status"
      aria-live="polite"
    >
      {mark}
      <p className="text-sm tracking-wide text-indigo-950">{label}</p>
    </div>
  );
}
