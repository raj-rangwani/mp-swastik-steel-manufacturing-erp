"use client";

import Link from "next/link";
import { useState } from "react";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  BarChart3,
  Boxes,
  CheckCircle2,
  Download,
  IndianRupee,
  PackageCheck,
  PackageX,
  PieChart as PieChartIcon,
  ScrollText,
  ShoppingCart,
  Table2,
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
import { PageHeader } from "@/components/masters/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { EmptyState } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { downloadCsv } from "@/lib/csv";
import { toBusinessDate } from "@/lib/date";
import { formatDate, formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { round, sum } from "@/operations/core";
import { lineAmounts } from "@/operations/purchase";
import { ledger, stockRows, type StockRow } from "@/operations/stock";
import type { Grn, GrnLine, Movement, MovementType, PurchaseOrder } from "@/types/operations";
import { DataTable, ErpGate, nameIn, num, options, rupees, rupees0, StatusPill, statusLabel, statusOptions, type Column, type Erp } from "./kit";
import { SourceLink, TYPE_LABELS } from "./stock-pages";

const PALETTE = ["#1d4ed8", "#d9700f", "#0d9488", "#7c3aed", "#ca8a04", "#db2777", "#0284c7", "#dc2626"];
const shortAxis = (v: number) =>
  v >= 1e7 ? `${+(v / 1e7).toFixed(1)}Cr` : v >= 1e5 ? `${+(v / 1e5).toFixed(1)}L` : v >= 1000 ? `${+(v / 1000).toFixed(0)}k` : String(v);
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

const TABS = [
  { href: "/reports", label: "Purchase Report", icon: ShoppingCart },
  { href: "/reports/stock", label: "Stock Report", icon: Boxes },
  { href: "/reports/history", label: "Stock History", icon: ScrollText },
];

const MOVEMENT_BADGE: Record<MovementType, string> = {
  opening: "bg-steel/10 text-steel ring-1 ring-steel/20",
  grn: "bg-success/12 text-[#047857] ring-1 ring-success/25",
  material_return: "bg-success/12 text-[#047857] ring-1 ring-success/25",
  adjustment_in: "bg-amber/15 text-[#a35a00] ring-1 ring-amber/25",
  material_issue: "bg-copper/12 text-copper-dark ring-1 ring-copper/25",
  purchase_return: "bg-critical/10 text-critical-dark ring-1 ring-critical/25",
  adjustment_out: "bg-critical/10 text-critical-dark ring-1 ring-critical/25",
  dispatch: "bg-critical/10 text-critical-dark ring-1 ring-critical/25",
  transfer_in: "bg-steel/12 text-steel ring-1 ring-steel/25",
  transfer_out: "bg-steel/12 text-steel ring-1 ring-steel/25",
};

type ViewMode = "charts" | "table";
type Slice = { name: string; value: number; color?: string };

function ReportKpi({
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
  tone: "copper" | "steel" | "success" | "amber" | "critical";
}) {
  const s = {
    copper: { bar: "from-copper to-copper-light", wash: "from-copper/[0.07]", icon: "bg-copper/15 text-copper-dark ring-1 ring-copper/20", text: "text-charcoal" },
    steel: { bar: "from-blue-800 to-sky-500", wash: "from-blue-600/[0.07]", icon: "bg-blue-600/12 text-blue-700 ring-1 ring-blue-600/25", text: "text-charcoal" },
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

function ReportDonut({ items, money = false }: { items: Slice[]; money?: boolean }) {
  const reduced = useReducedMotion();
  const [active, setActive] = useState<string | null>(null);
  if (items.length === 0) return <EmptyState message="No data available yet." />;

  const shown =
    items.length > 6
      ? [...items.slice(0, 5), { name: "Others", value: round(sum(items.slice(5), (i) => i.value)) }]
      : items;
  const total = sum(shown, (i) => i.value);
  const focused = shown.find((i) => i.name === active);
  const fmt = (v: number) => (money ? rupees0(v) : num(v));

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
          <span className="mt-0.5 text-sm font-bold tabular-nums text-charcoal">
            {fmt(focused ? focused.value : total)}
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
                <strong className="text-charcoal">{fmt(slice.value)}</strong> · {pct}%
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Report({ active, children }: { active: string; children: (erp: Erp, mode: ViewMode) => React.ReactNode }) {
  // Default to Charts & Bars visual view as requested.
  const [mode, setMode] = useState<ViewMode>("charts");

  return (
    <div className="space-y-4">
      <PageHeader
        icon={BarChart3}
        eyebrow="Reports & Analytics"
        title="Reports"
        description="Visual charts, pie breakdowns and detailed CSV-ready tables — switch views anytime."
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Report type" className="flex gap-1.5 overflow-x-auto rounded-2xl border border-line/85 bg-white/90 p-1.5 shadow-card">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = tab.href === active;
            return (
              <Link
                key={tab.href}
                href={tab.href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "inline-flex items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-semibold transition-all sm:text-[13px]",
                  isActive ? "bg-charcoal text-white shadow-xs" : "text-steel hover:bg-canvas hover:text-charcoal",
                )}
              >
                <Icon className="size-4" />
                {tab.label}
              </Link>
            );
          })}
        </nav>

        {/* Prominent Charts | Table Switcher (Charts default!) */}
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

      <ErpGate>{(erp) => children(erp, mode)}</ErpGate>
    </div>
  );
}

