import {
  Boxes,
  Factory,
  Hammer,
  IndianRupee,
  Package,
  ShoppingCart,
  Truck,
  WalletCards,
} from "lucide-react";
import { formatMoney, formatNumber } from "@/lib/format";
import type { DashboardSummary, FlowMetric, ProductionOverview } from "@/types/dashboard";
import { KpiCard, TONES } from "./kpi-card";
import { ColumnStrip, Sparkline, SplitBar } from "./micro-charts";

function comparison(metric: FlowMetric) {
  return metric.changePercent === null
    ? { caption: "No earlier data to compare" }
    : { change: { percent: metric.changePercent }, caption: "vs previous period · 12-month trend" };
}

export function KpiGrid({
  summary,
  production,
}: {
  summary: DashboardSummary;
  production: ProductionOverview | undefined;
}) {
  const {
    totalSales,
    totalPurchases,
    rawMaterialStock,
    activeProductionOrders,
    workInProgress,
    finishedGoods,
    pendingDispatches,
    customerOutstanding,
  } = summary.kpis;
  const statusCount = (status: string) => summary.orderStatus.find((item) => item.status === status)?.count ?? 0;
  const healthyMaterials = rawMaterialStock.materialCount - rawMaterialStock.belowMinimumCount;
  const unitsDone = workInProgress.plannedUnits - workInProgress.units;
  const freeUnits = Math.max(finishedGoods.units - pendingDispatches.units, 0);

  const outstandingShare =
    totalSales.value > 0 ? Math.round((customerOutstanding.value / totalSales.value) * 100) : null;

  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <KpiCard
        index={0}
        tone="commercial"
        label="Total Sales"
        value={formatMoney(totalSales.value)}
        icon={IndianRupee}
        {...comparison(totalSales)}
        visual={
          <Sparkline
            label="Monthly sales over the last 12 months"
            color={TONES.commercial.color}
            values={summary.salesTrend.map((point) => point.sales)}
          />
        }
      />
      <KpiCard
        index={1}
        tone="commercial"
        label="Total Purchases"
        value={formatMoney(totalPurchases.value)}
        icon={ShoppingCart}
        {...comparison(totalPurchases)}
        visual={
          <Sparkline
            label="Monthly purchases over the last 12 months"
            color={TONES.production.color}
            values={summary.salesTrend.map((point) => point.purchases)}
          />
        }
      />
      <KpiCard
        index={2}
        tone="stock"
        label="Raw Material Stock Value"
        value={formatMoney(rawMaterialStock.value)}
        icon={Boxes}
        caption={`${rawMaterialStock.belowMinimumCount} of ${rawMaterialStock.materialCount} materials below minimum`}
        visual={
          <SplitBar
            label={`${healthyMaterials} materials at or above minimum, ${rawMaterialStock.belowMinimumCount} below`}
            segments={[
              { value: healthyMaterials, color: "#93a7b3" },
              { value: rawMaterialStock.belowMinimumCount, color: TONES.stock.color },
            ]}
          />
        }
      />
      <KpiCard
        index={3}
        tone="production"
        label="Active Production Orders"
        value={formatNumber(activeProductionOrders.count)}
        unit="Orders"
        icon={Factory}
        caption={`${activeProductionOrders.salesOrderCount} sales orders · progress by stage`}
        visual={
          production && (
            <ColumnStrip
              label="Completion of each of the eight production stages"
              color={TONES.production.color}
              percents={production.stages.map((stage) => stage.progressPercent)}
            />
          )
        }
      />
      <KpiCard
        index={4}
        tone="production"
        label="Work in Progress"
        value={formatNumber(workInProgress.units)}
        unit="Units"
        icon={Hammer}
        caption={`${formatNumber(unitsDone)} of ${formatNumber(workInProgress.plannedUnits)} units past quality check`}
        visual={
          <SplitBar
            label={`${unitsDone} units finished, ${workInProgress.units} in progress`}
            segments={[
              { value: unitsDone, color: TONES.production.color },
              { value: workInProgress.units, color: "#d6dde1" },
            ]}
          />
        }
      />
      <KpiCard
        index={5}
        tone="fulfilment"
        label="Finished Goods"
        value={formatNumber(finishedGoods.units)}
        unit="Units"
        icon={Package}
        caption={`${finishedGoods.lotCount} lots · ${formatNumber(pendingDispatches.units)} units awaiting dispatch`}
        visual={
          <SplitBar
            label={`${pendingDispatches.units} units awaiting dispatch, ${freeUnits} held for orders in production`}
            segments={[
              { value: pendingDispatches.units, color: TONES.fulfilment.color },
              { value: freeUnits, color: "#b5c9be" },
            ]}
          />
        }
      />
      <KpiCard
        index={6}
        tone="fulfilment"
        label="Pending Dispatches"
        value={formatNumber(pendingDispatches.orders)}
        unit="Orders"
        icon={Truck}
        caption={`${statusCount("ready_for_dispatch")} ready · ${statusCount("partially_dispatched")} partly dispatched`}
        visual={
          <SplitBar
            label="Ready for dispatch against partially dispatched orders"
            segments={[
              { value: statusCount("ready_for_dispatch"), color: TONES.fulfilment.color },
              { value: statusCount("partially_dispatched"), color: "#b5c9be" },
            ]}
          />
        }
      />
      <KpiCard
        index={7}
        tone="receivable"
        label="Customer Outstanding"
        value={formatMoney(customerOutstanding.value)}
        icon={WalletCards}
        caption={
          `Unpaid on ${customerOutstanding.invoiceCount} invoices` +
          (outstandingShare === null ? "" : ` · ${outstandingShare}% of period sales`)
        }
        visual={
          outstandingShare !== null && (
            <SplitBar
              label={`Outstanding equals ${outstandingShare}% of sales in the selected period`}
              segments={[
                { value: Math.min(outstandingShare, 100), color: TONES.receivable.color },
                { value: Math.max(100 - outstandingShare, 0), color: "#ecd6d3" },
              ]}
            />
          )
        }
      />
    </div>
  );
}
