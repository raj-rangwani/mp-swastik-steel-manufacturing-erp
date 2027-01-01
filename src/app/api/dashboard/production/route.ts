import { handleDashboardRequest } from "@/server/http/handle-dashboard-request";

export async function GET() {
  return handleDashboardRequest((service) => service.getProductionOverview());
}
