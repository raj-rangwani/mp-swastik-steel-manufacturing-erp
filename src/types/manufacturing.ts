/**
 * Manufacturing records. Documents keep a copy of names, units and quantity
 * rules, so a work order is not altered when a master, BOM or routing changes.
 */
import type { DocBase, Priority } from "./operations";

export type CalcMethod = "fixed" | "per_sqm" | "per_sqft" | "per_metre" | "formula";

/** Which length a running-metre quantity follows. */
export type RunBasis = "perimeter" | "frame" | "width" | "height";

export type BomComponent = {
  id: string;
  materialId: string;
  materialCode: string;
  materialName: string;
  /** Consumption unit symbol, in which `rate` is expressed. */
  unit: string;
  method: CalcMethod;
  /** Quantity per product, per square metre or foot, or per metre. `null` until configured. */
  rate: number | null;
  basis: RunBasis;
  /** Formula length in metres = widthFactor × width + heightFactor × height + extra. */
  widthFactor: number;
  heightFactor: number;
  extra: number;
  wastagePercent: number;
  notes: string;
};

export type Bom = DocBase & {
  productId: string;
  productCode: string;
  productName: string;
  variant: string;
  version: number;
  status: "draft" | "active" | "inactive";
  notes: string;
  components: BomComponent[];
};

export type RoutingStep = {
  id: string;
  name: string;
  workCentreId: string;
  departmentId: string;
  machineId: string;
  /** Expected minutes per unit. */
  minutes: number | null;
  instructions: string;
};

export type Routing = DocBase & {
  name: string;
  /** Products that use this routing by default. */
  productIds: string[];
  status: "active" | "inactive";
  steps: RoutingStep[];
};

export type ProductSpecs = {
  width: number | null;
  height: number | null;
  thickness: number | null;
  grade: string;
  fireRating: string;
  leafType: string;
  other: string;
  /** Set on orders raised for a customer, to match finished stock. */
  finish?: string;
};

/** Quantities are in the material's stock unit. */
export type WorkOrderMaterial = {
  materialId: string;
  materialCode: string;
  materialName: string;
  unit: string;
  required: number;
  wastage: number;
  /** Required plus wastage, rounded up to what can be issued. */
  planned: number;
};

export type OperationStatus = "pending" | "in_progress" | "completed" | "on_hold";

export type WorkOrderOperation = RoutingStep & {
  status: OperationStatus;
  /** Good units passed on to the next operation. */
  completed: number;
  rejected: number;
  /** Units waiting to be reworked here. */
  rework: number;
  workerId: string;
  holdReason: string;
  startedAt?: string;
  completedAt?: string;
};

export type MaterialQuantity = { materialId: string; quantity: number };

export type ProductionEntry = {
  id: string;
  at: string;
  date: string;
  operationId: string;
  operationName: string;
  completed: number;
  rejected: number;
  rework: number;
  reworkDone: number;
  workerId: string;
  machineId: string;
  remarks: string;
  /** Who allowed work ahead of the previous operation, and why. */
  exception: string;
  used: MaterialQuantity[];
  scrap: MaterialQuantity[];
};

export type WorkOrder = DocBase & {
  /** Set when the order was raised for a customer's sales order. */
  salesOrderId?: string;
  salesOrderNumber?: string;
  salesLineId?: string;
  productId: string;
  productCode: string;
  productName: string;
  specs: ProductSpecs;
  quantity: number;
  dueDate: string;
  priority: Priority;
  reference: string;
  instructions: string;
  bomId: string;
  bomNumber: string;
  bomVersion: number;
  routingId: string;
  routingName: string;
  materials: WorkOrderMaterial[];
  operations: WorkOrderOperation[];
  entries: ProductionEntry[];
  cancelled: boolean;
};

export type MaterialDocLine = {
  id: string;
  materialId: string;
  materialCode: string;
  materialName: string;
  unit: string;
  warehouseId: string;
  locationId: string;
  batchId: string;
  quantity: number;
};

/** An issue to a work order, or a return of unused material from one. */
export type MaterialDoc = DocBase & {
  workOrderId: string;
  workOrderNumber: string;
  byId: string;
  remarks: string;
  lines: MaterialDocLine[];
};
