"use client";

import Link from "next/link";
import { useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Clock,
  Download,
  Layers,
  PieChart as PieChartIcon,
  RefreshCcw,
  Table2,
  XCircle,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { DataTable, ErpGate, nameIn, num, options, StatusPill, statusLabel, statusOptions, type Column, type Erp, type Filter } from "@/components/ops/kit";
import { SectionCard } from "@/components/shared/section-card";
import { EmptyState } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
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
type ViewMode = "charts" | "table";
type Slice = { name: string; value: number; color?: string };
type StageRow = { order: WorkOrder; op: WorkOrderOperation; i: number };
type MaterialRow = ReturnType<typeof materialReport>[number];
type LossRow = { order: WorkOrder; entry: ProductionEntry };

const PALETTE = ["#1d4ed8", "#d9700f", "#0d9488", "#7c3aed", "#ca8a04", "#db2777", "#0284c7", "#dc2626"];
const STATUS_COLOR: Record<string, string> = {
  completed: "#059669",
  in_progress: "#7c3aed",
  ready_for_qc: "#0d9488",
  planned: "#8ba3b2",
  on_hold: "#e08a0b",
  rework: "#d97706",
  rejected: "#dc3f36",
  cancelled: "#cbd5dc",
};
const axisStyle = { tick: { fill: "#647480", fontSize: 11 }, tickLine: false, axisLine: false } as const;
const tooltipStyle = {
  contentStyle: {
    borderRadius: 12,
    border: "1px solid #dfe6ec",
    backgroundColor: "rgba(255,255,255,0.98)",
    fontSize: 12,
    boxShadow: "0 12px 28px -10px rgb(19 29 38 / 0.22)",
  },
  cursor: { fill: "rgb(78 104 120 / 0.06)" },
};
const clip = (s: string, n = 16) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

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
    steel: { bar: "from-blue-800 to-sky-500", wash: "from-blue-600/[0.07]", icon: "bg-blue-600/12 text-blue-700 ring-1 ring-blue-600/25", text: "text-charcoal" },
    copper: { bar: "from-copper to-copper-light", wash: "from-copper/[0.07]", icon: "bg-copper/15 text-copper-dark ring-1 ring-copper/20", text: "text-charcoal" },
    success: { bar: "from-success to-[#34d399]", wash: "from-success/[0.07]", icon: "bg-success/15 text-[#047857] ring-1 ring-success/25", text: "text-[#047857]" },
    amber: { bar: "from-amber to-[#fbbf24]", wash: "from-amber/[0.08]", icon: "bg-amber/18 text-[#a35a00] ring-1 ring-amber/25", text: "text-[#a35a00]" },
    critical: { bar: "from-critical to-[#f87171]", wash: "from-critical/[0.08]", icon: "bg-critical/15 text-critical-dark ring-1 ring-critical/25", text: "text-critical-dark" },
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

function MfgDonut({ items }: { items: Slice[] }) {
  const reduced = useReducedMotion();
  const [active, setActive] = useState<string | null>(null);
  const filtered = items.filter((i) => i.value > 0);
  if (filtered.length === 0) return <EmptyState message="No data available yet." />;

  const shown =
    filtered.length > 6
      ? [...filtered.slice(0, 5), { name: "Others", value: filtered.slice(5).reduce((t, i) => t + i.value, 0) }]
      : filtered;
  const total = shown.reduce((t, i) => t + i.value, 0);
  const focused = shown.find((i) => i.name === active);

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="relative h-48 w-full max-w-[210px]">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={shown}
              dataKey="value"
              nameKey="name"
              innerRadius={56}
              outerRadius={84}
              paddingAngle={shown.length > 1 ? 2 : 0}
              isAnimationActive={!reduced}
              onMouseEnter={(_, idx) => setActive(shown[idx]?.name ?? null)}
              onMouseLeave={() => setActive(null)}
            >
              {shown.map((slice, idx) => (
                <Cell
                  key={slice.name}
                  fill={slice.color ?? PALETTE[idx % PALETTE.length]}
                  opacity={active && active !== slice.name ? 0.4 : 1}
                  className="cursor-pointer transition-opacity duration-200"
                />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-3 text-center">
          <span className="max-w-24 truncate text-[10px] font-semibold uppercase tracking-wider text-muted">
            {focused ? focused.name : "Total"}
          </span>
          <span className="mt-0.5 text-lg font-bold tabular-nums text-charcoal">
            {num(focused ? focused.value : total)}
          </span>
        </div>
      </div>

      <ul className="w-full space-y-1.5 text-xs">
        {shown.map((slice, idx) => {
          const pct = total > 0 ? Math.round((slice.value / total) * 100) : 0;
          return (
            <li
              key={slice.name}
              onMouseEnter={() => setActive(slice.name)}
              onMouseLeave={() => setActive(null)}
              className="flex items-center justify-between gap-2 rounded-lg px-2 py-1 transition-colors hover:bg-canvas/70"
            >
              <span className="flex min-w-0 items-center gap-2">
                <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: slice.color ?? PALETTE[idx % PALETTE.length] }} />
                <span className="truncate font-medium text-charcoal">{slice.name}</span>
              </span>
              <span className="shrink-0 tabular-nums text-muted">
                <strong className="text-charcoal">{num(slice.value)}</strong> · {pct}%
              </span>
            </li>
          );
        })}
      </ul>
    </div>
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
  const reduced = useReducedMotion();
  const [kind, setKind] = useState<Kind>("status");
  // Visual Charts view is default!
  const [mode, setMode] = useState<ViewMode>("charts");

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

  // ---- Aggregations for visual charts ----
  const woStatusSlices: Slice[] = (() => {
    const map = new Map<string, number>();
    for (const v of views) map.set(v.status, (map.get(v.status) ?? 0) + 1);
    return [...map].map(([st, value]) => ({ name: statusLabel(st), value, color: STATUS_COLOR[st] ?? "#8ba3b2" })).sort((a, b) => b.value - a.value);
  })();
  const woBarData = views.slice(0, 10).map((v) => ({
    name: v.order.number.replace("WO-", ""),
    fullName: `${v.order.number} · ${v.order.productName}`,
    planned: v.order.quantity,
    done: v.finished,
  }));

  const stageAgg = (() => {
    const map = new Map<string, { fullName: string; done: number; waiting: number; rework: number; rejected: number }>();
    for (const r of stageRows) {
      const prev = map.get(r.op.name) ?? { fullName: r.op.name, done: 0, waiting: 0, rework: 0, rejected: 0 };
      prev.done += r.op.completed;
      prev.waiting += currentIndex(r.order) === -1 ? 0 : pendingAt(r.order, r.i);
      prev.rework += r.op.rework;
      prev.rejected += r.op.rejected;
      map.set(r.op.name, prev);
    }
    return [...map.values()]
      .filter((x) => x.done + x.waiting + x.rework + x.rejected > 0)
      .slice(0, 10)
      .map((x) => ({ name: clip(x.fullName, 18), ...x }));
  })();
  const opStatusSlices: Slice[] = (() => {
    const map = new Map<string, number>();
    for (const r of stageRows) map.set(r.op.status, (map.get(r.op.status) ?? 0) + 1);
    return [...map].map(([st, value]) => ({ name: statusLabel(st), value, color: STATUS_COLOR[st] ?? "#8ba3b2" })).sort((a, b) => b.value - a.value);
  })();

  const matSlices: Slice[] = [
    { name: "Within Plan", value: matRows.filter((r) => r.material.used + r.material.scrap > 0 && r.variance <= 0).length, color: "#059669" },
    { name: "Over-Plan Usage", value: matRows.filter((r) => r.material.used + r.material.scrap > 0 && r.variance > 0).length, color: "#dc3f36" },
    { name: "Pending Usage", value: matRows.filter((r) => r.material.used + r.material.scrap === 0).length, color: "#8ba3b2" },
  ];
  const matBarData = [...matRows]
    .sort((a, b) => b.material.planned - a.material.planned)
    .slice(0, 8)
    .map((r) => ({
      name: clip(r.material.materialName, 14),
      fullName: `${r.material.materialName} (${r.order.number})`,
      planned: r.material.planned,
      issued: r.material.issued,
      used: r.material.used,
    }));

  const onTimeSlices: Slice[] = [
    { name: "On Time", value: compRows.filter((v) => v.finishedOn <= v.order.dueDate).length, color: "#059669" },
    { name: "Late", value: compRows.filter((v) => v.finishedOn > v.order.dueDate).length, color: "#dc3f36" },
  ];
  const compBarData = compRows.slice(0, 10).map((v) => ({
    name: v.order.number.replace("WO-", ""),
    fullName: `${v.order.number} · ${v.order.productName}`,
    planned: v.order.quantity,
    built: finishedUnits(v.order),
  }));

  const lossSlices: Slice[] = [
    { name: "Rejected", value: lossRows.reduce((t, r) => t + r.entry.rejected, 0), color: "#dc3f36" },
    { name: "Sent to Rework", value: lossRows.reduce((t, r) => t + r.entry.rework, 0), color: "#e08a0b" },
    { name: "Recovered", value: lossRows.reduce((t, r) => t + r.entry.reworkDone, 0), color: "#059669" },
  ];
  const lossByStage = (() => {
    const map = new Map<string, { fullName: string; rejected: number; rework: number; recovered: number }>();
    for (const r of lossRows) {
      const prev = map.get(r.entry.operationName) ?? { fullName: r.entry.operationName, rejected: 0, rework: 0, recovered: 0 };
      prev.rejected += r.entry.rejected;
      prev.rework += r.entry.rework;
      prev.recovered += r.entry.reworkDone;
      map.set(r.entry.operationName, prev);
    }
    return [...map.values()].map((x) => ({ name: clip(x.fullName, 16), ...x }));
  })();

  const qcChecked = data.inspections.reduce((t, i) => t + i.inspected, 0);
  const qcAccepted = data.inspections.reduce((t, i) => t + i.accepted, 0);
  const qcRework = data.inspections.reduce((t, i) => t + i.rework, 0);
  const qcRejected = data.inspections.reduce((t, i) => t + i.rejected, 0);
  const qcPassRate = qcChecked > 0 ? Math.round((qcAccepted / qcChecked) * 100) : 0;
  const qcSlices: Slice[] = [
    { name: "Accepted", value: qcAccepted, color: "#059669" },
    { name: "Rework", value: qcRework, color: "#e08a0b" },
    { name: "Rejected", value: qcRejected, color: "#dc3f36" },
  ];
  const qcBarData = data.inspections.slice(0, 10).map((i) => ({
    name: i.number.replace("QC-", ""),
    fullName: `${i.number} · ${i.productName} (${i.workOrderNumber})`,
    checked: i.inspected,
    accepted: i.accepted,
    rework: i.rework,
    rejected: i.rejected,
  }));

  return (
    <div className="space-y-4">
      <ManufacturingHeader tab="reports" description="Visual production summaries with interactive charts, filters and CSV export." />

      <div className="flex flex-wrap items-center justify-between gap-3">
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

        {/* Switchable Charts | Table toggle (Charts default) */}
        <div
          className="inline-flex rounded-2xl border border-line/90 bg-white p-1 shadow-card"
          role="group"
          aria-label="Report display mode"
        >
          <button
            type="button"
            aria-pressed={mode === "charts"}
            onClick={() => setMode("charts")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-all",
              mode === "charts"
                ? "bg-linear-to-r from-copper to-copper-dark text-white shadow-copper"
                : "text-steel hover:bg-canvas hover:text-charcoal",
            )}
          >
            <PieChartIcon className="size-3.5" /> Charts
          </button>
          <button
            type="button"
            aria-pressed={mode === "table"}
            onClick={() => setMode("table")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-all",
              mode === "table"
                ? "bg-charcoal text-white shadow-xs"
                : "text-steel hover:bg-canvas hover:text-charcoal",
            )}
          >
            <Table2 className="size-3.5" /> Table
          </button>
        </div>
      </div>

      {/* ================= 1. Work Order Status ================= */}
      {kind === "status" && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <MfgReportKpi label="Total Work Orders" value={num(views.length)} hint="All created orders" icon={ClipboardList} tone="steel" />
            <MfgReportKpi label="In Progress" value={num(views.filter((v) => v.status === "in_progress").length)} hint="Active on shop floor" icon={Clock} tone="copper" />
            <MfgReportKpi label="Completed" value={num(views.filter((v) => v.status === "completed").length)} hint="Passed QC" icon={CheckCircle2} tone="success" />
            <MfgReportKpi label="Delayed" value={num(views.filter((v) => v.delayed).length)} hint="Past target date" icon={AlertTriangle} tone={views.some((v) => v.delayed) ? "critical" : "success"} />
          </div>

          {mode === "charts" ? (
            views.length === 0 ? (
              <Card className="p-8"><EmptyState message="No work orders yet to visualize." /></Card>
            ) : (
              <div className="grid gap-4 xl:grid-cols-12">
                <SectionCard className="xl:col-span-5" icon={PieChartIcon} title="Order Status Mix" description="Hover slices to inspect">
                  <MfgDonut items={woStatusSlices} />
                </SectionCard>
                <SectionCard className="xl:col-span-7" icon={BarChart3} title="Planned vs Completed Units" description="Across work orders">
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={woBarData} margin={{ left: 0, right: 12, top: 8, bottom: 0 }}>
                        <CartesianGrid vertical={false} stroke="#dfe6ec" strokeDasharray="3 3" />
                        <XAxis dataKey="name" {...axisStyle} />
                        <YAxis allowDecimals={false} {...axisStyle} width={36} />
                        <Tooltip {...tooltipStyle} labelFormatter={(_, p) => p?.[0]?.payload?.fullName ?? ""} />
                        <Legend wrapperStyle={{ fontSize: 12, paddingTop: 6 }} iconType="circle" />
                        <Bar dataKey="planned" name="Planned" fill="#1d4ed8" radius={[5, 5, 0, 0]} isAnimationActive={!reduced} />
                        <Bar dataKey="done" name="Completed" fill="#059669" radius={[5, 5, 0, 0]} isAnimationActive={!reduced} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </SectionCard>
              </div>
            )
          ) : (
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
                { key: "c", label: "Done", value: (v) => v.finished, align: "right", render: (v) => <span className="font-bold tabular-nums text-[#047857]">{num(v.finished)}</span> },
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
          )}
        </div>
      )}

      {/* ================= 2. Stage-wise Production ================= */}
      {kind === "stage" && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <MfgReportKpi label="Total Operations" value={num(stageRows.length)} hint="Across open/done WOs" icon={Layers} tone="steel" />
            <MfgReportKpi label="Completed Units" value={num(stageRows.reduce((t, r) => t + r.op.completed, 0))} hint="Across all stages" icon={CheckCircle2} tone="success" />
            <MfgReportKpi label="In Rework" value={num(stageRows.reduce((t, r) => t + r.op.rework, 0))} hint="Sent back for fix" icon={RefreshCcw} tone="amber" />
            <MfgReportKpi label="Rejected" value={num(stageRows.reduce((t, r) => t + r.op.rejected, 0))} hint="Units rejected" icon={XCircle} tone={stageRows.some((r) => r.op.rejected > 0) ? "critical" : "success"} />
          </div>

          {mode === "charts" ? (
            stageRows.length === 0 ? (
              <Card className="p-8"><EmptyState message="No stage operations recorded yet." /></Card>
            ) : (
              <div className="grid gap-4 xl:grid-cols-12">
                <SectionCard className="xl:col-span-7" icon={BarChart3} title="Units by Stage" description="Done, waiting, rework and rejected">
                  {stageAgg.length === 0 ? (
                    <EmptyState message="No unit progress recorded on stages yet." />
                  ) : (
                    <div className="h-72 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={stageAgg} layout="vertical" margin={{ left: 0, right: 16, top: 4, bottom: 4 }}>
                          <CartesianGrid horizontal={false} stroke="#dfe6ec" strokeDasharray="3 3" />
                          <XAxis type="number" allowDecimals={false} {...axisStyle} />
                          <YAxis type="category" dataKey="name" width={130} {...axisStyle} />
                          <Tooltip {...tooltipStyle} labelFormatter={(_, p) => p?.[0]?.payload?.fullName ?? ""} />
                          <Legend wrapperStyle={{ fontSize: 12, paddingTop: 6 }} iconType="circle" />
                          <Bar dataKey="done" name="Done" stackId="a" fill="#059669" isAnimationActive={!reduced} />
                          <Bar dataKey="waiting" name="Waiting" stackId="a" fill="#d9700f" isAnimationActive={!reduced} />
                          <Bar dataKey="rework" name="Rework" stackId="a" fill="#e08a0b" isAnimationActive={!reduced} />
                          <Bar dataKey="rejected" name="Rejected" stackId="a" fill="#dc3f36" radius={[0, 4, 4, 0]} isAnimationActive={!reduced} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </SectionCard>
                <SectionCard className="xl:col-span-5" icon={PieChartIcon} title="Operation Status Mix" description="All routed operations">
                  <MfgDonut items={opStatusSlices} />
                </SectionCard>
              </div>
            )
          ) : (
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
                { key: "c", label: "Done", value: (r) => r.op.completed, align: "right", render: (r) => <span className="font-bold text-[#047857]">{num(r.op.completed)}</span> },
                { key: "j", label: "Rejected", value: (r) => r.op.rejected, align: "right", render: (r) => r.op.rejected > 0 ? <span className="font-bold text-critical-dark">{num(r.op.rejected)}</span> : <span className="text-muted">0</span> },
                { key: "w", label: "Rework", value: (r) => r.op.rework, align: "right", render: (r) => r.op.rework > 0 ? <span className="font-bold text-[#a35a00]">{num(r.op.rework)}</span> : <span className="text-muted">0</span> },
                { key: "pend", label: "Waiting", value: (r) => (currentIndex(r.order) === -1 ? 0 : pendingAt(r.order, r.i)), align: "right" },
                { key: "st", label: "Status", value: (r) => statusLabel(r.op.status), render: (r) => <StatusPill status={r.op.status} /> },
              ]}
            />
          )}
        </div>
      )}

      {/* ================= 3. Required vs Issued ================= */}
      {kind === "material" && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <MfgReportKpi label="Material Lines" value={num(matRows.length)} hint="Tracked across WOs" icon={Layers} tone="steel" />
            <MfgReportKpi label="Total Scrap Entries" value={num(matRows.filter((r) => r.material.scrap > 0).length)} hint="Lines with scrap" icon={AlertTriangle} tone="amber" />
            <MfgReportKpi label="Over-Plan Usage" value={num(matRows.filter((r) => r.material.used + r.material.scrap > 0 && r.variance > 0).length)} hint="Above BOM estimate" icon={XCircle} tone={matRows.some((r) => r.variance > 0) ? "critical" : "success"} />
            <MfgReportKpi label="Within Plan" value={num(matRows.filter((r) => r.variance <= 0).length)} hint="On or below BOM" icon={CheckCircle2} tone="success" />
          </div>

          {mode === "charts" ? (
            matRows.length === 0 ? (
              <Card className="p-8"><EmptyState message="No material consumption rows yet." /></Card>
            ) : (
              <div className="grid gap-4 xl:grid-cols-12">
                <SectionCard className="xl:col-span-7" icon={BarChart3} title="Planned vs Issued vs Used" description="Top 8 material lines by planned qty">
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={matBarData} margin={{ left: 0, right: 12, top: 8, bottom: 0 }}>
                        <CartesianGrid vertical={false} stroke="#dfe6ec" strokeDasharray="3 3" />
                        <XAxis dataKey="name" {...axisStyle} tick={{ fill: "#647480", fontSize: 10 }} />
                        <YAxis {...axisStyle} width={44} />
                        <Tooltip {...tooltipStyle} labelFormatter={(_, p) => p?.[0]?.payload?.fullName ?? ""} />
                        <Legend wrapperStyle={{ fontSize: 12, paddingTop: 6 }} iconType="circle" />
                        <Bar dataKey="planned" name="Planned" fill="#1d4ed8" radius={[4, 4, 0, 0]} isAnimationActive={!reduced} />
                        <Bar dataKey="issued" name="Issued" fill="#d9700f" radius={[4, 4, 0, 0]} isAnimationActive={!reduced} />
                        <Bar dataKey="used" name="Used" fill="#059669" radius={[4, 4, 0, 0]} isAnimationActive={!reduced} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </SectionCard>
                <SectionCard className="xl:col-span-5" icon={PieChartIcon} title="Plan Adherence" description="BOM variance across lines">
                  <MfgDonut items={matSlices} />
                </SectionCard>
              </div>
            )
          ) : (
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
                { key: "scr", label: "Scrap", value: (r) => r.material.scrap, align: "right", render: (r) => r.material.scrap > 0 ? <span className="font-bold text-[#a35a00]">{num(r.material.scrap)}</span> : <span className="text-muted">0</span> },
                {
                  key: "var",
                  label: "Variance",
                  value: (r) => (r.material.used + r.material.scrap > 0 ? r.variance : 0),
                  render: (r) =>
                    r.material.used + r.material.scrap > 0 ? (
                      <span className={cn("inline-flex rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums", r.variance > 0 ? "bg-critical/10 text-critical-dark" : "bg-success/12 text-[#047857]")}>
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
          )}
        </div>
      )}

      {/* ================= 4. Completion ================= */}
      {kind === "completion" && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <MfgReportKpi label="Completed Orders" value={num(compRows.length)} hint="Finished production runs" icon={CheckCircle2} tone="steel" />
            <MfgReportKpi label="Units Built" value={num(compRows.reduce((t, v) => t + finishedUnits(v.order), 0))} hint="Total finished units" icon={ClipboardCheck} tone="copper" />
            <MfgReportKpi label="On Time" value={num(compRows.filter((v) => v.finishedOn <= v.order.dueDate).length)} hint="Met target date" icon={CheckCircle2} tone="success" />
            <MfgReportKpi label="Late" value={num(compRows.filter((v) => v.finishedOn > v.order.dueDate).length)} hint="Missed target date" icon={AlertTriangle} tone={compRows.some((v) => v.finishedOn > v.order.dueDate) ? "critical" : "success"} />
          </div>

          {mode === "charts" ? (
            compRows.length === 0 ? (
              <Card className="p-8"><EmptyState message="No completed production runs yet." /></Card>
            ) : (
              <div className="grid gap-4 xl:grid-cols-12">
                <SectionCard className="xl:col-span-5" icon={PieChartIcon} title="Delivery Punctuality" description="Completed on time vs late">
                  <MfgDonut items={onTimeSlices} />
                </SectionCard>
                <SectionCard className="xl:col-span-7" icon={BarChart3} title="Planned vs Built Units" description="Completed work orders">
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={compBarData} margin={{ left: 0, right: 12, top: 8, bottom: 0 }}>
                        <CartesianGrid vertical={false} stroke="#dfe6ec" strokeDasharray="3 3" />
                        <XAxis dataKey="name" {...axisStyle} />
                        <YAxis allowDecimals={false} {...axisStyle} width={36} />
                        <Tooltip {...tooltipStyle} labelFormatter={(_, p) => p?.[0]?.payload?.fullName ?? ""} />
                        <Legend wrapperStyle={{ fontSize: 12, paddingTop: 6 }} iconType="circle" />
                        <Bar dataKey="planned" name="Planned" fill="#1d4ed8" radius={[5, 5, 0, 0]} isAnimationActive={!reduced} />
                        <Bar dataKey="built" name="Built" fill="#059669" radius={[5, 5, 0, 0]} isAnimationActive={!reduced} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </SectionCard>
              </div>
            )
          ) : (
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
                { key: "c", label: "Completed", value: (v) => finishedUnits(v.order), align: "right", render: (v) => <span className="font-bold text-[#047857]">{num(finishedUnits(v.order))}</span> },
                { key: "j", label: "Rejected", value: (v) => v.order.operations.reduce((t, o) => t + o.rejected, 0), align: "right" },
                { key: "f", label: "Finished On", value: (v) => v.finishedOn, render: (v) => formatDate(v.finishedOn) },
                { key: "due", label: "Target Date", value: (v) => v.order.dueDate, render: (v) => formatDate(v.order.dueDate) },
                {
                  key: "o",
                  label: "On Time",
                  value: (v) => (v.finishedOn <= v.order.dueDate ? "Yes" : "No"),
                  render: (v) =>
                    v.finishedOn <= v.order.dueDate ? (
                      <span className="inline-flex rounded-full bg-success/12 px-2.5 py-0.5 text-[11px] font-semibold text-[#047857]">On Time</span>
                    ) : (
                      <span className="inline-flex rounded-full bg-critical/10 px-2.5 py-0.5 text-[11px] font-semibold text-critical-dark">Late</span>
                    ),
                },
              ]}
            />
          )}
        </div>
      )}

      {/* ================= 5. Scrap & Rework ================= */}
      {kind === "loss" && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <MfgReportKpi label="Loss Events" value={num(lossRows.length)} hint="Entries with loss/rework" icon={AlertTriangle} tone="steel" />
            <MfgReportKpi label="Rejected Units" value={num(lossRows.reduce((t, r) => t + r.entry.rejected, 0))} hint="Across operations" icon={XCircle} tone={lossRows.some((r) => r.entry.rejected > 0) ? "critical" : "success"} />
            <MfgReportKpi label="Sent to Rework" value={num(lossRows.reduce((t, r) => t + r.entry.rework, 0))} hint="Units flagged" icon={RefreshCcw} tone="amber" />
            <MfgReportKpi label="Reworked" value={num(lossRows.reduce((t, r) => t + r.entry.reworkDone, 0))} hint="Successfully recovered" icon={CheckCircle2} tone="success" />
          </div>

          {mode === "charts" ? (
            lossRows.length === 0 ? (
              <Card className="p-8"><EmptyState message="Zero scrap or rework events recorded — great job!" /></Card>
            ) : (
              <div className="grid gap-4 xl:grid-cols-12">
                <SectionCard className="xl:col-span-5" icon={PieChartIcon} title="Loss Breakdown" description="Rejected vs rework vs recovered">
                  <MfgDonut items={lossSlices} />
                </SectionCard>
                <SectionCard className="xl:col-span-7" icon={BarChart3} title="Events by Stage" description="Operations generating rework/rejects">
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={lossByStage} margin={{ left: 0, right: 12, top: 8, bottom: 0 }}>
                        <CartesianGrid vertical={false} stroke="#dfe6ec" strokeDasharray="3 3" />
                        <XAxis dataKey="name" {...axisStyle} />
                        <YAxis allowDecimals={false} {...axisStyle} width={36} />
                        <Tooltip {...tooltipStyle} labelFormatter={(_, p) => p?.[0]?.payload?.fullName ?? ""} />
                        <Legend wrapperStyle={{ fontSize: 12, paddingTop: 6 }} iconType="circle" />
                        <Bar dataKey="rejected" name="Rejected" fill="#dc3f36" radius={[4, 4, 0, 0]} isAnimationActive={!reduced} />
                        <Bar dataKey="rework" name="To Rework" fill="#e08a0b" radius={[4, 4, 0, 0]} isAnimationActive={!reduced} />
                        <Bar dataKey="recovered" name="Recovered" fill="#059669" radius={[4, 4, 0, 0]} isAnimationActive={!reduced} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </SectionCard>
              </div>
            )
          ) : (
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
                { key: "w", label: "To Rework", value: (r) => r.entry.rework, align: "right", render: (r) => r.entry.rework > 0 ? <span className="font-bold text-[#a35a00]">{num(r.entry.rework)}</span> : <span className="text-muted">0</span> },
                { key: "wd", label: "Reworked", value: (r) => r.entry.reworkDone, align: "right", render: (r) => r.entry.reworkDone > 0 ? <span className="font-bold text-[#047857]">{num(r.entry.reworkDone)}</span> : <span className="text-muted">0</span> },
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
          )}
        </div>
      )}

      {/* ================= 6. Quality Inspection ================= */}
      {kind === "quality" && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <MfgReportKpi label="Inspections" value={num(data.inspections.length)} hint="QC checks recorded" icon={ClipboardCheck} tone="steel" />
            <MfgReportKpi label="Accepted" value={num(qcAccepted)} hint="Moved to finished goods" icon={CheckCircle2} tone="success" />
            <MfgReportKpi label="Sent to Rework" value={num(qcRework)} hint="Correction required" icon={RefreshCcw} tone="amber" />
            <MfgReportKpi label="Rejected" value={num(qcRejected)} hint="Failed QC" icon={XCircle} tone={qcRejected > 0 ? "critical" : "success"} />
          </div>

          {mode === "charts" ? (
            data.inspections.length === 0 ? (
              <Card className="p-8"><EmptyState message="No quality inspections recorded yet." /></Card>
            ) : (
              <div className="space-y-4">
                {/* Pass Rate Highlight Strip */}
                <Card className="flex flex-wrap items-center gap-4 px-5 py-3.5">
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-muted">First-Pass Quality Yield</p>
                    <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-canvas ring-1 ring-line/60">
                      <div
                        className="h-full rounded-full bg-linear-to-r from-success to-[#34d399] transition-all duration-700"
                        style={{ width: `${qcPassRate}%` }}
                      />
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-2xl font-bold leading-none tabular-nums text-[#047857]">{qcPassRate}%</p>
                    <p className="mt-0.5 text-[11px] text-muted tabular-nums">
                      {num(qcAccepted)} of {num(qcChecked)} units passed
                    </p>
                  </div>
                </Card>

                <div className="grid gap-4 xl:grid-cols-12">
                  <SectionCard className="xl:col-span-5" icon={PieChartIcon} title="Inspection Outcome Mix" description="Accepted vs rework vs rejected">
                    <MfgDonut items={qcSlices} />
                  </SectionCard>
                  <SectionCard className="xl:col-span-7" icon={BarChart3} title="Inspection Results by Batch" description="Latest QC checks">
                    <div className="h-64 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={qcBarData} margin={{ left: 0, right: 12, top: 8, bottom: 0 }}>
                          <CartesianGrid vertical={false} stroke="#dfe6ec" strokeDasharray="3 3" />
                          <XAxis dataKey="name" {...axisStyle} />
                          <YAxis allowDecimals={false} {...axisStyle} width={36} />
                          <Tooltip {...tooltipStyle} labelFormatter={(_, p) => p?.[0]?.payload?.fullName ?? ""} />
                          <Legend wrapperStyle={{ fontSize: 12, paddingTop: 6 }} iconType="circle" />
                          <Bar dataKey="checked" name="Checked" fill="#1d4ed8" radius={[4, 4, 0, 0]} isAnimationActive={!reduced} />
                          <Bar dataKey="accepted" name="Accepted" fill="#059669" radius={[4, 4, 0, 0]} isAnimationActive={!reduced} />
                          <Bar dataKey="rework" name="Rework" fill="#e08a0b" radius={[4, 4, 0, 0]} isAnimationActive={!reduced} />
                          <Bar dataKey="rejected" name="Rejected" fill="#dc3f36" radius={[4, 4, 0, 0]} isAnimationActive={!reduced} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </SectionCard>
                </div>
              </div>
            )
          ) : (
            <Report
              key="quality"
              name="quality-inspection"
              rows={data.inspections}
              rowKey={(i) => i.id}
              dateOf={(i) => i.date}
              filters={[{ label: "Product", value: (i: Inspection) => i.productId, options: options(masters.products) }]}
              footer={(shown) => (
                <p className="flex flex-wrap gap-x-5 gap-y-1 text-xs tabular-nums">
                  <span className="text-[#047857]">Accepted: <strong>{shown.reduce((t, i) => t + i.accepted, 0)}</strong></span>
                  <span className="text-[#a35a00]">Rework: <strong>{shown.reduce((t, i) => t + i.rework, 0)}</strong></span>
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
                { key: "a", label: "Accepted", value: (i) => i.accepted, align: "right", render: (i) => <span className="font-bold text-[#047857]">{num(i.accepted)}</span> },
                { key: "rw", label: "Rework", value: (i) => i.rework, align: "right", render: (i) => i.rework > 0 ? <span className="font-bold text-[#a35a00]">{num(i.rework)}</span> : <span className="text-muted">0</span> },
                { key: "rj", label: "Rejected", value: (i) => i.rejected, align: "right", render: (i) => i.rejected > 0 ? <span className="font-bold text-critical-dark">{num(i.rejected)}</span> : <span className="text-muted">0</span> },
                { key: "why", label: "Reason", value: (i) => [i.reworkReason && `Rework: ${i.reworkReason}`, i.rejectReason && `Rejected: ${i.rejectReason}`].filter(Boolean).join("; ") || "—" },
              ]}
            />
          )}
        </div>
      )}
    </div>
  );
}

export const ManufacturingReports = () => <ErpGate>{(erp) => <Reports {...erp} />}</ErpGate>;