function ExportButton({ count, onClick }: { count: number; onClick: () => void }) {
  return (
    <Button variant="outline" size="sm" className="gap-1.5 border-copper/35 text-copper-dark hover:bg-copper/10" onClick={onClick} disabled={count === 0}>
      <Download className="size-3.5" /> Export CSV
    </Button>
  );
}

const stamp = () => toBusinessDate(new Date());

type ReportLine = { key: string; grn: Grn; line: GrnLine; order: PurchaseOrder; rate: number; amount: number; gstAmount: number };

function PurchaseLines({ erp, mode }: { erp: Erp; mode: ViewMode }) {
  const reduced = useReducedMotion();
  const rows: ReportLine[] = erp.data.receipts
    .filter((g) => g.status === "confirmed")
    .toSorted((a, b) => b.date.localeCompare(a.date) || b.number.localeCompare(a.number))
    .flatMap((grn) => {
      const order = erp.data.orders.find((o) => o.id === grn.orderId);
      if (!order) return [];
      return grn.lines
        .filter((line) => line.accepted > 0)
        .flatMap((line) => {
          const source = order.lines.find((l) => l.id === line.orderLineId);
          if (!source) return [];
          const priced = lineAmounts({ ...source, quantity: line.accepted });
          return [{ key: line.id, grn, line, order, rate: source.unitPrice, amount: priced.taxable, gstAmount: priced.gst }];
        });
    });

  const totalsOf = (shown: ReportLine[]) => {
    const amount = shown.reduce((t, r) => t + r.amount, 0);
    const gst = shown.reduce((t, r) => t + r.gstAmount, 0);
    return { amount, gst, total: amount + gst };
  };
  const allTotals = totalsOf(rows);
  const grnCount = new Set(rows.map((r) => r.grn.id)).size;

  // Aggregations for visual charts
  const shortLabel = (s: string, max = 18) => (s.length > max ? `${s.slice(0, max - 1)}…` : s);
  const bySupplier = (() => {
    const map = new Map<string, number>();
    for (const r of rows) map.set(r.grn.supplierName, round((map.get(r.grn.supplierName) ?? 0) + r.amount + r.gstAmount));
    return [...map]
      .map(([fullName, value]) => ({ name: shortLabel(fullName, 20), fullName, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 8);
  })();
  const byMaterial = (() => {
    const map = new Map<string, number>();
    for (const r of rows) map.set(r.line.materialName, round((map.get(r.line.materialName) ?? 0) + r.amount + r.gstAmount));
    return [...map].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
  })();
  const byDate = (() => {
    const map = new Map<string, number>();
    for (const r of rows) map.set(r.grn.date, round((map.get(r.grn.date) ?? 0) + r.amount + r.gstAmount));
    return [...map]
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-12)
      .map(([date, value]) => ({ date: formatDate(date).slice(0, 6), fullDate: formatDate(date), value }));
  })();

  const columns: Column<ReportLine>[] = [
    {
      key: "date",
      label: "Date & GRN",
      value: (r) => `${r.grn.date} ${r.grn.number}`,
      render: (r) => (
        <div className="whitespace-nowrap">
          <p className="font-semibold text-charcoal">{formatDate(r.grn.date)}</p>
          <p className="font-mono text-[10.5px] text-muted">{r.grn.number}</p>
        </div>
      ),
    },
    {
      key: "number",
      label: "PO No.",
      value: (r) => r.order.number,
      render: (r) => (
        <span className="inline-flex rounded-md bg-canvas px-2 py-0.5 font-mono text-[11px] font-bold text-charcoal ring-1 ring-line/80">
          {r.order.number}
        </span>
      ),
    },
    { key: "supplier", label: "Supplier", value: (r) => r.grn.supplierName, render: (r) => <span className="font-semibold text-charcoal">{r.grn.supplierName}</span> },
    { key: "material", label: "Material", value: (r) => r.line.materialName, render: (r) => <span className="font-medium text-steel">{r.line.materialName}</span> },
    {
      key: "quantity",
      label: "Qty Accepted",
      value: (r) => r.line.accepted,
      render: (r) => (
        <span className="font-semibold tabular-nums text-[#047857]">
          {num(r.line.accepted)} <span className="text-[11px] font-normal text-muted">{r.line.unit}</span>
        </span>
      ),
      align: "right",
    },
    { key: "rate", label: "Rate", value: (r) => r.rate, render: (r) => <span className="tabular-nums text-steel">{rupees(r.rate)}</span>, align: "right" },
    { key: "amount", label: "Taxable Amt", value: (r) => r.amount, render: (r) => <span className="font-bold tabular-nums text-charcoal">{rupees(r.amount)}</span>, align: "right" },
  ];

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <ReportKpi label="Total Received (incl. GST)" value={rupees0(allTotals.total)} hint="Confirmed GRN value" icon={IndianRupee} tone="copper" />
        <ReportKpi label="Taxable Amount" value={rupees0(allTotals.amount)} hint="Before GST" icon={ShoppingCart} tone="steel" />
        <ReportKpi label="Total GST" value={rupees0(allTotals.gst)} hint="Input tax total" icon={BarChart3} tone="amber" />
        <ReportKpi label="Confirmed Receipts" value={num(grnCount)} hint={`${num(rows.length)} line items`} icon={PackageCheck} tone="success" />
      </div>

      {mode === "charts" ? (
        rows.length === 0 ? (
          <Card className="p-8"><EmptyState message="No confirmed material receipts yet to visualize." /></Card>
        ) : (
          <div className="grid gap-4 xl:grid-cols-12">
            <SectionCard className="xl:col-span-7" icon={BarChart3} title="Spend by Supplier" description="Confirmed received value incl. GST">
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={bySupplier} layout="vertical" margin={{ left: 0, right: 16, top: 4, bottom: 4 }}>
                    <defs>
                      <linearGradient id="rptSupGrad" x1="0" y1="0" x2="1" y2="0">
                        <stop offset="0%" stopColor="#1e3a8a" />
                        <stop offset="100%" stopColor="#3b82f6" />
                      </linearGradient>
                    </defs>
                    <CartesianGrid horizontal={false} stroke="#dfe6ec" strokeDasharray="3 3" />
                    <XAxis type="number" tickFormatter={shortAxis} {...axisStyle} />
                    <YAxis type="category" dataKey="name" width={140} {...axisStyle} />
                    <Tooltip
                      {...tooltipStyle}
                      labelFormatter={(_, p) => p?.[0]?.payload?.fullName ?? ""}
                      formatter={(v) => [formatMoney(Number(v)), "Received Value"]}
                    />
                    <Bar dataKey="value" fill="url(#rptSupGrad)" radius={[0, 6, 6, 0]} barSize={20} isAnimationActive={!reduced} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </SectionCard>

            <SectionCard className="xl:col-span-5" icon={PieChartIcon} title="Share by Material" description="Hover slices to inspect">
              <ReportDonut items={byMaterial} money />
            </SectionCard>

            <SectionCard className="xl:col-span-12" icon={ShoppingCart} title="Received Value by Date" description="Latest confirmed receipt dates">
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={byDate} margin={{ left: 0, right: 12, top: 8, bottom: 0 }}>
                    <defs>
                      <linearGradient id="rptDateGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#1d4ed8" />
                        <stop offset="100%" stopColor="#60a5fa" />
                      </linearGradient>
                    </defs>
                    <CartesianGrid vertical={false} stroke="#dfe6ec" strokeDasharray="3 3" />
                    <XAxis dataKey="date" {...axisStyle} />
                    <YAxis tickFormatter={shortAxis} {...axisStyle} width={44} />
                    <Tooltip
                      {...tooltipStyle}
                      labelFormatter={(_, p) => p?.[0]?.payload?.fullDate ?? ""}
                      formatter={(v) => [formatMoney(Number(v)), "Received Value"]}
                    />
                    <Bar dataKey="value" fill="url(#rptDateGrad)" radius={[6, 6, 0, 0]} barSize={28} isAnimationActive={!reduced} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </SectionCard>
          </div>
        )
      ) : (
        <DataTable
          rows={rows}
          rowKey={(r) => r.key}
          columns={columns}
          dateOf={(r) => r.grn.date}
          href={(r) => `/purchase/orders/view?id=${r.order.id}`}
          searchLabel="Search purchase report"
          empty="No material has been received yet."
          filters={[
            { label: "Supplier", value: (r) => r.grn.supplierId, options: options(erp.masters.suppliers) },
            { label: "Material", value: (r) => r.line.materialId, options: options(erp.masters.materials) },
          ]}
          toolbar={(shown) => (
            <ExportButton
              count={shown.length}
              onClick={() =>
                downloadCsv(
                  `purchase-report-${stamp()}.csv`,
                  ["Date", "PO Number", "GRN Number", "Supplier", "Material", "Quantity", "Unit", "Rate", "Amount"],
                  shown.map((r) => [r.grn.date, r.order.number, r.grn.number, r.grn.supplierName, r.line.materialName, r.line.accepted, r.line.unit, r.rate, r.amount]),
                )
              }
            />
          )}
          footer={(shown) => {
            const totals = totalsOf(shown);
            return (
              <p data-total className="flex flex-wrap justify-end gap-x-6 gap-y-1 text-xs tabular-nums sm:text-[13px]">
                <span className="text-muted">Taxable: <strong className="text-charcoal">{rupees(totals.amount)}</strong></span>
                <span className="text-muted">GST: <strong className="text-charcoal">{rupees(totals.gst)}</strong></span>
                <span className="font-bold text-copper-dark">Received Total: {rupees(totals.total)}</span>
              </p>
            );
          }}
        />
      )}
    </div>
  );
}

