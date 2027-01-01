"use client";

import { useState } from "react";
import { Cell, Pie, PieChart } from "recharts";
import { EmptyState } from "@/components/shared/states";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { OrderStatusCount } from "@/types/dashboard";
import type { SalesOrderStatus } from "@/types/domain";

/** Copper for orders still to start, graphite and steel on the floor and at dispatch, green when done. */
const COLORS: Record<SalesOrderStatus, string> = {
  new: "#d6a17b",
  confirmed: "#b87345",
  in_production: "#202a33",
  ready_for_dispatch: "#566d7b",
  partially_dispatched: "#93a7b3",
  completed: "#56866d",
};

export function OrderStatus({ items }: { items: OrderStatusCount[] }) {
  const [active, setActive] = useState<SalesOrderStatus | null>(null);
  const reducedMotion = useReducedMotion();
  const total = items.reduce((sum, item) => sum + item.count, 0);
  if (total === 0) return <EmptyState message="No orders to show." />;

  const share = (item: OrderStatusCount) => Math.round((item.count / total) * 100);
  const focused = items.find((item) => item.status === active);

  return (
    <div className="flex h-full flex-col justify-between gap-4">
      <div className="relative mx-auto size-48" role="img" aria-label={`${total} orders by status, listed below`}>
        <PieChart width={192} height={192}>
          <Pie
            data={items}
            dataKey="count"
            nameKey="label"
            innerRadius={66}
            outerRadius={92}
            startAngle={90}
            endAngle={-270}
            stroke="#fff"
            strokeWidth={2}
            isAnimationActive={!reducedMotion}
            animationDuration={700}
            onMouseEnter={(_, index) => setActive(items.filter((item) => item.count > 0)[index]?.status ?? null)}
            onMouseLeave={() => setActive(null)}
          >
            {items.map((item) => (
              <Cell
                key={item.status}
                fill={COLORS[item.status]}
                fillOpacity={active && active !== item.status ? 0.3 : 1}
              />
            ))}
          </Pie>
        </PieChart>
        <div className="pointer-events-none absolute inset-0 grid place-content-center text-center">
          <span className="text-3xl font-semibold leading-none tracking-tight tabular-nums text-charcoal">
            {focused ? focused.count : total}
          </span>
          <span className="mx-auto mt-1 max-w-24 text-[11px] leading-tight text-muted">
            {focused ? focused.label : "Total orders"}
          </span>
        </div>
      </div>

      <table className="w-full text-[12.5px]">
        <thead className="sr-only">
          <tr>
            <th>Status</th>
            <th>Orders</th>
            <th>Share</th>
            <th>Value</th>
          </tr>
        </thead>
        <tbody className="tabular-nums">
          {items.map((item) => (
            <tr
              key={item.status}
              onMouseEnter={() => setActive(item.status)}
              onMouseLeave={() => setActive(null)}
              className={cn("border-t border-line/70 transition-colors", active === item.status && "bg-canvas")}
            >
              <th scope="row" className="py-1.5 text-left font-medium">
                <span className="flex items-center gap-2">
                  <span className="size-2.5 shrink-0 rounded-[3px]" style={{ background: COLORS[item.status] }} />
                  {item.label}
                </span>
              </th>
              <td className="py-1.5 pl-2 text-right font-semibold">{item.count}</td>
              <td className="py-1.5 pl-2 text-right text-muted">{share(item)}%</td>
              <td className="whitespace-nowrap py-1.5 pl-2 text-right text-muted">{formatMoney(item.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
