"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, Boxes, MoreHorizontal, PackageCheck } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { cn } from "@/lib/utils";
import type { ProductSpecs } from "@/types/manufacturing";
import type { ProductMaster } from "@/types/masters";
import { num } from "@/components/ops/kit";

export type StockMode = "raw" | "finished";

/* ---------- Prominent segmented mode switch ---------- */

export function StockModeSwitch({
  value,
  onChange,
  rawCount,
  finishedCount,
}: {
  value: StockMode;
  onChange: (mode: StockMode) => void;
  rawCount: number;
  finishedCount: number;
}) {
  const reduced = useReducedMotion();
  const baseId = useId();
  const rawRef = useRef<HTMLButtonElement>(null);
  const finishedRef = useRef<HTMLButtonElement>(null);
  const [indicator, setIndicator] = useState<{ left: number; width: number } | null>(null);

  useEffect(() => {
    const update = () => {
      const target = value === "raw" ? rawRef.current : finishedRef.current;
      if (!target) return;
      setIndicator({ left: target.offsetLeft, width: target.offsetWidth });
    };
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, [value, rawCount, finishedCount]);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      event.preventDefault();
      const next: StockMode = value === "raw" ? "finished" : "raw";
      onChange(next);
      (next === "raw" ? rawRef.current : finishedRef.current)?.focus();
    } else if (event.key === "Home") {
      event.preventDefault();
      onChange("raw");
      rawRef.current?.focus();
    } else if (event.key === "End") {
      event.preventDefault();
      onChange("finished");
      finishedRef.current?.focus();
    }
  };

  const tabs: {
    mode: StockMode;
    label: string;
    caption: string;
    count: number;
    icon: LucideIcon;
    ref: React.RefObject<HTMLButtonElement | null>;
  }[] = [
    {
      mode: "raw",
      label: "Raw Materials",
      caption: "Sheets, coils, hardware & consumables",
      count: rawCount,
      icon: Boxes,
      ref: rawRef,
    },
    {
      mode: "finished",
      label: "Finished Products",
      caption: "Inspected doors & shutters ready for dispatch",
      count: finishedCount,
      icon: PackageCheck,
      ref: finishedRef,
    },
  ];

  return (
    <div
      role="tablist"
      aria-label="Inventory type"
      onKeyDown={handleKeyDown}
      className="relative grid w-full grid-cols-1 gap-1.5 rounded-2xl border border-line/90 bg-white/85 p-1.5 shadow-[inset_0_1px_2px_rgb(19_29_38_/_0.04),0_4px_16px_-6px_rgb(30_49_66_/_0.1)] backdrop-blur-sm sm:inline-grid sm:w-auto sm:grid-cols-2"
    >
      {indicator && (
        <span
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute top-1.5 bottom-1.5 hidden rounded-xl bg-linear-to-b from-graphite to-charcoal shadow-[0_8px_20px_-8px_rgb(19_29_38_/_0.6)] ring-1 ring-white/10 sm:block",
            !reduced && "transition-[transform,width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]",
          )}
          style={{
            width: indicator.width,
            transform: `translateX(${indicator.left - 6}px)`,
            left: 6,
          }}
        />
      )}
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const active = value === tab.mode;
        return (
          <button
            key={tab.mode}
            ref={tab.ref}
            type="button"
            role="tab"
            id={`${baseId}-${tab.mode}`}
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(tab.mode)}
            className={cn(
              "group relative z-10 flex items-center gap-3 rounded-xl px-4 py-2.5 text-left transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-copper",
              active
                ? "bg-linear-to-b from-graphite to-charcoal text-white shadow-[0_6px_16px_-6px_rgb(19_29_38_/_0.5)] sm:bg-none sm:shadow-none"
                : "text-steel hover:bg-canvas/80 hover:text-charcoal",
            )}
          >
            <span
              className={cn(
                "grid size-9 shrink-0 place-items-center rounded-lg transition-all duration-200",
                active
                  ? "bg-copper/20 text-copper-light ring-1 ring-copper/35"
                  : "bg-canvas text-steel ring-1 ring-line/80 group-hover:text-copper-dark",
              )}
            >
              <Icon className="size-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2">
                <span className="whitespace-nowrap text-[13px] font-bold uppercase tracking-wide">
                  {tab.label}
                </span>
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums",
                    active ? "bg-white/15 text-white" : "bg-canvas text-muted ring-1 ring-line/80",
                  )}
                >
                  {num(tab.count)}
                </span>
              </span>
              <span
                className={cn(
                  "hidden text-[11px] sm:block",
                  active ? "text-white/70" : "text-muted",
                )}
              >
                {tab.caption}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

/* ---------- Refined KPI card ---------- */

export type KpiTone = "copper" | "steel" | "success" | "amber" | "critical";

const KPI_TONES: Record<
  KpiTone,
  { bar: string; wash: string; icon: string; hover: string; value: string; dot: string; activeRing: string }