function StockLines({ erp, mode }: { erp: Erp; mode: ViewMode }) {
  const reduced = useReducedMotion();
  const rows = stockRows(erp.data, erp.masters);
  const category = (r: StockRow) => nameIn(erp.masters.categories, r.material.categoryId);
  const unitName = (r: StockRow) => erp.masters.units.find((u) => u.id === r.material.stockUnitId)?.symbol ?? "";

  const inCount = rows.filter((r) => r.status === "in").length;
  const lowOnly = rows.filter((r) => r.status === "low").length;
  const critCount = rows.filter((r) => r.status === "critical").length;
  const lowCount = lowOnly + critCount;
  const outCount = rows.filter((r) => r.status === "out").length;

  const healthSlices: Slice[] = [
    ...(inCount > 0 ? [{ name: "In Stock", value: inCount, color: "#059669" }] : []),
    ...(lowOnly > 0 ? [{ name: "Low Stock", value: lowOnly, color: "#e08a0b" }] : []),
    ...(critCount > 0 ? [{ name: "Critical", value: critCount, color: "#c4743f" }] : []),
    ...(outCount > 0 ? [{ name: "Out of Stock", value: outCount, color: "#dc3f36" }] : []),
  ];

  const byCategory = (() => {
    const map = new Map<string, number>();
    for (const r of rows) {
      const cat = category(r);
      map.set(cat, (map.get(cat) ?? 0) + 1);
    }
    return [...map].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
  })();

  const stockCompare = [...rows]
    .sort((a, b) => b.value - a.value)
    .slice(0, 8)
    .map((r) => ({
      name: r.material.name.length > 16 ? `${r.material.name.slice(0, 15)}…` : r.material.name,
      fullName: r.material.name,
      stock: r.total,
      minimum: Number(r.material.minimumStock) || 0,
    }));

  const columns: Column<StockRow>[] = [
    {
      key: "name",
      label: "Material",
      value: (r) => `${r.material.name} ${r.material.code}`,
      render: (r) => (
        <div className="min-w-44">
          <p className="font-semibold text-charcoal">{r.material.name}</p>
          <p className="font-mono text-[10.5px] text-muted">{r.material.code}</p>
        </div>
      ),
    },
    { key: "category", label: "Category", value: category, render: (r) => <span className="rounded-full bg-canvas px-2.5 py-0.5 text-[11px] font-medium text-steel">{category(r)}</span> },
    {
      key: "stock",
      label: "Stock on Hand",
      value: (r) => r.total,
      render: (r) => (
        <span className={cn("font-bold tabular-nums", r.status === "out" ? "text-critical-dark" : r.status === "in" ? "text-[#047857]" : "text-[#a35a00]")}>
          {num(r.total)} <span className="text-[11px] font-normal text-muted">{unitName(r)}</span>
        </span>
      ),
      align: "right",
    },
    {
      key: "minimum",
      label: "Minimum Level",
      value: (r) => Number(r.material.minimumStock) || 0,
      render: (r) => <span className="tabular-nums text-muted">{num(Number(r.material.minimumStock) || 0)} {unitName(r)}</span>,
      align: "right",
    },
    { key: "status", label: "Status", value: (r) => statusLabel(r.status), render: (r) => <StatusPill status={r.status} /> },
  ];

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <ReportKpi label="Total Materials" value={num(rows.length)} hint="Active stock master items" icon={Boxes} tone="steel" />
        <ReportKpi label="Healthy Stock" value={num(inCount)} hint="Above minimum threshold" icon={CheckCircle2} tone="success" />
        <ReportKpi label="Low / Critical" value={num(lowCount)} hint="Reorder recommended soon" icon={AlertTriangle} tone="amber" />
        <ReportKpi label="Out of Stock" value={num(outCount)} hint="Zero stock available" icon={PackageX} tone={outCount > 0 ? "critical" : "success"} />
      </div>

      {mode === "charts" ? (
        rows.length === 0 ? (
          <Card className="p-8"><EmptyState message="No stock items available yet to visualize." /></Card>
        ) : (
          <div className="grid gap-4 xl:grid-cols-12">
            <SectionCard className="xl:col-span-5" icon={PieChartIcon} title="Stock Health Mix" description="Items by availability status">
              <ReportDonut items={healthSlices} />
            </SectionCard>

            <SectionCard className="xl:col-span-7" icon={BarChart3} title="Current Stock vs Minimum Level" description="Top 8 materials by value">
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stockCompare} margin={{ left: 0, right: 12, top: 8, bottom: 0 }}>
                    <CartesianGrid vertical={false} stroke="#dfe6ec" strokeDasharray="3 3" />
                    <XAxis dataKey="name" {...axisStyle} tick={{ fill: "#647480", fontSize: 10 }} />
                    <YAxis tickFormatter={shortAxis} {...axisStyle} width={44} />
                    <Tooltip {...tooltipStyle} labelFormatter={(_, p) => p?.[0]?.payload?.fullName ?? ""} />
                    <Legend wrapperStyle={{ fontSize: 12, paddingTop: 6 }} iconType="circle" />
                    <Bar dataKey="stock" name="On Hand" fill="#059669" radius={[5, 5, 0, 0]} isAnimationActive={!reduced} />
                    <Bar dataKey="minimum" name="Min Level" fill="#94a3b8" radius={[5, 5, 0, 0]} isAnimationActive={!reduced} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </SectionCard>

            <SectionCard className="xl:col-span-12" icon={Boxes} title="Items by Category" description="Material count across stock categories">
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={byCategory} margin={{ left: 0, right: 12, top: 8, bottom: 0 }}>
                    <CartesianGrid vertical={false} stroke="#dfe6ec" strokeDasharray="3 3" />
                    <XAxis dataKey="name" {...axisStyle} />
                    <YAxis allowDecimals={false} {...axisStyle} width={36} />
                    <Tooltip {...tooltipStyle} formatter={(v) => [num(Number(v)), "Materials"]} />
                    <Bar dataKey="value" fill="#1d4ed8" radius={[6, 6, 0, 0]} barSize={32} isAnimationActive={!reduced} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </SectionCard>
          </div>
        )
      ) : (
        <DataTable
          rows={rows}
          rowKey={(r) => r.material.id}
          href={(r) => `/inventory/stock/view?id=${r.material.id}`}
          columns={columns}
          searchLabel="Search stock report"
          filters={[
            { label: "Category", value: category, options: [...new Set(rows.map(category))].sort().map((c) => ({ value: c, label: c })) },
            { label: "Status", value: (r) => r.status, options: statusOptions("in", "low", "critical", "out") },
          ]}
          toolbar={(shown) => (
            <ExportButton
              count={shown.length}
              onClick={() =>
                downloadCsv(
                  `stock-report-${stamp()}.csv`,
                  ["Material", "Category", "Stock on Hand", "Unit", "Minimum Stock", "Status"],
                  shown.map((r) => [r.material.name, category(r), r.total, unitName(r), Number(r.material.minimumStock) || 0, statusLabel(r.status)]),
                )
              }
            />
          )}
        />
      )}
    </div>
  );
}

