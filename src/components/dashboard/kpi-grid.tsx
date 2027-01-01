import {
  Boxes,
  Factory,
  IndianRupee,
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

/**
 * 4 essential executive KPI cards in one balanced row.
 * Redundant boxes removed because they already live in dedicated sections below:
 * - Total Purchases → Sales Analytics
 * - Work in Progress & Finished Goods → Production Overview
 * - Orders Ready for Dispatch → Sales & Dispatch
 */
export function KpiGrid({
  summary,
  production,
  manufacturing,
  sales,
  receivables,
}: {
  summary: DashboardSummary;
  production: ProductionOverview | undefined;
  /** Figures from recorded work orders; replaces the sample production card. */
  manufacturing?: { active: number; delayed: number; unitsInProduction: number; completedUnits: number; plannedUnits: number; stagePercents: number[] };
  /** Kept for caller compatibility; displayed in Production Overview. */
  quality?: { available: number; productTypes: number; awaitingUnits: number };
  /** Sales records exist: order value replaces the sample sales card. */
  sales?: { confirmedOrders: number; readyForDispatch: number; pendingQuantity: number };
  /** From sales invoices and receipts; replaces the sample receivable once there are sales records. */
  receivables?: { outstanding: number; invoices: number; overdue: number };
}) {
  const {
    totalSales,
    rawMaterialStock,
    activeProductionOrders,
    workInProgress,
    customerOutstanding,
  } = summary.kpis;
  const healthyMaterials = rawMaterialStock.materialCount - rawMaterialStock.belowMinimumCount;
  const inProgress = manufacturing?.unitsInProduction ?? workInProgress.units;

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
        index={2}
        tone="production"
        sample={!manufacturing}
        label="Active Production Orders"
        value={formatNumber(manufacturing?.active ?? activeProductionOrders.count)}
        unit="Orders"
        icon={Factory}
        caption={
          manufacturing
            ? `${formatNumber(inProgress)} units WIP · ${manufacturing.delayed} delayed`
            : `${activeProductionOrders.salesOrderCount} sales orders · ${formatNumber(inProgress)} units WIP`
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
      {receivables ? (
        <KpiCard
          index={3}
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
          index={3}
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
