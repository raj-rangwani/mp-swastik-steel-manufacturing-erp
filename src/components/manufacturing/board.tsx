"use client";

import Link from "next/link";
import { useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Clock,
  Cog,
  Columns3,
  Flame,
  FoldVertical,
  Grid3x3,
  Layers,
  LayoutList,
  Package,
  Paintbrush,
  Plus,
  RefreshCcw,
  Scissors,
  Shield,
  ShieldCheck,
  Sparkles,
  User,
  Wrench,
  Zap,
} from "lucide-react";
import { ErpGate, nameIn, num, options, StatusPill, type Erp } from "@/components/ops/kit";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { isOpen, qcPosition } from "@/operations/manufacturing";
import { orderViews, READY_STAGE, stages, type OrderView } from "@/operations/manufacturing-selectors";
import { openRework, reworkLeft } from "@/operations/quality";
import type { Inspection } from "@/types/quality";
import { OperationActions } from "./actions";
import { InspectButton, qualityPath, ReworkActions } from "./quality";
import { BASE, ManufacturingHeader, SectionEmpty, todayDate, workOrderPath } from "./common";

const ALL = "__all";
type BoardView = "console" | "kanban";

/** Renders a crisp, recognizable manufacturing icon for any ERP stage name. */
function StageGlyph({ name, className, strokeWidth = 1.9 }: { name: string; className?: string; strokeWidth?: number }) {
  const n = name.toLowerCase();
  if (/raw|prep|kit|store|issue/.test(n)) return <ClipboardList className={className} strokeWidth={strokeWidth} />;
  if (/coil/.test(n)) return <Layers className={className} strokeWidth={strokeWidth} />;
  if (/punch|trim/.test(n)) return <Grid3x3 className={className} strokeWidth={strokeWidth} />;
  if (/cut/.test(n)) return <Scissors className={className} strokeWidth={strokeWidth} />;
  if (/bend|form|press|channel|guide/.test(n)) return <FoldVertical className={className} strokeWidth={strokeWidth} />;
  if (/weld/.test(n)) return <Flame className={className} strokeWidth={strokeWidth} />;
  if (/grind|deburr/.test(n)) return <Sparkles className={className} strokeWidth={strokeWidth} />;
  if (/infill|insul|core/.test(n)) return <Shield className={className} strokeWidth={strokeWidth} />;
  if (/motor|electr|auto/.test(n)) return <Zap className={className} strokeWidth={strokeWidth} />;
  if (/paint|coat|surface|finish/.test(n)) return <Paintbrush className={className} strokeWidth={strokeWidth} />;
  if (/hardware|shaft|spring|curtain|assembl/.test(n)) return <Wrench className={className} strokeWidth={strokeWidth} />;
  if (/quality|qc|inspect/.test(n)) return <ShieldCheck className={className} strokeWidth={strokeWidth} />;
  return <Cog className={className} strokeWidth={strokeWidth} />;
}

function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function accentFor(view: OrderView) {
  if (view.delayed) return { color: "#dc3f36", track: "#f3d8d5", edge: "border-l-critical", iconBg: "bg-critical/10 text-critical-dark" };
  if (view.status === "on_hold") return { color: "#e08a0b", track: "#f2e2c6", edge: "border-l-amber", iconBg: "bg-amber/12 text-[#a35a00]" };
  if (view.status === "ready_for_qc") return { color: "#059669", track: "#d2e7dc", edge: "border-l-success", iconBg: "bg-success/12 text-[#047857]" };
  if (view.status === "in_progress") return { color: "#7c3aed", track: "#e9defc", edge: "border-l-violet-600", iconBg: "bg-violet-600/12 text-violet-700" };
  return { color: "#c4743f", track: "#f2e0d2", edge: "border-l-copper", iconBg: "bg-copper/10 text-copper-dark" };
}

/** Compact SVG progress ring used inside each Factory Job Row. */
function MiniRing({ percent, color, track }: { percent: number; color: string; track: string }) {
  const size = 46;
  const stroke = 4;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, percent));
  const offset = c - (clamped / 100) * c;
  return (
    <div className="relative grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        {clamped > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={color}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={offset}
            className="transition-[stroke-dashoffset] duration-500 ease-out"
          />
        )}
      </svg>
      <span className="absolute inset-0 grid place-items-center text-[10.5px] font-bold tabular-nums text-charcoal">
        {clamped}%
      </span>
    </div>
  );
}

