import "server-only";
import { buildMockDataset, type MockDataset } from "@/server/data/mock/dataset";
import type { DashboardRepository } from "./dashboard.repository";

export class MockDashboardRepository implements DashboardRepository {
  readonly dataSource = "sample" as const;
  private readonly data: MockDataset;

  constructor(now: Date) {
    this.data = buildMockDataset(now);
  }

  async getSalesOrders() {
    return this.data.salesOrders;
  }

  async getPurchaseOrders() {
    return this.data.purchaseOrders;
  }

  async getMaterials() {
    return this.data.materials;
  }

  async getProductionOrders() {
    return this.data.productionOrders;
  }

  async getFinishedGoods() {
    return this.data.finishedGoods;
  }

  async getInvoices() {
    return this.data.invoices;
  }

  async getPayments() {
    return this.data.payments;
  }

  async getRecentActivities(limit: number) {
    return [...this.data.activities]
      .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
      .slice(0, limit);
  }
}
