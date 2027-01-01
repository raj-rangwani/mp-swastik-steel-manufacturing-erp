/**
 * Dispatches against sales orders. A confirmed dispatch is never edited: it is
 * reversed, which returns the goods to stock and keeps both entries. Its number
 * on paper is the delivery challan number.
 */
import type { DocBase } from "./operations";
import type { Party, SalesSpecs } from "./sales";

export type TransportMode = "company" | "transporter" | "pickup";

export type Transport = {
  mode: TransportMode;
  vehicleNumber: string;
  transporter: string;
  driverName: string;
  driverPhone: string;
  /** LR or consignment number. */
  lrNumber: string;
  remarks: string;
};

/** Finished goods taken from one place and work order. */
export type DispatchLot = {
  stockKey: string;
  warehouseId: string;
  locationId: string;
  workOrderId: string;
  workOrderNumber: string;
  quantity: number;
};

export type DispatchLine = {
  id: string;
  salesLineId: string;
  productId: string;
  productCode: string;
  productName: string;
  description: string;
  hsnCode: string;
  unit: string;
  specs: SalesSpecs;
  quantity: number;
  /** Agreed on the sales order; billing uses these. */
  unitPrice: number;
  discountPercent: number;
  gstRate: number;
  /** Filled when the dispatch is confirmed. */
  lots: DispatchLot[];
};

export type DispatchStatus = "draft" | "dispatched" | "cancelled" | "reversed";

export type BillingStatus = "not_ready" | "ready_to_bill" | "billed";

export type Dispatch = DocBase &
  Party & {
    salesOrderId: string;
    salesOrderNumber: string;
    customerPo: string;
    projectName: string;
    interState: boolean;
    status: DispatchStatus;
    /** Issued on confirmation and never reused. Empty on a draft. */
    challanNumber: string;
    dispatchedAt: string;
    lines: DispatchLine[];
    transport: Transport;
    remarks: string;
    /** For the billing stage, which must not move stock again. */
    billingStatus: BillingStatus;
    reversedAt: string;
    reversalReason: string;
  };
