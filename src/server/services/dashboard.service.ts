import "server-only";
import { isWithin, recentMonths, toBusinessDate } from "@/lib/date";
import type { DashboardRepository } from "@/server/repositories/dashboard.repository";
import type {
  ActivityFeed,
  DashboardSummary,
  DateRange,
  FlowMetric,
  InventoryOverview,
  OrderStatusCount,
  ProductionOverview,
  SalesTrendPoint,
  StockStatus,
} from "@/types/dashboard";
import {
  PRODUCTION_STAGES,
  type Material,
  type PurchaseOrder,
  type SalesOrder,
  type SalesOrderStatus,
} from "@/types/domain";
import { previousPeriod } from "./date-range";

const ORDER_STATUS_LABELS: Record<SalesOrderStatus, string> = {
  new: "New Orders",
  confirmed: "Confirmed Orders",
  in_production: "In Production",
  ready_for_dispatch: "Ready for Dispatch",
  partially_dispatched: "Partially Dispatched",
  completed: "Completed Orders",
};

/** Stock at or below this share of the minimum is critical. */
const CRITICAL_STOCK_RATIO = 0.5;
const TREND_MONTHS = 12;
const TREND_AVERAGE_WINDOW = 3;

const sum = <T>(items: T[], value: (item: T) => number) =>
  items.reduce((total, item) => total + value(item), 0);

function stockStatus(material: Material): StockStatus | null {
  if (material.availableStock >= material.minimumStock) return null;
  return material.availableStock <= material.minimumStock * CRITICAL_STOCK_RATIO ? "critical" : "low";
}

function flowMetric(orders: (SalesOrder | PurchaseOrder)[], range: DateRange): FlowMetric {
  const totalBetween = (from: string, to: string) =>
    sum(orders.filter((order) => isWithin(order.orderDate, from, to)), (order) => order.value);
  const previous = previousPeriod(range);
  const value = totalBetween(range.from, range.to);
  const previousValue = totalBetween(previous.from, previous.to);
  return {
    value,
    previousValue,
    changePercent: previousValue === 0 ? null : ((value - previousValue) / previousValue) * 100,
  };
}

function salesTrend(sales: SalesOrder[], purchases: PurchaseOrder[], today: string): SalesTrendPoint[] {
  const months = recentMonths(today, TREND_MONTHS + TREND_AVERAGE_WINDOW - 1);
  const totalIn = (orders: (SalesOrder | PurchaseOrder)[], month: string) =>
    sum(orders.filter((order) => order.orderDate.startsWith(month)), (order) => order.value);
  const monthlySales = months.map((month) => totalIn(sales, month));

  return months.slice(TREND_AVERAGE_WINDOW - 1).map((month, index) => {
    const window = monthlySales.slice(index, index + TREND_AVERAGE_WINDOW);
    return {
      month,
      sales: monthlySales[index + TREND_AVERAGE_WINDOW - 1],
      purchases: totalIn(purchases, month),
      revenueTrend: Math.round(sum(window, (value) => value) / window.length),
      isPartial: today.startsWith(month),
    };
  });
}

export class DashboardService {
  constructor(
    private readonly repository: DashboardRepository,
    private readonly now: Date,
  ) {}

  async getSummary(range: DateRange): Promise<DashboardSummary> {
    const [sales, purchases, materials, workOrders, lots, invoices, payments] = await Promise.all([
      this.repository.getSalesOrders(),
      this.repository.getPurchaseOrders(),
      this.repository.getMaterials(),
      this.repository.getProductionOrders(),
      this.repository.getFinishedGoods(),
      this.repository.getInvoices(),
      this.repository.getPayments(),
    ]);

    const activeWorkOrders = workOrders.filter((order) => order.status === "active");
    const stockedLots = lots.filter((lot) => lot.producedQuantity > lot.dispatchedQuantity);
    const pending = sales.filter(
      (order) => order.status === "ready_for_dispatch" || order.status === "partially_dispatched",
    );
    const pendingOrderNos = new Set(pending.map((order) => order.orderNo));
    const balances = invoices
      .map((invoice) => {
        const paid = payments.filter((payment) => payment.invoiceNo === invoice.invoiceNo);
        return invoice.amount - sum(paid, (payment) => payment.amount);
      })
      .filter((balance) => balance > 0);
    const unitsInStock = (lot: (typeof lots)[number]) => lot.producedQuantity - lot.dispatchedQuantity;

    const orderStatus = (Object.keys(ORDER_STATUS_LABELS) as SalesOrderStatus[]).map(
      (status): OrderStatusCount => {
        // Open statuses are current; completed orders are limited to the selected period.
        const matching = sales.filter(
          (order) =>
            order.status === status &&
            (status !== "completed" || isWithin(order.orderDate, range.from, range.to)),
        );
        return {
          status,
          label: ORDER_STATUS_LABELS[status],
          count: matching.length,
          value: sum(matching, (order) => order.value),
        };
      },
    );

    return {
      range,
      kpis: {
        totalSales: flowMetric(sales, range),
        totalPurchases: flowMetric(purchases, range),
        rawMaterialStock: {
          value: sum(materials, (item) => item.availableStock * item.unitRate),
          materialCount: materials.length,
          belowMinimumCount: materials.filter((item) => stockStatus(item)).length,
        },
        activeProductionOrders: {
          count: activeWorkOrders.length,
          salesOrderCount: new Set(activeWorkOrders.map((order) => order.salesOrderNo)).size,
        },
        workInProgress: {
          units: sum(activeWorkOrders, (order) => order.quantity - order.stageCompleted.quality_check),
          plannedUnits: sum(activeWorkOrders, (order) => order.quantity),
        },
        finishedGoods: { units: sum(stockedLots, unitsInStock), lotCount: stockedLots.length },
        pendingDispatches: {
          orders: pending.length,
          units: sum(stockedLots.filter((lot) => pendingOrderNos.has(lot.salesOrderNo)), unitsInStock),
        },
        customerOutstanding: {
          value: sum(balances, (balance) => balance),
          invoiceCount: balances.length,
        },
      },
      salesTrend: salesTrend(sales, purchases, toBusinessDate(this.now)),
      orderStatus,
    };
  }

  async getProductionOverview(): Promise<ProductionOverview> {
    const active = (await this.repository.getProductionOrders()).filter((order) => order.status === "active");
    const total = sum(active, (order) => order.quantity);

    return {
      activeOrders: active.length,
      stages: PRODUCTION_STAGES.map(({ id, name }) => {
        const completed = sum(active, (order) => order.stageCompleted[id]);
        return {
          id,
          name,
          total,
          completed,
          pending: total - completed,
          progressPercent: total === 0 ? 0 : Math.round((completed / total) * 100),
        };
      }),
    };
  }

  async getInventoryOverview(): Promise<InventoryOverview> {
    const materials = await this.repository.getMaterials();
    const alerts = materials
      .flatMap((material) => {
        const status = stockStatus(material);
        if (!status) return [];
        return [{
          materialCode: material.code,
          materialName: material.name,
          availableStock: material.availableStock,
          minimumStock: material.minimumStock,
          unit: material.unit,
          status,
        }];
      })
      // Most depleted first.
      .sort((a, b) => a.availableStock / a.minimumStock - b.availableStock / b.minimumStock);

    return { alerts, totalMaterials: materials.length };
  }

  async getActivityFeed(limit: number): Promise<ActivityFeed> {
    return { activities: await this.repository.getRecentActivities(limit) };
  }
}
