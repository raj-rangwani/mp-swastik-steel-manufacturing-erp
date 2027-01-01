/**
 * Purchase and inventory records. Quantities on purchase documents are in the
 * material's purchase unit; ledger quantities are in its stock unit. Documents
 * keep a copy of names and units so history survives later master changes.
 */

type Entry = { at: string; action: string; by?: string };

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
  requiredDate: string;
  priority: Priority;
  remarks: string;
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
  // Reserved for later stages; nothing posts these yet.
  | "material_issue"
  | "dispatch";

export type SourceType = "opening" | "grn" | "return" | "adjustment" | "transfer";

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
  settings: OperationsSettings;
};
