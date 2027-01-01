"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  BarChart3,
  Boxes,
  IndianRupee,
  PackageX,
  PieChart as PieChartIcon,
  ScrollText,
  ShoppingCart,
  SlidersHorizontal,
  Warehouse,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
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
import { toBusinessDate } from "@/lib/date";
import { formatMoney, formatMonth } from "@/lib/format";
import { cn } from "@/lib/utils";
import { inventoryAnalytics, type Slice } from "@/operations/analytics";
import { round, sum } from "@/operations/core";
import { balances, stockRows } from "@/operations/stock";
import { ErpGate, Grid, nameIn, num, rupees0, StatusPill, type Erp } from "./kit";
import { PurchaseDashboard as PurchaseDashboardView } from "./purchase-dashboard";
import { RequestMaterialModal } from "./request-material-modal";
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

const linkTo = (href: string, text: string) => (
  <Link key={href} href={href} className="font-semibold text-charcoal hover:text-copper-dark">
    {text}
  </Link>
);
const viewAll = (href: string) => (
  <Link href={href} className="text-xs font-semibold text-copper-dark hover:underline">
    View all
  </Link>
);

function Purchase(erp: Erp) {
  return <PurchaseDashboardView {...erp} />;
}

/* ---------- Inventory Overview KPI Card ---------- */

function InvKpi({
  label,
  value,
  hint,
  icon: Icon,
  tone,
  href,
}: {
  label: string;
  value: React.ReactNode;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
  tone: "copper" | "steel" | "amber" | "critical" | "success";
  href: string;
}) {
  const styles = {
    copper: { bar: "from-copper to-copper-light", wash: "from-copper/[0.07]", icon: "bg-copper/15 text-copper-dark ring-1 ring-copper/20", hover: "hover:border-copper-light/70 hover:shadow-[0_14px_26px_-14px_rgb(196_116_63_/_0.42)]", text: "text-charcoal" },
    steel: { bar: "from-blue-700 to-sky-400", wash: "from-blue-600/[0.08]", icon: "bg-blue-600/12 text-blue-700 ring-1 ring-blue-600/25", hover: "hover:border-blue-400/70 hover:shadow-[0_14px_26px_-14px_rgb(37_99_235_/_0.45)]", text: "text-charcoal" },
    amber: { bar: "from-amber to-[#fbbf24]", wash: "from-amber/[0.09]", icon: "bg-amber/18 text-[#a35a00] ring-1 ring-amber/25", hover: "hover:border-amber/60 hover:shadow-amber", text: "text-[#a35a00]" },
    critical: { bar: "from-critical to-[#f87171]", wash: "from-critical/[0.08]", icon: "bg-critical/15 text-critical-dark ring-1 ring-critical/25", hover: "hover:border-critical/60 hover:shadow-critical", text: "text-critical-dark" },
    success: { bar: "from-success to-[#34d399]", wash: "from-success/[0.07]", icon: "bg-success/16 text-[#047857] ring-1 ring-success/25", hover: "hover:border-success/55 hover:shadow-success", text: "text-[#047857]" },
  }[tone];

  return (
    <Link href={href} className="group block focus-visible:outline-none">
      <Card className={cn("relative h-full animate-rise overflow-hidden bg-linear-to-br to-white px-4 py-4 transition-all duration-200 hover:-translate-y-0.5", styles.wash, styles.hover)}>
        <span className={cn("absolute inset-x-0 top-0 h-[3px] bg-linear-to-r", styles.bar)} />
        <div className="flex items-start justify-between gap-2.5">
          <div className="min-w-0">
            <p className="text-xs font-medium text-muted">{label}</p>
            <p className={cn("mt-1.5 text-[1.45rem] font-bold leading-tight tabular-nums tracking-tight", styles.text)}>{value}</p>
          </div>
          <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl transition-transform duration-200 group-hover:scale-105", styles.icon)}>
            <Icon className="size-4" />
          </span>
        </div>
        <p className="mt-1.5 truncate text-[11.5px] text-muted">{hint}</p>
      </Card>
    </Link>
  );
}

/* ---------- Interactive Category Donut ---------- */