/** Live mini dot-chain showing where THIS specific Work Order sits along its own routing! */
function RouteDotChain({ view }: { view: OrderView }) {
  const ops = view.order.operations;
  const curIdx = view.current;
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-0.5 overflow-x-auto py-0.5" aria-label={`Route progress: step ${curIdx === -1 ? ops.length + 1 : curIdx + 1} of ${ops.length + 1}`}>
        {ops.map((op, i) => {
          const isDone = op.status === "completed";
          const isCurrent = i === curIdx;
          return (
            <div key={op.id} className="flex items-center" title={`${i + 1}. ${op.name} (${op.status})`}>
              <span
                className={cn(
                  "block rounded-full transition-all",
                  isDone && "size-2.5 bg-success",
                  isCurrent && "size-3 bg-copper ring-4 ring-copper/20",
                  !isDone && !isCurrent && "size-2 bg-line",
                )}
              />
              <span className={cn("h-[2px] w-2.5", isDone ? "bg-success/65" : "bg-line/80")} />
            </div>
          );
        })}
        {/* Final QC node */}
        <span
          title="Quality Check"
          className={cn(
            "block rounded-full",
            view.status === "completed"
              ? "size-2.5 bg-success"
              : view.status === "ready_for_qc"
                ? "size-3 bg-success ring-4 ring-success/25"
                : "size-2 border border-steel-light bg-white",
          )}
        />
      </div>
      <p className="text-[11px] font-medium text-muted">
        {curIdx === -1
          ? "All operations complete → QC"
          : `Step ${curIdx + 1} of ${ops.length} · ${ops.filter((o) => o.status === "completed").length} done`}
      </p>
    </div>
  );
}

/* ---------- Console View: Innovative Horizontal Factory Job Row ---------- */

