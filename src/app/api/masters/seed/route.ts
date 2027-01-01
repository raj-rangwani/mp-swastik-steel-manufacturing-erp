import { masterSeed } from "@/server/data/mock/masters.seed";
import type { ApiSuccess } from "@/types/api";
import type { MasterData } from "@/types/masters";

/** Initial master records, used to fill empty browser storage and to reset it. */
export async function GET() {
  const body: ApiSuccess<MasterData> = {
    success: true,
    data: masterSeed,
    meta: {
      generatedAt: "2026-01-05T04:30:00.000Z",
      dataSource: "sample",
      notice: "SAMPLE DATA. Fictional sample records, not company figures.",
    },
  };
  return Response.json(body);
}
