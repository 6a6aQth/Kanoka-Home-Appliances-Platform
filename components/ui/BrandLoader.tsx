import Image from "next/image";

export default function BrandLoader({
  label = "Loading",
  compact = false,
  className,
}: {
  label?: string;
  compact?: boolean;
  className?: string;
}) {
  const mark = (
    <div className={`relative flex items-center justify-center ${compact ? "size-16" : "size-28"}`}>
      <span className="absolute inset-0 rounded-full border-2 border-indigo-950/25" />
      <span className="absolute inset-0 animate-spin rounded-full border-2 border-transparent border-t-indigo-950" />
      <Image
        src="/Icon Logo.png"
        alt=""
        width={216}
        height={216}
        className={`pointer-events-none absolute left-1/2 top-1/2 max-w-none -translate-x-1/2 -translate-y-1/2 object-contain ${compact ? "size-[7.25rem]" : "size-[13.5rem]"}`}
        priority
      />
    </div>
  );

  return (
    <div
      className={
        className ??
        (compact ? "flex items-center justify-center py-4" : "flex min-h-[52vh] items-center justify-center px-6 py-24")
      }
      role="status"
      aria-live="polite"
      aria-label={label}
    >
      {mark}
    </div>
  );
}

export function TableLoadingRow({ colSpan }: { colSpan: number }) {
  return (
    <tr>
      <td colSpan={colSpan} className="px-6 py-6">
        <BrandLoader compact label="Loading" />
      </td>
    </tr>
  );
}
