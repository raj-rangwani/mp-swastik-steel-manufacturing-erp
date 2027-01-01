"use client";

import Link from "next/link";
import { useState } from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Eye,
  EyeOff,
  Layers,
  Package,
  Plus,
  RefreshCcw,
  User,
  Wrench,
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

function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function cardAccent(view: OrderView) {
  if (view.delayed) return { stripe: "border-l-critical", bar: "from-critical to-[#dc8a83]", badge: "bg-critical/10 text-critical-dark" };
  if (view.status === "on_hold") return { stripe: "border-l-amber", bar: "from-amber to-[#e3b165]", badge: "bg-amber/12 text-[#8a5b1d]" };
  if (view.status === "ready_for_qc") return { stripe: "border-l-success", bar: "from-success to-[#6eb090]", badge: "bg-success/12 text-[#2b684d]" };
  if (view.status === "in_progress") return { stripe: "border-l-steel", bar: "from-steel to-steel-light", badge: "bg-steel/12 text-steel" };
  return { stripe: "border-l-copper", bar: "from-copper to-copper-light", badge: "bg-copper/10 text-copper-dark" };
}

function WorkCard({ erp, view, index }: { erp: Erp; view: OrderView; index: number }) {
  const { masters } = erp;
  const { order } = view;
  const op = view.current === -1 ? undefined : order.operations[view.current];
  const workerName = op?.workerId ? nameIn(masters.employees, op.workerId) : "";
  const hasWorker = Boolean(workerName && workerName !== "—");
  const place =
    op &&
    [nameIn(masters.categories, op.workCentreId), op.machineId && nameIn(masters.machines, op.machineId)]
      .filter((v) => v && v !== "—")
      .join(" · ");
  const accent = cardAccent(view);
  const progressWidth = Math.max(0, Math.min(100, view.percent));

  return (
    <Card
      style={{ animationDelay: `${index * 45}ms` }}
      className={cn(
        "group relative animate-rise overflow-hidden border border-line/85 border-l-[3.5px] bg-white p-3.5 shadow-[0_2px_8px_-3px_rgb(19_29_38_/_0.07),0_1px_2px_rgb(19_29_38_/_0.04)] transition-all duration-200 hover:-translate-y-0.5 hover:border-line hover:shadow-lift",
        accent.stripe,
        view.status === "on_hold" && "bg-linear-to-b from-amber/[0.045] to-white",
        view.delayed && "bg-linear-to-b from-critical/[0.035] to-white",
      )}
    >
      {/* Top row: WO number & status */}
      <div className="flex items-center justify-between gap-2">
        <Link
          href={workOrderPath(order.id, "progress")}
          className="inline-flex items-center gap-1 rounded-md bg-canvas px-2 py-0.5 font-mono text-[11.5px] font-bold tracking-tight text-charcoal ring-1 ring-line/80 transition-colors hover:bg-copper/10 hover:text-copper-dark hover:ring-copper/30"
        >
          {order.number}
          <ArrowUpRight className="size-3 opacity-50 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100" />
        </Link>
        <StatusPill status={view.status} />
      </div>

      {/* Product title & machine/work-centre */}
      <div className="mt-2.5">
        <Link
          href={workOrderPath(order.id, "progress")}
          className="block text-[14.5px] font-bold leading-snug tracking-tight text-charcoal transition-colors hover:text-copper-dark"
        >
          {order.productName}
        </Link>
        {place && (
          <p className="mt-1 inline-flex max-w-full items-center gap-1 truncate rounded-md bg-canvas/80 px-1.5 py-0.5 text-[11px] font-medium text-steel">
            <Wrench className="size-3 shrink-0 text-steel-light" />
            <span className="truncate">{place}</span>
          </p>
        )}
      </div>

      {/* Clean unboxed inline metrics row — airy, scannable, zero inner box clutter */}
      <div className="mt-3 flex flex-wrap items-center gap-x-3.5 gap-y-1.5 border-t border-line/60 pt-2.5 text-xs">
        <span className="inline-flex items-center gap-1 font-semibold tabular-nums text-charcoal">
          <Package className="size-3.5 text-steel-light" />
          {num(view.finished)}
          <span className="font-normal text-muted">/ {num(order.quantity)}</span>
        </span>
        <span className={cn("inline-flex items-center gap-1 font-medium whitespace-nowrap", view.delayed ? "font-bold text-critical-dark" : "text-steel")}>
          <CalendarClock className={cn("size-3.5", view.delayed ? "text-critical" : "text-steel-light")} />
          {formatDate(order.dueDate)}
          {view.delayed && <span className="size-1.5 animate-pulse-soft rounded-full bg-critical" aria-label="Delayed" />}
        </span>
        {op && (
          <span className="ml-auto inline-flex min-w-0 items-center gap-1.5">
            {hasWorker ? (
              <>
                <span className="grid size-5 shrink-0 place-items-center rounded-full bg-linear-to-br from-graphite to-steel text-[9px] font-bold text-white shadow-2xs">
                  {initials(workerName)}
                </span>
                <span className="max-w-28 truncate text-[11.5px] font-semibold text-charcoal">{workerName}</span>
              </>
            ) : (
              <>
                <span className="grid size-5 shrink-0 place-items-center rounded-full border border-dashed border-steel-light/70 bg-canvas/60 text-muted">
                  <User className="size-2.5" />
                </span>
                <span className="text-[11px] italic text-muted">Unassigned</span>
              </>
            )}
          </span>
        )}
      </div>

      {view.status === "ready_for_qc" && (
        <div className="mt-2.5 flex items-center justify-between rounded-lg border border-success/25 bg-success/[0.08] px-2.5 py-1.5 text-xs">
          <span className="inline-flex items-center gap-1.5 font-semibold text-[#2b684d]">
            <ClipboardCheck className="size-3.5" />
            Awaiting QC
          </span>
          <span className="font-bold tabular-nums text-[#2b684d]">
            {num(qcPosition(erp.data, order).awaiting)} units
          </span>
        </div>
      )}

      {/* Progress bar */}
      <div className="mt-3 flex items-center gap-2">
        <div
          role="progressbar"
          aria-label={`${order.number} progress`}
          aria-valuenow={progressWidth}
          aria-valuemin={0}
          aria-valuemax={100}
          className="h-2 flex-1 overflow-hidden rounded-full bg-line/85"
        >
          <div
            className={cn(
              "h-full origin-left animate-grow rounded-full bg-linear-to-r transition-[width] duration-500",
              accent.bar,
            )}
            style={{ width: `${progressWidth}%` }}
          />
        </div>
        <span
          className={cn(
            "min-w-[2.4rem] rounded-md px-1.5 py-0.5 text-center text-[11px] font-bold tabular-nums",
            progressWidth > 0 ? accent.badge : "bg-canvas text-muted",
          )}
        >
          {progressWidth}%
        </span>
      </div>

      {/* Action footer */}
      <div className="mt-3 flex items-center justify-between gap-2 border-t border-line/70 pt-2.5 [&_button]:transition-all [&_button]:duration-200 [&_button]:active:scale-[0.97]">
        <div className="min-w-0 flex-1">
          {view.status === "ready_for_qc" ? (
            <InspectButton erp={erp} order={order} size="sm" />
          ) : (
            <OperationActions erp={erp} order={order} />
          )}
        </div>
        <Link
          href={workOrderPath(order.id, "progress")}
          className="shrink-0 rounded-lg px-2 py-1 text-[11.5px] font-semibold text-muted transition-colors hover:bg-canvas hover:text-copper-dark"
          title="Open work order details"
        >
          Details
        </Link>
      </div>
    </Card>
  );
}

