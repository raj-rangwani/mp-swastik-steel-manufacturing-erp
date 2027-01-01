import { connection } from "next/server";
import { toBusinessDate } from "@/lib/date";
import { buildOperationsSeed } from "@/server/data/mock/operations.seed";
import type { ApiSuccess } from "@/types/api";
import type { OperationsData } from "@/types/operations";

/** Sample transactions dated relative to today, used to fill empty browser storage. */
export async function GET() {
  await connection();
  const now = new Date();
  const body: ApiSuccess<OperationsData> = {
    success: true,
    data: buildOperationsSeed(toBusinessDate(now)),
    meta: { generatedAt: now.toISOString(), dataSource: "sample", notice: "SAMPLE DATA. Fictional transactions, not company figures." },
  };
  return Response.json(body);
}
