import type { NextRequest } from "next/server";
import { toBusinessDate } from "@/lib/date";
import { handleDashboardRequest } from "@/server/http/handle-dashboard-request";
import { resolveDateRange } from "@/server/services/date-range";

export async function GET(request: NextRequest) {
  return handleDashboardRequest((service, now) => {
    const params = request.nextUrl.searchParams;
    const range = resolveDateRange(
      { range: params.get("range"), from: params.get("from"), to: params.get("to") },
      toBusinessDate(now),
    );
    return service.getSummary(range);
  });
}