/** Units sent back from inspection, under the operation that corrects them. */
function ReworkCard({ erp, inspection, index }: { erp: Erp; inspection: Inspection; index: number }) {
  const workerName = inspection.reworkWorkerId ? nameIn(erp.masters.employees, inspection.reworkWorkerId) : "";
  const hasWorker = Boolean(workerName && workerName !== "—");
  return (
    <Card
      style={{ animationDelay: `${index * 45}ms` }}
      className="animate-rise overflow-hidden border border-amber/55 border-l-[3.5px] border-l-amber bg-linear-to-b from-amber/[0.08] to-white p-3.5 shadow-[0_2px_10px_-4px_rgb(201_138_50_/_0.25)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-amber"
    >
      <div className="flex items-center justify-between gap-2">
        <Link
          href={qualityPath(inspection.workOrderId)}
          className="inline-flex items-center gap-1 rounded-md bg-white/90 px-2 py-0.5 font-mono text-[11.5px] font-bold text-charcoal ring-1 ring-amber/35 hover:text-copper-dark"
        >
          {inspection.workOrderNumber}
          <ArrowUpRight className="size-3 opacity-60" />
        </Link>
        <StatusPill status="rework" />
      </div>

      <p className="mt-2.5 text-[14.5px] font-bold leading-snug text-charcoal">{inspection.productName}</p>

      <div className="mt-2.5 rounded-xl border border-amber/30 bg-white/80 p-2.5 text-xs">
        <p className="flex items-center gap-1.5 font-bold text-[#8a5b1d]">
          <RefreshCcw className="size-3.5 shrink-0" />
          <span className="tabular-nums">
            {num(reworkLeft(inspection))} {inspection.unit}
          </span>{" "}
          to rework
        </p>
        {inspection.reworkReason && (
          <p className="mt-1 leading-relaxed text-muted">{inspection.reworkReason}</p>
        )}
        {inspection.reworkStartedAt && hasWorker && (
          <p className="mt-2 flex items-center gap-1.5 border-t border-amber/20 pt-2 text-[11.5px] font-medium text-charcoal">
            <span className="grid size-4.5 place-items-center rounded-full bg-amber/20 text-[9px] font-bold text-[#8a5b1d]">
              {initials(workerName)}
            </span>
            In progress with {workerName}
          </p>
        )}
      </div>

      <div className="mt-3 border-t border-amber/25 pt-2.5">
        <ReworkActions erp={erp} inspection={inspection} />
      </div>
    </Card>
  );
}