function CategoryDonut({ items }: { items: Slice[] }) {
  const reduced = useReducedMotion();
  const [active, setActive] = useState<string | null>(null);
  if (items.length === 0) return <EmptyState message="No valued stock yet." />;

  const shown =
    items.length > 6
      ? [...items.slice(0, 5), { name: "Others", value: round(sum(items.slice(5), (i) => i.value)) }]
      : items;
  const total = sum(shown, (i) => i.value);
  const focused = shown.find((i) => i.name === active);

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="relative h-44 w-full max-w-[200px]">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={shown}
              dataKey="value"
              nameKey="name"
              innerRadius={54}
              outerRadius={80}
              paddingAngle={shown.length > 1 ? 2 : 0}
              isAnimationActive={!reduced}
              onMouseEnter={(_, idx) => setActive(shown[idx]?.name ?? null)}
              onMouseLeave={() => setActive(null)}
            >
              {shown.map((slice, idx) => (
                <Cell
                  key={slice.name}
                  fill={PALETTE[idx % PALETTE.length]}
                  opacity={active && active !== slice.name ? 0.45 : 1}
                  className="cursor-pointer transition-opacity duration-200"
                />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-3 text-center">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-muted">
            {focused ? focused.name.slice(0, 12) : "Total"}
          </span>
          <span className="mt-0.5 text-sm font-bold tabular-nums text-charcoal">
            {rupees0(focused ? focused.value : total)}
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
                <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: PALETTE[idx % PALETTE.length] }} />
                <span className="truncate font-medium text-charcoal">{slice.name}</span>
              </span>
              <span className="shrink-0 tabular-nums text-muted">
                <strong className="text-charcoal">{rupees0(slice.value)}</strong> · {pct}%
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* ---------- Upgraded Inventory Overview ---------- */

function Inventory(erp: Erp) {
  const { masters, data } = erp;
  const reduced = useReducedMotion();
  const [chartMode, setChartMode] = useState<"area" | "bars">("area");
  const [requestMatId, setRequestMatId] = useState<string | null>(null);

  const today = toBusinessDate(new Date());
  const a = inventoryAnalytics(data, masters, today);
  const unit = (id: string) => masters.units.find((u) => u.id === id)?.symbol ?? "";
  const material = (id: string) => linkTo(`/inventory/stock/view?id=${id}`, nameIn(masters.materials, id));
  const held = [...balances(data.movements).values()].filter((b) => b.quantity > 0);
  const cost = new Map(stockRows(data, masters).map((r) => [r.material.id, r.averageCost]));
  const warehouses = useMemo(
    () =>
      masters.warehouses
        .map((w) => {
          const here = held.filter((b) => b.warehouseId === w.id);
          return {
            w,
            materials: new Set(here.map((b) => b.materialId)).size,
            value: round(sum(here, (b) => b.quantity * (cost.get(b.materialId) ?? 0))),
          };
        })
        .sort((x, y) => y.value - x.value),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data.movements, masters.warehouses],
  );
  const maxWhVal = Math.max(1, ...warehouses.map((x) => x.value));
  const totalIn = round(sum(a.months, (m) => m.in));
  const totalOut = round(sum(a.months, (m) => m.out));

  return (
    <div className="space-y-4">
      <PageHeader
        icon={Boxes}
        eyebrow="Inventory Management"
        title="Inventory Overview"
        description="Live raw material levels, stock value, reorder alerts and warehouse trends."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline">
              <Link href="/inventory/adjustments/new">
                <SlidersHorizontal /> Adjust
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/inventory/transfers/new">
                <ArrowLeftRight /> Transfer
              </Link>
            </Button>
            <Button asChild className="shadow-copper">
              <Link href="/inventory/stock">
                <Boxes /> View Stock
              </Link>
            </Button>
          </div>
        }
      />

      {/* 4 Upgraded Tone-Graded KPI Cards */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <InvKpi
          label="Total Stock Value"
          value={formatMoney(a.kpis.value)}
          hint="Weighted average valuation"
          icon={IndianRupee}
          tone="copper"
          href="/inventory/valuation"
        />
        <InvKpi
          label="Active Material Types"
          value={num(a.kpis.materials)}
          hint={`Across ${a.kpis.warehouses} warehouses`}
          icon={Boxes}
          tone="steel"
          href="/inventory/stock"
        />
        <InvKpi
          label="Low & Critical Stock"
          value={num(a.kpis.low + a.kpis.critical)}
          hint={`${num(a.kpis.critical)} critical right now`}
          icon={AlertTriangle}
          tone={a.kpis.critical > 0 ? "amber" : "success"}
          href="/inventory/stock?tab=low-stock"
        />
        <InvKpi
          label="Out of Stock"
          value={num(a.kpis.out)}
          hint={a.kpis.out > 0 ? "Needs urgent replenishment" : "All items available"}
          icon={PackageX}
          tone={a.kpis.out > 0 ? "critical" : "success"}
          href="/inventory/stock?tab=low-stock"
        />
      </div>

      {/* Row 1: Monthly Stock Movement Chart (8) + Category Value Donut (4) */}
      <div className="grid gap-4 xl:grid-cols-12">
        <SectionCard
          className="xl:col-span-8"
          icon={BarChart3}
          title="Monthly Stock Movement"
          description="Value received (IN) vs issued (OUT) · internal transfers excluded"
          action={
            <div className="inline-flex rounded-lg border border-line bg-canvas/75 p-0.5 text-xs">
              {(["area", "bars"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setChartMode(m)}
                  className={cn(
                    "rounded-md px-2.5 py-1 font-semibold capitalize transition-all",
                    chartMode === m ? "bg-charcoal text-white shadow-2xs" : "text-steel hover:text-charcoal",
                  )}
                >
                  {m}
                </button>
              ))}
            </div>
          }
        >
          {/* Compact 3-stat strip */}
          <div className="mb-3 grid grid-cols-3 gap-2 text-xs">
            <div className="rounded-xl border border-success/20 bg-success/[0.06] px-3 py-2">
              <p className="text-[10.5px] font-medium text-[#047857]">Total IN</p>
              <p className="mt-0.5 font-bold tabular-nums text-[#047857]">{rupees0(totalIn)}</p>
            </div>
            <div className="rounded-xl border border-copper/25 bg-copper/[0.06] px-3 py-2">
              <p className="text-[10.5px] font-medium text-copper-dark">Total OUT</p>
              <p className="mt-0.5 font-bold tabular-nums text-copper-dark">{rupees0(totalOut)}</p>
            </div>
            <div className="rounded-xl border border-line bg-canvas/60 px-3 py-2">
              <p className="text-[10.5px] font-medium text-muted">Net Change</p>
              <p className={cn("mt-0.5 font-bold tabular-nums", totalIn - totalOut >= 0 ? "text-[#047857]" : "text-critical-dark")}>
                {totalIn - totalOut >= 0 ? "+" : "−"}
                {rupees0(Math.abs(totalIn - totalOut))}
              </p>
            </div>
          </div>

          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              {chartMode === "area" ? (
                <AreaChart data={a.months} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="invInGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#059669" stopOpacity={0.28} />
                      <stop offset="100%" stopColor="#059669" stopOpacity={0.02} />
                    </linearGradient>
                    <linearGradient id="invOutGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#d9700f" stopOpacity={0.28} />
                      <stop offset="100%" stopColor="#d9700f" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="#dfe6ec" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="month" tickFormatter={(m) => formatMonth(String(m))} {...axisStyle} />
                  <YAxis tickFormatter={shortAxis} {...axisStyle} width={44} />
                  <Tooltip
                    {...tooltipStyle}
                    labelFormatter={(m) => formatMonth(String(m))}
                    formatter={(v, name) => [formatMoney(Number(v)), name === "in" ? "Stock IN" : "Stock OUT"]}
                  />
                  <Area type="monotone" dataKey="in" stroke="#059669" strokeWidth={2.2} fill="url(#invInGrad)" isAnimationActive={!reduced} />
                  <Area type="monotone" dataKey="out" stroke="#d9700f" strokeWidth={2.2} fill="url(#invOutGrad)" isAnimationActive={!reduced} />
                </AreaChart>
              ) : (
                <BarChart data={a.months} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke="#dfe6ec" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="month" tickFormatter={(m) => formatMonth(String(m))} {...axisStyle} />
                  <YAxis tickFormatter={shortAxis} {...axisStyle} width={44} />
                  <Tooltip
                    {...tooltipStyle}
                    labelFormatter={(m) => formatMonth(String(m))}
                    formatter={(v, name) => [formatMoney(Number(v)), name === "in" ? "Stock IN" : "Stock OUT"]}
                  />
                  <Bar dataKey="in" fill="#059669" radius={[5, 5, 0, 0]} isAnimationActive={!reduced} />
                  <Bar dataKey="out" fill="#d9700f" radius={[5, 5, 0, 0]} isAnimationActive={!reduced} />
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
        </SectionCard>

        <SectionCard className="xl:col-span-4" icon={PieChartIcon} title="Value by Category" description="Interactive stock split">
          <CategoryDonut items={a.categories} />
        </SectionCard>
      </div>

      {/* Row 2: Warehouse Value Bars (5) + Recent Movements (7) */}
      <div className="grid gap-4 xl:grid-cols-12">
        <SectionCard
          className="xl:col-span-5"
          title="Warehouse Value"
          icon={Warehouse}
          description="Ranked by current stock held"
          action={viewAll("/inventory/stock?tab=warehouses")}
        >
          {warehouses.length === 0 ? (
            <EmptyState message="No warehouses configured yet." />
          ) : (
            <ul className="space-y-3">
              {warehouses.map((x, idx) => {
                const pct = Math.round((x.value / maxWhVal) * 100);
                return (
                  <li key={x.w.id} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="min-w-0 truncate font-semibold text-charcoal">
                        <span className="mr-1.5 font-mono text-[10.5px] text-muted">{idx + 1}.</span>
                        {x.w.name}
                      </span>
                      <span className="shrink-0 tabular-nums">
                        <strong className="text-charcoal">{rupees0(x.value)}</strong>
                        <span className="ml-1.5 text-[11px] text-muted">({x.materials} items)</span>
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-canvas">
                      <div
                        className="h-full rounded-full bg-linear-to-r from-charcoal via-steel to-copper transition-all duration-500"
                        style={{ width: `${Math.max(x.value > 0 ? 4 : 0, pct)}%` }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </SectionCard>

        <SectionCard
          className="xl:col-span-7"
          title="Recent Stock Movements"
          icon={ScrollText}
          description="Latest receipts, issues & transfers"
          action={viewAll("/inventory/ledger")}
        >
          <div className="overflow-x-auto">
            <table className="w-full text-[12.5px]">
              <thead>
                <tr className="border-b border-line text-[10px] font-bold uppercase tracking-wider text-muted">
                  <th className="py-2 pr-3 text-left">Movement</th>
                  <th className="px-3 py-2 text-left">Material</th>
                  <th className="px-3 py-2 text-right">Qty</th>
                  <th className="py-2 pl-3 text-right">Ref.</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/65">
                {a.recent.map((m) => {
                  const inc = m.quantity > 0;
                  return (
                    <tr key={m.id} className="transition-colors hover:bg-[#f5f8fb]">
                      <td className="whitespace-nowrap py-2.5 pr-3">
                        <span
                          className={cn(
                            "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold",
                            inc ? "bg-success/12 text-[#047857]" : "bg-copper/12 text-copper-dark",
                          )}
                        >
                          {inc ? <ArrowDownLeft className="size-3" /> : <ArrowUpRight className="size-3" />}
                          {TYPE_LABELS[m.type]}
                        </span>
                      </td>
                      <td className="px-3 py-2.5">{material(m.materialId)}</td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right font-bold tabular-nums">
                        <span className={inc ? "text-[#047857]" : "text-critical-dark"}>
                          {inc ? "+" : "−"}
                          {num(Math.abs(m.quantity))} {m.unit}
                        </span>
                      </td>
                      <td className="whitespace-nowrap py-2.5 pl-3 text-right font-mono text-[11px]">
                        <SourceLink movement={m} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </SectionCard>
      </div>

      {/* Row 3: Stock Alerts & Reorder Queue */}
      <SectionCard
        title="Stock Alerts & Reorder Queue"
        icon={AlertTriangle}
        description="Materials below minimum level — request or order directly"
        action={viewAll("/inventory/stock?tab=low-stock")}
      >
        <Grid
          head={["Material", "Shortage", "Preferred supplier", "Status", "Action"]}
          numeric={[1]}
          empty="All materials are comfortably stocked."
          rows={a.replenish.slice(0, 8).map((r) => [
            material(r.material.id),
            <span key="sh" className="font-semibold text-critical-dark">
              {num(r.shortage)} {unit(r.material.stockUnitId)}
            </span>,
            nameIn(masters.suppliers, r.material.preferredSupplierId ?? ""),
            <StatusPill key="s" status={r.status} />,
            <div key="a" className="inline-flex gap-1.5">
              <Button variant="outline" size="sm" onClick={() => setRequestMatId(r.material.id)}>
                Request
              </Button>
              <Button asChild size="sm">
                <Link href={`/purchase/orders/new?material=${r.material.id}`}>
                  <ShoppingCart className="size-3.5" /> Order
                </Link>
              </Button>
            </div>,
          ])}
        />
      </SectionCard>

      <RequestMaterialModal
        erp={erp}
        open={requestMatId !== null}
        onClose={() => setRequestMatId(null)}
        prefill={requestMatId ? { items: [{ materialId: requestMatId }] } : undefined}
      />
    </div>
  );
}

export const PurchaseDashboard = () => <ErpGate>{(erp) => <Purchase {...erp} />}</ErpGate>;
export const InventoryDashboard = () => <ErpGate>{(erp) => <Inventory {...erp} />}</ErpGate>;
