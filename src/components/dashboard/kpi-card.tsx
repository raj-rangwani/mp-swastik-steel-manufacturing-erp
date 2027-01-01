import { ArrowDownRight, ArrowUpRight, type LucideIcon } from "lucide-react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export interface Change {
  percent: number;
}

/** One clear colour per business area. */
export const TONES = {
  commercial: {
    color: "#059669",
    bar: "bg-linear-to-r from-emerald-700 to-emerald-400",
    icon: "bg-linear-to-br from-emerald-500 to-emerald-700 text-white",
    glow: "hover:border-black/10 hover:shadow-[0_14px_28px_-12px_rgb(5_150_105_/_0.5)]",
    wash: "from-emerald-500/[0.10]",
  },
  stock: {
    color: "#e08a0b",
    bar: "bg-linear-to-r from-orange-600 to-amber-400",
    icon: "bg-linear-to-br from-amber-500 to-orange-600 text-white",
    glow: "hover:border-black/10 hover:shadow-[0_14px_28px_-12px_rgb(234_88_12_/_0.5)]",
    wash: "from-amber-500/[0.11]",
  },
  production: {
    color: "#7c3aed",
    bar: "bg-linear-to-r from-violet-800 to-violet-400",
    icon: "bg-linear-to-br from-violet-500 to-violet-800 text-white",
    glow: "hover:border-black/10 hover:shadow-[0_14px_28px_-12px_rgb(124_58_237_/_0.5)]",
    wash: "from-violet-500/[0.10]",
  },
  fulfilment: {
    color: "#0d9488",
    bar: "bg-linear-to-r from-teal-700 to-teal-400",
    icon: "bg-linear-to-br from-teal-500 to-teal-700 text-white",
    glow: "hover:border-black/10 hover:shadow-[0_14px_28px_-12px_rgb(13_148_136_/_0.5)]",
    wash: "from-teal-500/[0.10]",
  },
  receivable: {
    color: "#dc2626",
    bar: "bg-linear-to-r from-red-700 to-rose-400",
    icon: "bg-linear-to-br from-red-500 to-red-700 text-white",
    glow: "hover:border-black/10 hover:shadow-[0_14px_28px_-12px_rgb(220_38_38_/_0.5)]",
    wash: "from-red-500/[0.09]",
  },
} as const;

export const SampleChip = () => null;

export function KpiCard({
  label,
  value,
  unit,
  icon: Icon,
  tone,
  change,
  caption,
  visual,
  index,
  sample,
}: {
  label: string;
  value: string;
  unit?: string;
  icon: LucideIcon;
  tone: keyof typeof TONES;
  change?: Change;
  caption: string;
  visual?: React.ReactNode;
  index: number;
  /** The figure is not from the stored records. */
  sample?: boolean;
}) {
  const rising = change !== undefined && change.percent >= 0;
  const Arrow = rising ? ArrowUpRight : ArrowDownRight;

  return (
    <Card
      className={cn(
        "group relative flex animate-rise flex-col overflow-hidden bg-linear-to-br to-white p-4 transition-all duration-200 hover:-translate-y-1 hover:shadow-lift",
        TONES[tone].wash,
        TONES[tone].glow,
      )}
      style={{ animationDelay: `${index * 45}ms` }}
    >
      <span className={cn("absolute inset-x-0 top-0 h-[3px] opacity-85 transition-opacity group-hover:opacity-100", TONES[tone].bar)} />
      <div className="flex items-center gap-2.5">
        <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl transition-transform duration-200 group-hover:scale-105", TONES[tone].icon)}>
          <Icon className="size-4" />
        </span>
        <h3 className="min-w-0 flex-1 text-[13px] font-medium leading-tight text-muted">{label}</h3>
        {sample && <SampleChip />}
        {change && (
          // Neutral colour: whether a rise is good depends on the metric.
          <span className="inline-flex items-center gap-0.5 rounded-full border border-line bg-white/90 px-2 py-0.5 text-[11px] font-semibold tabular-nums shadow-[0_1px_2px_rgb(19_29_38_/_0.05)]">
            <Arrow className="size-3" aria-label={rising ? "up" : "down"} />
            {Math.abs(change.percent).toFixed(1)}%
          </span>
        )}
      </div>
      <p className="mt-3 flex items-baseline gap-1.5 text-charcoal">
        <span className="text-[1.7rem] font-semibold leading-none tracking-tight tabular-nums">{value}</span>
        {unit && <span className="text-sm font-medium text-muted">{unit}</span>}
      </p>
      <div className="mt-2.5 h-7">{visual}</div>
      <p className="mt-2 text-xs text-muted">{caption}</p>
    </Card>
  );
}
