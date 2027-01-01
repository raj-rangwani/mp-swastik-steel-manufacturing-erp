import "server-only";
import { complianceProvider, NOT_CONFIGURED, type ComplianceProvider } from "@/server/services/compliance-provider";
import type { ApiFailure, ApiMeta, ApiSuccess } from "@/types/api";
import type { ComplianceResponse } from "@/types/billing";

const meta = (): ApiMeta => ({ generatedAt: new Date().toISOString(), dataSource: "sample" });

const failure = (status: number, code: string, message: string) =>
  Response.json({ success: false, error: { code, message }, meta: meta() } satisfies ApiFailure, { status });

/**
 * Passes a prepared document to the connected service. The documents come in the
 * request, since they are stored in the browser. Sign-in and access control
 * must be added before a real provider is connected.
 */
export async function handleComplianceRequest(request: Request, submit: (provider: ComplianceProvider, payload: unknown) => Promise<ComplianceResponse>) {
  const provider = complianceProvider();
  if (!provider) return failure(503, "NOT_CONFIGURED", NOT_CONFIGURED);
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return failure(400, "INVALID_REQUEST", "The request was not readable.");
  }
  try {
    const data = await submit(provider, payload);
    return Response.json({ success: true, data, meta: meta() } satisfies ApiSuccess<ComplianceResponse>);
  } catch (error) {
    console.error("GST service error:", error);
    return failure(502, "SERVICE_ERROR", error instanceof Error ? error.message : "The GST service did not accept the request.");
  }
}
