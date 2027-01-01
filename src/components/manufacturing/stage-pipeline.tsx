"use client";

import Link from "next/link";
import { useState } from "react";
import { AlertTriangle, ArrowRight, Check, CheckCircle2, Clock, Eye, EyeOff, Layers } from "lucide-react";
import { StatusPill, num } from "@/components/ops/kit";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Stage } from "@/operations/manufacturing-selectors";
import { BASE, workOrderPath } from "./common";

/* ---------- Crisp SVG Circular Progress Ring ---------- */

function ProgressRing({
  percent,
  tone,
  done,
}: {
  percent: number;
  tone: "critical" | "copper" | "success" | "idle";
  done: boolean;
}) {
  const size = 44;
  const stroke = 4;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, percent));
  const offset = circumference - (clamped / 100) * circumference;

  const trackColor = tone === "critical" ? "#f1d4d1" : tone === "copper" ? "#f1dfd1" : tone === "success" ? "#cfe5da" : "#e3e9ee";
  const fillColor = tone === "critical" ? "#c05a52" : tone === "copper" ? "#c4743f" : tone === "success" ? "#3e8766" : "#b8c5cf";

  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke={trackColor} strokeWidth={stroke} />
        {clamped > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={fillColor}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            className="transition-[stroke-dashoffset] duration-500 ease-out"
          />
        )}
      </svg>
      <span
        className={cn(
          "absolute inset-0 grid place-items-center text-[10.5px] font-bold tabular-nums",
          tone === "critical"
            ? "text-critical-dark"
            : tone === "copper"
              ? "text-copper-dark"
              : tone === "success"
                ? "text-[#2b684d]"
                : "text-muted",
        )}
      >
        {done ? <Check className="size-4 stroke-[2.75]" /> : `${clamped}%`}
      </span>
    </div>
  );
}

/* ---------- Unique Interactive Radial Pipeline ---------- */

