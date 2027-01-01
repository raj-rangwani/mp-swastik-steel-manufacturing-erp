/**
 * Purchase and inventory records. Quantities on purchase documents are in the
 * material's purchase unit; ledger quantities are in its stock unit. Documents
 * keep a copy of names and units so history survives later master changes.
 */

import type { Actor } from "@/auth/types";
import type { ComplianceRecord, Payment, SalesInvoice } from "./billing";
import type { Bom, MaterialDoc, Routing, WorkOrder } from "./manufacturing";
import type { Checklist, FinishedMovement, Inspection } from "./quality";
import type { Dispatch } from "./dispatch";
import type { Enquiry, Quotation, SalesOrder } from "./sales";

/** `actor` is who saved the step; it is never rewritten when roles change later. */
type Entry = { at: string; action: string; by?: string; actor?: Actor };

export type DocBase = {
  id: string;
  number: string;
  /** Document date, `YYYY-MM-DD`. */
  date: string;
  createdAt: string;
  updatedAt: string;
  isSample: boolean;
  history: Entry[];
};

export type ItemRef = {
  materialId: string;
  materialCode: string;
  materialName: string;
  /** Purchase unit symbol. */
  unit: string;
  stockUnit: string;
  /** Stock units in one purchase unit. */
  factor: number;
};

export type Priority = "low" | "normal" | "high" | "urgent";

export type RequisitionLine = ItemRef & { id: string; quantity: number; warehouseId: string; reason: string };

export type Requisition = DocBase & {
  departmentId: string;
  requestedById: string;
  /** Signed-in user profile snapshot for role-based visibility ("My Material Requests"). */
  requesterUserId?: string;
  requesterName?: string;
  requesterRole?: string;
  assignedToRole?: string;
  /** Optional link to the Work Order that raised this shortage request. */
  workOrderId?: string;
  workOrderNumber?: string;
  requiredDate: string;
  priority: Priority;
  remarks: string;
  handlerRemarks?: string;
  /** Accepted using available stock without raising a Purchase Order. */
  stockAccepted?: boolean;
  /** Optional per-line quantity fulfilled directly from available stock (in line purchase unit). */
  stockFulfilledQty?: Record<string, number>;
  status: "draft" | "submitted" | "approved" | "rejected" | "closed";
  lines: RequisitionLine[];
};

export type OrderLine = ItemRef & {
  id: string;
  requisitionLineId?: string;
  description: string;
  grade: string;
  thickness: number | null;
  quantity: number;
  unitPrice: number;
  discountPercent: number;
  gstRate: number;
};

export type PurchaseOrder = DocBase & {
  supplierId: string;
  supplierName: string;
  contact: string;
  billingAddress: string;
  warehouseId: string;
  expectedDate: string;
  paymentTerms: string;
  deliveryTerms: string;
  requisitionId?: string;
  notes: string;
  otherCharges: number;
  /** IGST applies instead of CGST + SGST. */
  interState: boolean;
  status: "draft" | "pending_approval" | "approved" | "rejected" | "cancelled" | "closed";
  lines: OrderLine[];
};

export type GrnLine = ItemRef & {
  id: string;
  orderLineId: string;
  received: number;
  accepted: number;
  rejected: number;
  warehouseId: string;
  locationId: string;
  batchNumber: string;
  batchId?: string;
  condition: string;
  remarks: string;
};

export type Grn = DocBase & {
  orderId: string;
  supplierId: string;
  supplierName: string;
  receivedById: string;
  /** Supplier's delivery challan or lorry receipt reference. */
  attachment: string;
  notes: string;
  status: "draft" | "pending_inspection" | "confirmed" | "cancelled";
  lines: GrnLine[];
};

export type InvoiceLine = {
  materialId: string;
  materialName: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  gstRate: number;
};

/** `number` is the internal record number; `date` is the day it was recorded. */
export type Invoice = DocBase & {
  supplierId: string;
  supplierName: string;
  supplierInvoiceNumber: string;
  invoiceDate: string;
  orderId: string;
  grnIds: string[];
  lines: InvoiceLine[];
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
  otherCharges: number;
  total: number;
  dueDate: string;
  notes: string;
  paymentStatus: "unpaid" | "paid";
  status: "recorded" | "approved" | "cancelled";
  approvalNote?: string;
};

