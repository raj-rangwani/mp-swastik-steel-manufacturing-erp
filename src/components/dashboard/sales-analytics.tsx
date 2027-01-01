"use client";

import { useId, useState } from "react";
import { BarChart3, Table2 } from "lucide-react";
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { EmptyState } from "@/components/shared/states";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { formatMoney, formatMonth, formatRupees } from "@/lib/format";
import type { SalesTrendPoint } from "@/types/dashboard";

const SERIES = [
  { key: "sales", label: "Sales", color: "#059669" },
  { key: "purchases", label: "Purchases", color: "#1d4ed8" },
  { key: "revenueTrend", label: "Revenue trend", color: "#d9700f" },
] as const;

const PERIODS = [3, 6, 12] as const;

const axisTick = { fill: "#687781", fontSize: 11.5 };
const toLakhs = (value: number) => `₹${(value / 100_000).toFixed(1)}L`;

/** What the two sales series are called when they come from confirmed orders. */
const ORDER_LABELS: Record<string, string> = { sales: "Order value", revenueTrend: "Order trend" };

function ChartTooltip({ active, payload, orders }: { active?: boolean; payload?: readonly { payload?: unknown }[]; orders?: boolean }) {
  const point = payload?.[0]?.payload as SalesTrendPoint | undefined;
  if (!active || !point) return null;
  return (
    <div className="min-w-56 overflow-hidden rounded-xl border border-line bg-white text-xs shadow-lift">
      <p className="bg-graphite px-3 py-2 font-semibold text-white">
        {formatMonth(point.month)}
        {point.isPartial && <span className="font-normal text-white/60"> · month to date</span>}
      </p>
      <div className="px-3 py-2">
        {SERIES.map((series) => (
          <p key={series.key} className="flex items-center gap-2 py-0.5">
            <span className="h-3 w-1 rounded-full" style={{ background: series.color }} />
            <span className="text-muted">{(orders && ORDER_LABELS[series.key]) || series.label}</span>
            <span className="ml-auto pl-4 font-semibold tabular-nums">{formatMoney(point[series.key])}</span>
          </p>
        ))}
      </div>
    </div>
  );
}

