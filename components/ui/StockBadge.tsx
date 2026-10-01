import { StockStatus } from "@/lib/types";

const styles: Record<StockStatus, string> = {
  "In Stock": "text-moss bg-moss/10",
  "Low Stock": "text-rust bg-rust/10",
  "Pre-Order": "text-indigo-700 bg-indigo-700/10",
  "Out of Stock": "text-stone-500 bg-stone-500/10",
};

function label(status: StockStatus, count?: number) {
  if (status === "Low Stock" && typeof count === "number") return `${count} left`;
  if (status === "In Stock" && typeof count === "number") return `${count} in stock`;
  if (status === "In Stock") return "In stock";
  if (status === "Low Stock") return "Low stock";
  if (status === "Pre-Order") return "Pre-order";
  return "Sold out";
}

export default function StockBadge({ status, count }: { status: StockStatus; count?: number }) {
  return (
    <span className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2 py-1 text-[0.68rem] font-medium leading-none ${styles[status]}`}>
      {label(status, count)}
    </span>
  );
}