function laneTopAccent(name: string, total: number) {
  if (total === 0) return "bg-line/70";
  if (name === READY_STAGE) return "bg-linear-to-r from-success to-[#6eb090]";
  if (name.toLowerCase().includes("raw material")) return "bg-linear-to-r from-copper to-copper-light";
  return "bg-linear-to-r from-steel to-steel-light";
}

function Board(erp: Erp) {
  const { data, masters } = erp;
  const [product, setProduct] = useState("");
  // Default to active lanes so idle columns never push cards off-screen.
  const [hideEmpty, setHideEmpty] = useState(true);
  const today = todayDate();
  const columns = stages(data, today);
  const views = orderViews(data, today);
  const shown = (name: string) =>
    views.filter(
      (v) =>
        (name === READY_STAGE ? v.status === "ready_for_qc" : isOpen(v.status) && v.stage === name) &&
        (!product || v.order.productId === product),
    );
  const reworkAt = (name: string) =>
    openRework(data).filter((i) => i.reworkOperationName === name && (!product || i.productId === product));

  const visibleOpenViews = views.filter((v) => isOpen(v.status) && (!product || v.order.productId === product));
  const inProgressCount = visibleOpenViews.filter((v) => v.status === "in_progress").length;
  const qcCount = visibleOpenViews.filter((v) => v.status === "ready_for_qc").length;
  const delayedCount = visibleOpenViews.filter((v) => v.delayed).length;
  const reworkCount = openRework(data).filter((i) => !product || i.productId === product).length;
  const activeStageCount = columns.filter((c) => shown(c.name).length + reworkAt(c.name).length > 0).length;
  const emptyStageCount = columns.length - activeStageCount;
  const any = activeStageCount > 0;

  const displayedColumns = columns
    .map((column, idx) => ({ column, stepNumber: idx + 1 }))
    .filter(({ column }) => !hideEmpty || shown(column.name).length + reworkAt(column.name).length > 0);

  return (
    <div className="space-y-4">
      <ManufacturingHeader
        tab="board"
        description="Track every work order live across its current shop-floor operation."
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
            {emptyStageCount > 0 && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setHideEmpty((prev) => !prev)}
                className={cn(
                  "h-9 gap-1.5 transition-all",
                  hideEmpty && "border-copper/50 bg-copper/10 text-copper-dark hover:bg-copper/15",
                )}
              >
                {hideEmpty ? <Eye className="size-3.5" /> : <EyeOff className="size-3.5" />}
                {hideEmpty ? `Show all (${columns.length})` : `Active only (${activeStageCount})`}
              </Button>
            )}
            <Button asChild size="sm" className="h-9">
              <Link href={`${BASE}/work-orders?new=`}>
                <Plus className="size-3.5" /> Work order
              </Link>
            </Button>
          </div>
        }
      />

      {any && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-line/80 bg-white/80 px-3.5 py-2.5 shadow-card backdrop-blur-sm">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-canvas px-3 py-1 text-xs font-semibold text-charcoal ring-1 ring-line/80">
            <Layers className="size-3.5 text-copper" />
            <span className="tabular-nums">{num(visibleOpenViews.length)}</span> Active
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-steel/10 px-3 py-1 text-xs font-semibold text-steel ring-1 ring-steel/20">
            <Wrench className="size-3.5" />
            <span className="tabular-nums">{num(inProgressCount)}</span> In Progress
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-success/10 px-3 py-1 text-xs font-semibold text-[#2b684d] ring-1 ring-success/25">
            <CheckCircle2 className="size-3.5" />
            <span className="tabular-nums">{num(qcCount)}</span> Ready for QC
          </span>
          {reworkCount > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber/12 px-3 py-1 text-xs font-semibold text-[#8a5b1d] ring-1 ring-amber/30">
              <RefreshCcw className="size-3.5" />
              <span className="tabular-nums">{num(reworkCount)}</span> Rework
            </span>
          )}
          {delayedCount > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-critical/10 px-3 py-1 text-xs font-semibold text-critical-dark ring-1 ring-critical/30">
              <span className="size-1.5 animate-pulse-soft rounded-full bg-critical" />
              <AlertTriangle className="size-3.5" />
              <span className="tabular-nums">{num(delayedCount)}</span> Delayed
            </span>
          )}
          <span className="ml-auto hidden text-xs text-muted sm:inline">
            {activeStageCount} of {columns.length} stages active
          </span>
        </div>
      )}

      {!any ? (
        <Card className="p-8">
          <SectionEmpty>
            No work orders are in production.{" "}
            <Link href={`${BASE}/work-orders?new=`} className="font-semibold text-copper-dark underline">
              Create a work order
            </Link>
          </SectionEmpty>
        </Card>
      ) : (
        <>
          <div
            className={cn(
              hideEmpty && displayedColumns.length <= 3
                ? displayedColumns.length === 1
                  ? "grid grid-cols-1 gap-4"
                  : displayedColumns.length === 2
                    ? "grid grid-cols-1 gap-4 lg:grid-cols-2"
                    : "grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3"
                : "flex snap-x snap-mandatory gap-3.5 overflow-x-auto pb-4 pt-0.5",
            )}
          >
            {displayedColumns.map(({ column, stepNumber }, colIdx) => {
              const cards = shown(column.name);
              const rework = reworkAt(column.name);
              const total = cards.length + rework.length;
              const hasPending = column.pending > 0;
              const gridMode = hideEmpty && displayedColumns.length <= 3;

              return (
                <section
                  key={column.name}
                  aria-label={column.name}
                  style={{ animationDelay: `${Math.min(colIdx, 6) * 55}ms` }}
                  className={cn(
                    "relative flex animate-rise flex-col overflow-hidden rounded-2xl border transition-all duration-200",
                    gridMode
                      ? "w-full border-line/90 bg-linear-to-b from-white via-canvas/45 to-canvas/75 shadow-[0_8px_24px_-12px_rgb(19_29_38_/_0.14)]"
                      : total > 0
                        ? "w-[19.5rem] shrink-0 snap-start border-line/90 bg-linear-to-b from-white/80 via-canvas/70 to-canvas/90 shadow-[0_6px_20px_-10px_rgb(19_29_38_/_0.14)]"
                        : "w-44 shrink-0 snap-start border-dashed border-line/90 bg-canvas/50 opacity-85 hover:opacity-100",
                  )}
                >
                  <span className={cn("block h-[3.5px] w-full shrink-0", laneTopAccent(column.name, total))} />
                  <header className="flex items-start justify-between gap-2 px-3.5 pb-2.5 pt-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-muted">
                          Step {String(stepNumber).padStart(2, "0")}
                        </span>
                        {total > 0 && (
                          <span className="size-1.5 animate-pulse-soft rounded-full bg-copper" aria-hidden="true" />
                        )}
                      </div>
                      <h2
                        className={cn(
                          "mt-0.5 text-[14px] font-bold leading-snug tracking-tight",
                          total > 0 ? "text-charcoal" : "text-steel",
                        )}
                      >
                        {column.name}
                      </h2>
                    </div>
                    <span
                      className={cn(
                        "grid min-w-6 shrink-0 place-items-center rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums",
                        total > 0
                          ? "bg-linear-to-b from-graphite to-charcoal text-white shadow-[0_3px_8px_-3px_rgb(19_29_38_/_0.45)]"
                          : "bg-white text-muted ring-1 ring-line",
                      )}
                    >
                      {total}
                    </span>
                  </header>

                  <div className="flex flex-1 flex-col gap-3 px-3 pb-3.5">
                    {cards.map((view, idx) => (
                      <WorkCard key={view.order.id} erp={erp} view={view} index={idx} />
                    ))}
                    {rework.map((inspection, idx) => (
                      <ReworkCard key={inspection.id} erp={erp} inspection={inspection} index={cards.length + idx} />
                    ))}
                    {total === 0 && (
                      <div className="flex flex-1 flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-line/80 bg-white/45 px-2.5 py-8 text-center">
                        <span className="grid size-8 place-items-center rounded-full bg-canvas text-steel-light ring-1 ring-line/70">
                          <Clock className="size-3.5" />
                        </span>
                        <p className="text-[11.5px] font-medium text-muted">
                          {hasPending ? `${num(column.pending)} queued` : "Idle stage"}
                        </p>
                        {hasPending && (
                          <p className="text-[10.5px] text-steel-light">Waiting upstream</p>
                        )}
                      </div>
                    )}
                  </div>
                </section>
              );
            })}
          </div>

          {hideEmpty && emptyStageCount > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-line/90 bg-white/60 px-4 py-2 text-xs text-muted">
              <span>
                <strong className="font-semibold text-steel">{emptyStageCount} idle stages</strong> hidden for a cleaner view.
              </span>
              <button
                type="button"
                onClick={() => setHideEmpty(false)}
                className="font-semibold text-copper-dark hover:underline"
              >
                Show all {columns.length} stages
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export const ProductionBoard = () => <ErpGate>{(erp) => <Board {...erp} />}</ErpGate>;