export function SalesAnalytics({ points, orders = false }: { points: SalesTrendPoint[]; orders?: boolean }) {
  const salesName = orders ? "Order value" : "Sales";
  const trendName = orders ? "Order trend" : "Revenue trend";
  const [months, setMonths] = useState<number>(12);
  const [view, setView] = useState<"chart" | "table">("chart");
  const reducedMotion = useReducedMotion();
  const id = useId();
  const visible = points.slice(-months);

  if (visible.every((point) => point.sales === 0 && point.purchases === 0)) {
    return <EmptyState message="No sales or purchases recorded for these months." />;
  }

  const total = (key: "sales" | "purchases") => visible.reduce((sum, point) => sum + point[key], 0);
  const headline = [
    { label: `${salesName}, ${months} months`, value: total("sales"), color: SERIES[0].color },
    { label: `Purchases, ${months} months`, value: total("purchases"), color: SERIES[1].color },
    { label: `Latest ${trendName.toLowerCase()}`, value: visible[visible.length - 1].revenueTrend, color: SERIES[2].color },
  ];
  const animation = { isAnimationActive: !reducedMotion, animationDuration: 600 };

  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-wrap items-start justify-between gap-3">
        {/* The headline figures double as the legend. */}
        <dl className="flex flex-wrap gap-x-7 gap-y-2">
          {headline.map((item) => (
            <div key={item.label}>
              <dt className="flex items-center gap-1.5 text-xs text-muted">
                <span className="size-2 rounded-sm" style={{ background: item.color }} />
                {item.label}
              </dt>
              <dd className="text-lg font-semibold tracking-tight tabular-nums text-charcoal">
                {formatMoney(item.value)}
              </dd>
            </div>
          ))}
        </dl>
        <div className="flex gap-2">
          <SegmentedControl
            label="Time filter"
            options={PERIODS.map((period) => ({ value: period as number, label: `${period}M` }))}
            value={months}
            onChange={setMonths}
          />
          <SegmentedControl
            label="View"
            options={[
              { value: "chart", label: "Chart", icon: <BarChart3 /> },
              { value: "table", label: "Table", icon: <Table2 /> },
            ]}
            value={view}
            onChange={setView}
          />
        </div>
      </div>

      {view === "chart" ? (
        <div className="relative mt-4 min-h-72 flex-1">
          {/* Absolute fill lets the plot take whatever height the grid row gives. */}
          <div className="absolute inset-0">
            <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 600, height: 288 }}>
              <ComposedChart data={visible} margin={{ top: 20, right: 8, bottom: 0, left: 0 }} barGap={3}>
                <defs>
                  {SERIES.slice(0, 2).map((series) => (
                    <linearGradient key={series.key} id={`${id}-${series.key}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={series.color} />
                      <stop offset="100%" stopColor={series.color} stopOpacity={0.72} />
                    </linearGradient>
                  ))}
                  <linearGradient id={`${id}-trend`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#d9700f" stopOpacity={0.09} />
                    <stop offset="100%" stopColor="#d9700f" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke="#e9edef" strokeDasharray="3 4" />
                <XAxis
                  dataKey="month"
                  tickFormatter={formatMonth}
                  tick={axisTick}
                  tickMargin={8}
                  tickLine={false}
                  stroke="#cfd6da"
                />
                <YAxis
                  tickFormatter={(value: number) => `₹${value / 100_000}L`}
                  tick={axisTick}
                  tickLine={false}
                  axisLine={false}
                  width={48}
                />
                <Tooltip content={(props) => <ChartTooltip {...props} orders={orders} />} cursor={{ fill: "#202a33", fillOpacity: 0.04 }} />
                <Area
                  dataKey="revenueTrend"
                  type="monotone"
                  stroke="none"
                  fill={`url(#${id}-trend)`}
                  activeDot={false}
                  {...animation}
                />
                {SERIES.slice(0, 2).map((series) => (
                  <Bar
                    key={series.key}
                    dataKey={series.key}
                    fill={`url(#${id}-${series.key})`}
                    radius={[4, 4, 0, 0]}
                    maxBarSize={20}
                    {...animation}
                  >
                    {/* Only the latest sales bar is labelled, to keep the plot uncluttered. */}
                    {series.key === "sales" && (
                      <LabelList
                        dataKey="sales"
                        content={({ x, y, width, value, index }) =>
                          index === visible.length - 1 ? (
                            <text
                              x={Number(x) + Number(width) / 2}
                              y={Number(y) - 7}
                              textAnchor="middle"
                              className="fill-ink text-[11px] font-semibold"
                            >
                              {toLakhs(Number(value))}
                            </text>
                          ) : null
                        }
                      />
                    )}
                  </Bar>
                ))}
                <Area
                  dataKey="revenueTrend"
                  type="monotone"
                  stroke="#d9700f"
                  strokeWidth={2.25}
                  fill="none"
                  dot={{ r: 2.5, fill: "#fff", stroke: "#d9700f", strokeWidth: 1.5 }}
                  activeDot={{ r: 4.5, fill: "#d9700f", stroke: "#fff", strokeWidth: 2 }}
                  {...animation}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
      ) : (
        <div className="mt-4 max-h-80 overflow-auto rounded-lg border border-line">
          <table className="w-full min-w-md text-[13px]">
            <thead className="sticky top-0 bg-canvas text-muted">
              <tr className="eyebrow">
                <th className="px-3 py-2 text-left">Month</th>
                <th className="px-3 py-2 text-right">{salesName}</th>
                <th className="px-3 py-2 text-right">Purchases</th>
                <th className="px-3 py-2 text-right">{trendName}</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {visible.map((point) => (
                <tr key={point.month} className="border-t border-line hover:bg-canvas/60">
                  <td className="px-3 py-1.5 font-medium">
                    {formatMonth(point.month)}
                    {point.isPartial && " (to date)"}
                  </td>
                  {SERIES.map((series) => (
                    <td key={series.key} className="px-3 py-1.5 text-right">
                      {formatRupees(point[series.key])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-3 text-xs text-muted">
        {trendName} is the 3-month average of {salesName.toLowerCase()}. The latest month shows figures to date.
        {orders && " Order value is confirmed orders including GST, not invoiced revenue."}
      </p>
    </div>
  );
}
