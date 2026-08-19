import { LucideIcon } from "lucide-react";

export default function StatCard({
  label,
  value,
  delta,
  icon: Icon,
  tone = "neutral",
}: {
  label: string;
  value: string;
  delta?: string;
  icon: LucideIcon;
  tone?: "positive" | "negative" | "neutral";
}) {
  const deltaColor = tone === "positive" ? "text-moss" : tone === "negative" ? "text-rust" : "text-indigo-950/50";
  return (
    <div className="rounded-2xl border border-indigo-950/10 bg-white p-6">
      <div className="flex items-center justify-between">
        <span className="eyebrow text-indigo-950/40">{label}</span>
        <Icon className="h-4 w-4 text-gold-600" />
      </div>
      <p className="mt-4 font-display text-3xl text-indigo-950">{value}</p>
      {delta && <p className={`mt-1 text-xs ${deltaColor}`}>{delta}</p>}
    </div>
  );
}