export type PurchaseReturn = DocBase &
  ItemRef & {
    supplierId: string;
    supplierName: string;
    grnId: string;
    grnLineId: string;
    warehouseId: string;
    locationId: string;
    batchId: string;
    quantity: number;
    reason: string;
    remarks: string;
    status: "draft" | "confirmed" | "cancelled";
  };

export type Adjustment = DocBase & {
  materialId: string;
  materialCode: string;
  materialName: string;
  unit: string;
  warehouseId: string;
  locationId: string;
  /** Empty when the increase starts a new batch. */
  batchId: string;
  systemQuantity: number;
  physicalQuantity: number;
  reason: string;
  remarks: string;
  status: "draft" | "confirmed" | "cancelled";
};

export type TransferLine = {
  id: string;
  materialId: string;
  materialCode: string;
  materialName: string;
  unit: string;
  batchId: string;
  quantity: number;
};

export type Transfer = DocBase & {
  fromWarehouseId: string;
  fromLocationId: string;
  toWarehouseId: string;
  toLocationId: string;
  remarks: string;
  status: "draft" | "submitted" | "confirmed" | "cancelled";
  lines: TransferLine[];
};

export type Batch = {
  id: string;
  number: string;
  materialId: string;
  supplierId: string;
  supplierName: string;
  grnId: string;
  grnNumber: string;
  receivedDate: string;
  unit: string;
  grade: string;
  thickness: number | null;
};

export type MovementType =
  | "opening"
  | "grn"
  | "purchase_return"
  | "adjustment_in"
  | "adjustment_out"
  | "transfer_out"
  | "transfer_in"
  | "material_issue"
  | "material_return"
  // Reserved for a later stage; nothing posts this yet.
  | "dispatch";

export type SourceType = "opening" | "grn" | "return" | "adjustment" | "transfer" | "material_issue" | "material_return";

/** One immutable ledger entry. `quantity` and `value` are signed. */
export type Movement = {
  seq: number;
  id: string;
  number: string;
  /** Posting date. */
  date: string;
  type: MovementType;
  materialId: string;
  warehouseId: string;
  locationId: string;
  batchId: string;
  quantity: number;
  value: number;
  unit: string;
  sourceType: SourceType;
  sourceId: string;
  sourceNumber: string;
  remarks: string;
  createdAt: string;
  isSample: boolean;
};

export type OperationsSettings = {
  companyName: string;
  companyAddress: string;
  companyGstin: string;
  companyState: string;
  gstRates: number[];
  /** Stock at or below this percentage of minimum stock is critical. */
  criticalPercent: number;
  allowOverReceipt: boolean;
  overReceiptPercent: number;
  /** Transport details that must be filled before a dispatch is confirmed. */
  dispatchRequired: string[];
  /** Registered business name, when it differs from the trading name. */
  legalName: string;
  companyCity: string;
  companyPincode: string;
  bankName: string;
  bankAccountName: string;
  bankAccountNumber: string;
  bankIfsc: string;
  bankBranch: string;
  invoiceTerms: string;
  /** Round the invoice total to the nearest rupee. */
  roundInvoice: boolean;
  /** Allow one invoice for several dispatches of an order to the same site. */
  combineDispatches: boolean;
  /** Depends on turnover, so the company has to say. */
  eInvoiceApplies: "unknown" | "yes" | "no";
  /** An e-way bill applies above these consignment values. */
  ewayInterLimit: number;
  ewayIntraLimit: number;
};

export type OperationsData = {
  requisitions: Requisition[];
  orders: PurchaseOrder[];
  receipts: Grn[];
  invoices: Invoice[];
  returns: PurchaseReturn[];
  adjustments: Adjustment[];
  transfers: Transfer[];
  batches: Batch[];
  movements: Movement[];
  boms: Bom[];
  routings: Routing[];
  workOrders: WorkOrder[];
  materialIssues: MaterialDoc[];
  materialReturns: MaterialDoc[];
  inspections: Inspection[];
  checklists: Checklist[];
  finishedMovements: FinishedMovement[];
  enquiries: Enquiry[];
  quotations: Quotation[];
  salesOrders: SalesOrder[];
  dispatches: Dispatch[];
  salesInvoices: SalesInvoice[];
  payments: Payment[];
  compliance: ComplianceRecord[];
  settings: OperationsSettings;
};
