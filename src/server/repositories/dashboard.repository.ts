import "server-only";
import type { DataSource } from "@/types/api";
import type {
  Activity,
  FinishedGoodsLot,
  Invoice,
  Material,
  Payment,
  ProductionOrder,
  PurchaseOrder,
  SalesOrder,
} from "@/types/domain";

/**
 * The data the dashboard needs. Implement this against a database to replace the
 * mock repository; services, API routes and UI stay unchanged.
 */
export interface DashboardRepository {
  readonly dataSource: DataSource;
  getSalesOrders(): Promise<SalesOrder[]>;
  getPurchaseOrders(): Promise<PurchaseOrder[]>;
  getMaterials(): Promise<Material[]>;
  getProductionOrders(): Promise<ProductionOrder[]>;
  getFinishedGoods(): Promise<FinishedGoodsLot[]>;
  getInvoices(): Promise<Invoice[]>;
  getPayments(): Promise<Payment[]>;
  getRecentActivities(limit: number): Promise<Activity[]>;
}
