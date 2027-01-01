"use client";

import Link from "next/link";
import { useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  Cog,
  Eye,
  EyeOff,
  Flame,
  FoldVertical,
  Grid3x3,
  Layers,
  Package,
  Paintbrush,
  Scissors,
  Shield,
  ShieldCheck,
  Sparkles,
  Wrench,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { StatusPill, num } from "@/components/ops/kit";
import { Tooltip } from "@/components/ui/tooltip";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Stage } from "@/operations/manufacturing-selectors";
import { BASE, workOrderPath } from "./common";

/** Pick a crisp, recognizable manufacturing icon for every real ERP stage name. */
function stageIconFor(name: string): LucideIcon {
  const n = name.toLowerCase();
  if (/raw|prep|kit|store|issue/.test(n)) return ClipboardList;
  if (/coil/.test(n)) return Layers;
  if (/punch|trim/.test(n)) return Grid3x3;
  if (/cut/.test(n)) return Scissors;
  if (/bend|form|press|channel|guide/.test(n)) return FoldVertical;
  if (/weld/.test(n)) return Flame;
  if (/grind|deburr/.test(n)) return Sparkles;
  if (/infill|insul|core/.test(n)) return Shield;
  if (/motor|electr|auto/.test(n)) return Zap;
  if (/paint|coat|surface|finish/.test(n)) return Paintbrush;
  if (/hardware|shaft|spring|curtain|assembl/.test(n)) return Wrench;
  if (/quality|qc|inspect/.test(n)) return ShieldCheck;
  if (/finished|pack|goods/.test(n)) return Package;
  return Cog;
}

type NodeTone = "critical" | "copper" | "success" | "idle";

const TONE_STYLE: Record<
  NodeTone,
  { ring: string; track: string; bg: string; icon: string; badge: string; bar: string; connector: string; text: string }
> = {
  critical: {
    ring: "#c05a52",
    track: "#f3d8d5",
    bg: "bg-critical/[0.07]",
    icon: "text-critical-dark",
    badge: "bg-critical text-white ring-2 ring-white",
    bar: "bg-critical",
    connector: "border-critical/50",
    text: "text-critical-dark",
  },
  copper: {
    ring: "#c4743f",
    track: "#f2e0d2",
    bg: "bg-copper/[0.08]",
    icon: "text-copper-dark",
    badge: "bg-charcoal text-white ring-2 ring-white",
    bar: "bg-linear-to-r from-copper to-copper-light",
    connector: "border-copper/60",
    text: "text-copper-dark",
  },
  success: {
    ring: "#3e8766",
    track: "#d2e7dc",
    bg: "bg-success/[0.09]",
    icon: "text-[#2b684d]",
    badge: "bg-success text-white ring-2 ring-white",
    bar: "bg-success",
    connector: "border-success/55",
    text: "text-[#2b684d]",
  },
  idle: {
    ring: "#cbd5dc",
    track: "#e6ecf0",
    bg: "bg-white",
    icon: "text-steel/60",
    badge: "bg-graphite text-white ring-2 ring-white",
    bar: "bg-steel-light",
    connector: "border-line",
    text: "text-muted",
  },
};

/* ---------- Circular Stage Icon Node with Integrated SVG Progress Ring ---------- */

function StageIconRing({
  icon: Icon,
  percent,
  tone,
  orderCount,
  done,
  selected,
}: {
  icon: LucideIcon;
  percent: number;
  tone: NodeTone;
  orderCount: number;
  done: boolean;
  selected: boolean;
}) {
  const size = 64;
  const stroke = 3.5;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, percent));
  const offset = circumference - (clamped / 100) * circumference;
  const s = TONE_STYLE[tone];

  return (
    <div
      className={cn(
        "relative grid shrink-0 place-items-center rounded-full transition-all duration-200 group-hover:-translate-y-0.5",
        selected && "ring-4 ring-copper/25 shadow-[0_10px_22px_-10px_rgb(196_116_63_/_0.5)]",
      )}
      style={{ width: size, height: size }}
    >
      {/* Inner soft fill circle */}
      <span
        className={cn(
          "absolute inset-[4px] rounded-full border border-transparent transition-colors",
          s.bg,
          tone === "idle" && "border-dashed border-line",
        )}
      />

      {/* Circular progress arc wrapping the icon */}
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="relative z-10 -rotate-90" aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={s.track}
          strokeWidth={stroke}
          strokeDasharray={tone === "idle" ? "3 4" : undefined}
        />
        {clamped > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={s.ring}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            className="transition-[stroke-dashoffset] duration-500 ease-out"
          />
        )}
      </svg>

      {/* Bold, clearly visible stage icon */}
      <Icon
        className={cn(
          "absolute z-10 size-[22px] transition-transform duration-200 group-hover:scale-110",
          s.icon,
        )}
        strokeWidth={1.9}
      />

      {/* Top-right circular Work Order count OR Done check badge */}
      {orderCount > 0 ? (
        <span
          className={cn(
            "absolute -right-0.5 -top-0.5 z-20 grid h-[20px] min-w-[20px] place-items-center rounded-full px-1 text-[10px] font-bold tabular-nums shadow-xs",
            s.badge,
          )}
        >
          {orderCount}
        </span>
      ) : done ? (
        <span
          className={cn(
            "absolute -right-0.5 -top-0.5 z-20 grid size-[20px] place-items-center rounded-full shadow-xs",
            s.badge,
          )}
        >
          <Check className="size-3 stroke-[3]" />
        </span>
      ) : null}
    </div>
  );
}