function JobRow({ erp, view, stepNumber, index }: { erp: Erp; view: OrderView; stepNumber: number; index: number }) {
  const { masters } = erp;
  const { order } = view;
  const accent = accentFor(view);
  const op = view.current === -1 ? undefined : order.operations[view.current];
  const workerName = op?.workerId ? nameIn(masters.employees, op.workerId) : "";
  const hasWorker = Boolean(workerName && workerName !== "—");
  const place =
    op &&
    [nameIn(masters.categories, op.workCentreId), op.machineId && nameIn(masters.machines, op.machineId)]
      .filter((v) => v && v !== "—")
      .join(" · ");

  return (
    <article
      style={{ animationDelay: `${Math.min(index, 8) * 40}ms` }}
      className={cn(
        "group relative grid animate-rise gap-4 border-l-[3.5px] bg-white px-5 py-4 transition-colors hover:bg-canvas/35 xl:grid-cols-[minmax(16rem,1.45fr)_minmax(12rem,1fr)_minmax(13rem,1.05fr)_auto] xl:items-center",
        accent.edge,
      )}
    >
      {/* Zone 1: Stage Icon + WO Identity */}
      <div className="flex min-w-0 items-start gap-3.5">
        <span className={cn("grid size-11 shrink-0 place-items-center rounded-2xl transition-transform duration-200 group-hover:scale-105", accent.iconBg)}>
          <StageGlyph name={view.stage} className="size-5" strokeWidth={1.9} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={workOrderPath(order.id, "progress")}
              className="inline-flex items-center gap-1 rounded-md bg-canvas px-2 py-0.5 font-mono text-[11px] font-bold text-charcoal ring-1 ring-line/80 transition-colors hover:bg-copper/10 hover:text-copper-dark"
            >
              {order.number}
              <ArrowUpRight className="size-3 opacity-60" />
            </Link>
            <StatusPill status={view.status} />
          </div>
          <Link
            href={workOrderPath(order.id, "progress")}
            className="mt-1 block truncate text-[15px] font-bold tracking-tight text-charcoal hover:text-copper-dark"
          >
            {order.productName}
          </Link>
          <p className="mt-0.5 truncate text-xs text-steel">
            <span className="font-mono text-[10.5px] font-bold text-muted">STEP {String(stepNumber).padStart(2, "0")}</span>{" "}
            · <strong className="font-semibold text-charcoal">{view.stage}</strong>
            {place ? <span className="text-muted"> · {place}</span> : null}
          </p>
        </div>
      </div>

      {/* Zone 2: Live Routing Dot-Chain */}
      <div className="min-w-0 border-t border-line/60 pt-3 xl:border-t-0 xl:pt-0">
        <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-muted">Live Route</p>
        <RouteDotChain view={view} />
      </div>

      {/* Zone 3: Ring Progress + Qty + Due + Operator */}
      <div className="flex items-center gap-3.5 border-t border-line/60 pt-3 xl:border-t-0 xl:pt-0">
        <MiniRing percent={view.percent} color={accent.color} track={accent.track} />
        <div className="min-w-0 space-y-1 text-xs">
          <p className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
            <span className="inline-flex items-center gap-1 font-bold tabular-nums text-charcoal">
              <Package className="size-3.5 text-steel-light" />
              {num(view.finished)}
              <span className="font-normal text-muted">/ {num(order.quantity)}</span>
            </span>
            <span className={cn("inline-flex items-center gap-1 whitespace-nowrap", view.delayed ? "font-bold text-critical-dark" : "text-steel")}>
              <CalendarClock className={cn("size-3.5", view.delayed ? "text-critical" : "text-steel-light")} />
              {formatDate(order.dueDate)}
            </span>
          </p>
          <p className="flex items-center gap-1.5 text-[11.5px]">
            {hasWorker ? (
              <>
                <span className="grid size-4.5 place-items-center rounded-full bg-linear-to-br from-graphite to-steel text-[9px] font-bold text-white">
                  {initials(workerName)}
                </span>
                <span className="truncate font-semibold text-charcoal">{workerName}</span>
              </>
            ) : (
              <>
                <span className="grid size-4.5 place-items-center rounded-full border border-dashed border-steel-light text-muted">
                  <User className="size-2.5" />
                </span>
                <span className="italic text-muted">Unassigned</span>
              </>
            )}
          </p>
          {view.status === "ready_for_qc" && (
            <p className="inline-flex items-center gap-1 text-[11px] font-bold text-[#047857]">
              <ClipboardCheck className="size-3" />
              {num(qcPosition(erp.data, order).awaiting)} units awaiting QC
            </p>
          )}
        </div>
      </div>

      {/* Zone 4: Instant Shop-Floor Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line/60 pt-3 xl:justify-end xl:border-t-0 xl:pt-0 [&_button]:transition-all [&_button]:active:scale-[0.97]">
        <div>
          {view.status === "ready_for_qc" ? (
            <InspectButton erp={erp} order={order} size="sm" />
          ) : (
            <OperationActions erp={erp} order={order} />
          )}
        </div>
        <Link
          href={workOrderPath(order.id, "progress")}
          className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-steel transition-colors hover:bg-canvas hover:text-copper-dark"
        >
          Details <ArrowRight className="size-3" />
        </Link>
      </div>
    </article>
  );
}

function ReworkRow({ erp, inspection, index }: { erp: Erp; inspection: Inspection; index: number }) {
  const workerName = inspection.reworkWorkerId ? nameIn(erp.masters.employees, inspection.reworkWorkerId) : "";
  const hasWorker = Boolean(workerName && workerName !== "—");
  return (
    <article
      style={{ animationDelay: `${index * 40}ms` }}
      className="grid animate-rise gap-4 border-l-[3.5px] border-l-amber bg-amber/[0.04] px-5 py-4 xl:grid-cols-[minmax(16rem,1.45fr)_1fr_auto] xl:items-center"
    >
      <div className="flex min-w-0 items-start gap-3.5">
        <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-amber/15 text-[#a35a00]">
          <RefreshCcw className="size-5" />
        </span>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={qualityPath(inspection.workOrderId)}
              className="inline-flex items-center gap-1 rounded-md bg-white px-2 py-0.5 font-mono text-[11px] font-bold text-charcoal ring-1 ring-amber/35 hover:text-copper-dark"
            >
              {inspection.workOrderNumber}
              <ArrowUpRight className="size-3 opacity-60" />
            </Link>
            <StatusPill status="rework" />
          </div>
          <p className="mt-1 truncate text-[15px] font-bold text-charcoal">{inspection.productName}</p>
          <p className="mt-0.5 text-xs text-[#a35a00]">
            {num(reworkLeft(inspection))} {inspection.unit} to rework at <strong>{inspection.reworkOperationName}</strong>
          </p>
        </div>
      </div>

      <div className="text-xs text-muted">
        {inspection.reworkReason && <p className="leading-relaxed text-steel">{inspection.reworkReason}</p>}
        {inspection.reworkStartedAt && hasWorker && (
          <p className="mt-1 font-medium text-charcoal">In progress with {workerName}</p>
        )}
      </div>

      <div className="flex items-center justify-end">
        <ReworkActions erp={erp} inspection={inspection} />
      </div>
    </article>
  );
}

/* ---------- Compact Kanban Card (used when user switches to Kanban mode) ---------- */

function KanbanCard({ erp, view, index }: { erp: Erp; view: OrderView; index: number }) {
  const { order } = view;
  const accent = accentFor(view);
  return (
    <article
      style={{ animationDelay: `${index * 40}ms` }}
      className={cn("animate-rise border-l-[3px] bg-white px-3.5 py-3 transition-colors hover:bg-canvas/40", accent.edge)}
    >
      <div className="flex items-center justify-between gap-2">
        <Link href={workOrderPath(order.id, "progress")} className="font-mono text-[11px] font-bold text-charcoal hover:text-copper-dark">
          {order.number}
        </Link>
        <StatusPill status={view.status} />
      </div>
      <Link href={workOrderPath(order.id, "progress")} className="mt-1 block text-[13.5px] font-bold text-charcoal hover:text-copper-dark">
        {order.productName}
      </Link>
      <div className="mt-2 flex items-center justify-between text-xs text-muted">
        <span className="tabular-nums font-semibold text-charcoal">{num(view.finished)} / {num(order.quantity)}</span>
        <span className={cn("tabular-nums", view.delayed && "font-bold text-critical-dark")}>{formatDate(order.dueDate)}</span>
      </div>
      <div className="mt-2.5 flex items-center justify-between gap-2 pt-1">
        {view.status === "ready_for_qc" ? <InspectButton erp={erp} order={order} size="sm" /> : <OperationActions erp={erp} order={order} />}
        <Link href={workOrderPath(order.id, "progress")} className="text-[11px] font-semibold text-muted hover:text-copper-dark">Details</Link>
      </div>
    </article>
  );
}

/* ---------- Main Board Component ---------- */

function Board(erp: Erp) {
  const { data, masters } = erp;
  const [product, setProduct] = useState("");
  const [selectedStage, setSelectedStage] = useState<string>(ALL);
  const [viewMode, setViewMode] = useState<BoardView>("console");

  const today = todayDate();
  const columns = stages(data, today);
  const views = orderViews(data, today);
  const stepOf = new Map(columns.map((c, i) => [c.name, i + 1]));

  const shownAt = (name: string) =>
    views.filter(
      (v) =>
        (name === READY_STAGE ? v.status === "ready_for_qc" : isOpen(v.status) && v.stage === name) &&
        (!product || v.order.productId === product),
    );
  const reworkAt = (name: string) =>
    openRework(data).filter((i) => i.reworkOperationName === name && (!product || i.productId === product));

  const activeJobs = views.filter(
    (v) =>
      (isOpen(v.status) || v.status === "ready_for_qc") &&
      (!product || v.order.productId === product) &&
      (selectedStage === ALL || v.stage === selectedStage),
  );
  const activeRework = openRework(data).filter(
    (i) => (!product || i.productId === product) && (selectedStage === ALL || i.reworkOperationName === selectedStage),
  );

  const visibleOpenViews = views.filter((v) => isOpen(v.status) && (!product || v.order.productId === product));
  const inProgressCount = visibleOpenViews.filter((v) => v.status === "in_progress").length;
  const qcCount = visibleOpenViews.filter((v) => v.status === "ready_for_qc").length;
  const delayedCount = visibleOpenViews.filter((v) => v.delayed).length;
  const reworkCount = openRework(data).filter((i) => !product || i.productId === product).length;

  const activeColumns = columns.filter((c) => shownAt(c.name).length + reworkAt(c.name).length > 0);
  const idleColumns = columns.filter((c) => shownAt(c.name).length + reworkAt(c.name).length === 0);
  const totalLive = visibleOpenViews.length + reworkCount;

  return (
    <div className="space-y-4">
      <ManufacturingHeader
        tab="board"
        description="Live shop-floor control tower — inspect every active job's route, worker and action."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Select
              label="Filter by product"
              className="min-w-44"
              value={product || ALL}
              options={[
                { value: ALL, label: "All products" },
                ...options(masters.products.filter((p) => data.workOrders.some((o) => o.productId === p.id))),
              ]}
              onValueChange={(v) => setProduct(v === ALL ? "" : v)}
            />
            <div className="inline-flex rounded-xl border border-line/90 bg-white p-0.5 shadow-card" role="group" aria-label="Board view">
              <button
                type="button"
                aria-pressed={viewMode === "console"}
                onClick={() => setViewMode("console")}
                className={cn(
                  "inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-all",
                  viewMode === "console" ? "bg-charcoal text-white shadow-2xs" : "text-steel hover:text-charcoal",
                )}
              >
                <LayoutList className="size-3.5" /> Console
              </button>
              <button
                type="button"
                aria-pressed={viewMode === "kanban"}
                onClick={() => setViewMode("kanban")}
                className={cn(
                  "inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-all",
                  viewMode === "kanban" ? "bg-charcoal text-white shadow-2xs" : "text-steel hover:text-charcoal",
                )}
              >
                <Columns3 className="size-3.5" /> Kanban
              </button>
            </div>
            <Button asChild size="sm" className="h-9 shadow-copper">
              <Link href={`${BASE}/work-orders?new=`}>
                <Plus className="size-3.5" /> Work order
              </Link>
            </Button>
          </div>
        }
      />

      {/* Executive Live Floor Status Bar */}
      <div
        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl px-5 py-3 text-white shadow-[0_12px_28px_-14px_rgb(19_29_38_/_0.5)]"
        style={{
          backgroundImage:
            "radial-gradient(ellipse 60% 100% at 100% 0%, rgb(196 116 63 / 0.22), transparent 60%), linear-gradient(135deg, #1d2934 0%, #16222c 100%)",
        }}
      >
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
          <span className="inline-flex items-center gap-2 font-semibold">
            <Layers className="size-4 text-copper-light" />
            <strong className="text-base tabular-nums">{num(visibleOpenViews.length)}</strong>
            <span className="text-white/70">Active</span>
          </span>
          <span className="h-4 w-px bg-white/15" aria-hidden="true" />
          <span className="inline-flex items-center gap-1.5">
            <Wrench className="size-3.5 text-[#a7c2d2]" />
            <strong className="tabular-nums">{num(inProgressCount)}</strong>
            <span className="text-white/70">In Progress</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="size-3.5 text-[#86d3ac]" />
            <strong className="tabular-nums">{num(qcCount)}</strong>
            <span className="text-white/70">Ready for QC</span>
          </span>
          {reworkCount > 0 && (
            <span className="inline-flex items-center gap-1.5 text-[#ffd5ab]">
              <RefreshCcw className="size-3.5" />
              <strong className="tabular-nums">{num(reworkCount)}</strong> Rework
            </span>
          )}
          {delayedCount > 0 && (
            <span className="inline-flex items-center gap-1.5 text-[#ffd0cc]">
              <AlertTriangle className="size-3.5" />
              <strong className="tabular-nums">{num(delayedCount)}</strong> Delayed
            </span>
          )}
        </div>
        <span className="text-xs font-medium text-white/65">
          {activeColumns.length} of {columns.length} stages running
        </span>
      </div>

      {/* Slim Interactive Stage Rail (Zero Giant Empty Vertical Boxes!) */}
      {totalLive > 0 && (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 [scrollbar-color:#cbd5e1_transparent] [scrollbar-width:thin]">
          <button
            type="button"
            onClick={() => setSelectedStage(ALL)}
            className={cn(
              "inline-flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-all",
              selectedStage === ALL
                ? "border-charcoal bg-charcoal text-white shadow-xs"
                : "border-line bg-white text-steel hover:border-copper/45 hover:text-charcoal",
            )}
          >
            All Active
            <span className={cn("rounded-full px-1.5 py-px text-[10px] font-bold tabular-nums", selectedStage === ALL ? "bg-copper text-white" : "bg-canvas text-muted")}>
              {totalLive}
            </span>
          </button>

          {activeColumns.map((col) => {
            const count = shownAt(col.name).length + reworkAt(col.name).length;
            const step = stepOf.get(col.name) ?? 0;
            const active = selectedStage === col.name;
            return (
              <button
                key={col.name}
                type="button"
                onClick={() => setSelectedStage(active ? ALL : col.name)}
                className={cn(
                  "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-all",
                  active
                    ? "border-copper bg-copper/12 text-copper-dark ring-2 ring-copper/20"
                    : "border-line bg-white text-charcoal hover:border-copper/45",
                )}
              >
                <StageGlyph name={col.name} className={cn("size-3.5", active ? "text-copper-dark" : "text-steel")} />
                <span className="font-mono text-[10px] text-muted">{String(step).padStart(2, "0")}</span>
                <span>{col.name}</span>
                <span className={cn("rounded-full px-1.5 py-px text-[10px] font-bold tabular-nums", active ? "bg-copper text-white" : "bg-charcoal text-white")}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {totalLive === 0 ? (
        <Card className="p-8">
          <SectionEmpty>
            No work orders are in production.{" "}
            <Link href={`${BASE}/work-orders?new=`} className="font-semibold text-copper-dark underline">
              Create a work order
            </Link>
          </SectionEmpty>
        </Card>
      ) : viewMode === "console" ? (
        /* ---------- DEFAULT: Control Tower Horizontal Job Feed ---------- */
        <div className="space-y-3">
          <div className="overflow-hidden rounded-2xl border border-line bg-white shadow-card">
            <div className="divide-y divide-line/80">
              {activeJobs.map((view, idx) => (
                <JobRow
                  key={view.order.id}
                  erp={erp}
                  view={view}
                  stepNumber={stepOf.get(view.stage) ?? 1}
                  index={idx}
                />
              ))}
              {activeRework.map((inspection, idx) => (
                <ReworkRow key={inspection.id} erp={erp} inspection={inspection} index={activeJobs.length + idx} />
              ))}
            </div>
          </div>

          {/* Compact Idle Stages Reference Strip (zero wasted vertical space!) */}
          {idleColumns.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-dashed border-line/90 bg-white/65 px-4 py-2.5 text-[11px] text-muted">
              <span className="mr-1 inline-flex items-center gap-1 font-semibold text-steel">
                <Clock className="size-3.5 text-steel-light" />
                {idleColumns.length} idle stages:
              </span>
              {idleColumns.map((col) => (
                <span key={col.name} className="rounded-full bg-canvas px-2 py-0.5 text-muted ring-1 ring-line/65">
                  <span className="mr-1 font-mono text-[9.5px] text-steel-light">{String(stepOf.get(col.name) ?? 0).padStart(2, "0")}</span>
                  {col.name}
                </span>
              ))}
            </div>
          )}
        </div>
      ) : (
        /* ---------- OPTIONAL: Clean Collapsed Kanban Columns ---------- */
        <div className="flex gap-3 overflow-x-auto pb-4 [scrollbar-color:#cbd5e1_transparent] [scrollbar-width:thin]">
          {columns.map((col) => {
            const cards = shownAt(col.name);
            const rework = reworkAt(col.name);
            const total = cards.length + rework.length;
            const step = stepOf.get(col.name) ?? 0;

            if (total === 0) {
              return (
                <div
                  key={col.name}
                  title={`${col.name} (Idle)`}
                  className="flex w-11 shrink-0 flex-col items-center gap-2 rounded-xl border border-dashed border-line bg-canvas/55 py-3 text-muted"
                >
                  <span className="font-mono text-[10px] font-bold">{String(step).padStart(2, "0")}</span>
                  <span className="text-[11px] font-medium [writing-mode:vertical-rl]">{col.name}</span>
                </div>
              );
            }

            return (
              <section
                key={col.name}
                className="flex w-[19rem] shrink-0 flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-card"
              >
                <span className="block h-[3px] w-full bg-linear-to-r from-copper to-copper-light" />
                <header className="flex items-center justify-between gap-2 border-b border-line/80 px-3.5 py-2.5">
                  <div className="min-w-0">
                    <p className="font-mono text-[10px] font-bold text-muted">STEP {String(step).padStart(2, "0")}</p>
                    <h2 className="truncate text-[13.5px] font-bold text-charcoal">{col.name}</h2>
                  </div>
                  <span className="grid min-w-6 place-items-center rounded-full bg-charcoal px-2 py-0.5 text-[11px] font-bold tabular-nums text-white">
                    {total}
                  </span>
                </header>
                <div className="divide-y divide-line/80">
                  {cards.map((v, i) => <KanbanCard key={v.order.id} erp={erp} view={v} index={i} />)}
                  {rework.map((insp, i) => <ReworkRow key={insp.id} erp={erp} inspection={insp} index={cards.length + i} />)}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

export const ProductionBoard = () => <ErpGate>{(erp) => <Board {...erp} />}</ErpGate>;
