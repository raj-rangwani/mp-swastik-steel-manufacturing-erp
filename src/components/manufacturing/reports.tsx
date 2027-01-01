"use client";

import Link from "next/link";
import { useState } from "react";
import { AlertTriangle, CheckCircle2, ClipboardCheck, ClipboardList, Clock, Download, Layers, RefreshCcw, XCircle } from "lucide-react";
import { DataTable, ErpGate, nameIn, num, options, StatusPill, statusLabel, statusOptions, type Column, type Erp, type Filter } from "@/components/ops/kit";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { downloadCsv } from "@/lib/csv";
import { toBusinessDate } from "@/lib/date";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { currentIndex, finishedUnits, pendingAt, workOrderStatus } from "@/operations/manufacturing";
import { materialReport, orderViews, type OrderView } from "@/operations/manufacturing-selectors";
import type { ProductionEntry, WorkOrder, WorkOrderOperation } from "@/types/manufacturing";
import type { Inspection } from "@/types/quality";
import { ManufacturingHeader, todayDate, workOrderPath } from "./common";
import { qualityPath } from "./quality";

type Kind = "status" | "stage" | "material" | "completion" | "loss" | "quality";
type StageRow = { order: WorkOrder; op: WorkOrderOperation; i: number };
type MaterialRow = ReturnType<typeof materialReport>[number];
type LossRow = { order: WorkOrder; entry: ProductionEntry };

const TABS: { value: Kind; label: string }[] = [
  { value: "status", label: "Work Order Status" },
  { value: "stage", label: "Stage-wise Production" },
  { value: "material", label: "Required vs Issued" },
  { value: "completion", label: "Completion" },
  { value: "loss", label: "Scrap & Rework" },
  { value: "quality", label: "Quality Inspection" },
];

const number = (order: WorkOrder) => (
  <Link href={workOrderPath(order.id)} className="inline-flex rounded-md bg-canvas px-2 py-0.5 font-mono text-[11px] font-bold text-charcoal ring-1 ring-line/80 transition-colors hover:bg-copper/10 hover:text-copper-dark">
    {order.number}
  </Link>
);

function MfgReportKpi({
  label,
  value,
  hint,
  icon: Icon,
  tone,
}: {
  label: string;
  value: React.ReactNode;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
  tone: "steel" | "copper" | "success" | "amber" | "critical";
}) {
  const s = {
    steel: { bar: "from-graphite to-steel", wash: "from-steel/[0.06]", icon: "bg-steel/14 text-steel ring-1 ring-steel/20", text: "text-charcoal" },
    copper: { bar: "from-copper to-copper-light", wash: "from-copper/[0.07]", icon: "bg-copper/15 text-copper-dark ring-1 ring-copper/20", text: "text-charcoal" },
    success: { bar: "from-success to-[#6eb090]", wash: "from-success/[0.07]", icon: "bg-success/15 text-[#2b684d] ring-1 ring-success/25", text: "text-[#2b684d]" },
    amber: { bar: "from-amber to-[#e3b165]", wash: "from-amber/[0.08]", icon: "bg-amber/18 text-[#8a5b1d] ring-1 ring-amber/25", text: "text-[#8a5b1d]" },
    critical: { bar: "from-critical to-[#dc8a83]", wash: "from-critical/[0.08]", icon: "bg-critical/15 text-critical-dark ring-1 ring-critical/25", text: "text-critical-dark" },
  }[tone];

  return (
    <Card className={cn("relative animate-rise overflow-hidden bg-linear-to-br to-white px-4 py-3.5", s.wash)}>
      <span className={cn("absolute inset-x-0 top-0 h-[3px] bg-linear-to-r", s.bar)} />
      <div className="flex items-start justify-between gap-2.5">
        <div className="min-w-0">
          <p className="text-xs font-medium text-muted">{label}</p>
          <p className={cn("mt-1 truncate text-[1.4rem] font-bold leading-tight tabular-nums tracking-tight", s.text)}>{value}</p>
        </div>
        <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl", s.icon)}>
          <Icon className="size-4" />
        </span>
      </div>
      <p className="mt-1.5 truncate text-[11.5px] text-muted">{hint}</p>
    </Card>
  );
}

