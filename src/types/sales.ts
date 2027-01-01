/**
 * Sales records: enquiries, quotations and confirmed orders. Each keeps a copy
 * of the customer, address and product details, so a later change to a master
 * record does not alter what was agreed.
 */
import type { DocBase } from "./operations";

export type SalesSpecs = {
  width: number | null;
  height: number | null;
  thickness: number | null;
  material: string;
  fireRating: string;
  finish: string;
  hardware: string;
  other: string;
};

export type SalesLine = {
  id: string;
  productId: string;
  productCode: string;
  productName: string;
  unit: string;
  quantity: number;
  specs: SalesSpecs;
};

export type PricedLine = SalesLine & { unitPrice: number; discountPercent: number; gstRate: number };

/** The customer and addresses as they were when the document was saved. */
export type Party = {
  customerId: string;
  customerName: string;
  contactPerson: string;
  mobile: string;
  gstin: string;
  billingAddress: string;
  /** Delivery location in the Customer Master. */
  addressId: string;
  siteName: string;
  siteAddress: string;
  siteState: string;
};

export type Terms = {
  additionalCharges: number;
  deliveryCharges: number;
  paymentTerms: string;
  deliveryTerms: string;
  notes: string;
};

export type Enquiry = DocBase &
  Party & {
    projectName: string;
    expectedDate: string;
    requirement: string;
    customerReference: string;
    drawingReference: string;
    remarks: string;
    /** The rest of the status follows from the quotations and orders made from it. */
    stage: "new" | "discussing" | "closed";
    lines: SalesLine[];
  };

export type EnquiryStatus = "new" | "under_discussion" | "quotation_prepared" | "converted" | "closed";

export type Quotation = DocBase &
  Party &
  Terms & {
    enquiryId: string;
    validUntil: string;
    projectName: string;
    customerReference: string;
    drawingReference: string;
    /** IGST applies instead of CGST + SGST. */
    interState: boolean;
    status: "draft" | "sent" | "accepted" | "rejected" | "revised";
    revision: number;
    /** The quotation this one revises. */
    previousId: string;
    rejectReason: string;
    lines: PricedLine[];
  };

export type QuotationStatus = Quotation["status"] | "expired";

/** Finished goods held for one order line. Physical stock does not change. */
export type Reservation = { lineId: string; stockKey: string; quantity: number };

export type SalesOrder = DocBase &
  Party &
  Terms & {
    quotationId: string;
    quotationNumber: string;
    enquiryId: string;
    requiredDate: string;
    customerPo: string;
    projectName: string;
    drawingReference: string;
    interState: boolean;
    status: "draft" | "confirmed" | "cancelled" | "closed";
    lines: PricedLine[];
    reservations: Reservation[];
  };

export type FulfilmentStatus =
  | "draft"
  | "awaiting_production"
  | "in_production"
  | "partially_ready"
  | "ready_for_dispatch"
  | "partially_dispatched"
  | "fully_dispatched"
  | "cancelled"
  | "closed";