> = {
  copper: {
    bar: "from-copper to-copper-light",
    wash: "from-copper/[0.06]",
    icon: "bg-linear-to-br from-copper/18 to-copper/6 text-copper-dark ring-1 ring-copper/20",
    hover: "hover:border-copper-light/75 hover:shadow-[0_14px_26px_-14px_rgb(196_116_63_/_0.42)]",
    value: "text-charcoal",
    dot: "bg-copper",
    activeRing: "border-copper ring-2 ring-copper/20",
  },
  steel: {
    bar: "from-blue-700 to-sky-400",
    wash: "from-blue-600/[0.07]",
    icon: "bg-linear-to-br from-blue-600/18 to-blue-600/6 text-blue-700 ring-1 ring-blue-600/25",
    hover: "hover:border-steel-light/75 hover:shadow-steel",
    value: "text-charcoal",
    dot: "bg-blue-600",
    activeRing: "border-steel ring-2 ring-steel/20",
  },
  success: {
    bar: "from-success to-[#34d399]",
    wash: "from-success/[0.06]",
    icon: "bg-linear-to-br from-success/18 to-success/6 text-[#047857] ring-1 ring-success/25",
    hover: "hover:border-success/60 hover:shadow-success",
    value: "text-[#047857]",
    dot: "bg-success",
    activeRing: "border-success ring-2 ring-success/20",
  },
  amber: {
    bar: "from-amber to-[#fbbf24]",
    wash: "from-amber/[0.08]",
    icon: "bg-linear-to-br from-amber/20 to-amber/6 text-[#a35a00] ring-1 ring-amber/25",
    hover: "hover:border-amber/65 hover:shadow-amber",
    value: "text-[#a35a00]",
    dot: "bg-amber",
    activeRing: "border-amber ring-2 ring-amber/25",
  },
  critical: {
    bar: "from-critical to-[#f87171]",
    wash: "from-critical/[0.08]",
    icon: "bg-linear-to-br from-critical/20 to-critical/6 text-critical-dark ring-1 ring-critical/25",
    hover: "hover:border-critical/60 hover:shadow-critical",
    value: "text-critical-dark",
    dot: "bg-critical",
    activeRing: "border-critical ring-2 ring-critical/20",
  },
};

export function StockKpiCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "steel",
  pulse = false,
  active = false,
  onClick,
  delayMs = 0,
}: {
  label: string;
  value: React.ReactNode;
  hint?: string;
  icon: LucideIcon;
  tone?: KpiTone;
  pulse?: boolean;
  active?: boolean;
  onClick?: () => void;
  delayMs?: number;
}) {
  const styles = KPI_TONES[tone];
  const inner = (
    <Card
      style={{ animationDelay: `${delayMs}ms` }}
      className={cn(
        "group relative h-full animate-rise overflow-hidden bg-linear-to-br to-white px-4 py-3.5 text-left transition-all duration-200 hover:-translate-y-0.5",
        styles.wash,
        styles.hover,
        active && styles.activeRing,
        onClick && "cursor-pointer",
      )}
    >
      <span
        className={cn(
          "absolute inset-x-0 top-0 h-[3px] bg-linear-to-r opacity-85 transition-opacity group-hover:opacity-100",
          styles.bar,
        )}
      />
      <div className="flex items-start justify-between gap-2.5">
        <div className="min-w-0">
          <dt className="flex items-center gap-1.5 text-xs font-medium text-muted">
            <span className="truncate">{label}</span>
            {pulse && <span className={cn("size-1.5 shrink-0 animate-pulse-soft rounded-full", styles.dot)} />}
          </dt>
          <dd className={cn("mt-1.5 text-[1.45rem] font-bold leading-tight tabular-nums tracking-tight", styles.value)}>
            {value}
          </dd>
        </div>
        <span
          className={cn(
            "grid size-9 shrink-0 place-items-center rounded-xl transition-transform duration-200 group-hover:scale-105",
            styles.icon,
          )}
        >
          <Icon className="size-4" />
        </span>
      </div>
      {hint && <dd className="mt-1.5 truncate text-[11.5px] text-muted">{hint}</dd>}
    </Card>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-pressed={active}
        className="block h-full w-full rounded-2xl text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-copper"
      >
        {inner}
      </button>
    );
  }
  return inner;
}

/* ---------- Side drawer shell ---------- */

