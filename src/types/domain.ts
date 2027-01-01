/**
 * Domain entities. A database repository must return these same shapes.
 * Business dates are `YYYY-MM-DD` strings; timestamps are ISO 8601.
 */

interface SampleRecord {
  /** Marks seeded sample data. Real repositories return `false`. */
  isSample: boolean;
}

export type ProductCategory =
  | "Fire-Resistant Door"
  | "Pharmaceutical Door"
  | "HMPS Door"
  | "Rolling Shutter";

export interface Product extends SampleRecord {
  code: string;
  name: string;
  category: ProductCategory;
  unitPrice: number;
}

export interface Customer extends SampleRecord {
  id: string;
  name: string;
}

export interface Supplier extends SampleRecord {
  id: string;
  name: string;
}

export type MaterialCategory = "Sheet" | "Section" | "Hardware" | "Insulation" | "Coating";

export interface Material extends SampleRecord {
  code: string;
  name: string;
  category: MaterialCategory;
  unit: string;
  availableStock: number;
  minimumStock: number;
  unitRate: number;
}

export type SalesOrderStatus =
  | "new"
  | "confirmed"
  | "in_production"
  | "ready_for_dispatch"
  | "partially_dispatched"
  | "completed";

export interface SalesOrder extends SampleRecord {
  orderNo: string;
  customerId: string;
  productCode: string;
  quantity: number;
  value: number;
  orderDate: string;
  status: SalesOrderStatus;
}

export interface PurchaseOrder extends SampleRecord {
  poNo: string;
  supplierId: string;
  materialCode: string;
  value: number;
  orderDate: string;
  status: "open" | "received";
}

export const PRODUCTION_STAGES = [
  { id: "cutting", name: "Cutting" },
  { id: "punching", name: "Punching" },
  { id: "bending", name: "Bending" },
  { id: "welding", name: "Welding" },
  { id: "grinding", name: "Grinding" },
  { id: "painting", name: "Painting" },
  { id: "assembly", name: "Assembly" },
  { id: "quality_check", name: "Quality Check" },
] as const;

export type ProductionStageId = (typeof PRODUCTION_STAGES)[number]["id"];

export interface ProductionOrder extends SampleRecord {
  workOrderNo: string;
  salesOrderNo: string;
  productCode: string;
  quantity: number;
  status: "active" | "closed";
  /** Units that have cleared each stage. */
  stageCompleted: Record<ProductionStageId, number>;
}

export interface FinishedGoodsLot extends SampleRecord {
  lotNo: string;
  salesOrderNo: string;
  productCode: string;
  producedQuantity: number;
  dispatchedQuantity: number;
}

export interface Dispatch extends SampleRecord {
  dispatchNo: string;
  salesOrderNo: string;
  dispatchDate: string;
  quantity: number;
}

export interface Invoice extends SampleRecord {
  invoiceNo: string;
  salesOrderNo: string;
  invoiceDate: string;
  amount: number;
}

export interface Payment extends SampleRecord {
  receiptNo: string;
  invoiceNo: string;
  paymentDate: string;
  amount: number;
}

export type ActivityType =
  | "purchase_order"
  | "goods_receipt"
  | "material_issue"
  | "production_stage"
  | "quality_inspection"
  | "finished_goods"
  | "dispatch"
  | "payment"
  | "supplier_invoice"
  | "purchase_return"
  | "stock_adjustment"
  | "stock_transfer"
  | "enquiry"
  | "quotation"
  | "sales_order"
  | "sales_invoice";

export type ActivityStatus = "Created" | "Received" | "Issued" | "Completed" | "Passed" | "Updated" | "Sent" | "Accepted" | "Confirmed" | "Dispatched";

export interface Activity extends SampleRecord {
  id: string;
  type: ActivityType;
  description: string;
  reference: string;
  occurredAt: string;
  status: ActivityStatus;
}
