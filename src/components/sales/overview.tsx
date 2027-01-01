"use client";

/* Upgraded Sales & Orders Overview — matching the flagship Purchase Dashboard aesthetic. */
import Link from "next/link";
import { useMemo, useState } from "react";
import {
  Activity,
  BarChart3,
  BellRing,
  ClipboardList,
  FileText,
  MessageSquare,
  MessageSquarePlus,
  Package,
  PieChart as PieChartIcon,
  Route,
  TrendingUp,
  Truck,
  Users,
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
import { ErpGate, num, type Erp } from "@/components/ops/kit";
import { SectionCard } from "@/components/shared/section-card";
import { EmptyState } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { recentMonths } from "@/lib/date";
import { formatDate, formatMoney, formatMonth } from "@/lib/format";
import { cn } from "@/lib/utils";
import { round, sum } from "@/operations/core";
import { salesActivity, salesSummary, salesTotals, UPCOMING_DAYS, type SalesSummary } from "@/operations/fulfilment";
import { paths, SalesHeader, todayDate } from "./common";

const BRAND_PALETTE = ["#1d4ed8", "#d9700f", "#0d9488", "#7c3aed", "#ca8a04", "#db2777", "#0284c7", "#dc2626"];
const MONTH_PRESETS = ["3", "4", "6", "9", "12", "18", "24"] as const;
const shortAxis = (v: number) =>
  v >= 1e7 ? `${+(v / 1e7).toFixed(1)}Cr` : v >= 1e5 ? `${+(v / 1e5).toFixed(1)}L` : v >= 1000 ? `${+(v / 1000).toFixed(0)}k` : String(v);
const axisStyle = { tick: { fill: "#647480", fontSize: 11 }, tickLine: false, axisLine: false } as const;

type Slice = { name: string; value: number; color?: string };

interface MonthlySalesPoint {
  month: string;
  orders: number;
  quotes: number;
  orderCount: number;
  quoteCount: number;
}

/* ---------- Custom Dark Tooltip ---------- */

function SalesTrendTooltip({
  active,
  payload,
  label,
  mode,
}: {
  active?: boolean;
  payload?: { payload?: MonthlySalesPoint }[];
  label?: string;
  mode: "area" | "bars" | "count";
}) {
  if (!active || !payload?.length || !label) return null;
  const p = payload[0]?.payload;
  return (
    <div className="min-w-48 rounded-xl border border-line/90 bg-charcoal/95 px-3.5 py-2.5 text-xs text-white shadow-[0_14px_32px_-8px_rgb(19_29_38_/_0.45)] backdrop-blur-md">
      <p className="mb-2 border-b border-white/10 pb-1.5 text-[11px] font-bold uppercase tracking-wider text-copper-light">
        {formatMonth(label)}
      </p>
      {mode === "count" ? (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-white/75">
              <span className="size-2 rounded-full bg-emerald-400" /> Sales Orders
            </span>
            <span className="font-bold tabular-nums">{num(p?.orderCount ?? 0)}</span>
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-white/75">
              <span className="size-2 rounded-full bg-blue-400" /> Quotations
            </span>
            <span className="font-bold tabular-nums">{num(p?.quoteCount ?? 0)}</span>
          </div>
        </div>
      ) : (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-white/75">
              <span className="size-2 rounded-full bg-emerald-400" /> Orders Value
            </span>
            <span className="font-bold tabular-nums">{formatMoney(p?.orders ?? 0)}</span>
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-white/75">
              <span className="size-2 rounded-full bg-blue-400" /> Quoted Value
            </span>
            <span className="font-bold tabular-nums">{formatMoney(p?.quotes ?? 0)}</span>
          </div>
          {p && (
            <p className="mt-1.5 border-t border-white/10 pt-1.5 text-[10.5px] text-white/60">
              {num(p.orderCount)} order{p.orderCount === 1 ? "" : "s"} · {num(p.quoteCount)} quote{p.quoteCount === 1 ? "" : "s"}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

/* ---------- Interactive Donut ---------- */

function SalesDonut({
  items,
  money = false,
  centerCaption,
  label,
}: {
  items: Slice[];
  money?: boolean;
  centerCaption: string;
  label: string;
}) {
  const reduced = useReducedMotion();
  const [active, setActive] = useState<string | null>(null);
  if (items.length === 0) return <EmptyState message="No records yet." />;
  const total = sum(items, (i) => i.value);
  const focused = items.find((i) => i.name === active);
  const fmt = (v: number) => (money ? formatMoney(v) : num(v));
  const colorOf = (item: Slice, i: number) => item.color ?? BRAND_PALETTE[i % BRAND_PALETTE.length];

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="relative h-44 w-full max-w-[200px]" role="img" aria-label={label}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={items}
              dataKey="value"
              nameKey="name"
              innerRadius={54}
              outerRadius={80}
              paddingAngle={items.length > 1 ? 2 : 0}
              startAngle={90}
              endAngle={-270}
              stroke="#fff"
              strokeWidth={2}
              isAnimationActive={!reduced}
              onMouseEnter={(_, idx) => setActive(items[idx]?.name ?? null)}
              onMouseLeave={() => setActive(null)}
            >
              {items.map((item, i) => (
                <Cell
                  key={item.name}
                  fill={colorOf(item, i)}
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
            {focused ? focused.name : centerCaption}
          </span>
        </div>
      </div>

      <ul className="w-full divide-y divide-line/60 text-[12px]">
        {items.map((item, i) => {
          const pct = total > 0 ? Math.round((item.value / total) * 100) : 0;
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
              <span className="size-2.5 shrink-0 rounded-[3px]" style={{ backgroundColor: colorOf(item, i) }} />
              <span className="min-w-0 flex-1 truncate font-medium text-charcoal" title={item.name}>
                {item.name}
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

function SalesKpi({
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
          <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl transition-transform group-hover:scale-105", styles.icon)}>
            <Icon className="size-4" />
          </span>
        </div>
        <p className="mt-2 truncate text-[11.5px] text-muted">{hint}</p>
      </Card>
    </Link>
  );
}

/* ---------- Attention Builder ---------- */

type Item = { key: string; title: string; note: string; href: string; action: string; urgent?: boolean };

const dueText = (days: number) =>
  days < 0 ? `overdue by ${-days} day${days === -1 ? "" : "s"}` : days === 0 ? "due today" : `due in ${days} day${days === 1 ? "" : "s"}`;

function attention(summary: SalesSummary) {
  const groups: { label: string; items: Item[] }[] = [
    {
      label: "Upcoming delivery dates",
      items: summary.upcoming.map((p) => ({
        key: `due-${p.order.id}`,
        title: `${p.order.number} · ${p.order.customerName}`,
        note: `${formatDate(p.order.requiredDate)}, ${dueText(p.days)} · ${p.remaining} to deliver, ${p.available} available`,
        href: paths.order(p.order.id),
        action: "Open order",
        urgent: p.days < 0,
      })),
    },
    {
      label: "Orders awaiting production",
      items: summary.needProduction.map((p) => ({
        key: `make-${p.order.id}`,
        title: `${p.order.number} · ${p.order.customerName}`,
        note: `${p.toProduce} units short: ${p.lines.filter((l) => l.toProduce > 0).map((l) => l.line.productName).join(", ")}`,
        href: paths.order(p.order.id),
        action: "Plan production",
      })),
    },
    {
      label: "Production waiting for raw material",
      items: summary.materialShort.map((p) => ({
        key: `raw-${p.order.id}`,
        title: `${p.order.number} · ${p.order.customerName}`,
        note: "A linked work order cannot be fully issued from stock",
        href: paths.order(p.order.id),
        action: "See work orders",
      })),
    },
    {
      label: "Quotations awaiting customer response",
      items: summary.awaitingResponse.map((q) => ({
        key: q.id,
        title: `${q.number} · ${q.customerName}`,
        note: `Valid until ${formatDate(q.validUntil)}`,
        href: paths.quotation(q.id),
        action: "Record answer",
      })),
    },
  ];
  return groups.filter((g) => g.items.length > 0);
}

const STEPS = [
  { title: "Record the enquiry", note: "Who is asking, for what, and by when.", href: paths.newEnquiry, action: "New enquiry", icon: MessageSquarePlus },
  { title: "Send a quotation", note: "Specifications carry over; add the rates.", href: paths.newQuotation(), action: "New quotation", icon: FileText },
  { title: "Confirm the order", note: "From an accepted quotation, or directly.", href: paths.newOrder, action: "New sales order", icon: ClipboardList },
];

/* ---------- Main Overview ---------- */

function Overview({ data }: Erp) {
  const reduced = useReducedMotion();
  const today = useMemo(() => todayDate(), []);
  const [trendMode, setTrendMode] = useState<"area" | "bars" | "count">("area");
  const [rangeOption, setRangeOption] = useState<string>("6");
  const [customMonths, setCustomMonths] = useState<string>("6");
  const monthCount =
    rangeOption === "custom"
      ? Math.min(36, Math.max(1, Math.round(Number(customMonths) || 6)))
      : Number(rangeOption);

  const summary = salesSummary(data, today);
  const groups = attention(summary);

  const confirmedOrders = useMemo(
    () => data.salesOrders.filter((o) => o.status === "confirmed" || o.status === "closed"),
    [data],
  );
  const confirmedTotal = round(sum(confirmedOrders, (o) => salesTotals(o).grandTotal));
  const avgOrderValue = confirmedOrders.length > 0 ? round(confirmedTotal / confirmedOrders.length) : 0;
  const openQuotedValue = round(
    sum(
      data.quotations.filter((q) => q.status === "sent" || q.status === "draft"),
      (q) => salesTotals(q).grandTotal,
    ),
  );

  // Dynamic monthly trend
  const monthlyData: MonthlySalesPoint[] = useMemo(() => {
    const months = recentMonths(today, monthCount);
    return months.map((month) => {
      const mOrders = confirmedOrders.filter((o) => o.date.startsWith(month));
      const mQuotes = data.quotations.filter((q) => q.status !== "rejected" && q.status !== "revised" && q.date.startsWith(month));
      return {
        month,
        orders: round(sum(mOrders, (o) => salesTotals(o).grandTotal)),
        quotes: round(sum(mQuotes, (q) => salesTotals(q).grandTotal)),
        orderCount: mOrders.length,
        quoteCount: mQuotes.length,
      };
    });
  }, [today, monthCount, confirmedOrders, data]);

  const rangeOrdered = round(sum(monthlyData, (m) => m.orders));
  const rangeQuoted = round(sum(monthlyData, (m) => m.quotes));
  const conversionRate = rangeQuoted > 0 ? Math.min(100, Math.round((rangeOrdered / rangeQuoted) * 100)) : 0;

  // Pipeline mix donut
  const pipelineSlices: Slice[] = [
    ...(summary.totalEnquiries > 0 ? [{ name: "Enquiries", value: summary.totalEnquiries, color: "#0284c7" }] : []),
    ...(summary.pendingQuotations > 0 ? [{ name: "Quotations", value: summary.pendingQuotations, color: "#e08a0b" }] : []),
    ...(summary.confirmedOrders > 0 ? [{ name: "Confirmed Orders", value: summary.confirmedOrders, color: "#059669" }] : []),
    ...(summary.inProduction > 0 ? [{ name: "In Production", value: summary.inProduction, color: "#7c3aed" }] : []),
    ...(summary.readyForDispatch > 0 ? [{ name: "Ready to Dispatch", value: summary.readyForDispatch, color: "#0d9488" }] : []),
  ];

  // Product value mix (from confirmed orders + sent quotations)
  const productSlices: Slice[] = useMemo(() => {
    const map = new Map<string, number>();
    const source = confirmedOrders.length > 0 ? confirmedOrders : data.quotations.filter((q) => q.status !== "rejected" && q.status !== "revised");
    for (const doc of source) {
      for (const line of doc.lines) {
        const val = line.quantity * line.unitPrice * (1 - (line.discountPercent || 0) / 100) * (1 + (line.gstRate || 0) / 100);
        map.set(line.productName, (map.get(line.productName) ?? 0) + val);
      }
    }
    return [...map.entries()]
      .map(([name, value]) => ({ name, value: round(value) }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 6);
  }, [confirmedOrders, data.quotations]);

  // Customer value ranking
  const customerRanking = useMemo(() => {
    const map = new Map<string, { value: number; orders: number; quotes: number }>();
    for (const o of confirmedOrders) {
      const cur = map.get(o.customerName) ?? { value: 0, orders: 0, quotes: 0 };
      map.set(o.customerName, { value: cur.value + salesTotals(o).grandTotal, orders: cur.orders + 1, quotes: cur.quotes });
    }
    for (const q of data.quotations.filter((q) => q.status !== "rejected" && q.status !== "revised")) {
      const cur = map.get(q.customerName) ?? { value: 0, orders: 0, quotes: 0 };
      map.set(q.customerName, { value: cur.value + (confirmedOrders.some((o) => o.customerId === q.customerId) ? 0 : salesTotals(q).grandTotal), orders: cur.orders, quotes: cur.quotes + 1 });
    }
    return [...map.entries()]
      .map(([name, info]) => ({ name, value: round(info.value), orders: info.orders, quotes: info.quotes }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 6);
  }, [confirmedOrders, data.quotations]);

  const customerTotal = sum(customerRanking, (c) => c.value);

  // Delivery fulfilment progress
  const totalOrderedUnits = sum(summary.positions, (p) => p.ordered);
  const totalDispatchedUnits = sum(summary.positions, (p) => p.dispatched);
  const totalAvailableUnits = sum(summary.positions, (p) => p.available);
  const totalPendingUnits = sum(summary.positions, (p) => p.remaining);
  const dispatchedPct = totalOrderedUnits > 0 ? Math.min(100, Math.round((totalDispatchedUnits / totalOrderedUnits) * 100)) : 0;

  return (
    <div className="space-y-4">
      <SalesHeader
        tab="overview"
        description="Enquiries, quotations, order values, and fulfilment insights at a glance."
        actions={
          <div className="flex flex-wrap justify-end gap-2">
            <Button asChild variant="outline">
              <Link href={paths.newOrder}>
                <ClipboardList /> Direct order
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href={paths.newQuotation()}>
                <FileText /> New quotation
              </Link>
            </Button>
            <Button asChild>
              <Link href={paths.newEnquiry}>
                <MessageSquarePlus /> New enquiry
              </Link>
            </Button>
          </div>
        }
      />

      {/* 4 Upgraded KPI Cards */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <SalesKpi
          label="Confirmed Order Value"
          value={formatMoney(confirmedTotal)}
          hint={`${num(confirmedOrders.length)} order${confirmedOrders.length === 1 ? "" : "s"} · Avg ${formatMoney(avgOrderValue)}`}
          icon={TrendingUp}
          tone="copper"
          href={`${paths.newOrder.replace("/edit", "")}`}
        />
        <SalesKpi
          label="Pending Quotations"
          value={num(summary.pendingQuotations)}
          hint={`${formatMoney(openQuotedValue)} quoted value`}
          icon={FileText}
          tone="amber"
          href="/sales/quotations"
        />
        <SalesKpi
          label="Total Enquiries"
          value={num(summary.totalEnquiries)}
          hint={`${num(summary.newEnquiries)} new enquiry${summary.newEnquiries === 1 ? "" : "ies"}`}
          icon={MessageSquare}
          tone="steel"
          href="/sales/enquiries"
        />
        <SalesKpi
          label="Ready for Dispatch"
          value={num(summary.readyForDispatch)}
          hint={`${num(summary.inProduction)} in production · ${num(summary.readyInFull)} ready in full`}
          icon={Truck}
          tone="success"
          href="/dispatch/ready"
        />
      </div>

      {!summary.hasRecords && (
        <SectionCard icon={Route} title="Getting started" description="Three steps. Customers and products come from your masters.">
          <ol className="grid gap-3 md:grid-cols-3">
            {STEPS.map((step, i) => (
              <li key={step.title}>
                <Card className="flex h-full flex-col items-start gap-2 p-4">
                  <span className="grid size-9 place-items-center rounded-xl bg-copper/10 text-copper-dark">
                    <step.icon className="size-4" />
                  </span>
                  <p className="text-sm font-semibold">
                    {i + 1}. {step.title}
                  </p>
                  <p className="text-[13px] text-muted">{step.note}</p>
                  <Button asChild size="sm" variant="outline" className="mt-auto">
                    <Link href={step.href}>{step.action}</Link>
                  </Button>
                </Card>
              </li>
            ))}
          </ol>
        </SectionCard>
      )}

      {/* Row 1: Dual Area Trend Chart (8) + Sales Pipeline Mix Donut (4) */}
      <div className="grid gap-4 xl:grid-cols-12">
        <SectionCard
          className="xl:col-span-8"
          icon={BarChart3}
          title="Sales Orders & Quotations Trend"
          description={`Last ${monthCount} month${monthCount === 1 ? "" : "s"} · Confirmed orders vs quoted value`}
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
          {/* Compact 3-stat summary strip */}
          <div className="mb-3 grid grid-cols-3 gap-2 rounded-xl border border-line/70 bg-canvas/45 p-2.5 text-center sm:text-left">
            <div className="px-1.5">
              <p className="flex items-center justify-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wide text-muted sm:justify-start">
                <span className="size-2 rounded-full bg-emerald-600" /> {monthCount}M Orders
              </p>
              <p className="mt-0.5 text-sm font-bold tabular-nums text-charcoal sm:text-base">
                {formatMoney(rangeOrdered)}
              </p>
            </div>
            <div className="border-x border-line/70 px-1.5">
              <p className="flex items-center justify-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wide text-muted sm:justify-start">
                <span className="size-2 rounded-full bg-blue-700" /> {monthCount}M Quoted
              </p>
              <p className="mt-0.5 text-sm font-bold tabular-nums text-blue-800 sm:text-base">
                {formatMoney(rangeQuoted)}
              </p>
            </div>
            <div className="px-1.5">
              <p className="text-[10.5px] font-semibold uppercase tracking-wide text-muted">Order / Quote Ratio</p>
              <p className="mt-0.5 text-sm font-bold tabular-nums text-charcoal sm:text-base">{conversionRate}%</p>
            </div>
          </div>

          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              {trendMode === "area" ? (
                <AreaChart data={monthlyData} margin={{ left: 0, right: 12, top: 10, bottom: 0 }}>
                  <defs>
                    <linearGradient id="salesOrdGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#059669" stopOpacity={0.38} />
                      <stop offset="100%" stopColor="#059669" stopOpacity={0.02} />
                    </linearGradient>
                    <linearGradient id="salesQtGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#1d4ed8" stopOpacity={0.32} />
                      <stop offset="100%" stopColor="#1d4ed8" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} stroke="#dfe6ec" strokeDasharray="3 3" />
                  <XAxis dataKey="month" tickFormatter={formatMonth} {...axisStyle} />
                  <YAxis tickFormatter={shortAxis} width={48} {...axisStyle} />
                  <Tooltip content={<SalesTrendTooltip mode="area" />} cursor={{ stroke: "#8ba3b2", strokeWidth: 1, strokeDasharray: "4 4" }} />
                  <Area
                    type="monotone"
                    dataKey="orders"
                    stroke="#059669"
                    strokeWidth={2.75}
                    fill="url(#salesOrdGrad)"
                    dot={{ r: 3.5, fill: "#059669", stroke: "#fff", strokeWidth: 2 }}
                    activeDot={{ r: 6, fill: "#059669", stroke: "#fff", strokeWidth: 2.5 }}
                    isAnimationActive={!reduced}
                  />
                  <Area
                    type="monotone"
                    dataKey="quotes"
                    stroke="#1d4ed8"
                    strokeWidth={2.75}
                    fill="url(#salesQtGrad)"
                    dot={{ r: 3.5, fill: "#1d4ed8", stroke: "#fff", strokeWidth: 2 }}
                    activeDot={{ r: 6, fill: "#1d4ed8", stroke: "#fff", strokeWidth: 2.5 }}
                    isAnimationActive={!reduced}
                  />
                </AreaChart>
              ) : trendMode === "bars" ? (
                <BarChart data={monthlyData} margin={{ left: 0, right: 12, top: 10, bottom: 0 }} barGap={6}>
                  <defs>
                    <linearGradient id="soBarGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#059669" stopOpacity={0.95} />
                      <stop offset="100%" stopColor="#34d399" stopOpacity={0.78} />
                    </linearGradient>
                    <linearGradient id="qtBarGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#1d4ed8" stopOpacity={0.95} />
                      <stop offset="100%" stopColor="#3b82f6" stopOpacity={0.78} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} stroke="#dfe6ec" strokeDasharray="3 3" />
                  <XAxis dataKey="month" tickFormatter={formatMonth} {...axisStyle} />
                  <YAxis tickFormatter={shortAxis} width={48} {...axisStyle} />
                  <Tooltip content={<SalesTrendTooltip mode="bars" />} cursor={{ fill: "rgb(78 104 120 / 0.06)" }} />
                  <Bar dataKey="orders" fill="url(#soBarGrad)" radius={[6, 6, 0, 0]} maxBarSize={26} isAnimationActive={!reduced} />
                  <Bar dataKey="quotes" fill="url(#qtBarGrad)" radius={[6, 6, 0, 0]} maxBarSize={26} isAnimationActive={!reduced} />
                </BarChart>
              ) : (
                <BarChart data={monthlyData} margin={{ left: 0, right: 12, top: 10, bottom: 0 }} barGap={6}>
                  <CartesianGrid vertical={false} stroke="#dfe6ec" strokeDasharray="3 3" />
                  <XAxis dataKey="month" tickFormatter={formatMonth} {...axisStyle} />
                  <YAxis allowDecimals={false} width={36} {...axisStyle} />
                  <Tooltip content={<SalesTrendTooltip mode="count" />} cursor={{ fill: "rgb(78 104 120 / 0.06)" }} />
                  <Bar dataKey="orderCount" fill="#059669" radius={[6, 6, 0, 0]} maxBarSize={26} isAnimationActive={!reduced} />
                  <Bar dataKey="quoteCount" fill="#1d4ed8" radius={[6, 6, 0, 0]} maxBarSize={26} isAnimationActive={!reduced} />
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
          <div className="mt-2.5 flex flex-wrap items-center justify-center gap-6 text-xs text-muted">
            <span className="flex items-center gap-1.5 font-medium">
              <span className="size-2.5 rounded-full bg-emerald-600" />
              {trendMode === "count" ? "Sales Orders" : "Orders Value"}
            </span>
            <span className="flex items-center gap-1.5 font-medium">
              <span className="size-2.5 rounded-full bg-blue-700" />
              {trendMode === "count" ? "Quotations" : "Quoted Value"}
            </span>
          </div>
        </SectionCard>

        <SectionCard
          className="xl:col-span-4"
          icon={PieChartIcon}
          title="Sales Pipeline Mix"
          description="Live distribution across stages"
        >
          <SalesDonut items={pipelineSlices} centerCaption="Active Items" label="Sales pipeline breakdown" />
        </SectionCard>
      </div>

      {/* Row 2: Product Mix Donut (4) + Fulfilment Summary (4) + Needs Attention (4) */}
      <div className="grid gap-4 xl:grid-cols-12">
        <SectionCard
          className="xl:col-span-4"
          icon={Package}
          title="Value by Product"
          description={confirmedOrders.length > 0 ? "Confirmed orders breakdown" : "Active quotations breakdown"}
        >
          <SalesDonut items={productSlices} money centerCaption="Total Value" label="Sales value by product" />
        </SectionCard>

        <SectionCard
          className="xl:col-span-4"
          icon={Truck}
          title="Order Fulfilment"
          description="Dispatched vs remaining units"
          action={
            <Link href="/dispatch/ready" className="text-xs font-semibold text-copper-dark hover:underline">
              Dispatch
            </Link>
          }
        >
          {totalOrderedUnits === 0 ? (
            <EmptyState message="Confirm a sales order to track fulfilment." />
          ) : (
            <div className="space-y-4">
              <div className="rounded-xl border border-line/80 bg-canvas/55 p-3.5">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-xs font-semibold text-steel">Overall Completion</p>
                  <p className="text-xl font-bold tabular-nums text-charcoal">{dispatchedPct}%</p>
                </div>
                <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-line/85">
                  <div
                    className="h-full rounded-full bg-linear-to-r from-success to-[#34d399] transition-[width] duration-500"
                    style={{ width: `${dispatchedPct}%` }}
                  />
                </div>
                <p className="mt-1.5 text-[11.5px] text-muted">
                  <strong className="text-charcoal">{num(totalDispatchedUnits)}</strong> of {num(totalOrderedUnits)} ordered units dispatched
                </p>
              </div>
              <dl className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl border border-line/70 bg-white px-2.5 py-2.5">
                  <dt className="text-[10.5px] font-medium text-muted">Dispatched</dt>
                  <dd className="mt-0.5 text-base font-bold tabular-nums text-[#047857]">{num(totalDispatchedUnits)}</dd>
                </div>
                <div className="rounded-xl border border-line/70 bg-white px-2.5 py-2.5">
                  <dt className="text-[10.5px] font-medium text-muted">Ready Now</dt>
                  <dd className="mt-0.5 text-base font-bold tabular-nums text-copper-dark">{num(totalAvailableUnits)}</dd>
                </div>
                <div className="rounded-xl border border-line/70 bg-white px-2.5 py-2.5">
                  <dt className="text-[10.5px] font-medium text-muted">Remaining</dt>
                  <dd className="mt-0.5 text-base font-bold tabular-nums text-charcoal">{num(totalPendingUnits)}</dd>
                </div>
              </dl>
            </div>
          )}
        </SectionCard>

        <SectionCard
          className="xl:col-span-4"
          icon={BellRing}
          title="Needs Attention"
          description={`Deliveries within ${UPCOMING_DAYS} days & waiting quotes`}
        >
          {groups.length === 0 ? (
            <EmptyState message="Nothing needs attention." />
          ) : (
            <div className="space-y-3">
              {groups.map((group) => (
                <div key={group.label}>
                  <h3 className="text-[10.5px] font-bold uppercase tracking-wider text-muted">{group.label}</h3>
                  <ul className="mt-1 divide-y divide-line/65">
                    {group.items.slice(0, 4).map((item) => (
                      <li key={item.key} className="flex items-center justify-between gap-2 py-2">
                        <div className="min-w-0 text-[12.5px]">
                          <p className="truncate font-semibold text-charcoal">{item.title}</p>
                          <p className={cn("truncate text-[11px]", item.urgent ? "font-semibold text-critical-dark" : "text-muted")}>
                            {item.note}
                          </p>
                        </div>
                        <Button asChild size="sm" variant="outline" className="h-7 shrink-0 px-2.5 text-[11px]">
                          <Link href={item.href}>{item.action}</Link>
                        </Button>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      </div>

      {/* Row 3: Top Customers Ranked Bars (6) + Recent Sales Activity (6) */}
      <div className="grid gap-4 xl:grid-cols-12">
        <SectionCard
          className="xl:col-span-6"
          icon={Users}
          title="Top Customers by Value"
          description="Confirmed orders and active quotations"
        >
          {customerRanking.length === 0 ? (
            <EmptyState message="No customer sales records yet." />
          ) : (
            <div className="space-y-3">
              {customerRanking.map((cust, i) => {
                const share = customerTotal > 0 ? Math.round((cust.value / customerTotal) * 100) : 0;
                const barWidth = customerRanking[0].value > 0 ? Math.max(4, Math.round((cust.value / customerRanking[0].value) * 100)) : 0;
                return (
                  <div key={cust.name} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[12.5px]">
                      <span className="min-w-0 truncate font-semibold text-charcoal">
                        <span className="mr-2 font-mono text-[11px] font-bold text-muted">{i + 1}.</span>
                        {cust.name}
                      </span>
                      <span className="shrink-0 whitespace-nowrap tabular-nums">
                        <strong className="text-charcoal">{formatMoney(cust.value)}</strong>{" "}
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
                      <span className="w-20 shrink-0 text-right text-[10.5px] tabular-nums text-muted">
                        {cust.orders > 0 ? `${cust.orders} order${cust.orders === 1 ? "" : "s"}` : `${cust.quotes} quote${cust.quotes === 1 ? "" : "s"}`}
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
          icon={Activity}
          title="Recent Sales Activity"
          description="Latest enquiries, quotes, orders and dispatches"
        >
          <RecentActivity activities={salesActivity(data, 6)} asOf={new Date()} />
        </SectionCard>
      </div>
    </div>
  );
}

export const SalesOverview = () => <ErpGate>{(erp) => <Overview {...erp} />}</ErpGate>;
