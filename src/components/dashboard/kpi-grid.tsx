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
  manufacturing,
  quality,
  sales,
  receivables,
}: {
  summary: DashboardSummary;
  production: ProductionOverview | undefined;
  /** Figures from recorded work orders; replaces the two sample production cards. */
  manufacturing?: { active: number; delayed: number; unitsInProduction: number; completedUnits: number; plannedUnits: number; stagePercents: number[] };
  /** Finished goods from quality inspection; replaces the sample finished goods card. */
  quality?: { available: number; productTypes: number; awaitingUnits: number };
  /** Sales records exist: order value and readiness replace the two sample sales cards. */
  sales?: { confirmedOrders: number; readyForDispatch: number; pendingQuantity: number };
  /** From sales invoices and receipts; replaces the sample receivable once there are sales records. */
  receivables?: { outstanding: number; invoices: number; overdue: number };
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
  const inProgress = manufacturing?.unitsInProduction ?? workInProgress.units;
  const planned = manufacturing?.plannedUnits ?? workInProgress.plannedUnits;
  const unitsDone = manufacturing?.completedUnits ?? planned - inProgress;
  const freeUnits = Math.max(finishedGoods.units - pendingDispatches.units, 0);

  // A sample receivable is never set against real order value.
  const outstandingShare =
    !sales && totalSales.value > 0 ? Math.round((customerOutstanding.value / totalSales.value) * 100) : null;

  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <KpiCard
        index={0}
        tone="commercial"
        sample={!sales}
        label={sales ? "Confirmed Order Value" : "Total Sales"}
        value={formatMoney(totalSales.value)}
        icon={IndianRupee}
        {...comparison(totalSales)}
        {...(sales && {
          caption: totalSales.changePercent === null ? "Orders incl. GST, not invoiced revenue" : "vs previous period · not invoiced revenue",
        })}
        visual={
          <Sparkline
            label={sales ? "Monthly confirmed order value over the last 12 months" : "Monthly sales over the last 12 months"}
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
        caption={`${rawMaterialStock.belowMinimumCount} of ${rawMaterialStock.materialCount} materials need reordering`}
        visual={
          <SplitBar
            label={`${healthyMaterials} materials sufficiently stocked, ${rawMaterialStock.belowMinimumCount} to reorder`}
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
        sample={!manufacturing}
        label="Active Production Orders"
        value={formatNumber(manufacturing?.active ?? activeProductionOrders.count)}
        unit="Orders"
        icon={Factory}
        caption={
          manufacturing
            ? `${manufacturing.delayed} past their required date · progress by stage`
            : `${activeProductionOrders.salesOrderCount} sales orders · progress by stage`
        }
        visual={
          (manufacturing || production) && (
            <ColumnStrip
              label="Completion of each production stage"
              color={TONES.production.color}
              percents={manufacturing?.stagePercents ?? production!.stages.map((stage) => stage.progressPercent)}
            />
          )
        }
      />
      <KpiCard
        index={4}
        tone="production"
        sample={!manufacturing}
        label="Work in Progress"
        value={formatNumber(inProgress)}
        unit="Units"
        icon={Hammer}
        caption={
          manufacturing
            ? `${formatNumber(unitsDone)} of ${formatNumber(planned)} units manufactured`
            : `${formatNumber(unitsDone)} of ${formatNumber(planned)} units past quality check`
        }
        visual={
          <SplitBar
            label={`${unitsDone} units finished, ${inProgress} in progress`}
            segments={[
              { value: unitsDone, color: TONES.production.color },
              { value: inProgress, color: "#d6dde1" },
            ]}
          />
        }
      />
      <KpiCard
        index={5}
        tone="fulfilment"
        sample={!quality}
        label="Finished Goods"
        value={formatNumber(quality?.available ?? finishedGoods.units)}
        unit="Units"
        icon={Package}
        caption={
          quality
            ? `${quality.productTypes} product type${quality.productTypes === 1 ? "" : "s"} · ${formatNumber(quality.awaitingUnits)} units awaiting inspection`
            : `${finishedGoods.lotCount} lots · ${formatNumber(pendingDispatches.units)} units awaiting dispatch`
        }
        visual={
          <SplitBar
            label={
              quality
                ? `${quality.available} units in stock, ${quality.awaitingUnits} awaiting inspection`
                : `${pendingDispatches.units} units awaiting dispatch, ${freeUnits} held for orders in production`
            }
            segments={[
              { value: quality?.available ?? pendingDispatches.units, color: TONES.fulfilment.color },
              { value: quality?.awaitingUnits ?? freeUnits, color: "#b5c9be" },
            ]}
          />
        }
      />
      {sales ? (
        <KpiCard
          index={6}
          tone="fulfilment"
          label="Orders Ready for Dispatch"
          value={formatNumber(sales.readyForDispatch)}
          unit="Orders"
          icon={Truck}
          caption={`of ${sales.confirmedOrders} to deliver · ${formatNumber(sales.pendingQuantity)} units pending`}
          visual={
            <SplitBar
              label={`${sales.readyForDispatch} of ${sales.confirmedOrders} orders to deliver have goods ready`}
              segments={[
                { value: sales.readyForDispatch, color: TONES.fulfilment.color },
                { value: Math.max(sales.confirmedOrders - sales.readyForDispatch, 0), color: "#b5c9be" },
              ]}
            />
          }
        />
      ) : (
        <KpiCard
          index={6}
          tone="fulfilment"
          sample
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
      )}
      {receivables ? (
        <KpiCard
          index={7}
          tone="receivable"
          label="Customer Outstanding"
          value={formatMoney(receivables.outstanding)}
          icon={WalletCards}
          caption={`Unpaid on ${receivables.invoices} invoice${receivables.invoices === 1 ? "" : "s"} · ${receivables.overdue} overdue`}
          visual={
            <SplitBar
              label={`${receivables.overdue} of ${receivables.invoices} unpaid invoices are overdue`}
              segments={[
                { value: receivables.overdue, color: TONES.receivable.color },
                { value: Math.max(receivables.invoices - receivables.overdue, 0), color: "#ecd6d3" },
              ]}
            />
          }
        />
      ) : (
      <KpiCard
        index={7}
        tone="receivable"
        sample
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
      )}
    </div>
  );
}
