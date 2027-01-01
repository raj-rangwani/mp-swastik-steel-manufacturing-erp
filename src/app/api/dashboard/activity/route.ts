import { handleDashboardRequest } from "@/server/http/handle-dashboard-request";

const ACTIVITY_LIMIT = 8;

export async function GET() {
  return handleDashboardRequest((service) => service.getActivityFeed(ACTIVITY_LIMIT));
}
