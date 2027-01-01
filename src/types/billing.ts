/**
 * Sales invoices, customer receipts and GST compliance records. A confirmed
 * invoice is never edited: it is cancelled, which frees the dispatched quantity
 * and keeps the number. Invoicing never moves stock.
 */
import type { DocBase } from "./operations";
import type { Party, SalesSpecs } from "./sales";

/** The company as printed on an invoice, copied when it is confirmed. */
export type SellerDetails = {
  name: string;
  legalName: string;
  address: string;
  city: string;
  pincode: string;
  state: string;
  gstin: string;
};

export type BankDetails = { bankName: string; accountName: string; accountNumber: string; ifsc: string; branch: string };

export type InvoiceDispatchRef = {
  dispatchId: string;
  dispatchNumber: string;
  challanNumber: string;
  date: string;
  salesOrderId: string;
  salesOrderNumber: string;
};

export type SalesInvoiceLine = {
  id: string;
  dispatchId: string;
  dispatchLineId: string;
  salesLineId: string;
  productId: string;
  productCode: string;
  productName: string;
  description: string;
  hsnCode: string;
  unit: string;
  specs: SalesSpecs;
  quantity: number;
  unitPrice: number;
  discountPercent: number;
  gstRate: number;
};

export type InvoiceStatus = "draft" | "confirmed" | "cancelled";

export type SalesInvoice = DocBase &
  Party & {
    /** `number` is the internal reference. This is the tax invoice number, issued on confirmation and never reused. */
    invoiceNumber: string;
    status: InvoiceStatus;
    /** Empty when no credit period is agreed. */
    dueDate: string;
    refs: InvoiceDispatchRef[];
    customerPo: string;
    projectName: string;
    paymentTerms: string;
    /** IGST applies instead of CGST + SGST. */
    interState: boolean;
    reverseCharge: boolean;
    lines: SalesInvoiceLine[];
    /** Delivery and additional charges, before GST. */
    otherCharges: number;
    roundToRupee: boolean;
    seller: SellerDetails;
    bank: BankDetails;
    terms: string;
    notes: string;
    cancelledAt: string;
    cancelReason: string;
  };

export type PaymentMode = "cash" | "bank" | "cheque" | "upi" | "other";

export type Payment = DocBase & {
  /** Set once per entry form, so one submission cannot be saved twice. */
  requestId: string;
  customerId: string;
  customerName: string;
  invoiceId: string;
  invoiceNumber: string;
  amount: number;
  mode: PaymentMode;
  reference: string;
  remarks: string;
  status: "recorded" | "reversed";
  reversedAt: string;
  reversalReason: string;
};

export type EwayTransportMode = "road" | "rail" | "air" | "ship";

/** Transport details an e-way bill needs beyond what the dispatch already holds. */
export type EwayDetails = {
  transportMode: EwayTransportMode;
  transporterId: string;
  transporterName: string;
  vehicleNumber: string;
  distanceKm: number;
  lrNumber: string;
  dispatchDate: string;
};

/** Values returned by an authorised GST service. Never typed in or generated here. */
export type ComplianceResponse = {
  provider: string;
  receivedAt: string;
  irn?: string;
  ackNumber?: string;
  ackDate?: string;
  signedQr?: string;
  ewayBillNumber?: string;
  ewayBillDate?: string;
  validUntil?: string;
};

export type ComplianceRecord = DocBase & {
  kind: "einvoice" | "eway";
  invoiceId: string;
  /** For an e-way bill: the consignment it covers. */
  dispatchId: string;
  status: "prepared" | "generated";
  details?: EwayDetails;
  response?: ComplianceResponse;
};
