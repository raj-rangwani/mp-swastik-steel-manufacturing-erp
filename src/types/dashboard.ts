import type { Activity, ProductionStageId, SalesOrderStatus } from "./domain";

export const RANGE_PRESETS = [
  { id: "last30", label: "Last 30 days" },
  { id: "month", label: "This month" },
  { id: "quarter", label: "This quarter" },
  { id: "fy", label: "This financial year" },
  { id: "custom", label: "Custom range" },
] as const;

export type RangePreset = (typeof RANGE_PRESETS)[number]["id"];

export interface DateRange {
  preset: RangePreset;
  from: string;
  to: string;
}

export interface FlowMetric {
  value: number;
  previousValue: number;
  /** `null` when the previous period has no data to compare with. */
  changePercent: number | null;
}

export interface DashboardKpis {
  totalSales: FlowMetric;
  totalPurchases: FlowMetric;
  rawMaterialStock: { value: number; materialCount: number; belowMinimumCount: number };
  activeProductionOrders: { count: number; salesOrderCount: number };
  workInProgress: { units: number; plannedUnits: number };
  finishedGoods: { units: number; lotCount: number };
  pendingDispatches: { orders: number; units: number };
  customerOutstanding: { value: number; invoiceCount: number };
}

export interface SalesTrendPoint {
  /** `YYYY-MM` */
  month: string;
  sales: number;
  purchases: number;
  /** Three-month rolling average of sales. */
  revenueTrend: number;
  isPartial: boolean;
}

export interface OrderStatusCount {
  status: SalesOrderStatus;
  label: string;
  count: number;
  value: number;
}

export interface DashboardSummary {
  range: DateRange;
  kpis: DashboardKpis;
  salesTrend: SalesTrendPoint[];
  orderStatus: OrderStatusCount[];
}

export interface ProductionStageSummary {
  id: ProductionStageId;
  name: string;
  total: number;
  completed: number;
  pending: number;
  progressPercent: number;
}

export interface ProductionOverview {
  activeOrders: number;
  stages: ProductionStageSummary[];
}

export type StockStatus = "out" | "critical" | "low";

export interface InventoryAlert {
  materialCode: string;
  materialName: string;
  availableStock: number;
  minimumStock: number;
  /** Stock at or below this is Low Stock. Set only when it is above the minimum. */
  reorderLevel?: number;
  unit: string;
  status: StockStatus;
}

export interface InventoryOverview {
  alerts: InventoryAlert[];
  totalMaterials: number;
}

export interface ActivityFeed {
  activities: Activity[];
}
