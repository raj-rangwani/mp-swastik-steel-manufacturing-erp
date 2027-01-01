"use client";

import { useState } from "react";
import { Activity, BarChart3, Boxes, Factory, PieChart } from "lucide-react";
import { ApiContent, LoadingRows, Skeleton } from "@/components/shared/states";
import { SectionCard } from "@/components/shared/section-card";
import { Card } from "@/components/ui/card";
import { useApi } from "@/hooks/use-api";
import type {
  ActivityFeed,
  DashboardSummary,
  InventoryOverview,
  ProductionOverview,
} from "@/types/dashboard";
import { DashboardHeader } from "./dashboard-header";
import { DateRangePicker, type RangeSelection } from "./date-range-picker";
import { InventoryAlerts } from "./inventory-alerts";
import { KpiGrid } from "./kpi-grid";
import { OrderStatus } from "./order-status";
import { ProductionPipeline } from "./production-pipeline";
import { QuickActions } from "./quick-actions";
import { RecentActivity } from "./recent-activity";
import { SalesAnalytics } from "./sales-analytics";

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
    {Array.from({ length: 8 }, (_, index) => (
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
  const [range, setRange] = useState<RangeSelection>({ preset: "last30" });
  const summary = useApi<DashboardSummary>(summaryUrl(range));
  const production = useApi<ProductionOverview>("/api/dashboard/production");
  const inventory = useApi<InventoryOverview>("/api/dashboard/inventory");
  const activity = useApi<ActivityFeed>("/api/dashboard/activity");

  return (
    <div className="space-y-5">
      <DashboardHeader updatedAt={summary.updatedAt} isRefreshing={summary.isLoading}>
        <DateRangePicker value={range} appliedRange={summary.data?.range} onChange={setRange} />
      </DashboardHeader>

      <QuickActions />

      <section aria-label="Key business metrics">
        <ApiContent state={summary} loading={kpiSkeleton}>
          {(data) => <KpiGrid summary={data} production={production.data} />}
        </ApiContent>
      </section>

      <div className="grid gap-5 xl:grid-cols-12">
        <SectionCard
          className="xl:col-span-8"
          icon={BarChart3}
          title="Sales Analytics"
          description="Monthly sales, purchases and revenue trend"
        >
          <ApiContent state={summary} loading={<LoadingRows rows={8} />}>
            {(data) => <SalesAnalytics points={data.salesTrend} />}
          </ApiContent>
        </SectionCard>
        <SectionCard
          className="xl:col-span-4"
          icon={PieChart}
          title="Order Distribution"
          description="Open orders now; completed in the selected period"
        >
          <ApiContent state={summary}>{(data) => <OrderStatus items={data.orderStatus} />}</ApiContent>
        </SectionCard>

        <SectionCard
          className="xl:col-span-12"
          icon={Factory}
          title="Production Overview"
          description={
            production.data
              ? `Units across ${production.data.activeOrders} active production orders`
              : "Units across active production orders"
          }
        >
          <ApiContent state={production} loading={<LoadingRows rows={5} />}>
            {(data) => <ProductionPipeline overview={data} />}
          </ApiContent>
        </SectionCard>

        <SectionCard
          className="xl:col-span-7"
          icon={Boxes}
          title="Inventory Alerts"
          description={
            inventory.data
              ? `${inventory.data.alerts.length} of ${inventory.data.totalMaterials} materials below minimum stock`
              : "Materials below minimum stock"
          }
        >
          <ApiContent state={inventory}>{(data) => <InventoryAlerts alerts={data.alerts} />}</ApiContent>
        </SectionCard>
        <SectionCard
          className="xl:col-span-5"
          icon={Activity}
          title="Recent Activities"
          description="Latest across departments"
        >
          <ApiContent state={activity} loading={<LoadingRows rows={8} />}>
            {(data) => <RecentActivity activities={data.activities} asOf={activity.updatedAt ?? new Date(0)} />}
          </ApiContent>
        </SectionCard>
      </div>

      <p className="pb-2 text-center text-xs text-muted">
        Sample data · All customers, suppliers, quantities and amounts are fictional and do not represent company
        figures.
      </p>
    </div>
  );
}
