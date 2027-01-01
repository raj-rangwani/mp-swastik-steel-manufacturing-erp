import { ArrowDownRight, ArrowUpRight, type LucideIcon } from "lucide-react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export interface Change {
  percent: number;
}

/** Cards are tinted by business area, not one colour per metric. */
export const TONES = {
  commercial: {
    color: "#c4743f",
    bar: "bg-linear-to-r from-copper to-copper-light",
    icon: "bg-linear-to-br from-copper/18 to-copper/6 text-copper-dark ring-1 ring-copper/20",
    glow: "hover:border-copper-light/70 hover:shadow-[0_14px_28px_-12px_rgb(196_116_63_/_0.42)]",
    wash: "from-copper/[0.06]",
  },
  stock: {
    color: "#c98a32",
    bar: "bg-linear-to-r from-amber to-[#e3b165]",
    icon: "bg-linear-to-br from-amber/20 to-amber/6 text-[#8a5b1d] ring-1 ring-amber/25",
    glow: "hover:border-amber/60 hover:shadow-amber",
    wash: "from-amber/[0.07]",
  },
  production: {
    color: "#4e6878",
    bar: "bg-linear-to-r from-steel to-steel-light",
    icon: "bg-linear-to-br from-steel/18 to-steel/6 text-steel ring-1 ring-steel/20",
    glow: "hover:border-steel-light/70 hover:shadow-steel",
    wash: "from-steel/[0.06]",
  },
  fulfilment: {
    color: "#3e8766",
    bar: "bg-linear-to-r from-success to-[#6eb090]",
    icon: "bg-linear-to-br from-success/18 to-success/6 text-[#2f6b50] ring-1 ring-success/25",
    glow: "hover:border-success/55 hover:shadow-success",
    wash: "from-success/[0.06]",
  },
  receivable: {
    color: "#c05a52",
    bar: "bg-linear-to-r from-critical to-[#dc8a83]",
    icon: "bg-linear-to-br from-critical/18 to-critical/6 text-critical-dark ring-1 ring-critical/25",
    glow: "hover:border-critical/55 hover:shadow-critical",
    wash: "from-critical/[0.06]",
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
