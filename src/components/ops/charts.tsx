"use client";

import { useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { EmptyState } from "@/components/shared/states";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { formatMoney, formatMonth } from "@/lib/format";
import type { Slice } from "@/operations/analytics";
import { cn } from "@/lib/utils";

const PALETTE = ["#202a33", "#b87345", "#566d7b", "#d6a17b", "#56866d", "#93a7b3", "#c18c46", "#b96b62"];
const axis = { tick: { fill: "#687781", fontSize: 11 }, tickLine: false, axisLine: false } as const;
const tooltip = {
  contentStyle: { borderRadius: 12, border: "1px solid #e2e6e9", fontSize: 12, boxShadow: "0 10px 24px -8px rgb(24 35 44 / 0.16)" },
  cursor: { fill: "rgb(86 109 123 / 0.07)" },
};
/** Axis ticks in thousands, lakhs or crores. */
const short = (v: number) => (v >= 1e7 ? `${+(v / 1e7).toFixed(1)}Cr` : v >= 1e5 ? `${+(v / 1e5).toFixed(1)}L` : v >= 1000 ? `${+(v / 1000).toFixed(0)}k` : String(v));

export function Donut({ items, total, money = true, label }: { items: Slice[]; total?: string; money?: boolean; label: string }) {
  const [active, setActive] = useState<string | null>(null);
  const reduced = useReducedMotion();
  if (items.length === 0) return <EmptyState message="No data yet." />;
  // Keep the legend readable: the smallest slices are grouped.
  const shown = items.length > 6 ? [...items.slice(0, 5), { name: "Others", value: items.slice(5).reduce((s, i) => s + i.value, 0) }] : items;
  const sumAll = shown.reduce((s, i) => s + i.value, 0);
  const format = (v: number) => (money ? formatMoney(v) : String(v));
  const focused = shown.find((i) => i.name === active);
  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row">
      <div className="relative size-44 shrink-0" role="img" aria-label={`${label}, listed alongside`}>
        <PieChart width={176} height={176}>
          <Pie
            data={shown}
            dataKey="value"
            nameKey="name"
            innerRadius={58}
            outerRadius={84}
            startAngle={90}
            endAngle={-270}
            stroke="#fff"
            strokeWidth={2}
            isAnimationActive={!reduced}
            onMouseEnter={(_, index) => setActive(shown[index]?.name ?? null)}
            onMouseLeave={() => setActive(null)}
          >
            {shown.map((item, i) => (
              <Cell key={item.name} fill={PALETTE[i % PALETTE.length]} fillOpacity={active && active !== item.name ? 0.3 : 1} />
            ))}
          </Pie>
        </PieChart>
        <div className="pointer-events-none absolute inset-0 grid place-content-center px-6 text-center">
          <span className="text-base font-semibold tabular-nums">{focused ? format(focused.value) : (total ?? format(sumAll))}</span>
          <span className="text-[10.5px] leading-tight text-muted">{focused?.name ?? "Total"}</span>
        </div>
      </div>
      <ul className="w-full min-w-0 text-[12.5px]">
        {shown.map((item, i) => (
          <li
            key={item.name}
            onMouseEnter={() => setActive(item.name)}
            onMouseLeave={() => setActive(null)}
            className={cn("flex items-center gap-2 border-t border-line/70 px-1 py-1.5 first:border-0", active === item.name && "bg-canvas")}
          >
            <span className="size-2.5 shrink-0 rounded-[3px]" style={{ background: PALETTE[i % PALETTE.length] }} />
            <span className="min-w-0 flex-1 truncate" title={item.name}>
              {item.name}
            </span>
            <span className="whitespace-nowrap font-semibold tabular-nums">{format(item.value)}</span>
            <span className="w-9 text-right tabular-nums text-muted">{Math.round((item.value / sumAll) * 100)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function MonthBars({ items }: { items: { month: string; value: number }[] }) {
  const reduced = useReducedMotion();
  return (
    <div className="h-60" role="img" aria-label={`Monthly purchase value: ${items.map((i) => `${formatMonth(i.month)} ${formatMoney(i.value)}`).join(", ")}`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={items} margin={{ left: 0, right: 8, top: 8 }}>
          <CartesianGrid vertical={false} stroke="#e2e6e9" />
          <XAxis dataKey="month" tickFormatter={formatMonth} {...axis} />
          <YAxis tickFormatter={short} width={44} {...axis} />
          <Tooltip {...tooltip} labelFormatter={(m) => formatMonth(String(m))} formatter={(v) => [formatMoney(Number(v)), "Purchases"]} />
          <Bar dataKey="value" fill="#b87345" radius={[5, 5, 0, 0]} maxBarSize={42} isAnimationActive={!reduced} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function MovementLines({ items }: { items: { month: string; in: number; out: number }[] }) {
  const reduced = useReducedMotion();
  return (
    <div>
      <div className="h-56" role="img" aria-label={`Monthly stock movement: ${items.map((i) => `${formatMonth(i.month)} in ${formatMoney(i.in)}, out ${formatMoney(i.out)}`).join("; ")}`}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={items} margin={{ left: 0, right: 12, top: 8 }}>
            <CartesianGrid vertical={false} stroke="#e2e6e9" />
            <XAxis dataKey="month" tickFormatter={formatMonth} {...axis} />
            <YAxis tickFormatter={short} width={44} {...axis} />
            <Tooltip {...tooltip} labelFormatter={(m) => formatMonth(String(m))} formatter={(v, name) => [formatMoney(Number(v)), name]} />
            <Line name="Stock in" dataKey="in" stroke="#b87345" strokeWidth={2.5} dot={{ r: 3 }} isAnimationActive={!reduced} />
            <Line name="Stock out" dataKey="out" stroke="#566d7b" strokeWidth={2.5} dot={{ r: 3 }} isAnimationActive={!reduced} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-2 flex justify-center gap-4 text-xs text-muted">
        {[["Stock in", "#b87345"], ["Stock out", "#566d7b"]].map(([name, color]) => (
          <span key={name} className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-[3px]" style={{ background: color }} />
            {name}
          </span>
        ))}
      </p>
    </div>
  );
}

export function RankBars({ items, label }: { items: Slice[]; label: string }) {
  const reduced = useReducedMotion();
  if (items.length === 0) return <EmptyState message="No data yet." />;
  return (
    <div style={{ height: items.length * 30 + 30 }} role="img" aria-label={`${label}: ${items.map((i) => `${i.name} ${formatMoney(i.value)}`).join(", ")}`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={items} layout="vertical" margin={{ left: 0, right: 16 }}>
          <XAxis type="number" tickFormatter={short} {...axis} />
          <YAxis type="category" dataKey="name" width={170} interval={0} {...axis} tickFormatter={(n: string) => (n.length > 27 ? `${n.slice(0, 26)}…` : n)} />
          <Tooltip {...tooltip} formatter={(v) => [formatMoney(Number(v)), "Value"]} />
          <Bar dataKey="value" fill="#566d7b" radius={[0, 5, 5, 0]} barSize={16} isAnimationActive={!reduced} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
