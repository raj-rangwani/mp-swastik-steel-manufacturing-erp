import "server-only";
import { connection } from "next/server";
import { createDashboardRepository } from "@/server/repositories";
import { DashboardService } from "@/server/services/dashboard.service";
import { ValidationError } from "@/server/services/errors";
import type { ApiFailure, ApiMeta, ApiSuccess, DataSource } from "@/types/api";

function buildMeta(now: Date, dataSource: DataSource): ApiMeta {
  return {
    generatedAt: now.toISOString(),
    dataSource,
    ...(dataSource === "sample" && { notice: "SAMPLE DATA. Fictional sample records, not company figures." }),
  };
}

/** Shared wrapper giving every dashboard endpoint the same JSON envelope and error handling. */
export async function handleDashboardRequest<T>(
  run: (service: DashboardService, now: Date) => Promise<T>,
): Promise<Response> {
  // Render per request rather than at build time. Must stay outside the try block.
  await connection();
  const now = new Date();
  let dataSource: DataSource = "sample";

  try {
    const repository = createDashboardRepository(now);
    dataSource = repository.dataSource;
    const data = await run(new DashboardService(repository, now), now);
    return Response.json({ success: true, data, meta: buildMeta(now, dataSource) } satisfies ApiSuccess<T>);
  } catch (error) {
    const isValidation = error instanceof ValidationError;
    if (!isValidation) console.error("Dashboard API error:", error);
    const body: ApiFailure = {
      success: false,
      error: isValidation
        ? { code: "INVALID_REQUEST", message: error.message }
        : { code: "INTERNAL_ERROR", message: "Something went wrong while loading dashboard data." },
      meta: buildMeta(now, dataSource),
    };
    return Response.json(body, { status: isValidation ? 400 : 500 });
  }
}
