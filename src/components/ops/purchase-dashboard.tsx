"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { usePermissions } from "@/auth/use-permissions";
import {
  Activity,
  BarChart3,
  CheckCircle2,
  ClipboardList,
  FileText,
  Layers,
  PackageCheck,
  PieChart as PieChartIcon,
  Plus,
  ShoppingCart,
  TrendingUp,
  Users,
  Wallet,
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
import { RecentActivity } from "@/components/dashboard/recent-activity";
import { PageHeader } from "@/components/masters/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { EmptyState } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { recentMonths, toBusinessDate } from "@/lib/date";
import { formatMoney, formatMonth } from "@/lib/format";
import { cn } from "@/lib/utils";
import { purchaseAnalytics, type Slice } from "@/operations/analytics";
import { round, sum } from "@/operations/core";
import { orderTotals } from "@/operations/purchase";
import { pendingWork, placedOrders, recentActivity } from "@/operations/selectors";
import { ActionList } from "./action-list";
import { num, statusLabel, type Erp } from "./kit";
import { MaterialRequestsQueue } from "./material-requests-queue";
import { MyMaterialRequestsSection } from "./my-requests-section";
import { RequestMaterialModal } from "./request-material-modal";

const BRAND_PALETTE = ["#1d4ed8", "#d9700f", "#0d9488", "#7c3aed", "#ca8a04", "#db2777", "#0284c7", "#dc2626"];

const STATUS_COLORS: Record<string, string> = {
  fully_received: "#059669",
  partially_received: "#e08a0b",
  approved: "#1d4ed8",
  pending_approval: "#d9700f",
  draft: "#8ba3b2",
  closed: "#1d2934",
  cancelled: "#cbd5dc",
  rejected: "#dc3f36",
};

const shortAxis = (v: number) =>
  v >= 1e7 ? `${+(v / 1e7).toFixed(1)}Cr` : v >= 1e5 ? `${+(v / 1e5).toFixed(1)}L` : v >= 1000 ? `${+(v / 1000).toFixed(0)}k` : String(v);

const axisStyle = { tick: { fill: "#647480", fontSize: 11 }, tickLine: false, axisLine: false } as const;
const tooltipStyle = {
  contentStyle: {
    borderRadius: 12,
    border: "1px solid #dfe6ec",
    backgroundColor: "rgba(255,255,255,0.97)",
    fontSize: 12,
    boxShadow: "0 12px 28px -10px rgb(19 29 38 / 0.2)",
  },
  cursor: { fill: "rgb(78 104 120 / 0.06)" },
};

/* ---------- Interactive Donut Chart ---------- */

function InteractiveDonut({
  items,
  money = false,
  centerCaption,
  colorMap,
  label,
}: {
  items: Slice[];
  money?: boolean;
  centerCaption: string;
  colorMap?: Record<string, string>;
  label: string;
}) {
  const reduced = useReducedMotion();
  const [active, setActive] = useState<string | null>(null);
  if (items.length === 0) return <EmptyState message="No records yet." />;

  const shown =
    items.length > 6
      ? [...items.slice(0, 5), { name: "Others", value: round(sum(items.slice(5), (i) => i.value)) }]
      : items;
  const total = sum(shown, (i) => i.value);
  const focused = shown.find((i) => i.name === active);
  const fmt = (v: number) => (money ? formatMoney(v) : num(v));
  const colorOf = (name: string, index: number) => colorMap?.[name] ?? BRAND_PALETTE[index % BRAND_PALETTE.length];

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="relative h-44 w-full max-w-[200px]" role="img" aria-label={label}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={shown}
              dataKey="value"
              nameKey="name"
              innerRadius={54}
              outerRadius={80}
              paddingAngle={shown.length > 1 ? 2 : 0}
              startAngle={90}
              endAngle={-270}
              stroke="#ffffff"
              strokeWidth={2}
              isAnimationActive={!reduced}
              onMouseEnter={(_, idx) => setActive(shown[idx]?.name ?? null)}
              onMouseLeave={() => setActive(null)}
            >
              {shown.map((item, i) => (
                <Cell
                  key={item.name}
                  fill={colorOf(item.name, i)}
                  fillOpacity={active && active !== item.name ? 0.3 : 1}
                  className="transition-opacity duration-200"
                />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
          <span className="text-[15px] font-bold leading-tight tabular-nums text-charcoal">
            {focused ? fmt(focused.value) : fmt(total)}
          </span>
          <span className="mt-0.5 max-w-24 truncate text-[10.5px] font-medium text-muted">
            {focused ? (colorMap ? statusLabel(focused.name) : focused.name) : centerCaption}
          </span>
        </div>
      </div>

      <ul className="w-full divide-y divide-line/60 text-[12px]">
        {shown.map((item, i) => {
          const pct = total > 0 ? Math.round((item.value / total) * 100) : 0;
          const displayName = colorMap ? statusLabel(item.name) : item.name;
          return (
            <li
              key={item.name}
              onMouseEnter={() => setActive(item.name)}
              onMouseLeave={() => setActive(null)}
              className={cn(
                "flex items-center gap-2 rounded-md px-1.5 py-1.5 transition-colors",
                active === item.name && "bg-canvas",
              )}
            >
              <span
                className="size-2.5 shrink-0 rounded-[3px]"
                style={{ backgroundColor: colorOf(item.name, i) }}
              />
              <span className="min-w-0 flex-1 truncate font-medium text-charcoal" title={displayName}>
                {displayName}
              </span>
              <span className="whitespace-nowrap font-bold tabular-nums text-charcoal">{fmt(item.value)}</span>
              <span className="w-9 text-right text-[11px] tabular-nums text-muted">{pct}%</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* ---------- KPI Card ---------- */

function PurchaseKpi({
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
  tone: "copper" | "steel" | "amber" | "success";
  href: string;
}) {
  const styles = {
    copper: {
      bar: "from-copper to-copper-light",
      wash: "from-copper/[0.07]",
      icon: "bg-copper/15 text-copper-dark ring-1 ring-copper/20",
      hover: "hover:border-copper-light/70 hover:shadow-[0_14px_28px_-14px_rgb(196_116_63_/_0.42)]",
    },
    steel: {
      bar: "from-blue-700 to-sky-400",
      wash: "from-blue-600/[0.08]",
      icon: "bg-blue-600/12 text-blue-700 ring-1 ring-blue-600/25",
      hover: "hover:border-blue-400/70 hover:shadow-[0_14px_26px_-14px_rgb(37_99_235_/_0.45)]",
    },
    amber: {
      bar: "from-amber to-[#fbbf24]",
      wash: "from-amber/[0.08]",
      icon: "bg-amber/18 text-[#a35a00] ring-1 ring-amber/25",
      hover: "hover:border-amber/60 hover:shadow-amber",
    },
    success: {
      bar: "from-success to-[#34d399]",
      wash: "from-success/[0.07]",
      icon: "bg-success/16 text-[#047857] ring-1 ring-success/25",
      hover: "hover:border-success/55 hover:shadow-success",
    },
  }[tone];

  return (
    <Link href={href} className="block h-full focus-visible:outline-none">
      <Card
        className={cn(
          "group relative h-full animate-rise overflow-hidden bg-linear-to-br to-white px-4 py-4 transition-all duration-200 hover:-translate-y-0.5",
          styles.wash,
          styles.hover,
        )}
      >
        <span className={cn("absolute inset-x-0 top-0 h-[3px] bg-linear-to-r opacity-90", styles.bar)} />
        <div className="flex items-start justify-between gap-2.5">
          <div className="min-w-0">
            <p className="text-xs font-medium text-muted">{label}</p>
            <p className="mt-1.5 text-[1.5rem] font-bold leading-tight tabular-nums tracking-tight text-charcoal">
              {value}
            </p>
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
        <p className="mt-2 truncate text-[11.5px] text-muted">{hint}</p>
      </Card>
    </Link>
  );
}

/* ---------- Custom Premium Tooltip ---------- */

interface MonthlyPoint {
  month: string;
  ordered: number;
  received: number;
  count: number;
  receipts: number;
}

function TrendTooltip({
  active,
  payload,
  label,
  mode,
}: {
  active?: boolean;
  payload?: { dataKey?: string; value?: number; payload?: MonthlyPoint }[];
  label?: string;
  mode: "area" | "bars" | "count";
}) {
  if (!active || !payload?.length || !label) return null;
  const point = payload[0]?.payload;
  return (
    <div className="min-w-48 rounded-xl border border-line/90 bg-charcoal/95 px-3.5 py-2.5 text-xs text-white shadow-[0_14px_32px_-8px_rgb(19_29_38_/_0.45)] backdrop-blur-md">
      <p className="mb-2 border-b border-white/10 pb-1.5 text-[11px] font-bold uppercase tracking-wider text-copper-light">
        {formatMonth(label)}
      </p>
      {mode === "count" ? (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-white/75">
              <span className="size-2 rounded-full bg-blue-400" /> Purchase Orders
            </span>
            <span className="font-bold tabular-nums">{num(point?.count ?? 0)}</span>
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-white/75">
              <span className="size-2 rounded-full bg-[#34d399]" /> Goods Receipts
            </span>
            <span className="font-bold tabular-nums">{num(point?.receipts ?? 0)}</span>
          </div>
        </div>
      ) : (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-white/75">
              <span className="size-2 rounded-full bg-blue-400" /> Ordered (PO)
            </span>
            <span className="font-bold tabular-nums">{formatMoney(point?.ordered ?? 0)}</span>
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-white/75">
              <span className="size-2 rounded-full bg-[#34d399]" /> Received (GRN)
            </span>
            <span className="font-bold tabular-nums">{formatMoney(point?.received ?? 0)}</span>
          </div>
          {point && (
            <p className="mt-1.5 border-t border-white/10 pt-1.5 text-[10.5px] text-white/60">
              {num(point.count)} PO{point.count === 1 ? "" : "s"} · {num(point.receipts)} GRN{point.receipts === 1 ? "" : "s"}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

/* ---------- Main Purchase Dashboard ---------- */

const MONTH_PRESETS = ["3", "4", "6", "9", "12", "18", "24"] as const;

export function PurchaseDashboard({ masters, data }: Erp) {
  const reduced = useReducedMotion();
  const { can } = usePermissions();
  const searchParams = useSearchParams();
  const canHandleRequests = can("purchase.requisition", "approve");
  const canRequest = can("purchase.requisition", "create");
  const initialTab = searchParams.get("tab") === "requests" && canHandleRequests ? "requests" : "overview";
  const [activeTab, setActiveTab] = useState<"overview" | "requests">(initialTab);
  const [requestOpen, setRequestOpen] = useState(false);
  const pendingRequestCount = data.requisitions.filter((r) => r.status === "submitted").length;
  const today = toBusinessDate(new Date());
  const [trendMode, setTrendMode] = useState<"area" | "bars" | "count">("area");
  const [rangeOption, setRangeOption] = useState<string>("6");
  const [customMonths, setCustomMonths] = useState<string>("6");
  const monthCount =
    rangeOption === "custom"
      ? Math.min(36, Math.max(1, Math.round(Number(customMonths) || 6)))
      : Number(rangeOption);

  const work = pendingWork(data, masters);
  const analytics = useMemo(() => purchaseAnalytics(data, masters, today), [data, masters, today]);
  const placed = useMemo(() => placedOrders(data), [data]);

  const totalPurchaseVal = round(sum(placed, (o) => orderTotals(o).grandTotal));
  const avgOrderVal = placed.length > 0 ? round(totalPurchaseVal / placed.length) : 0;

  // Monthly Ordered vs Received vs Order Count (real transaction lookup!)
  const monthlyData = useMemo(() => {
    const months = recentMonths(today, monthCount);
    const poLineMap = new Map(
      data.orders.flatMap((o) => o.lines.map((l) => [l.id, l])),
    );
    return months.map((month) => {
      const monthOrders = placed.filter((o) => o.date.startsWith(month));
      const orderedValue = round(sum(monthOrders, (o) => orderTotals(o).grandTotal));

      const monthReceipts = data.receipts.filter((g) => g.status === "confirmed" && g.date.startsWith(month));
      const receivedValue = round(
        sum(monthReceipts, (g) =>
          sum(g.lines, (gl) => {
            const orderedLine = poLineMap.get(gl.orderLineId);
            if (!orderedLine) return 0;
            const gross = gl.accepted * orderedLine.unitPrice;
            const taxable = gross * (1 - (orderedLine.discountPercent || 0) / 100);
            return taxable * (1 + (orderedLine.gstRate || 0) / 100);
          }),
        ),
      );

      return {
        month,
        ordered: orderedValue,
        received: receivedValue,
        count: monthOrders.length,
        receipts: monthReceipts.length,
      };
    });
  }, [today, data, placed, monthCount]);

  // Invoice Paid vs Unpaid split
  const paidInvoices = data.invoices.filter((i) => i.paymentStatus === "paid");
  const unpaidInvoices = data.invoices.filter((i) => i.paymentStatus !== "paid");
  const paidTotal = round(sum(paidInvoices, (i) => i.total));
  const unpaidTotal = round(sum(unpaidInvoices, (i) => i.total));
  const invoicedTotal = round(paidTotal + unpaidTotal);
  const paidPct = invoicedTotal > 0 ? Math.round((paidTotal / invoicedTotal) * 100) : 0;

  const paymentSlices: Slice[] = [
    ...(paidTotal > 0 ? [{ name: "Paid", value: paidTotal }] : []),
    ...(unpaidTotal > 0 ? [{ name: "Unpaid", value: unpaidTotal }] : []),
  ];

  // Top Suppliers with share %
  const supplierTotal = sum(analytics.suppliers, (s) => s.value);
  const supplierRows = analytics.supplierSummary.slice(0, 6);

  // Top Materials by value
  const topMaterials = useMemo(
    () =>
      [...analytics.materials]
        .sort((a, b) => b.value - a.value)
        .slice(0, 6)
        .map((m) => ({
          name: m.name.length > 22 ? `${m.name.slice(0, 21)}…` : m.name,
          fullName: m.name,
          value: round(m.value),
          orders: m.orders,
        })),
    [analytics.materials],
  );

  // Order status slices sorted nicely
  const statusSlices = useMemo(
    () => [...analytics.statuses].sort((a, b) => b.value - a.value),
    [analytics.statuses],
  );

  // Selected-range trend summary numbers
  const rangeOrdered = round(sum(monthlyData, (m) => m.ordered));
  const rangeReceived = round(sum(monthlyData, (m) => m.received));
  const fulfilmentRate = rangeOrdered > 0 ? Math.min(100, Math.round((rangeReceived / rangeOrdered) * 100)) : 0;

  return (
    <div className="space-y-4">
      <PageHeader
        icon={ShoppingCart}
        eyebrow="Purchase Management"
        title="Purchase Dashboard"
        description="Orders, receipts, spend trends and supplier insights at a glance."
        actions={
          <div className="flex flex-wrap gap-2">
            {canRequest && (
              <Button variant="outline" onClick={() => setRequestOpen(true)}>
                <ClipboardList /> Request Material
              </Button>
            )}
            <Button asChild variant="outline">
              <Link href="/purchase/receipts">
                <PackageCheck /> Receipts
              </Link>
            </Button>
            <Button asChild>
              <Link href="/purchase/orders/new">
                <Plus /> New Purchase Order
              </Link>
            </Button>
          </div>
        }
      />

      {/* Compact inline workspace switcher (Material Requests is NOT a sidebar item) */}
      {canHandleRequests && (
        <div className="inline-flex rounded-xl border border-line bg-white/90 p-1 shadow-card" role="tablist" aria-label="Purchase workspace views">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "overview"}
            onClick={() => setActiveTab("overview")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all",
              activeTab === "overview" ? "bg-charcoal text-white shadow-xs" : "text-steel hover:text-charcoal",
            )}
          >
            Overview
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "requests"}
            onClick={() => setActiveTab("requests")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all",
              activeTab === "requests" ? "bg-charcoal text-white shadow-xs" : "text-steel hover:text-charcoal",
            )}
          >
            <ClipboardList className="size-3.5" />
            Material Requests
            {pendingRequestCount > 0 && (
              <span
                className={cn(
                  "rounded-full px-1.5 py-px text-[10px] font-bold tabular-nums",
                  activeTab === "requests" ? "bg-copper text-white" : "bg-amber/20 text-[#a35a00]",
                )}
              >
                {pendingRequestCount}
              </span>
            )}
          </button>
        </div>
      )}

      {canHandleRequests && activeTab === "requests" ? (
        <div className="space-y-4">
          <MaterialRequestsQueue erp={{ masters, data }} />
          <MyMaterialRequestsSection erp={{ masters, data }} onRequestNew={() => setRequestOpen(true)} />
        </div>
      ) : (
        <>

      {/* 4 Upgraded KPI Cards */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <PurchaseKpi
          label="Total Purchase Value"
          value={formatMoney(totalPurchaseVal)}
          hint={`${num(placed.length)} orders · Avg ${formatMoney(avgOrderVal)}`}
          icon={TrendingUp}
          tone="copper"
          href="/purchase/orders"
        />
        <PurchaseKpi
          label="Orders Awaiting Material"
          value={num(work.awaiting.length)}
          hint={`${num(analytics.kpis.partial)} partially received`}
          icon={ShoppingCart}
          tone="steel"
          href="/purchase/orders"
        />
        <PurchaseKpi
          label="Pending Goods Receipts"
          value={num(work.receipts.length)}
          hint={`${num(analytics.kpis.pendingInvoices)} awaiting supplier invoice`}
          icon={PackageCheck}
          tone="amber"
          href="/purchase/receipts"
        />
        <PurchaseKpi
          label="Unpaid Supplier Invoices"
          value={formatMoney(unpaidTotal)}
          hint={`${num(unpaidInvoices.length)} unpaid · ${paidPct}% settled`}
          icon={Wallet}
          tone={unpaidTotal > 0 ? "success" : "steel"}
          href="/purchase/invoices"
        />
      </div>

      {/* Row 1: Monthly Composed Chart (8) + Order Status Donut (4) */}
      <div className="grid gap-4 xl:grid-cols-12">
        <SectionCard
          className="xl:col-span-8"
          icon={BarChart3}
          title="Monthly Purchase & Receipt Trend"
          description={`Last ${monthCount} month${monthCount === 1 ? "" : "s"} · Ordered value vs material received`}
          action={
            <div className="flex flex-wrap items-center justify-end gap-2">
              <Select
                label="Chart months range"
                className="h-8 min-w-28 bg-white text-xs font-semibold"
                value={rangeOption}
                options={[
                  ...MONTH_PRESETS.map((m) => ({ value: m, label: `Last ${m}M` })),
                  { value: "custom", label: "Custom…" },
                ]}
                onValueChange={(v) => {
                  setRangeOption(v);
                  if (v !== "custom") setCustomMonths(v);
                }}
              />
              {rangeOption === "custom" && (
                <div className="flex items-center gap-1 text-xs text-muted">
                  <Input
                    type="number"
                    min={1}
                    max={36}
                    aria-label="Number of months"
                    value={customMonths}
                    onChange={(e) => setCustomMonths(e.target.value)}
                    className="h-8 w-16 bg-white px-2 text-center text-xs font-bold tabular-nums"
                  />
                  <span className="font-medium">mo</span>
                </div>
              )}
              <div className="inline-flex rounded-lg border border-line bg-canvas/75 p-0.5 text-xs">
                {(
                  [
                    ["area", "Area"],
                    ["bars", "Bars"],
                    ["count", "Count"],
                  ] as const
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setTrendMode(mode)}
                    className={cn(
                      "rounded-md px-2.5 py-1 font-semibold transition-all",
                      trendMode === mode ? "bg-white text-charcoal shadow-xs" : "text-muted hover:text-charcoal",
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          }
        >
          {/* Compact 3-stat summary bar */}
          <div className="mb-3 grid grid-cols-3 gap-2 rounded-xl border border-line/70 bg-canvas/45 p-2.5 text-center sm:text-left">
            <div className="px-1.5">
              <p className="flex items-center justify-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wide text-muted sm:justify-start">
                <span className="size-2 rounded-full bg-blue-700" /> {monthCount}M Ordered
              </p>
              <p className="mt-0.5 text-sm font-bold tabular-nums text-charcoal sm:text-base">
                {formatMoney(rangeOrdered)}
              </p>
            </div>
            <div className="border-x border-line/70 px-1.5">
              <p className="flex items-center justify-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wide text-muted sm:justify-start">
                <span className="size-2 rounded-full bg-success" /> {monthCount}M Received
              </p>
              <p className="mt-0.5 text-sm font-bold tabular-nums text-[#047857] sm:text-base">
                {formatMoney(rangeReceived)}
              </p>
            </div>
            <div className="px-1.5">
              <p className="text-[10.5px] font-semibold uppercase tracking-wide text-muted">Receipt Ratio</p>
              <p className="mt-0.5 text-sm font-bold tabular-nums text-charcoal sm:text-base">{fulfilmentRate}%</p>
            </div>
          </div>

          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              {trendMode === "area" ? (
                <AreaChart data={monthlyData} margin={{ left: 0, right: 12, top: 10, bottom: 0 }}>
                  <defs>
                    <linearGradient id="orderedAreaGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#1d4ed8" stopOpacity={0.38} />
                      <stop offset="100%" stopColor="#1d4ed8" stopOpacity={0.02} />
                    </linearGradient>
                    <linearGradient id="receivedAreaGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#059669" stopOpacity={0.34} />
                      <stop offset="100%" stopColor="#059669" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} stroke="#dfe6ec" strokeDasharray="3 3" />
                  <XAxis dataKey="month" tickFormatter={formatMonth} {...axisStyle} />
                  <YAxis tickFormatter={shortAxis} width={48} {...axisStyle} />
                  <Tooltip
                    content={<TrendTooltip mode="area" />}
                    cursor={{ stroke: "#8ba3b2", strokeWidth: 1, strokeDasharray: "4 4" }}
                  />
                  <Area
                    type="monotone"
                    dataKey="ordered"
                    name="Ordered"
                    stroke="#1d4ed8"
                    strokeWidth={2.75}
                    fill="url(#orderedAreaGrad)"
                    dot={{ r: 3.5, fill: "#1d4ed8", stroke: "#fff", strokeWidth: 2 }}
                    activeDot={{ r: 6, fill: "#1d4ed8", stroke: "#fff", strokeWidth: 2.5 }}
                    isAnimationActive={!reduced}
                  />
                  <Area
                    type="monotone"
                    dataKey="received"
                    name="Received"
                    stroke="#059669"
                    strokeWidth={2.75}
                    fill="url(#receivedAreaGrad)"
                    dot={{ r: 3.5, fill: "#059669", stroke: "#fff", strokeWidth: 2 }}
                    activeDot={{ r: 6, fill: "#059669", stroke: "#fff", strokeWidth: 2.5 }}
                    isAnimationActive={!reduced}
                  />
                </AreaChart>
              ) : trendMode === "bars" ? (
                <BarChart data={monthlyData} margin={{ left: 0, right: 12, top: 10, bottom: 0 }} barGap={6}>
                  <defs>
                    <linearGradient id="poBarGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#1d4ed8" stopOpacity={0.95} />
                      <stop offset="100%" stopColor="#e2a77c" stopOpacity={0.78} />
                    </linearGradient>
                    <linearGradient id="grnBarGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#059669" stopOpacity={0.95} />
                      <stop offset="100%" stopColor="#34d399" stopOpacity={0.78} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} stroke="#dfe6ec" strokeDasharray="3 3" />
                  <XAxis dataKey="month" tickFormatter={formatMonth} {...axisStyle} />
                  <YAxis tickFormatter={shortAxis} width={48} {...axisStyle} />
                  <Tooltip content={<TrendTooltip mode="bars" />} cursor={{ fill: "rgb(78 104 120 / 0.06)" }} />
                  <Bar
                    dataKey="ordered"
                    fill="url(#poBarGrad)"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={26}
                    isAnimationActive={!reduced}
                  />
                  <Bar
                    dataKey="received"
                    fill="url(#grnBarGrad)"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={26}
                    isAnimationActive={!reduced}
                  />
                </BarChart>
              ) : (
                <BarChart data={monthlyData} margin={{ left: 0, right: 12, top: 10, bottom: 0 }} barGap={6}>
                  <CartesianGrid vertical={false} stroke="#dfe6ec" strokeDasharray="3 3" />
                  <XAxis dataKey="month" tickFormatter={formatMonth} {...axisStyle} />
                  <YAxis allowDecimals={false} width={36} {...axisStyle} />
                  <Tooltip content={<TrendTooltip mode="count" />} cursor={{ fill: "rgb(78 104 120 / 0.06)" }} />
                  <Bar
                    dataKey="count"
                    fill="#1d4ed8"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={26}
                    isAnimationActive={!reduced}
                  />
                  <Bar
                    dataKey="receipts"
                    fill="#059669"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={26}
                    isAnimationActive={!reduced}
                  />
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
          <div className="mt-2.5 flex flex-wrap items-center justify-center gap-6 text-xs text-muted">
            {trendMode === "count" ? (
              <>
                <span className="flex items-center gap-1.5 font-medium">
                  <span className="size-2.5 rounded-full bg-blue-700" />
                  Purchase Orders
                </span>
                <span className="flex items-center gap-1.5 font-medium">
                  <span className="size-2.5 rounded-full bg-success" />
                  Goods Receipts
                </span>
              </>
            ) : (
              <>
                <span className="flex items-center gap-1.5 font-medium">
                  <span className="size-2.5 rounded-full bg-blue-700" />
                  Ordered Value (PO)
                </span>
                <span className="flex items-center gap-1.5 font-medium">
                  <span className="size-2.5 rounded-full bg-success" />
                  Received Value (GRN)
                </span>
              </>
            )}
          </div>
        </SectionCard>

        <SectionCard
          className="xl:col-span-4"
          icon={PieChartIcon}
          title="Order Status Mix"
          description="Distribution across all purchase orders"
        >
          <InteractiveDonut
            items={statusSlices}
            centerCaption="Orders"
            colorMap={STATUS_COLORS}
            label="Purchase order status breakdown"
          />
        </SectionCard>
      </div>

      {/* Row 2: Spend by Category (4) + Invoice Settlement (4) + Needs Attention (4) */}
      <div className="grid gap-4 xl:grid-cols-12">
        <SectionCard
          className="xl:col-span-4"
          icon={Layers}
          title="Spend by Category"
          description="Share of total approved purchase value"
        >
          <InteractiveDonut
            items={analytics.categories}
            money
            centerCaption="Total Spend"
            label="Purchase spend by material category"
          />
        </SectionCard>

        <SectionCard
          className="xl:col-span-4"
          icon={FileText}
          title="Invoice Payment Status"
          description="Recorded supplier invoices settlement"
          action={
            <Link href="/purchase/invoices" className="text-xs font-semibold text-copper-dark hover:underline">
              Invoices
            </Link>
          }
        >
          {paymentSlices.length === 0 ? (
            <EmptyState message="No supplier invoices recorded yet." />
          ) : (
            <div className="space-y-4">
              <InteractiveDonut
                items={paymentSlices}
                money
                centerCaption="Invoiced"
                colorMap={{ Paid: "#059669", Unpaid: "#dc2626" }}
                label="Supplier invoice payment split"
              />
              <div className="rounded-xl border border-line/80 bg-canvas/55 px-3.5 py-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-charcoal">
                    <CheckCircle2 className="size-3.5 text-success" /> Settlement rate
                  </span>
                  <span className="font-bold tabular-nums text-charcoal">{paidPct}%</span>
                </div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-line/85">
                  <div
                    className="h-full rounded-full bg-linear-to-r from-success to-[#34d399] transition-[width] duration-500"
                    style={{ width: `${paidPct}%` }}
                  />
                </div>
              </div>
            </div>
          )}
        </SectionCard>

        <SectionCard className="xl:col-span-4" icon={ClipboardList} title="Needs Attention" description="Open purchase actions waiting">
          <ActionList work={work} purchaseOnly />
        </SectionCard>
      </div>

      {/* Row 3: Top Suppliers Ranked Bars (6) + Top Purchased Materials Bar Chart (6) */}
      <div className="grid gap-4 xl:grid-cols-12">
        <SectionCard
          className="xl:col-span-6"
          icon={Users}
          title="Top Suppliers by Spend"
          description="Approved purchase value & share"
          action={
            <Link href="/reports" className="text-xs font-semibold text-copper-dark hover:underline">
              View report
            </Link>
          }
        >
          {supplierRows.length === 0 ? (
            <EmptyState message="No supplier purchases yet." />
          ) : (
            <div className="space-y-3">
              {supplierRows.map((sup, i) => {
                const share = supplierTotal > 0 ? Math.round((sup.value / supplierTotal) * 100) : 0;
                const barWidth = supplierRows[0].value > 0 ? Math.max(4, Math.round((sup.value / supplierRows[0].value) * 100)) : 0;
                return (
                  <div key={sup.name} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[12.5px]">
                      <span className="min-w-0 truncate font-semibold text-charcoal">
                        <span className="mr-2 font-mono text-[11px] font-bold text-muted">{i + 1}.</span>
                        {sup.name}
                      </span>
                      <span className="shrink-0 whitespace-nowrap tabular-nums">
                        <strong className="text-charcoal">{formatMoney(sup.value)}</strong>{" "}
                        <span className="text-[11px] text-muted">({share}%)</span>
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-canvas">
                        <div
                          className="h-full origin-left animate-grow rounded-full bg-linear-to-r from-graphite via-steel to-steel-light"
                          style={{ width: `${barWidth}%` }}
                        />
                      </div>
                      <span className="w-16 shrink-0 text-right text-[10.5px] text-muted tabular-nums">
                        {sup.orders} PO{sup.orders === 1 ? "" : "s"}
                        {sup.open > 0 ? ` · ${sup.open} open` : ""}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </SectionCard>

        <SectionCard
          className="xl:col-span-6"
          icon={TrendingUp}
          title="Top Purchased Materials"
          description="Highest order value items"
        >
          {topMaterials.length === 0 ? (
            <EmptyState message="No material purchases yet." />
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={topMaterials} layout="vertical" margin={{ left: 0, right: 16, top: 4, bottom: 4 }}>
                  <defs>
                    <linearGradient id="matBarGrad" x1="0" y1="0" x2="1" y2="0">
                      <stop offset="0%" stopColor="#9a5226" />
                      <stop offset="100%" stopColor="#e2a77c" />
                    </linearGradient>
                  </defs>
                  <CartesianGrid horizontal={false} stroke="#dfe6ec" strokeDasharray="3 3" />
                  <XAxis type="number" tickFormatter={shortAxis} {...axisStyle} />
                  <YAxis type="category" dataKey="name" width={150} interval={0} {...axisStyle} />
                  <Tooltip
                    {...tooltipStyle}
                    formatter={(v) => [formatMoney(Number(v)), "Total Ordered"]}
                    labelFormatter={(_, payload) => payload?.[0]?.payload?.fullName ?? ""}
                  />
                  <Bar
                    dataKey="value"
                    fill="url(#matBarGrad)"
                    radius={[0, 6, 6, 0]}
                    barSize={18}
                    isAnimationActive={!reduced}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </SectionCard>
      </div>

      {/* Row 4: Recent Purchase Activity */}
      <SectionCard icon={Activity} title="Recent Purchase Activity" description="Latest orders, receipts and invoices">
        <RecentActivity activities={recentActivity(data, masters, 6, true)} asOf={new Date()} />
      </SectionCard>
        </>
      )}

      <RequestMaterialModal erp={{ masters, data }} open={requestOpen} onClose={() => setRequestOpen(false)} />
    </div>
  );
}