export function StagePipeline({ stages }: { stages: Stage[] }) {
  // Default to active-only so 17 idle boxes never drown out the live shop floor.
  const [activeOnly, setActiveOnly] = useState(true);
  const [selectedName, setSelectedName] = useState<string>("");

  const isBusy = (s: Stage) => s.orders.length > 0 || s.completed > 0 || s.pending > 0;
  const activeStages = stages.filter(isBusy);
  const idleStages = stages.filter((s) => !isBusy(s));
  const idleCount = idleStages.length;

  const totalCompleted = stages.reduce((sum, s) => sum + s.completed, 0);
  const totalWaiting = stages.reduce((sum, s) => sum + s.pending, 0);
  const totalDelayed = stages.reduce((sum, s) => sum + s.delayed, 0);
  const totalOrdersHere = stages.reduce((sum, s) => sum + s.orders.length, 0);

  const visible = (activeOnly && activeStages.length > 0 ? activeStages : stages).map((stage) => ({
    stage,
    stepNumber: stages.indexOf(stage) + 1,
  }));

  const defaultFocus = stages.find((s) => s.orders.length > 0)?.name ?? "";
  const focusedName = selectedName && stages.some((s) => s.name === selectedName) ? selectedName : defaultFocus;
  const focusedStage = stages.find((s) => s.name === focusedName);

  const gridCols =
    visible.length === 1
      ? "grid-cols-1"
      : visible.length === 2
        ? "grid-cols-1 sm:grid-cols-2"
        : visible.length <= 4
          ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"
          : "grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5";

  return (
    <div className="space-y-3.5">
      {/* Compact live summary + toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-line/75 bg-linear-to-r from-canvas/70 via-canvas/45 to-white px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 font-semibold text-charcoal shadow-2xs ring-1 ring-line/80">
            <Layers className="size-3.5 text-copper" />
            <span className="tabular-nums">{num(activeStages.length)}</span>/{num(stages.length)} active
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-linear-to-r from-copper/15 to-copper/[0.06] px-2.5 py-1 font-semibold text-copper-dark ring-1 ring-copper/25">
            <span className="size-1.5 animate-pulse-soft rounded-full bg-copper" />
            <span className="tabular-nums">{num(totalOrdersHere)}</span> on floor
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-linear-to-r from-success/15 to-success/[0.06] px-2.5 py-1 font-semibold text-[#2b684d] ring-1 ring-success/25">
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
              <span className="size-1.5 animate-pulse-soft rounded-full bg-critical" />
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
              {activeOnly ? `Show all ${stages.length}` : `Active only (${activeStages.length})`}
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

      {/* Focused, color-graded radial stage grid */}
      <ol className={cn("grid gap-3", gridCols)}>
        {visible.map(({ stage, stepNumber }, idx) => {
          const hasOrders = stage.orders.length > 0;
          const isDone = stage.percent === 100 && stage.pending === 0 && stage.completed > 0;
          const tone: "critical" | "copper" | "success" | "idle" =
            stage.delayed > 0
              ? "critical"
              : hasOrders
                ? "copper"
                : isDone
                  ? "success"
                  : "idle";
          const isSelected = focusedStage?.name === stage.name;

          return (
            <li key={stage.name} style={{ animationDelay: `${Math.min(idx, 8) * 45}ms` }} className="animate-rise">
              <button
                type="button"
                onClick={() => setSelectedName(stage.name)}
                className={cn(
                  "group relative flex h-full w-full flex-col overflow-hidden rounded-2xl border p-3.5 text-left transition-all duration-200 focus-visible:outline-2 focus-visible:outline-copper",
                  tone === "critical" && "border-critical/45 bg-linear-to-br from-critical/[0.08] via-white to-white shadow-[0_6px_18px_-10px_rgb(192_90_82_/_0.3)] hover:-translate-y-0.5 hover:shadow-critical",
                  tone === "copper" && "border-copper/40 bg-linear-to-br from-copper/[0.08] via-copper/[0.02] to-white shadow-[0_6px_20px_-10px_rgb(196_116_63_/_0.38)] hover:-translate-y-0.5 hover:shadow-[0_14px_26px_-12px_rgb(196_116_63_/_0.48)]",
                  tone === "success" && "border-success/40 bg-linear-to-br from-success/[0.09] via-white to-white shadow-[0_6px_18px_-10px_rgb(62_135_102_/_0.28)] hover:-translate-y-0.5 hover:shadow-success",
                  tone === "idle" && "border-dashed border-line/90 bg-canvas/35 opacity-75 hover:bg-white hover:opacity-100",
                  isSelected && "ring-2 ring-copper/40",
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "absolute inset-x-0 top-0 h-[3.5px]",
                    tone === "critical"
                      ? "bg-linear-to-r from-critical to-[#dc8a83]"
                      : tone === "copper"
                        ? "bg-linear-to-r from-copper via-copper-light to-amber"
                        : tone === "success"
                          ? "bg-linear-to-r from-success to-[#6eb090]"
                          : "bg-transparent",
                  )}
                />

                <div className="flex items-start justify-between gap-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-muted">
                        Step {String(stepNumber).padStart(2, "0")}
                      </span>
                      {hasOrders && (
                        <span className="size-1.5 animate-pulse-soft rounded-full bg-copper" aria-hidden="true" />
                      )}
                    </div>
                    <h3
                      className={cn(
                        "mt-0.5 line-clamp-2 text-[13.5px] font-bold leading-snug tracking-tight",
                        tone === "idle" ? "text-steel" : "text-charcoal",
                      )}
                    >
                      {stage.name}
                    </h3>
                  </div>
                  <ProgressRing percent={stage.percent} tone={tone} done={isDone} />
                </div>

                {/* Live counts footer */}
                <div className="mt-auto flex items-center justify-between gap-2 pt-3.5 text-[11px]">
                  {hasOrders ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-linear-to-b from-graphite to-charcoal px-2.5 py-0.5 font-bold text-white shadow-2xs tabular-nums">
                      {num(stage.orders.length)} {stage.orders.length === 1 ? "order" : "orders"}
                    </span>
                  ) : isDone ? (
                    <span className="inline-flex items-center gap-1 font-semibold text-[#2b684d]">
                      <Check className="size-3.5" /> Completed
                    </span>
                  ) : (
                    <span className="text-muted">Idle</span>
                  )}

                  <span className="whitespace-nowrap tabular-nums text-muted">
                    <strong className={cn(stage.completed > 0 ? "text-charcoal" : "font-medium")}>
                      {num(stage.completed)}
                    </strong>{" "}
                    done ·{" "}
                    <strong className={cn(stage.pending > 0 ? "text-copper-dark" : "font-medium")}>
                      {num(stage.pending)}
                    </strong>{" "}
                    wait
                  </span>
                </div>

                {stage.delayed > 0 && (
                  <p className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-critical-dark">
                    <AlertTriangle className="size-3" /> {stage.delayed} delayed
                  </p>
                )}
              </button>
            </li>
          );
        })}
      </ol>

      {/* Interactive Stage Spotlight Bar */}
      {focusedStage && focusedStage.orders.length > 0 && (
        <div className="animate-fade rounded-2xl border border-copper/30 bg-linear-to-r from-copper/[0.06] via-white to-white px-4 py-3 shadow-card">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold uppercase tracking-wider text-copper-dark">
              Orders at: <span className="text-charcoal">{focusedStage.name}</span>
            </p>
            <Link
              href={`${BASE}/board`}
              className="text-xs font-semibold text-copper-dark hover:underline"
            >
              Open Production Board →
            </Link>
          </div>
          <div className="flex flex-wrap gap-2">
            {focusedStage.orders.map((view) => (
              <Link
                key={view.order.id}
                href={workOrderPath(view.order.id, "progress")}
                className="group flex flex-wrap items-center gap-2.5 rounded-xl border border-line/85 bg-white px-3 py-2 text-xs shadow-2xs transition-all hover:-translate-y-0.5 hover:border-copper/50 hover:shadow-card"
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

      {/* Subtle compact strip for hidden idle stages */}
      {activeOnly && idleCount > 0 && activeStages.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 px-1 text-[11px] text-muted">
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