export function StockDrawerShell({
  eyebrow,
  title,
  badge,
  description,
  onClose,
  children,
  footer,
}: {
  eyebrow: string;
  title: string;
  badge?: React.ReactNode;
  description?: React.ReactNode;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent side="right" className="max-w-2xl bg-white p-0">
        <div className="relative overflow-hidden border-b border-line bg-linear-to-br from-canvas/80 via-white to-white px-5 py-4 pr-12">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-linear-to-r from-copper via-copper-light to-steel"
          />
          <p className="text-[10.5px] font-semibold uppercase tracking-wider text-copper-dark">{eyebrow}</p>
          <div className="mt-0.5 flex flex-wrap items-center gap-2">
            <DialogTitle className="text-lg font-bold tracking-tight text-charcoal">{title}</DialogTitle>
            {badge}
          </div>
          {description && (
            <DialogDescription className="mt-0.5 text-[13px] text-muted">{description}</DialogDescription>
          )}
        </div>
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4">{children}</div>
        {footer && (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line bg-canvas/55 px-5 py-3">
            {footer}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

/* ---------- Unit-safe quantity grouping ---------- */

export function groupByUnit(items: { quantity: number; unit: string }[]): { unit: string; total: number }[] {
  const map = new Map<string, number>();
  for (const item of items) {
    if (item.quantity === 0) continue;
    const key = item.unit.trim() || "unit";
    map.set(key, (map.get(key) ?? 0) + item.quantity);
  }
  return [...map.entries()].map(([unit, total]) => ({ unit, total }));
}

export function UnitTotals({
  items,
  emptyLabel = "0",
  compact = false,
}: {
  items: { quantity: number; unit: string }[];
  emptyLabel?: string;
  compact?: boolean;
}) {
  const grouped = groupByUnit(items);
  if (grouped.length === 0) return <span>{emptyLabel}</span>;
  if (grouped.length === 1) {
    return (
      <span>
        {num(grouped[0].total)}{" "}
        <span className={cn("font-semibold text-muted", compact ? "text-[11px]" : "text-xs")}>
          {grouped[0].unit}
        </span>
      </span>
    );
  }
  return (
    <span className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
      {grouped.slice(0, 3).map((g) => (
        <span key={g.unit} className="whitespace-nowrap">
          <span>{num(g.total)}</span>{" "}
          <span className={cn("font-semibold text-muted", compact ? "text-[11px]" : "text-xs")}>
            {g.unit}
          </span>
        </span>
      ))}
      {grouped.length > 3 && (
        <span className="text-xs font-medium text-muted">+{grouped.length - 3} more</span>
      )}
    </span>
  );
}

/* ---------- Product specification tags ---------- */

export function buildSpecTags(specs?: ProductSpecs, product?: ProductMaster): string[] {
  const width = specs?.width ?? product?.width ?? null;
  const height = specs?.height ?? product?.height ?? null;
  const thickness = specs?.thickness ?? product?.thickness ?? null;
  const fireRating = specs?.fireRating || product?.fireRating || "";
  const finish = specs?.finish || product?.finish || "";
  const grade = specs?.grade || product?.sheetGauge || "";
  const tags: string[] = [];
  if (width && height) tags.push(`${width} × ${height} mm`);
  else if (width) tags.push(`W ${width} mm`);
  else if (height) tags.push(`H ${height} mm`);
  if (thickness) tags.push(`${thickness} mm`);
  if (fireRating) tags.push(fireRating);
  if (finish) tags.push(finish);
  if (grade) tags.push(grade);
  return tags;
}

/* ---------- Three-dot row actions menu ---------- */

export interface RowActionItem {
  label: string;
  icon: LucideIcon;
  onSelect: () => void;
  tone?: "default" | "accent";
}

export function RowActionsMenu({
  label,
  items,
}: {
  label: string;
  items: RowActionItem[];
}) {
  if (items.length === 0) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={label}
          onClick={(e) => e.stopPropagation()}
          className="grid size-8 place-items-center rounded-lg border border-transparent text-steel transition-colors hover:border-line hover:bg-canvas hover:text-charcoal focus-visible:outline-2 focus-visible:outline-copper"
        >
          <MoreHorizontal className="size-4" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent onClick={(e) => e.stopPropagation()}>
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <DropdownMenuItem
              key={item.label}
              onSelect={item.onSelect}
              className={cn(item.tone === "accent" && "font-medium text-copper-dark [&_svg]:text-copper")}
            >
              <Icon />
              <span>{item.label}</span>
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/* ---------- Sortable table header ---------- */

export function StockSortHeader<K extends string>({
  label,
  sortKey,
  currentKey,
  descending,
  onSort,
  right = false,
  compact = false,
}: {
  label: string;
  sortKey: K;
  currentKey: K;
  descending: boolean;
  onSort: (key: K) => void;
  right?: boolean;
  compact?: boolean;
}) {
  const active = currentKey === sortKey;
  const Icon = !active ? ArrowUpDown : descending ? ArrowDown : ArrowUp;
  return (
    <th
      aria-sort={active ? (descending ? "descending" : "ascending") : undefined}
      className={cn(compact ? "px-3 py-2.5" : "px-3.5 py-2.5", "align-bottom", right ? "text-right" : "text-left")}
    >
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className={cn(
          "inline-flex items-center gap-1 uppercase tracking-wider transition-colors hover:text-charcoal",
          active && "text-charcoal",
        )}
      >
        {label}
        <Icon className={cn("size-3 shrink-0", !active && "opacity-40")} />
      </button>
    </th>
  );
}

/* ---------- Empty state ---------- */

export function StockEmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2.5 px-6 py-14 text-center">
      <span className="grid size-12 place-items-center rounded-2xl bg-canvas text-steel-light ring-1 ring-line">
        <Icon className="size-5" />
      </span>
      <p className="text-sm font-semibold text-charcoal">{title}</p>
      <p className="max-w-sm text-[13px] text-muted">{description}</p>
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}
