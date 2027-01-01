"use client";

import Link from "next/link";
import { useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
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

type NodeTone = "critical" | "active" | "waiting" | "done" | "idle";

const TONE_STYLE: Record<
  NodeTone,
  {
    ring: string;
    track: string;
    bg: string;
    glow: string;
    icon: string;
    badge: string;
    bar: string;
    barTrack: string;
    connector: string;
    turnDot: string;
    text: string;
    selectedRing: string;
  }
> = {
  critical: {
    ring: "#dc3f36",
    track: "#f6d5d2",
    bg: "bg-critical/[0.09]",
    glow: "ring-critical/25",
    icon: "text-critical-dark",
    badge: "bg-critical text-white ring-2 ring-white",
    bar: "bg-linear-to-r from-critical-dark to-critical",
    barTrack: "bg-critical/12",
    connector: "border-critical/60",
    turnDot: "border-critical/55 text-critical-dark",
    text: "text-critical-dark",
    selectedRing: "ring-4 ring-critical/25 shadow-[0_8px_18px_-8px_rgb(220_63_54_/_0.5)]",
  },
  active: {
    ring: "#7c3aed",
    track: "#e8ddfd",
    bg: "bg-violet-600/[0.09]",
    glow: "ring-violet-400/35",
    icon: "text-violet-700",
    badge: "bg-violet-700 text-white ring-2 ring-white",
    bar: "bg-linear-to-r from-violet-700 via-violet-500 to-violet-400",
    barTrack: "bg-violet-100",
    connector: "border-violet-400",
    turnDot: "border-violet-400 text-violet-700",
    text: "text-violet-700",
    selectedRing: "ring-4 ring-violet-500/25 shadow-[0_8px_18px_-8px_rgb(124_58_237_/_0.5)]",
  },
  waiting: {
    ring: "#d97706",
    track: "#fde6c4",
    bg: "bg-amber/[0.11]",
    glow: "ring-amber/30",
    icon: "text-[#b45309]",
    badge: "bg-[#b45309] text-white ring-2 ring-white",
    bar: "bg-linear-to-r from-[#b45309] to-amber",
    barTrack: "bg-amber/15",
    connector: "border-amber/60",
    turnDot: "border-amber/60 text-[#b45309]",
    text: "text-[#a35a00]",
    selectedRing: "ring-4 ring-amber/25 shadow-[0_8px_18px_-8px_rgb(217_119_6_/_0.45)]",
  },
  done: {
    ring: "#059669",
    track: "#ccebd9",
    bg: "bg-success/[0.1]",
    glow: "ring-success/25",
    icon: "text-[#047857]",
    badge: "bg-success text-white ring-2 ring-white",
    bar: "bg-linear-to-r from-[#047857] to-success",
    barTrack: "bg-success/15",
    connector: "border-success/60",
    turnDot: "border-success/60 text-[#047857]",
    text: "text-[#047857]",
    selectedRing: "ring-4 ring-success/25 shadow-[0_8px_18px_-8px_rgb(5_150_105_/_0.45)]",
  },
  idle: {
    ring: "#cbd5dc",
    track: "#e5ebf0",
    bg: "bg-slate-50/70",
    glow: "",
    icon: "text-steel/55",
    badge: "bg-graphite text-white ring-2 ring-white",
    bar: "bg-steel-light",
    barTrack: "bg-slate-100",
    connector: "border-line",
    turnDot: "border-line text-steel/60",
    text: "text-muted",
    selectedRing: "ring-4 ring-steel/15",
  },
};

function getStageVisual(stage: Stage) {
  const hasOrders = stage.orders.length > 0;
  const isDone = stage.percent === 100 && stage.pending === 0 && stage.completed > 0;
  const tone: NodeTone =
    stage.delayed > 0
      ? "critical"
      : isDone
        ? "done"
        : hasOrders && stage.completed > 0
          ? "active"
          : hasOrders || stage.pending > 0
            ? "waiting"
            : stage.completed > 0
              ? "active"
              : "idle";
  return { hasOrders, isDone, tone };
}

/* ---------- Compact Circular Icon Node with SVG Progress Ring ---------- */

const NODE_SIZE = 48;
const NODE_RADIUS = NODE_SIZE / 2;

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
  const stroke = 3;
  const radius = (NODE_SIZE - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, percent));
  const offset = circumference - (clamped / 100) * circumference;
  const s = TONE_STYLE[tone];
  const isLive = tone === "active" || tone === "critical" || tone === "waiting";

  return (
    <div
      className={cn(
        "relative grid shrink-0 place-items-center rounded-full bg-white transition-all duration-200 group-hover:-translate-y-0.5",
        selected && s.selectedRing,
      )}
      style={{ width: NODE_SIZE, height: NODE_SIZE }}
    >
      {/* Subtle pulsing status halo on live stages */}
      {isLive && !selected && (
        <span
          aria-hidden="true"
          className={cn("pointer-events-none absolute -inset-[3px] animate-pulse-soft rounded-full ring-2", s.glow)}
        />
      )}

      {/* Solid white inner shield + soft tinted fill so dashed lines stop cleanly at edge */}
      <span
        className={cn(
          "absolute inset-[3px] rounded-full border border-transparent transition-colors",
          s.bg,
          tone === "idle" && "border-dashed border-line/90",
        )}
      />

      {/* Circular progress arc */}
      <svg
        width={NODE_SIZE}
        height={NODE_SIZE}
        viewBox={`0 0 ${NODE_SIZE} ${NODE_SIZE}`}
        className="relative z-10 -rotate-90"
        aria-hidden="true"
      >
        <circle
          cx={NODE_RADIUS}
          cy={NODE_RADIUS}
          r={radius}
          fill="none"
          stroke={s.track}
          strokeWidth={stroke}
          strokeDasharray={tone === "idle" ? "2.5 3.5" : undefined}
        />
        {clamped > 0 && (
          <circle
            cx={NODE_RADIUS}
            cy={NODE_RADIUS}
            r={radius}
            fill="none"
            stroke={s.ring}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            className="transition-[stroke-dashoffset] duration-700 ease-out"
          />
        )}
      </svg>

      {/* Stage icon */}
      <Icon
        className={cn("absolute z-10 size-[18px] transition-transform duration-200 group-hover:scale-110", s.icon)}
        strokeWidth={2}
      />

      {/* Compact WO count OR Done check badge */}
      {orderCount > 0 ? (
        <span
          className={cn(
            "absolute -right-0.5 -top-0.5 z-20 grid h-[17px] min-w-[17px] place-items-center rounded-full px-1 text-[9.5px] font-bold tabular-nums shadow-xs",
            s.badge,
          )}
        >
          {orderCount}
        </span>
      ) : done ? (
        <span
          className={cn(
            "absolute -right-0.5 -top-0.5 z-20 grid size-[17px] place-items-center rounded-full shadow-xs",
            s.badge,
          )}
        >
          <Check className="size-2.5 stroke-[3]" />
        </span>
      ) : null}
    </div>
  );
}

