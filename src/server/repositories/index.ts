import "server-only";
import type { DashboardRepository } from "./dashboard.repository";
import { MockDashboardRepository } from "./mock-dashboard.repository";

/** The single place to swap in a database-backed repository. */
export function createDashboardRepository(now: Date): DashboardRepository {
  return new MockDashboardRepository(now);
}
