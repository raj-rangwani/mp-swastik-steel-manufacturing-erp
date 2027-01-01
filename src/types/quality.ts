/**
 * Quality inspection and finished goods. Finished goods have their own ledger,
 * so product quantities are never added to raw material quantities.
 */
import type { ProductSpecs } from "./manufacturing";
import type { DocBase } from "./operations";

export type ChecklistItem = {
  id: string;
  label: string;
  /** A failed important check is warned about before units are accepted. */
  important: boolean;
};

/** An administrator's checklist for one product category. */
export type Checklist = { id: string; categoryId: string; items: ChecklistItem[] };

export type CheckResult = ChecklistItem & { result: "pass" | "fail"; remarks: string };

/** Units whose rework has been finished and which are ready to inspect again. */
export type ReworkDone = { at: string; date: string; quantity: number; workerId: string; remarks: string };

export type Inspection = DocBase & {
  workOrderId: string;
  workOrderNumber: string;
  productId: string;
  productCode: string;
  productName: string;
  specs: ProductSpecs;
  /** Product unit symbol. */
  unit: string;
  inspectorId: string;
  /** 1 for the first inspection of a work order, then 2, 3 for reinspections. */
  round: number;
  inspected: number;
  accepted: number;
  rework: number;
  rejected: number;
  checks: CheckResult[];
  reworkReason: string;
  rejectReason: string;
  remarks: string;
  /** Where the accepted units went. Empty when none were accepted. */
  warehouseId: string;
  locationId: string;
  /** Finished Goods Receipt Note number. Empty when none were accepted. */
  receiptNumber: string;
  /** The manufacturing operation the rework goes back to. */
  reworkOperationId: string;
  reworkOperationName: string;
  reworkStartedAt: string;
  reworkWorkerId: string;
  reworkLog: ReworkDone[];
};

/** `dispatch` covers goods leaving and, on a reversal, coming back. */
export type FinishedMovementType = "qc_receipt" | "dispatch";

/** One immutable finished goods ledger entry. `quantity` is signed. */
export type FinishedMovement = {
  seq: number;
  id: string;
  number: string;
  date: string;
  type: FinishedMovementType;
  productId: string;
  productCode: string;
  productName: string;
  unit: string;
  warehouseId: string;
  locationId: string;
  /** The production reference. */
  workOrderId: string;
  workOrderNumber: string;
  quantity: number;
  sourceType: "inspection" | "dispatch" | "dispatch_reversal";
  sourceId: string;
  sourceNumber: string;
  createdAt: string;
  isSample: boolean;
};
