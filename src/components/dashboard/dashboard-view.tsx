"use client";

import { useState } from "react";
import Link from "next/link";
import { Activity, BarChart3, Boxes, Factory, ListChecks, PieChart } from "lucide-react";
import { ApiContent, LoadingRows, Skeleton } from "@/components/shared/states";
import { SectionCard } from "@/components/shared/section-card";
import { Card } from "@/components/ui/card";
import { ActionList } from "@/components/ops/action-list";
import { StagePipeline } from "@/components/manufacturing/stage-pipeline";
import { ErpGate, type Erp } from "@/components/ops/kit";
import { useApi } from "@/hooks/use-api";
import { toBusinessDate } from "@/lib/date";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { billingActivity, billingSummary } from "@/operations/billing";
import { dispatchActivity, dispatchQuantity, dispatchSummary } from "@/operations/dispatch";
import { finishedSummary } from "@/operations/finished-goods";
import { salesActivity, salesSummary } from "@/operations/fulfilment";
import { manufacturingActivity, manufacturingSummary, stages } from "@/operations/manufacturing-selectors";
import { pendingWork, recentActivity } from "@/operations/selectors";
import type { DashboardSummary, ProductionOverview } from "@/types/dashboard";
import { DashboardHeader } from "./dashboard-header";
import { DateRangePicker, type RangeSelection } from "./date-range-picker";
import { InventoryAlerts } from "./inventory-alerts";
import { SampleChip } from "./kpi-card";
import { KpiGrid } from "./kpi-grid";
import { liveInventory, liveSummary } from "./live-data";
import { OrderStatus } from "./order-status";
import { ProductionPipeline } from "./production-pipeline";
import { QuickActions } from "./quick-actions";
import { RecentActivity } from "./recent-activity";
import { SalesAnalytics } from "./sales-analytics";
import { SalesSnapshot } from "./sales-snapshot";
import { WorkFlow } from "./work-flow";

function summaryUrl({ preset, from, to }: RangeSelection) {
  const params = new URLSearchParams({ range: preset });
  if (preset === "custom" && from && to) {
    params.set("from", from);
    params.set("to", to);
  }
  return `/api/dashboard/summary?${params}`;
}

const kpiSkeleton = (
  <div role="status" aria-label="Loading key metrics" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
    {Array.from({ length: 4 }, (_, index) => (
      <Card key={index} className="p-4">
        <Skeleton className="h-8 w-36" />
        <Skeleton className="mt-3 h-7 w-32" />
        <Skeleton className="mt-3 h-7 w-full" />
        <Skeleton className="mt-2 h-3 w-40" />
      </Card>
    ))}
  </div>
);

export function DashboardView() {
  return <ErpGate>{(erp) => <Dashboard {...erp} />}</ErpGate>;
}