/* ---------- Snake / Serpentine Layout ---------- */

interface VisibleStage {
  stage: Stage;
  stepNumber: number;
  isNextPreview: boolean;
}

function chunkRows<T>(items: T[], size: number): T[][] {
  const rows: T[][] = [];
  for (let i = 0; i < items.length; i += size) rows.push(items.slice(i, i + size));
  return rows;
}

function SnakeFlow({
  visible,
  cols,
  focusedName,
  onSelect,
}: {
  visible: VisibleStage[];
  cols: 2 | 5;
  focusedName: string;
  onSelect: (name: string) => void;
}) {
  const rows = chunkRows(visible, cols);
  // 5 columns => outer col center is 90% from opposite edge; 2 columns => 75%.
  const turnEdgeOffset = cols === 5 ? "90%" : "75%";

  return (
    <div className={cn("relative py-1", cols === 5 ? "px-8 lg:px-11" : "px-6")}>
      {rows.map((row, rowIdx) => {
        const isReversed = rowIdx % 2 === 1;
        const isLastRow = rowIdx === rows.length - 1;
        const visualRow = isReversed ? [...row].reverse() : row;
        const leadingBlanks = isReversed ? cols - row.length : 0;
        const trailingBlanks = !isReversed ? cols - row.length : 0;

        const turnSource = row[row.length - 1];
        const turnNext = !isLastRow ? rows[rowIdx + 1][0] : null;
        const turnGap = turnNext ? turnNext.stepNumber - turnSource.stepNumber - 1 : 0;
        const turnTone = getStageVisual(turnSource.stage).tone;
        const turnStyle = TONE_STYLE[turnTone];
        const turnActive = turnTone !== "idle";

        return (
          <div key={`row-${rowIdx}`} className={cn("relative", !isLastRow && (cols === 5 ? "pb-5" : "pb-5"))}>
            {/* Curved dashed U-turn connecting end of row down to start of next row */}
            {!isLastRow && (
              <div
                aria-hidden="true"
                className={cn(
                  "pointer-events-none absolute -bottom-[24px] top-[24px] z-0 border-y-2 border-dashed transition-colors",
                  isReversed
                    ? cn(
                        "border-l-2 border-r-0",
                        cols === 5 ? "-left-7 rounded-l-[42px] lg:-left-9" : "-left-4 rounded-l-[32px]",
                      )
                    : cn(
                        "border-r-2 border-l-0",
                        cols === 5 ? "-right-7 rounded-r-[42px] lg:-right-9" : "-right-4 rounded-r-[32px]",
                      ),
                  turnActive ? turnStyle.connector : "border-line/90",
                )}
                style={isReversed ? { right: turnEdgeOffset } : { left: turnEdgeOffset }}
              >
                <span
                  className={cn(
                    "absolute top-1/2 grid -translate-y-1/2 place-items-center rounded-full border bg-white shadow-xs",
                    cols === 5 ? "size-[18px]" : "size-4",
                    isReversed
                      ? cols === 5
                        ? "-left-[10px]"
                        : "-left-[9px]"
                      : cols === 5
                        ? "-right-[10px]"
                        : "-right-[9px]",
                    turnStyle.turnDot,
                  )}
                >
                  <ChevronDown className={cn(cols === 5 ? "size-2.5" : "size-2.5", "stroke-[2.75]")} />
                </span>
                {turnGap > 0 && (
                  <span
                    className={cn(
                      "absolute top-[calc(50%+13px)] whitespace-nowrap rounded-full bg-white px-1.5 py-px font-mono text-[8.5px] font-semibold text-muted ring-1 ring-line/80",
                      isReversed ? "-left-2.5" : "-right-2.5",
                    )}
                  >
                    +{turnGap}
                  </span>
                )}
              </div>
            )}

            <ol className={cn("relative z-10 grid items-start", cols === 5 ? "grid-cols-5" : "grid-cols-2")}>
              {Array.from({ length: leadingBlanks }).map((_, b) => (
                <li key={`lead-${b}`} aria-hidden="true" />
              ))}

              {visualRow.map((item, vIdx) => {
                const { stage, stepNumber, isNextPreview } = item;
                const Icon = stageIconFor(stage.name);
                const { hasOrders, isDone, tone } = getStageVisual(stage);
                const s = TONE_STYLE[tone];
                const isSelected = focusedName === stage.name;
                const isHighlighted = tone !== "idle";

                const rightNeighbor = vIdx < visualRow.length - 1 ? visualRow[vIdx + 1] : null;
                const edgeSource = rightNeighbor ? (isReversed ? rightNeighbor : item) : null;
                const edgeTarget = rightNeighbor ? (isReversed ? item : rightNeighbor) : null;
                const edgeTone = edgeSource ? getStageVisual(edgeSource.stage).tone : "idle";
                const edgeStyle = TONE_STYLE[edgeTone];
                const edgeGap = edgeSource && edgeTarget ? edgeTarget.stepNumber - edgeSource.stepNumber - 1 : 0;

                // Minimal highlight caption — ONLY shown when the stage has real activity.
                const highlightText =
                  stage.delayed > 0
                    ? `${stage.delayed} delayed`
                    : isDone
                      ? `${num(stage.completed)} done`
                      : isHighlighted
                        ? stage.completed > 0 && stage.pending > 0
                          ? `${num(stage.completed)} done · ${num(stage.pending)} wait`
                          : stage.pending > 0
                            ? `${num(stage.pending)} waiting`
                            : `${num(stage.completed)} done`
                        : isNextPreview
                          ? "Next"
                          : null;

                return (
                  <li
                    key={stage.name}
                    style={{ animationDelay: `${Math.min(stepNumber - 1, 19) * 20}ms` }}
                    className="relative flex min-w-0 animate-rise flex-col items-center px-1 text-center sm:px-1.5"
                  >
                    {/* Horizontal dashed connector through exact icon center (24px) */}
                    {rightNeighbor && (
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute left-1/2 top-[24px] z-0 flex w-full items-center"
                      >
                        <span
                          className={cn(
                            "h-0 flex-1 border-t-2 border-dashed transition-colors",
                            edgeTone !== "idle" ? edgeStyle.connector : "border-line/90",
                          )}
                        />
                        {edgeGap > 0 ? (
                          <span className="absolute left-1/2 -top-2.5 -translate-x-1/2 whitespace-nowrap rounded-full bg-white px-1.5 py-px font-mono text-[8.5px] font-semibold text-muted ring-1 ring-line/80">
                            {isReversed ? `← +${edgeGap}` : `+${edgeGap} →`}
                          </span>
                        ) : (
                          <span
                            className={cn(
                              "absolute left-1/2 top-1/2 size-[7px] -translate-x-1/2 -translate-y-1/2 rotate-45 bg-white",
                              isReversed
                                ? "border-b-[1.75px] border-l-[1.75px]"
                                : "border-r-[1.75px] border-t-[1.75px]",
                              edgeTone !== "idle" ? edgeStyle.connector : "border-steel-light",
                            )}
                          />
                        )}
                      </div>
                    )}

                    <Tooltip
                      label={
                        isHighlighted
                          ? `${stepNumber}. ${stage.name} — ${stage.percent}% (${num(stage.completed)} done, ${num(stage.pending)} waiting)`
                          : `${stepNumber}. ${stage.name} — No active work orders`
                      }
                    >
                      <button
                        type="button"
                        onClick={() => onSelect(stage.name)}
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

                    {/* Compact step number + stage name (no redundant "STEP" word) */}
                    <button
                      type="button"
                      onClick={() => onSelect(stage.name)}
                      className={cn(
                        "mt-1.5 flex min-h-[28px] max-w-[162px] items-start justify-center gap-1 text-[11.5px] leading-[1.18] tracking-tight transition-colors hover:text-violet-700",
                        isHighlighted ? "font-bold text-charcoal" : "font-medium text-steel/85",
                      )}
                    >
                      <span
                        className={cn(
                          "mt-[1px] shrink-0 font-mono text-[9.5px] font-bold tabular-nums",
                          isHighlighted ? s.text : "text-muted/75",
                        )}
                      >
                        {String(stepNumber).padStart(2, "0")}
                      </span>
                      <span className="line-clamp-2 text-left sm:text-center">{stage.name}</span>
                    </button>

                    {/* Systematic slim progress bar: animated gradient + % only on active/done/waiting/delayed */}
                    {isHighlighted ? (
                      <div className="mt-1 flex w-[92px] items-center gap-1.5">
                        <div className={cn("relative h-[5px] flex-1 overflow-hidden rounded-full", s.barTrack)}>
                          <div
                            className={cn(
                              "relative h-full origin-left animate-grow overflow-hidden rounded-full transition-[width] duration-700 ease-out",
                              s.bar,
                              stage.percent === 0 && tone === "waiting" && "w-[14%] opacity-75",
                            )}
                            style={stage.percent > 0 ? { width: `${stage.percent}%` } : undefined}
                          >
                            {(tone === "active" || tone === "waiting") && (
                              <span
                                aria-hidden="true"
                                className="mpsd-shimmer absolute inset-0"
                              />
                            )}
                          </div>
                        </div>
                        <span className={cn("shrink-0 text-[10px] font-bold tabular-nums leading-none", s.text)}>
                          {isDone ? "✓" : `${stage.percent}%`}
                        </span>
                      </div>
                    ) : (
                      <div className="mt-1.5 h-[3px] w-[60px] rounded-full bg-slate-100" aria-hidden="true" />
                    )}

                    {/* Highlight-only status line (zero "Idle" / "0%" spam) */}
                    {highlightText && (
                      <p
                        className={cn(
                          "mt-0.5 text-[10px] font-semibold leading-tight tabular-nums",
                          stage.delayed > 0
                            ? "text-critical-dark"
                            : tone === "waiting"
                              ? "text-[#a35a00]"
                              : tone === "done"
                                ? "text-[#047857]"
                                : "text-violet-700",
                        )}
                      >
                        {highlightText}
                      </p>
                    )}

                    {/* Show dot badge when stage has orders but wasn't counted as done/waiting */}
                    {!highlightText && hasOrders && (
                      <span className="mt-0.5 text-[10px] font-semibold text-violet-700">
                        {stage.orders.length} active
                      </span>
                    )}
                  </li>
                );
              })}

              {Array.from({ length: trailingBlanks }).map((_, b) => (
                <li key={`trail-${b}`} aria-hidden="true" />
              ))}
            </ol>
          </div>
        );
      })}
    </div>
  );
}