function HistoryLines({ erp, mode }: { erp: Erp; mode: ViewMode }) {
  const reduced = useReducedMotion();
  const rows = ledger(erp.data.movements).toReversed();
  const name = (m: Movement) => nameIn(erp.masters.materials, m.materialId);
  const isTransfer = (m: Movement) => m.type === "transfer_in" || m.type === "transfer_out";
  const inCount = rows.filter((m) => m.quantity > 0 && !isTransfer(m)).length;
  const outCount = rows.filter((m) => m.quantity < 0 && !isTransfer(m)).length;
  const transferCount = rows.filter(isTransfer).length;

  const byType: Slice[] = (() => {
    const map = new Map<string, number>();
    for (const m of rows) {
      const label = TYPE_LABELS[m.type];
      map.set(label, (map.get(label) ?? 0) + 1);
    }
    return [...map].map(([name_, value]) => ({ name: name_, value })).sort((a, b) => b.value - a.value);
  })();

  const byDay = (() => {
    const map = new Map<string, { inCount: number; outCount: number }>();
    for (const m of rows) {
      if (isTransfer(m)) continue;
      const cur = map.get(m.date) ?? { inCount: 0, outCount: 0 };
      if (m.quantity > 0) cur.inCount += 1;
      else cur.outCount += 1;
      map.set(m.date, cur);
    }
    return [...map]
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-14)
      .map(([date, val]) => ({ date: formatDate(date).slice(0, 6), fullDate: formatDate(date), ...val }));
  })();

  const topActive = (() => {
    const map = new Map<string, number>();
    for (const m of rows) {
      const matName = name(m);
      map.set(matName, (map.get(matName) ?? 0) + 1);
    }
    return [...map]
      .map(([fullName, value]) => ({ name: fullName.length > 22 ? `${fullName.slice(0, 21)}…` : fullName, fullName, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 8);
  })();

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <ReportKpi label="Total Movements" value={num(rows.length)} hint="Audited stock entries" icon={ScrollText} tone="steel" />
        <ReportKpi label="Stock IN" value={num(inCount)} hint="Receipts, opening & returns" icon={ArrowDownLeft} tone="success" />
        <ReportKpi label="Stock OUT" value={num(outCount)} hint="Issues & adjustments out" icon={ArrowUpRight} tone="critical" />
        <ReportKpi label="Transfers" value={num(transferCount)} hint="Store-to-store moves" icon={ArrowLeftRight} tone="amber" />
      </div>

      {mode === "charts" ? (
        rows.length === 0 ? (
          <Card className="p-8"><EmptyState message="No stock movements recorded yet to visualize." /></Card>
        ) : (
          <div className="grid gap-4 xl:grid-cols-12">
            <SectionCard className="xl:col-span-7" icon={BarChart3} title="Daily IN vs OUT Activity" description="Movement counts excluding transfers">
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={byDay} margin={{ left: 0, right: 12, top: 8, bottom: 0 }}>
                    <CartesianGrid vertical={false} stroke="#dfe6ec" strokeDasharray="3 3" />
                    <XAxis dataKey="date" {...axisStyle} />
                    <YAxis allowDecimals={false} {...axisStyle} width={36} />
                    <Tooltip {...tooltipStyle} labelFormatter={(_, p) => p?.[0]?.payload?.fullDate ?? ""} />
                    <Legend wrapperStyle={{ fontSize: 12, paddingTop: 6 }} iconType="circle" />
                    <Bar dataKey="inCount" name="Stock IN" fill="#059669" radius={[5, 5, 0, 0]} isAnimationActive={!reduced} />
                    <Bar dataKey="outCount" name="Stock OUT" fill="#dc3f36" radius={[5, 5, 0, 0]} isAnimationActive={!reduced} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </SectionCard>

            <SectionCard className="xl:col-span-5" icon={PieChartIcon} title="By Transaction Type" description="Share of movement types">
              <ReportDonut items={byType} />
            </SectionCard>

            <SectionCard className="xl:col-span-12" icon={ScrollText} title="Most Active Materials" description="Top materials by number of ledger entries">
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={topActive} layout="vertical" margin={{ left: 0, right: 16, top: 4, bottom: 4 }}>
                    <CartesianGrid horizontal={false} stroke="#dfe6ec" strokeDasharray="3 3" />
                    <XAxis type="number" allowDecimals={false} {...axisStyle} />
                    <YAxis type="category" dataKey="name" width={150} {...axisStyle} />
                    <Tooltip
                      {...tooltipStyle}
                      labelFormatter={(_, p) => p?.[0]?.payload?.fullName ?? ""}
                      formatter={(v) => [num(Number(v)), "Movements"]}
                    />
                    <Bar dataKey="value" fill="#d9700f" radius={[0, 6, 6, 0]} barSize={18} isAnimationActive={!reduced} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </SectionCard>
          </div>
        )
      ) : (
        <DataTable
          rows={rows}
          rowKey={(m) => m.id}
          dateOf={(m) => m.date}
          searchLabel="Search stock history"
          empty="No stock movements yet."
          filters={[
            { label: "Material", value: (m) => m.materialId, options: options(erp.masters.materials) },
            { label: "Type", value: (m) => m.type, options: Object.entries(TYPE_LABELS).map(([value, label]) => ({ value, label })) },
          ]}
          columns={[
            { key: "date", label: "Date", value: (m) => m.date, render: (m) => <span className="whitespace-nowrap font-medium text-charcoal">{formatDate(m.date)}</span> },
            { key: "material", label: "Material", value: name, render: (m) => <span className="font-semibold text-charcoal">{name(m)}</span> },
            {
              key: "type",
              label: "Transaction",
              value: (m) => TYPE_LABELS[m.type],
              render: (m) => (
                <span className={cn("inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold", MOVEMENT_BADGE[m.type])}>
                  {TYPE_LABELS[m.type]}
                </span>
              ),
            },
            {
              key: "change",
              label: "Qty Change",
              value: (m) => m.quantity,
              align: "right",
              render: (m) => {
                const inc = m.quantity > 0;
                return (
                  <span
                    className={cn(
                      "inline-flex whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-bold tabular-nums",
                      inc ? "bg-success/12 text-[#047857] ring-1 ring-success/25" : "bg-critical/10 text-critical-dark ring-1 ring-critical/25",
                    )}
                  >
                    {inc ? "+" : "−"}
                    {num(Math.abs(m.quantity))} {m.unit}
                  </span>
                );
              },
            },
            {
              key: "balance",
              label: "Balance",
              value: (m) => m.totalBalance,
              align: "right",
              render: (m) => <span className="font-bold tabular-nums text-charcoal">{num(m.totalBalance)} <span className="text-[11px] font-normal text-muted">{m.unit}</span></span>,
            },
            { key: "ref", label: "Reference", value: (m) => m.sourceNumber, render: (m) => <span className="font-mono text-[11.5px] font-semibold"><SourceLink movement={m} /></span> },
          ]}
          toolbar={(shown) => (
            <ExportButton
              count={shown.length}
              onClick={() =>
                downloadCsv(
                  `stock-history-${stamp()}.csv`,
                  ["Date", "Material", "Transaction", "Quantity In", "Quantity Out", "Balance", "Unit", "Reference"],
                  shown.map((m) => [m.date, name(m), TYPE_LABELS[m.type], Math.max(m.quantity, 0), Math.max(-m.quantity, 0), m.totalBalance, m.unit, m.sourceNumber]),
                )
              }
            />
          )}
        />
      )}
    </div>
  );
}

export const PurchaseReport = () => <Report active="/reports">{(erp, mode) => <PurchaseLines erp={erp} mode={mode} />}</Report>;

export const StockReport = () => <Report active="/reports/stock">{(erp, mode) => <StockLines erp={erp} mode={mode} />}</Report>;

export const HistoryReport = () => <Report active="/reports/history">{(erp, mode) => <HistoryLines erp={erp} mode={mode} />}</Report>;