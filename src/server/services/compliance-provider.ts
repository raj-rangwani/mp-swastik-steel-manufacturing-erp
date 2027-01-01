import "server-only";
import type { ComplianceResponse } from "@/types/billing";

/**
 * The seam for an authorised GST service (a GSP or ASP, or the NIC API). No
 * adapter is installed, so nothing is submitted anywhere and no IRN or e-way
 * bill number can come into existence.
 *
 * To connect one: implement this interface in a server-only module, read its
 * credentials from environment variables there, and return it from
 * `complianceProvider`. A method must resolve only with what the service
 * actually returned, and throw with the service's message otherwise.
 */
export interface ComplianceProvider {
  name: string;
  generateEinvoice(payload: unknown): Promise<ComplianceResponse>;
  generateEwayBill(payload: unknown): Promise<ComplianceResponse>;
}

export const complianceProvider = (): ComplianceProvider | null => null;

export const NOT_CONFIGURED = "No authorised GST service is connected, so nothing was submitted. The data stays prepared.";
