/**
 * Shared TypeScript contracts for printable ERP documents.
 * No business data, addresses, GSTINs, or figures are hardcoded in these components;
 * every value is supplied by the caller through props.
 */

export interface CompanyDocumentDetails {
  /** Registered or trading name displayed in the document header. */
  name: string;
  /** Optional company logo URL/path. Falls back to the built-in door mark when omitted. */
  logoUrl?: string;
  /** Registered or plant address — displayed only when provided. */
  address?: string;
  /** Company state — displayed only when provided. */
  state?: string;
  /** Company GSTIN — displayed only when provided. */
  gstin?: string;
  /** Contact phone number — displayed only when provided. */
  phone?: string;
  /** Contact email — displayed only when provided. */
  email?: string;
}

export interface PrintSignatureField {
  role: string;
  name?: string;
  subtitle?: string;
}

export interface SupplierInvoicePrintSupplier {
  name: string;
  contactPerson?: string;
  phone?: string;
  email?: string;
  address?: string;
  gstin?: string;
}

export interface SupplierInvoicePrintLine {
  materialCode?: string;
  materialName: string;
  hsnCode?: string;
  quantity: number;
  unit: string;
  /** Rate per unit before GST. */
  rate: number;
  /** Optional pre-calculated taxable amount; computed as quantity * rate if omitted. */
  taxableAmount?: number;
  /** Optional GST percentage (e.g., 18). */
  gstRate?: number;
  /** Optional pre-calculated GST amount; computed from taxableAmount and gstRate if omitted. */
  gstAmount?: number;
  /** Optional pre-calculated line total; computed from taxableAmount + gstAmount if omitted. */
  totalAmount?: number;
}

export interface SupplierInvoicePrintTotals {
  subtotal: number;
  discount?: number;
  taxableAmount?: number;
  cgst?: number;
  sgst?: number;
  igst?: number;
  otherCharges?: number;
  grandTotal: number;
}

export interface SupplierInvoicePrintData {
  company: CompanyDocumentDetails;
  /** Internal ERP record number (e.g., PINV-2026-0001). */
  recordNumber: string;
  /** Supplier's original invoice number. */
  supplierInvoiceNumber: string;
  /** Invoice date (`YYYY-MM-DD`). */
  invoiceDate: string;
  /** Optional internal recording date (`YYYY-MM-DD`). */
  recordedDate?: string;
  /** Optional payment due date (`YYYY-MM-DD`). */
  dueDate?: string;
  /** Optional related Purchase Order number. */
  purchaseOrderNumber?: string;
  /** Optional related Goods Receipt Note number(s). */
  grnNumbers?: readonly string[];
  /** Optional internal status label (e.g., Recorded, Approved). */
  recordStatus?: string;
  /** Optional payment status label (e.g., Unpaid, Paid). */
  paymentStatus?: string;
  supplier: SupplierInvoicePrintSupplier;
  lines: readonly SupplierInvoicePrintLine[];
  totals: SupplierInvoicePrintTotals;
  remarks?: string;
  recordedBy?: string;
  authorisedBy?: string;
  /** Optional internal audit note shown in the disclaimer bar. */
  internalNote?: string;
}

export interface StockTransferPrintLine {
  materialCode: string;
  materialName: string;
  batchNumber?: string;
  quantity: number;
  unit: string;
  remarks?: string;
}

export interface StockTransferPrintData {
  company: CompanyDocumentDetails;
  transferNumber: string;
  /** Transfer date (`YYYY-MM-DD`). */
  date: string;
  status?: string;
  sourceWarehouse: string;
  sourceLocation?: string;
  destinationWarehouse: string;
  destinationLocation?: string;
  lines: readonly StockTransferPrintLine[];
  remarks?: string;
  preparedBy?: string;
  issuedBy?: string;
  receivedBy?: string;
  authorisedBy?: string;
}

export interface StockAdjustmentPrintItem {
  materialCode: string;
  materialName: string;
  batchNumber?: string;
  systemQuantity: number;
  physicalQuantity: number;
  /** Optional explicit difference; computed as physicalQuantity - systemQuantity when omitted. */
  difference?: number;
  unit: string;
  reason: string;
  remarks?: string;
}

export interface StockAdjustmentPrintData {
  company: CompanyDocumentDetails;
  adjustmentNumber: string;
  /** Adjustment date (`YYYY-MM-DD`). */
  date: string;
  status?: string;
  warehouse: string;
  storageLocation?: string;
  /** Supports single or multiple adjusted materials on one note. */
  items: readonly StockAdjustmentPrintItem[];
  remarks?: string;
  adjustedBy?: string;
  authorisedBy?: string;
}