/* ---------- Main Compact Snake Production Overview ---------- */

export function StagePipeline({ stages }: { stages: Stage[] }) {
  // Show all 20 stages in the compact serpentine snake flow by default.
  const [activeOnly, setActiveOnly] = useState(false);
  const [selectedName, setSelectedName] = useState<string>("");

  const isBusy = (s: Stage) => s.orders.length > 0 || s.completed > 0 || s.pending > 0;
  const activeIndices = stages.map((s, i) => (isBusy(s) ? i : -1)).filter((i) => i !== -1);
  const activeStages = activeIndices.map((i) => stages[i]);
  const idleCount = stages.length - activeStages.length;

  const totalCompleted = stages.reduce((sum, s) => sum + s.completed, 0);
  const totalWaiting = stages.reduce((sum, s) => sum + s.pending, 0);
  const totalDelayed = stages.reduce((sum, s) => sum + s.delayed, 0);
  const totalOrdersHere = stages.reduce((sum, s) => sum + s.orders.length, 0);

  const compactIndices = (() => {
    if (activeIndices.length === 0) return stages.slice(0, 5).map((_, i) => i);
    const set = new Set<number>(activeIndices);
    const lastActive = activeIndices[activeIndices.length - 1];
    if (lastActive + 1 < stages.length) set.add(lastActive + 1);
    return [...set].sort((a, b) => a - b);
  })();

  const visible: VisibleStage[] = (activeOnly && activeStages.length > 0 ? compactIndices : stages.map((_, i) => i)).map(
    (i) => ({
      stage: stages[i],
      stepNumber: i + 1,
      isNextPreview: activeOnly && !isBusy(stages[i]) && activeStages.length > 0,
    }),
  );

  const defaultFocus = stages.find((s) => s.orders.length > 0)?.name ?? "";
  const focusedName = selectedName && stages.some((s) => s.name === selectedName) ? selectedName : defaultFocus;
  const focusedStage = stages.find((s) => s.name === focusedName);

  return (
    <div className="space-y-3">
      {/* Scoped shimmer keyframes for live animated progress bars (respects reduced motion) */}
      <style>{`
        .mpsd-shimmer {
          background: linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.45) 50%, transparent 100%);
          animation: mpsdShimmer 1.9s ease-in-out infinite;
        }
        @keyframes mpsdShimmer {
          0% { transform: translateX(-120%); }
          100% { transform: translateX(120%); }
        }
        @media (prefers-reduced-motion: reduce) {
          .mpsd-shimmer { animation: none; opacity: 0; }
        }
      `}</style>

      {/* Compact color-coded status legend & action bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/70 pb-2.5">
        <div className="flex flex-wrap items-center gap-1.5 text-[11.5px]">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-canvas px-2.5 py-0.5 font-semibold text-charcoal ring-1 ring-line/80">
            <Layers className="size-3 text-violet-600" />
            <span className="tabular-nums">
              {num(activeStages.length)}/{num(stages.length)}
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-50 px-2.5 py-0.5 font-semibold text-violet-700 ring-1 ring-violet-200/80">
            <span className="size-1.5 animate-pulse-soft rounded-full bg-violet-600" />
            <span className="tabular-nums">{num(totalOrdersHere)}</span> active
          </span>
          {totalWaiting > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber/10 px-2.5 py-0.5 font-semibold text-[#a35a00] ring-1 ring-amber/25">
              <Clock className="size-3" />
              <span className="tabular-nums">{num(totalWaiting)}</span> wait
            </span>
          )}
          <span className="inline-flex items-center gap-1.5 rounded-full bg-success/10 px-2.5 py-0.5 font-semibold text-[#047857] ring-1 ring-success/20">
            <CheckCircle2 className="size-3" />
            <span className="tabular-nums">{num(totalCompleted)}</span> done
          </span>
          {totalDelayed > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-critical/10 px-2.5 py-0.5 font-semibold text-critical-dark ring-1 ring-critical/25">
              <AlertTriangle className="size-3" />
              <span className="tabular-nums">{num(totalDelayed)}</span> delayed
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {idleCount > 0 && activeStages.length > 0 && (
            <button
              type="button"
              onClick={() => setActiveOnly((prev) => !prev)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11.5px] font-semibold transition-all active:scale-[0.97]",
                activeOnly
                  ? "border-violet-300 bg-violet-50 text-violet-700"
                  : "border-line bg-white text-steel hover:border-violet-300 hover:text-violet-700",
              )}
            >
              {activeOnly ? <Eye className="size-3" /> : <EyeOff className="size-3" />}
              {activeOnly ? `All ${stages.length}` : "Active only"}
            </button>
          )}
          <Link
            href={`${BASE}/board`}
            className="inline-flex items-center gap-1 rounded-lg bg-charcoal px-2.5 py-1 text-[11.5px] font-semibold text-white transition-all hover:bg-violet-700 active:scale-[0.97]"
          >
            Board <ArrowRight className="size-3" />
          </Link>
        </div>
      </div>

      {/* Compressed Serpentine Snake Flow — 5 per row on md+, 2 per row on mobile */}
      <div className="hidden md:block">
        <SnakeFlow visible={visible} cols={5} focusedName={focusedStage?.name ?? ""} onSelect={setSelectedName} />
      </div>
      <div className="md:hidden">
        <SnakeFlow visible={visible} cols={2} focusedName={focusedStage?.name ?? ""} onSelect={setSelectedName} />
      </div>

      {/* Compact inline work-order highlight strip for the selected stage */}
      {focusedStage && focusedStage.orders.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 animate-fade rounded-xl border border-violet-200/80 bg-violet-50/45 px-3.5 py-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10.5px] font-bold uppercase tracking-wider text-violet-700">
              {focusedStage.name}
            </span>
            {focusedStage.orders.map((view) => (
              <Link
                key={view.order.id}
                href={workOrderPath(view.order.id, "progress")}
                className="group inline-flex flex-wrap items-center gap-2 rounded-lg border border-line/85 bg-white px-2.5 py-1 text-[11.5px] transition-all hover:-translate-y-0.5 hover:border-violet-300 hover:shadow-card"
              >
                <span className="font-mono font-bold text-charcoal group-hover:text-violet-700">
                  {view.order.number}
                </span>
                <span className="font-medium text-steel">{view.order.productName}</span>
                <StatusPill status={view.status} />
                <span className={cn("tabular-nums", view.delayed ? "font-bold text-critical-dark" : "text-muted")}>
                  {formatDate(view.order.dueDate)}
                </span>
              </Link>
            ))}
          </div>
          <Link
            href={`${BASE}/board`}
            className="inline-flex shrink-0 items-center gap-1 text-[11.5px] font-semibold text-violet-700 hover:underline"
          >
            Board <ArrowRight className="size-3" />
          </Link>
        </div>
      )}
    </div>
  );
}
