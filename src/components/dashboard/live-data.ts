/*
 * The parts of the dashboard that come from the stored records. Purchases, stock
 * and activity use the same selectors as the Purchase and Inventory pages, so
 * the figures cannot drift apart. Sales figures replace the sample ones served
 * by `/api/dashboard/*` as soon as there is a sales record. "Sales" here is
 * the value of confirmed orders; nothing is invoiced yet.
 */
import { previousPeriod } from "@/server/services/date-range";
import { pendingWork, purchasedBetween, monthlyPurchases } from "@/operations/selectors";
import { stockRows } from "@/operations/stock";
import { orderValueBetween } from "@/operations/fulfilment";
import { round, sum } from "@/operations/core";
import type { DashboardSummary, InventoryOverview } from "@/types/dashboard";
import type { MasterData } from "@/types/masters";
import type { OperationsData } from "@/types/operations";

export function liveSummary(sample: DashboardSummary, data: OperationsData, masters: MasterData, today: string): DashboardSummary {
  const value = purchasedBetween(data, sample.range.from, sample.range.to);
  const before = previousPeriod(sample.range);
  const previousValue = purchasedBetween(data, before.from, before.to);
  const stock = stockRows(data, masters).filter((row) => row.material.status === "active");
  const byMonth = new Map(monthlyPurchases(data, today, sample.salesTrend.length).map((m) => [m.month, m.value]));

  const sold = data.enquiries.length + data.quotations.length + data.salesOrders.length > 0;
  const ordered = orderValueBetween(data, sample.range.from, sample.range.to);
  const orderedBefore = orderValueBetween(data, before.from, before.to);
  const trend = sample.salesTrend.map((point) => ({ ...point, purchases: byMonth.get(point.month) ?? 0 }));
  if (sold) {
    const monthly = trend.map((point) => orderValueBetween(data, `${point.month}-01`, `${point.month}-31`));
    trend.forEach((point, i) => {
      const window = monthly.slice(Math.max(i - 2, 0), i + 1);
      point.sales = monthly[i];
      point.revenueTrend = round(window.reduce((total, v) => total + v, 0) / window.length);
    });
  }

  return {
    ...sample,
    kpis: {
      ...sample.kpis,
      ...(sold && {
        totalSales: {
          value: ordered,
          previousValue: orderedBefore,
          changePercent: orderedBefore > 0 ? ((ordered - orderedBefore) / orderedBefore) * 100 : null,
        },
      }),
      totalPurchases: {
        value,
        previousValue,
        changePercent: previousValue > 0 ? ((value - previousValue) / previousValue) * 100 : null,
      },
      rawMaterialStock: {
        value: round(sum(stock, (row) => row.value)),
        materialCount: stock.length,
        belowMinimumCount: stock.filter((row) => row.status !== "in").length,
      },
    },
    salesTrend: trend,
  };
}

const URGENCY = { out: 0, critical: 1, low: 2 };

export function liveInventory(data: OperationsData, masters: MasterData): InventoryOverview {
  const alerts = pendingWork(data, masters).lowStock.flatMap((row) =>
    row.status === "in"
      ? []
      : [
          {
            materialCode: row.material.code,
            materialName: row.material.name,
            availableStock: row.available,
            minimumStock: Number(row.material.minimumStock) || 0,
            // Shown so that "Low Stock" above the minimum explains itself.
            reorderLevel:
              (Number(row.material.reorderLevel) || 0) > (Number(row.material.minimumStock) || 0) ? Number(row.material.reorderLevel) : undefined,
            unit: masters.units.find((u) => u.id === row.material.stockUnitId)?.symbol ?? "",
            status: row.status,
          },
        ],
  );
  return {
    alerts: alerts.toSorted((a, b) => URGENCY[a.status] - URGENCY[b.status]),
    totalMaterials: masters.materials.filter((m) => m.status === "active").length,
  };
}
