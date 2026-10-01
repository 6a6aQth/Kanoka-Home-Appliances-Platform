import { StockStatus } from "@/lib/types";
import { Circle } from "lucide-react";

const styles: Record<StockStatus, string> = {
  "In Stock": "text-moss bg-moss/10",
  "Low Stock": "text-rust bg-rust/10",
  "Pre-Order": "text-indigo-700 bg-indigo-700/10",
  "Out of Stock": "text-stone-500 bg-stone-500/10",
};

export default function StockBadge({ status, count }: { status: StockStatus; count?: number }) {
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[0.7rem] font-mono uppercase tracking-wideish ${styles[status]}`}>
      <Circle className="h-2 w-2 fill-current" strokeWidth={0} />
      {status}
      {typeof count === "number" && status !== "Out of Stock" && status !== "Pre-Order" ? ` · ${count} units` : ""}
    </span>
  );
}