/** A filtered table whose CSV export holds the same columns and rows. */
function Report<T>({ name, rows, rowKey, columns, filters, dateOf, footer }: { name: string; rows: T[]; rowKey: (row: T) => string; columns: Column<T>[]; filters: Filter<T>[]; dateOf: (row: T) => string; footer?: (shown: T[]) => React.ReactNode }) {
  return (
    <DataTable<T>
      rows={rows}
      rowKey={rowKey}
      columns={columns}
      filters={filters}
      dateOf={dateOf}
      footer={footer}
      empty="There is nothing to report yet."
      toolbar={(shown) => (
        <Button
          variant="outline"
          size="sm"
          className="gap-1.5 border-copper/35 text-copper-dark hover:bg-copper/10"
          disabled={shown.length === 0}
          onClick={() => downloadCsv(`${name}-${todayDate()}.csv`, columns.map((c) => c.label), shown.map((row) => columns.map((c) => c.value(row))))}
        >
          <Download className="size-3.5" /> Export CSV
        </Button>
      )}
    />
  );
}

function Reports({ data, masters }: Erp) {
  const [kind, setKind] = useState<Kind>("status");
  const views = orderViews(data, todayDate());
  const statuses = statusOptions("planned", "in_progress", "on_hold", "ready_for_qc", "rework", "completed", "rejected", "cancelled");
  const productFilter = <T,>(of: (row: T) => WorkOrder): Filter<T> => ({ label: "Product", value: (row) => of(row).productId, options: options(masters.products) });
  const statusFilter = <T,>(of: (row: T) => WorkOrder): Filter<T> => ({ label: "Status", value: (row) => workOrderStatus(data, of(row)), options: statuses });

  const stageRows = data.workOrders.filter((o) => !o.cancelled).flatMap((order) => order.operations.map((op, i) => ({ order, op, i })));
  const matRows = materialReport(data);
  const compRows = views
    .filter((v) => v.current === -1 && v.status !== "cancelled" && v.finished > 0)
    .map((v) => ({ ...v, finishedOn: v.order.entries.at(-1)?.date ?? v.order.date }));
  const lossRows = data.workOrders.flatMap((order) => order.entries.filter((e) => e.rejected || e.rework || e.reworkDone || e.scrap.length).map((entry) => ({ order, entry })));

  return (
    <div className="space-y-4">
      <ManufacturingHeader tab="reports" description="Visual production summaries with instant color cues, filters and CSV export." />

      <div className="flex gap-1.5 overflow-x-auto rounded-2xl border border-line/85 bg-white/90 p-1.5 shadow-card" role="tablist" aria-label="Manufacturing report">
        {TABS.map((t) => {
          const active = kind === t.value;
          return (
            <button
              key={t.value}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setKind(t.value)}
              className={cn(
                "whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-semibold transition-all",
                active ? "bg-charcoal text-white shadow-xs" : "text-steel hover:bg-canvas hover:text-charcoal",
              )}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {kind === "status" && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <MfgReportKpi label="Total Work Orders" value={num(views.length)} hint="All created orders" icon={ClipboardList} tone="steel" />
            <MfgReportKpi label="In Progress" value={num(views.filter((v) => v.status === "in_progress").length)} hint="Active on shop floor" icon={Clock} tone="copper" />
            <MfgReportKpi label="Completed" value={num(views.filter((v) => v.status === "completed").length)} hint="Passed QC" icon={CheckCircle2} tone="success" />
            <MfgReportKpi label="Delayed" value={num(views.filter((v) => v.delayed).length)} hint="Past target date" icon={AlertTriangle} tone={views.some((v) => v.delayed) ? "critical" : "success"} />
          </div>

          <Report
            key="status"
            name="work-order-status"
            rows={views}
            rowKey={(v) => v.order.id}
            dateOf={(v) => v.order.date}
            filters={[productFilter((v: OrderView) => v.order), statusFilter((v: OrderView) => v.order)]}
            columns={[
              { key: "n", label: "Work Order", value: (v) => v.order.number, render: (v) => number(v.order) },
              { key: "d", label: "Created", value: (v) => v.order.date, render: (v) => <span className="whitespace-nowrap text-muted">{formatDate(v.order.date)}</span> },
              { key: "p", label: "Product", value: (v) => v.order.productName, render: (v) => <span className="font-semibold text-charcoal">{v.order.productName}</span> },
              { key: "q", label: "Planned", value: (v) => v.order.quantity, align: "right" },
              { key: "c", label: "Done", value: (v) => v.finished, align: "right", render: (v) => <span className="font-bold tabular-nums text-[#2b684d]">{num(v.finished)}</span> },
              { key: "s", label: "Current Stage", value: (v) => v.stage, render: (v) => <span className="text-xs font-medium text-steel">{v.stage}</span> },
              {
                key: "due",
                label: "Required By",
                value: (v) => v.order.dueDate,
                render: (v) => <span className={cn("whitespace-nowrap", v.delayed ? "font-bold text-critical-dark" : "text-muted")}>{formatDate(v.order.dueDate)}</span>,
              },
              { key: "st", label: "Status", value: (v) => statusLabel(v.status), render: (v) => <StatusPill status={v.status} /> },
            ]}
          />
        </div>
      )}

      {kind === "stage" && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <MfgReportKpi label="Total Operations" value={num(stageRows.length)} hint="Across open/done WOs" icon={Layers} tone="steel" />
            <MfgReportKpi label="Completed Units" value={num(stageRows.reduce((t, r) => t + r.op.completed, 0))} hint="Across all stages" icon={CheckCircle2} tone="success" />
            <MfgReportKpi label="In Rework" value={num(stageRows.reduce((t, r) => t + r.op.rework, 0))} hint="Sent back for fix" icon={RefreshCcw} tone="amber" />
            <MfgReportKpi label="Rejected" value={num(stageRows.reduce((t, r) => t + r.op.rejected, 0))} hint="Units rejected" icon={XCircle} tone={stageRows.some((r) => r.op.rejected > 0) ? "critical" : "success"} />
          </div>

          <Report
            key="stage"
            name="stage-production"
            rows={stageRows}
            rowKey={(r) => r.op.id}
            dateOf={(r) => r.order.date}
            filters={[
              productFilter((r: StageRow) => r.order),
              statusFilter((r: StageRow) => r.order),
              { label: "Stage", value: (r) => r.op.name, options: [...new Set(data.workOrders.flatMap((o) => o.operations.map((op) => op.name)))].map((n) => ({ value: n, label: n })) },
            ]}
            columns={[
              { key: "n", label: "Work Order", value: (r) => r.order.number, render: (r) => number(r.order) },
              { key: "p", label: "Product", value: (r) => r.order.productName, render: (r) => <span className="font-semibold text-charcoal">{r.order.productName}</span> },
              { key: "s", label: "Stage", value: (r) => r.op.name, render: (r) => <span className="font-medium text-steel">{r.op.name}</span> },
              { key: "q", label: "Planned", value: (r) => r.order.quantity, align: "right" },
              { key: "c", label: "Done", value: (r) => r.op.completed, align: "right", render: (r) => <span className="font-bold text-[#2b684d]">{num(r.op.completed)}</span> },
              { key: "j", label: "Rejected", value: (r) => r.op.rejected, align: "right", render: (r) => r.op.rejected > 0 ? <span className="font-bold text-critical-dark">{num(r.op.rejected)}</span> : <span className="text-muted">0</span> },
              { key: "w", label: "Rework", value: (r) => r.op.rework, align: "right", render: (r) => r.op.rework > 0 ? <span className="font-bold text-[#8a5b1d]">{num(r.op.rework)}</span> : <span className="text-muted">0</span> },
              { key: "pend", label: "Waiting", value: (r) => (currentIndex(r.order) === -1 ? 0 : pendingAt(r.order, r.i)), align: "right" },
              { key: "st", label: "Status", value: (r) => statusLabel(r.op.status), render: (r) => <StatusPill status={r.op.status} /> },
            ]}
          />
        </div>
      )}

      {kind === "material" && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <MfgReportKpi label="Material Lines" value={num(matRows.length)} hint="Tracked across WOs" icon={Layers} tone="steel" />
            <MfgReportKpi label="Total Scrap Entries" value={num(matRows.filter((r) => r.material.scrap > 0).length)} hint="Lines with scrap" icon={AlertTriangle} tone="amber" />
            <MfgReportKpi label="Over-Plan Usage" value={num(matRows.filter((r) => r.material.used + r.material.scrap > 0 && r.variance > 0).length)} hint="Above BOM estimate" icon={XCircle} tone={matRows.some((r) => r.variance > 0) ? "critical" : "success"} />
            <MfgReportKpi label="Within Plan" value={num(matRows.filter((r) => r.variance <= 0).length)} hint="On or below BOM" icon={CheckCircle2} tone="success" />
          </div>

          <Report
            key="material"
            name="material-required-vs-issued"
            rows={matRows}
            rowKey={(r) => `${r.order.id}-${r.material.materialId}`}
            dateOf={(r) => r.order.date}
            filters={[productFilter((r: MaterialRow) => r.order), statusFilter((r: MaterialRow) => r.order)]}
            columns={[
              { key: "n", label: "Work Order", value: (r) => r.order.number, render: (r) => number(r.order) },
              { key: "m", label: "Material", value: (r) => r.material.materialName, render: (r) => <span className="font-semibold text-charcoal">{r.material.materialName}</span> },
              { key: "req", label: "Planned", value: (r) => r.material.planned, align: "right", render: (r) => <span>{num(r.material.planned)} <span className="text-[11px] text-muted">{r.material.unit}</span></span> },
              { key: "iss", label: "Issued", value: (r) => r.material.issued, align: "right", render: (r) => <span className="font-semibold text-copper-dark">{num(r.material.issued)}</span> },
              { key: "ret", label: "Returned", value: (r) => r.material.returned, align: "right" },
              { key: "used", label: "Used", value: (r) => r.material.used, align: "right" },
              { key: "scr", label: "Scrap", value: (r) => r.material.scrap, align: "right", render: (r) => r.material.scrap > 0 ? <span className="font-bold text-[#8a5b1d]">{num(r.material.scrap)}</span> : <span className="text-muted">0</span> },
              {
                key: "var",
                label: "Variance",
                value: (r) => (r.material.used + r.material.scrap > 0 ? r.variance : 0),
                render: (r) =>
                  r.material.used + r.material.scrap > 0 ? (
                    <span className={cn("inline-flex rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums", r.variance > 0 ? "bg-critical/10 text-critical-dark" : "bg-success/12 text-[#2b684d]")}>
                      {r.variance > 0 ? "+" : ""}
                      {num(r.variance)}
                    </span>
                  ) : (
                    <span className="text-muted">—</span>
                  ),
                align: "right",
              },
            ]}
          />
        </div>
      )}

      {kind === "completion" && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <MfgReportKpi label="Completed Orders" value={num(compRows.length)} hint="Finished production runs" icon={CheckCircle2} tone="steel" />
            <MfgReportKpi label="Units Built" value={num(compRows.reduce((t, v) => t + finishedUnits(v.order), 0))} hint="Total finished units" icon={ClipboardCheck} tone="copper" />
            <MfgReportKpi label="On Time" value={num(compRows.filter((v) => v.finishedOn <= v.order.dueDate).length)} hint="Met target date" icon={CheckCircle2} tone="success" />
            <MfgReportKpi label="Late" value={num(compRows.filter((v) => v.finishedOn > v.order.dueDate).length)} hint="Missed target date" icon={AlertTriangle} tone={compRows.some((v) => v.finishedOn > v.order.dueDate) ? "critical" : "success"} />
          </div>

          <Report
            key="completion"
            name="production-completion"
            rows={compRows}
            rowKey={(v) => v.order.id}
            dateOf={(v) => v.finishedOn}
            filters={[productFilter((v: OrderView) => v.order)]}
            columns={[
              { key: "n", label: "Work Order", value: (v) => v.order.number, render: (v) => number(v.order) },
              { key: "p", label: "Product", value: (v) => v.order.productName, render: (v) => <span className="font-semibold text-charcoal">{v.order.productName}</span> },
              { key: "q", label: "Planned", value: (v) => v.order.quantity, align: "right" },
              { key: "c", label: "Completed", value: (v) => finishedUnits(v.order), align: "right", render: (v) => <span className="font-bold text-[#2b684d]">{num(finishedUnits(v.order))}</span> },
              { key: "j", label: "Rejected", value: (v) => v.order.operations.reduce((t, o) => t + o.rejected, 0), align: "right" },
              { key: "f", label: "Finished On", value: (v) => v.finishedOn, render: (v) => formatDate(v.finishedOn) },
              { key: "due", label: "Target Date", value: (v) => v.order.dueDate, render: (v) => formatDate(v.order.dueDate) },
              {
                key: "o",
                label: "On Time",
                value: (v) => (v.finishedOn <= v.order.dueDate ? "Yes" : "No"),
                render: (v) =>
                  v.finishedOn <= v.order.dueDate ? (
                    <span className="inline-flex rounded-full bg-success/12 px-2.5 py-0.5 text-[11px] font-semibold text-[#2b684d]">On Time</span>
                  ) : (
                    <span className="inline-flex rounded-full bg-critical/10 px-2.5 py-0.5 text-[11px] font-semibold text-critical-dark">Late</span>
                  ),
              },
            ]}
          />
        </div>
      )}

      {kind === "quality" && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <MfgReportKpi label="Inspections" value={num(data.inspections.length)} hint="QC checks recorded" icon={ClipboardCheck} tone="steel" />
            <MfgReportKpi label="Accepted" value={num(data.inspections.reduce((t, i) => t + i.accepted, 0))} hint="Moved to finished goods" icon={CheckCircle2} tone="success" />
            <MfgReportKpi label="Sent to Rework" value={num(data.inspections.reduce((t, i) => t + i.rework, 0))} hint="Correction required" icon={RefreshCcw} tone="amber" />
            <MfgReportKpi label="Rejected" value={num(data.inspections.reduce((t, i) => t + i.rejected, 0))} hint="Failed QC" icon={XCircle} tone={data.inspections.some((i) => i.rejected > 0) ? "critical" : "success"} />
          </div>

          <Report
            key="quality"
            name="quality-inspection"
            rows={data.inspections}
            rowKey={(i) => i.id}
            dateOf={(i) => i.date}
            filters={[{ label: "Product", value: (i: Inspection) => i.productId, options: options(masters.products) }]}
            footer={(shown) => (
              <p className="flex flex-wrap gap-x-5 gap-y-1 text-xs tabular-nums">
                <span className="text-[#2b684d]">Accepted: <strong>{shown.reduce((t, i) => t + i.accepted, 0)}</strong></span>
                <span className="text-[#8a5b1d]">Rework: <strong>{shown.reduce((t, i) => t + i.rework, 0)}</strong></span>
                <span className="text-critical-dark">Rejected: <strong>{shown.reduce((t, i) => t + i.rejected, 0)}</strong></span>
              </p>
            )}
            columns={[
              {
                key: "n",
                label: "Inspection",
                value: (i) => i.number,
                render: (i) => (
                  <Link href={qualityPath(i.workOrderId)} className="inline-flex rounded-md bg-canvas px-2 py-0.5 font-mono text-[11px] font-bold text-charcoal ring-1 ring-line/80 hover:text-copper-dark">
                    {i.number}
                  </Link>
                ),
              },
              { key: "d", label: "Date", value: (i) => i.date, render: (i) => formatDate(i.date) },
              { key: "w", label: "Work Order", value: (i) => i.workOrderNumber, mono: true },
              { key: "p", label: "Product", value: (i) => i.productName, render: (i) => <span className="font-semibold text-charcoal">{i.productName}</span> },
              { key: "by", label: "Inspector", value: (i) => nameIn(masters.employees, i.inspectorId) },
              { key: "q", label: "Checked", value: (i) => i.inspected, align: "right" },
              { key: "a", label: "Accepted", value: (i) => i.accepted, align: "right", render: (i) => <span className="font-bold text-[#2b684d]">{num(i.accepted)}</span> },
              { key: "rw", label: "Rework", value: (i) => i.rework, align: "right", render: (i) => i.rework > 0 ? <span className="font-bold text-[#8a5b1d]">{num(i.rework)}</span> : <span className="text-muted">0</span> },
              { key: "rj", label: "Rejected", value: (i) => i.rejected, align: "right", render: (i) => i.rejected > 0 ? <span className="font-bold text-critical-dark">{num(i.rejected)}</span> : <span className="text-muted">0</span> },
              { key: "why", label: "Reason", value: (i) => [i.reworkReason && `Rework: ${i.reworkReason}`, i.rejectReason && `Rejected: ${i.rejectReason}`].filter(Boolean).join("; ") || "—" },
            ]}
          />
        </div>
      )}

      {kind === "loss" && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <MfgReportKpi label="Loss Events" value={num(lossRows.length)} hint="Entries with loss/rework" icon={AlertTriangle} tone="steel" />
            <MfgReportKpi label="Rejected Units" value={num(lossRows.reduce((t, r) => t + r.entry.rejected, 0))} hint="Across operations" icon={XCircle} tone={lossRows.some((r) => r.entry.rejected > 0) ? "critical" : "success"} />
            <MfgReportKpi label="Sent to Rework" value={num(lossRows.reduce((t, r) => t + r.entry.rework, 0))} hint="Units flagged" icon={RefreshCcw} tone="amber" />
            <MfgReportKpi label="Reworked" value={num(lossRows.reduce((t, r) => t + r.entry.reworkDone, 0))} hint="Successfully recovered" icon={CheckCircle2} tone="success" />
          </div>

          <Report
            key="loss"
            name="scrap-and-rework"
            rows={lossRows}
            rowKey={(r) => r.entry.id}
            dateOf={(r) => r.entry.date || toBusinessDate(new Date(r.entry.at))}
            filters={[productFilter((r: LossRow) => r.order), statusFilter((r: LossRow) => r.order)]}
            columns={[
              { key: "d", label: "Date", value: (r) => r.entry.date, render: (r) => formatDate(r.entry.date) },
              { key: "n", label: "Work Order", value: (r) => r.order.number, render: (r) => number(r.order) },
              { key: "p", label: "Product", value: (r) => r.order.productName, render: (r) => <span className="font-semibold text-charcoal">{r.order.productName}</span> },
              { key: "s", label: "Stage", value: (r) => r.entry.operationName },
              { key: "j", label: "Rejected", value: (r) => r.entry.rejected, align: "right", render: (r) => r.entry.rejected > 0 ? <span className="font-bold text-critical-dark">{num(r.entry.rejected)}</span> : <span className="text-muted">0</span> },
              { key: "w", label: "To Rework", value: (r) => r.entry.rework, align: "right", render: (r) => r.entry.rework > 0 ? <span className="font-bold text-[#8a5b1d]">{num(r.entry.rework)}</span> : <span className="text-muted">0</span> },
              { key: "wd", label: "Reworked", value: (r) => r.entry.reworkDone, align: "right", render: (r) => r.entry.reworkDone > 0 ? <span className="font-bold text-[#2b684d]">{num(r.entry.reworkDone)}</span> : <span className="text-muted">0</span> },
              {
                key: "scrap",
                label: "Material Scrap",
                value: (r) =>
                  r.entry.scrap
                    .map((s) => `${nameIn(masters.materials, s.materialId)}: ${s.quantity} ${r.order.materials.find((m) => m.materialId === s.materialId)?.unit ?? ""}`)
                    .join("; ") || "—",
              },
              { key: "by", label: "Recorded By", value: (r) => nameIn(masters.employees, r.entry.workerId) },
            ]}
          />
        </div>
      )}
    </div>
  );
}

export const ManufacturingReports = () => <ErpGate>{(erp) => <Reports {...erp} />}</ErpGate>;