function Dashboard({ data, masters }: Erp) {
  const [range, setRange] = useState<RangeSelection>({ preset: "last30" });
  const summary = useApi<DashboardSummary>(summaryUrl(range));
  const production = useApi<ProductionOverview>("/api/dashboard/production");
  const now = new Date();
  const today = toBusinessDate(now);
  // Sales and production figures from the API, with everything on record laid over them.
  const live = { ...summary, data: summary.data && liveSummary(summary.data, data, masters, today) };
  const inventory = liveInventory(data, masters);
  // Sample production figures give way to the work orders as soon as there is one.
  const orders = data.workOrders.filter((o) => !o.cancelled);
  const made = orders.length > 0;
  const manufacturing = manufacturingSummary(data, today);
  const pipeline = stages(data, today);
  const finished = finishedSummary(data, today);
  const qualityFigures: [string, number, string, string][] = [
    ["Pending Quality Inspection", manufacturing.awaitingUnits, "/manufacturing", "border-l-amber-500 text-amber-700"],
    ["Finished Goods Available", finished.available, "/manufacturing/finished-goods", "border-l-emerald-500 text-emerald-700"],
    ["Rework Pending", manufacturing.reworkUnits, "/manufacturing", "border-l-orange-500 text-orange-700"],
    ["Rejected Quantity", manufacturing.rejectedAtQc, "/manufacturing/reports", "border-l-red-500 text-red-700"],
  ];
  const sales = salesSummary(data, today);
  const sold = sales.hasRecords;
  const billing = billingSummary(data, today);
  const pending = pendingWork(data, masters);
  const activities = [...recentActivity(data, masters), ...manufacturingActivity(data, 8), ...salesActivity(data, 8), ...dispatchActivity(data, 8), ...billingActivity(data, 8)]
    .toSorted((a, b) => b.occurredAt.localeCompare(a.occurredAt))
    .slice(0, 8);

  return (
    <div className="space-y-5">
      <DashboardHeader updatedAt={summary.updatedAt} isRefreshing={summary.isLoading}>
        <DateRangePicker value={range} appliedRange={summary.data?.range} onChange={setRange} />
      </DashboardHeader>

      <QuickActions />

      <section aria-label="Key business metrics">
        <ApiContent state={live} loading={kpiSkeleton}>
          {(figures) => (
            <KpiGrid
              summary={figures}
              production={production.data}
              manufacturing={
                made
                  ? {
                      ...manufacturing,
                      plannedUnits: orders.reduce((total, o) => total + o.quantity, 0),
                      stagePercents: pipeline.map((s) => s.percent),
                    }
                  : undefined
              }
              quality={made ? { ...finished, awaitingUnits: manufacturing.awaitingUnits } : undefined}
              sales={sold ? sales : undefined}
              receivables={sold ? { outstanding: billing.outstanding, invoices: billing.pending.length, overdue: billing.overdue.length } : undefined}
            />
          )}
        </ApiContent>
      </section>

      <WorkFlow
        counts={{
          quotations: sales.pendingQuotations,
          orders: sales.confirmedOrders,
          receiving: pending.awaiting.length,
          production: manufacturing.active,
          delivery: sales.readyForDispatch,
          payments: billing.pending.length,
        }}
      />

      <div className="grid gap-5 xl:grid-cols-12">
        <SectionCard
          className="xl:col-span-8"
          icon={BarChart3}
          area="dashboard"
          title="Sales Analytics"
          description={sold ? "Confirmed order value and purchases from your records" : "Purchases and sales overview"}
        >
          <ApiContent state={live} loading={<LoadingRows rows={8} />}>
            {(figures) => <SalesAnalytics points={figures.salesTrend} orders={sold} />}
          </ApiContent>
        </SectionCard>
        {sold ? (
          <SectionCard className="xl:col-span-4" area="sales" icon={PieChart} title="Sales & Dispatch" description="Orders and deliveries now">
            <SalesSnapshot
              summary={sales}
              dispatches={dispatchSummary(data, today)
                .recent.slice(0, 3)
                .map((d) => ({ id: d.id, challan: d.challanNumber, customer: d.customerName, quantity: dispatchQuantity(d) }))}
            />
          </SectionCard>
        ) : (
          <SectionCard
            className="xl:col-span-4"
            icon={PieChart}
            title="Order Distribution"
            description="Open orders now; completed in the selected period"
            action={<SampleChip />}
          >
            <ApiContent state={summary}>{(figures) => <OrderStatus items={figures.orderStatus} />}</ApiContent>
          </SectionCard>
        )}

        <SectionCard
          className="xl:col-span-12"
          icon={Factory}
          area="manufacturing"
          title="Production Overview"
          action={made ? undefined : <SampleChip />}
          description={
            made
              ? `Units across ${manufacturing.active} active work orders`
              : production.data
                ? `Units across ${production.data.activeOrders} active production orders`
                : "Units across active production orders"
          }
        >
          {made ? (
            <>
              <StagePipeline stages={pipeline} />
              <dl className="mt-4 grid grid-cols-2 gap-2 border-t border-line pt-4 lg:grid-cols-4">
                {qualityFigures.map(([label, value, href, tone]) => (
                  <Link
                    key={label}
                    href={href}
                    className={cn("rounded-lg border border-l-4 border-line px-3 py-2 transition-shadow hover:shadow-card", tone)}
                  >
                    <dt className="text-xs text-muted">{label}</dt>
                    <dd className="text-lg font-bold tabular-nums">
                      {formatNumber(value)} <span className="text-xs font-medium text-muted">units</span>
                    </dd>
                  </Link>
                ))}
              </dl>
            </>
          ) : (
            <ApiContent state={production} loading={<LoadingRows rows={5} />}>
              {(figures) => <ProductionPipeline overview={figures} />}
            </ApiContent>
          )}
        </SectionCard>

        <SectionCard
          className="xl:col-span-7"
          icon={Boxes}
          area="purchase"
          title="Inventory Alerts"
          description={`${inventory.alerts.length} of ${inventory.totalMaterials} materials need reordering`}
        >
          <InventoryAlerts alerts={inventory.alerts} />
        </SectionCard>
        <div className="flex min-w-0 flex-col gap-5 xl:col-span-5">
          <SectionCard area="attention" icon={ListChecks} title="Needs Attention" description="Sales, purchase, stock and production work waiting">
            <ActionList work={pending} />
          </SectionCard>
          <SectionCard area="inventory" icon={Activity} title="Recent Activities" description="Latest sales, purchase, stock and production entries">
            <RecentActivity activities={activities} asOf={now} />
          </SectionCard>
        </div>
      </div>

    </div>
  );
}
