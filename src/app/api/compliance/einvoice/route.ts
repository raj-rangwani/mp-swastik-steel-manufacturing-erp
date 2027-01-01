import { handleComplianceRequest } from "@/server/http/handle-compliance-request";

export async function POST(request: Request) {
  return handleComplianceRequest(request, (provider, payload) => provider.generateEinvoice(payload));
}