/* ---------- Premium Dotted Horizontal Icon Pipeline ---------- */

export function StagePipeline({ stages }: { stages: Stage[] }) {
  // Default to active stages + their immediate next upcoming stage so flow stays clean & readable.
  const [activeOnly, setActiveOnly] = useState(true);
  const [selectedName, setSelectedName] = useState<string>("");

  const isBusy = (s: Stage) => s.orders.length > 0 || s.completed > 0 || s.pending > 0;
  const activeIndices = stages.map((s, i) => (isBusy(s) ? i : -1)).filter((i) => i !== -1);
  const activeStages = activeIndices.map((i) => stages[i]);
  const idleStages = stages.filter((s) => !isBusy(s));
  const idleCount = idleStages.length;

  const totalCompleted = stages.reduce((sum, s) => sum + s.completed, 0);
  const totalWaiting = stages.reduce((sum, s) => sum + s.pending, 0);
  const totalDelayed = stages.reduce((sum, s) => sum + s.delayed, 0);
  const totalOrdersHere = stages.reduce((sum, s) => sum + s.orders.length, 0);

  // In compact mode, show every active stage + the very next idle stage after the last active one (if any)
  // so the user immediately sees which process comes next!
  const compactIndices = (() => {
    if (activeIndices.length === 0) return stages.slice(0, 6).map((_, i) => i);
    const set = new Set<number>(activeIndices);
    const lastActive = activeIndices[activeIndices.length - 1];
    if (lastActive + 1 < stages.length) set.add(lastActive + 1);
    return [...set].sort((a, b) => a - b);
  })();

  const visible = (activeOnly && activeStages.length > 0 ? compactIndices : stages.map((_, i) => i)).map((i) => ({
    stage: stages[i],
    stepNumber: i + 1,
    isNextPreview: activeOnly && !isBusy(stages[i]) && activeStages.length > 0,
  }));

  const defaultFocus = stages.find((s) => s.orders.length > 0)?.name ?? "";
  const focusedName = selectedName && stages.some((s) => s.name === selectedName) ? selectedName : defaultFocus;
  const focusedStage = stages.find((s) => s.name === focusedName);

  return (
    <div className="space-y-4">
      {/* Compact live summary + toggle bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-line/70 pb-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-canvas px-2.5 py-1 font-semibold text-charcoal ring-1 ring-line/80">
            <Layers className="size-3.5 text-copper" />
            <span className="tabular-nums">{num(activeStages.length)}</span>/{num(stages.length)} active
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-copper/10 px-2.5 py-1 font-semibold text-copper-dark ring-1 ring-copper/20">
            <span className="size-1.5 animate-pulse-soft rounded-full bg-copper" />
            <span className="tabular-nums">{num(totalOrdersHere)}</span> on floor
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-success/10 px-2.5 py-1 font-semibold text-[#2b684d] ring-1 ring-success/20">
            <CheckCircle2 className="size-3.5" />
            <span className="tabular-nums">{num(totalCompleted)}</span> done
          </span>
          {totalWaiting > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 font-medium text-steel ring-1 ring-line/80">
              <Clock className="size-3.5 text-amber" />
              <span className="tabular-nums">{num(totalWaiting)}</span> waiting
            </span>
          )}
          {totalDelayed > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-critical/10 px-2.5 py-1 font-semibold text-critical-dark ring-1 ring-critical/25">
              <AlertTriangle className="size-3" />
              <span className="tabular-nums">{num(totalDelayed)}</span> delayed
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {idleCount > 0 && activeStages.length > 0 && (
            <button
              type="button"
              onClick={() => setActiveOnly((prev) => !prev)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-all active:scale-[0.97]",
                activeOnly
                  ? "border-line bg-white text-steel hover:border-copper/45 hover:text-copper-dark"
                  : "border-copper/45 bg-copper/10 text-copper-dark",
              )}
            >
              {activeOnly ? <Eye className="size-3.5" /> : <EyeOff className="size-3.5" />}
              {activeOnly ? `Show all ${stages.length}` : `Active flow`}
            </button>
          )}
          <Link
            href={`${BASE}/board`}
            className="inline-flex items-center gap-1 rounded-lg bg-charcoal px-2.5 py-1 text-xs font-semibold text-white transition-all hover:bg-copper active:scale-[0.97]"
          >
            Board <ArrowRight className="size-3.5" />
          </Link>
        </div>
      </div>

      {/* Horizontal Dotted Connected Icon Flow — Zero Box Cards! */}
      <div className="overflow-x-auto pb-2 pt-2 [scrollbar-color:#cbd5e1_transparent] [scrollbar-width:thin]">
        <ol
          className={cn(
            "flex items-start px-2",
            visible.length <= 5 ? "min-w-[520px] justify-center gap-0 sm:min-w-0" : "w-max min-w-full gap-0",
          )}
        >
          {visible.map(({ stage, stepNumber, isNextPreview }, idx) => {
            const Icon = stageIconFor(stage.name);
            const hasOrders = stage.orders.length > 0;
            const isDone = stage.percent === 100 && stage.pending === 0 && stage.completed > 0;
            const tone: NodeTone =
              stage.delayed > 0
                ? "critical"
                : hasOrders
                  ? "copper"
                  : isDone
                    ? "success"
                    : "idle";
            const s = TONE_STYLE[tone];
            const isSelected = focusedStage?.name === stage.name;
            const isLast = idx === visible.length - 1;
            const hasGap = !isLast && visible[idx + 1].stepNumber > stepNumber + 1;

            return (
              <li
                key={stage.name}
                style={{ animationDelay: `${Math.min(idx, 10) * 35}ms` }}
                className={cn(
                  "relative flex animate-rise flex-col items-center px-2 text-center",
                  visible.length <= 4 ? "max-w-[240px] flex-1 min-w-[140px]" : "w-[136px] shrink-0",
                )}
              >
                {/* Dotted horizontal connecting line right through icon center */}
                {!isLast && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute left-1/2 top-[32px] z-0 flex w-full items-center"
                  >
                    <span className={cn("h-0 flex-1 border-t-2 border-dashed", hasOrders || isDone ? s.connector : "border-line")} />
                    {hasGap ? (
                      <span className="absolute left-1/2 -top-2.5 -translate-x-1/2 whitespace-nowrap rounded-full bg-white px-1.5 py-px font-mono text-[9px] font-semibold text-muted ring-1 ring-line/80">
                        +{visible[idx + 1].stepNumber - stepNumber - 1} →
                      </span>
                    ) : (
                      <span
                        className={cn(
                          "absolute left-1/2 top-1/2 size-1.5 -translate-x-1/2 -translate-y-1/2 rotate-45 border-r-[1.5px] border-t-[1.5px] bg-white",
                          hasOrders || isDone ? s.connector : "border-steel-light",
                        )}
                      />
                    )}
                  </div>
                )}

                <Tooltip label={`${stage.name} · Click to inspect orders`}>
                  <button
                    type="button"
                    onClick={() => setSelectedName(stage.name)}
                    className="group relative z-10 flex flex-col items-center focus-visible:outline-none"
                    aria-label={`${stage.name}, ${stage.percent}% complete`}
                  >
                    <StageIconRing
                      icon={Icon}
                      percent={stage.percent}
                      tone={tone}
                      orderCount={stage.orders.length}
                      done={isDone}
                      selected={isSelected}
                    />
                  </button>
                </Tooltip>

                {/* Step Tag */}
                <span className="mt-2 font-mono text-[9.5px] font-bold uppercase tracking-wider text-muted">
                  {isNextPreview ? "Next" : `Step ${String(stepNumber).padStart(2, "0")}`}
                </span>

                {/* Stage Name */}
                <button
                  type="button"
                  onClick={() => setSelectedName(stage.name)}
                  className={cn(
                    "mt-0.5 flex min-h-[32px] items-start justify-center text-[12.5px] font-bold leading-snug tracking-tight transition-colors hover:text-copper-dark",
                    tone === "idle" ? "text-steel" : "text-charcoal",
                  )}
                >
                  <span>{stage.name}</span>
                </button>

                {/* Compact Slide Progress Bar + Percent */}
                <div className="mt-1.5 flex w-24 items-center gap-1.5">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-canvas ring-1 ring-line/60">
                    <div
                      className={cn("h-full rounded-full transition-all duration-500", s.bar)}
                      style={{ width: `${stage.percent}%` }}
                    />
                  </div>
                  <span className={cn("shrink-0 text-[10.5px] font-bold tabular-nums", s.text)}>
                    {isDone ? "✓" : `${stage.percent}%`}
                  </span>
                </div>

                {/* Compact Process Details Text */}
                <p className="mt-1 text-[11px] leading-tight tabular-nums text-muted">
                  {isNextPreview ? (
                    <span className="text-steel/80">Upcoming stage</span>
                  ) : hasOrders || stage.completed > 0 || stage.pending > 0 ? (
                    <>
                      <strong className={stage.completed > 0 ? "text-charcoal" : "font-medium"}>
                        {num(stage.completed)}
                      </strong>{" "}
                      done ·{" "}
                      <strong className={stage.pending > 0 ? "text-copper-dark" : "font-medium"}>
                        {num(stage.pending)}
                      </strong>{" "}
                      wait
                    </>
                  ) : (
                    <span>Idle</span>
                  )}
                </p>

                {stage.delayed > 0 && (
                  <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-critical/10 px-2 py-0.5 text-[10px] font-bold text-critical-dark">
                    <AlertTriangle className="size-2.5" /> {stage.delayed} delayed
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      </div>

      {/* Selected Stage Inline Details Bar (appears cleanly when focused stage has orders) */}
      {focusedStage && focusedStage.orders.length > 0 && (
        <div className="animate-fade rounded-xl border border-copper/25 bg-copper/[0.04] px-4 py-3">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-copper-dark">
              Active at <span className="text-charcoal">{focusedStage.name}</span>
              <span className="ml-2 font-normal normal-case tracking-normal text-muted">
                ({focusedStage.orders.length} work {focusedStage.orders.length === 1 ? "order" : "orders"})
              </span>
            </p>
            <Link
              href={`${BASE}/board`}
              className="inline-flex items-center gap-1 text-xs font-semibold text-copper-dark hover:underline"
            >
              Open Production Board <ArrowRight className="size-3" />
            </Link>
          </div>
          <div className="flex flex-wrap gap-2">
            {focusedStage.orders.map((view) => (
              <Link
                key={view.order.id}
                href={workOrderPath(view.order.id, "progress")}
                className="group flex flex-wrap items-center gap-2.5 rounded-lg border border-line/85 bg-white px-3 py-1.5 text-xs transition-all hover:-translate-y-0.5 hover:border-copper/50 hover:shadow-card"
              >
                <span className="font-mono font-bold text-charcoal group-hover:text-copper-dark">
                  {view.order.number}
                </span>
                <span className="font-medium text-steel">{view.order.productName}</span>
                <StatusPill status={view.status} />
                <span className={cn("tabular-nums", view.delayed ? "font-bold text-critical-dark" : "text-muted")}>
                  Due {formatDate(view.order.dueDate)}
                </span>
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* Subtle compact strip listing remaining idle stages when collapsed */}
      {activeOnly && idleCount > 0 && activeStages.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 border-t border-line/60 pt-2.5 text-[11px] text-muted">
          <span className="font-semibold text-steel">{idleCount} idle stages:</span>
          {idleStages.slice(0, 6).map((s) => (
            <span key={s.name} className="rounded-full bg-canvas px-2 py-0.5 text-muted ring-1 ring-line/65">
              {s.name}
            </span>
          ))}
          {idleCount > 6 && (
            <button
              type="button"
              onClick={() => setActiveOnly(false)}
              className="font-semibold text-copper-dark hover:underline"
            >
              +{idleCount - 6} more
            </button>
          )}
        </div>
      )}
    </div>
  );
}
