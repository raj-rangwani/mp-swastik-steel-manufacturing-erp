/*
 * Quality inspection rules: the checklists, inspections and rework. Accepted
 * units are posted to the finished goods ledger in the same change that saves
 * the inspection, so one cannot happen without the other.
 */
import type { MasterData } from "@/types/masters";
import type { OperationsData } from "@/types/operations";
import type { CheckResult, Checklist, ChecklistItem, Inspection } from "@/types/quality";
import { activeWarehouse, check, docBase, findDoc, newId, nextNumber, put, stamp, sum, unitOf, type Context, type Result } from "./core";
import { postFinished } from "./finished-goods";
import { qcPosition } from "./manufacturing";
import type { ProductKind } from "./manufacturing-templates";

/* ====================== Checklists ====================== */

/** Suggested checks, to be edited to match how the company inspects. Label, important. */
const SUGGESTED: Record<ProductKind, [string, boolean][]> = {
  door: [
    ["Dimensions", true],
    ["Frame and welding quality", true],
    ["Surface finish", false],
    ["Hardware fitting", true],
    ["Product specifications", true],
  ],
  shutter: [
    ["Dimensions", true],
    ["Slat alignment", true],
    ["Guide channel fit", true],
    ["Movement", true],
    ["Surface finish", false],
  ],
};

export function suggestedItems(kind: ProductKind): ChecklistItem[] {
  return SUGGESTED[kind].map(([label, important], i) => ({ id: `${kind}-${i + 1}`, label, important }));
}

/** The checklist for a product category: the administrator's, otherwise the suggested one. */
export function checklistFor(data: OperationsData, masters: MasterData, categoryId: string) {
  const saved = data.checklists.find((c) => c.categoryId === categoryId);
  const shutter = masters.categories.find((c) => c.id === categoryId)?.specProfile?.includes("shutter");
  return { categoryId, items: saved?.items ?? suggestedItems(shutter ? "shutter" : "door"), customised: Boolean(saved) };
}

export function saveChecklist(data: OperationsData, masters: MasterData, categoryId: string, items: ChecklistItem[]): Result {
  check(masters.categories.some((c) => c.id === categoryId && c.categoryType === "product"), "Choose a product category.");
  check(items.length > 0, "Add at least one check.");
  const labels = items.map((i) => i.label.trim().toLowerCase());
  check(labels.every(Boolean), "Every check needs a name.");
  check(new Set(labels).size === labels.length, "Each check can appear only once.");
  const record: Checklist = {
    id: data.checklists.find((c) => c.categoryId === categoryId)?.id ?? newId(),
    categoryId,
    items: items.map((i) => ({ id: i.id || newId(), label: i.label.trim(), important: i.important })),
  };
  return { data: { ...data, checklists: [...data.checklists.filter((c) => c.categoryId !== categoryId), record] }, id: record.id };
}

export function resetChecklist(data: OperationsData, categoryId: string): Result {
  return { data: { ...data, checklists: data.checklists.filter((c) => c.categoryId !== categoryId) }, id: categoryId };
}

/* ====================== Inspection ====================== */

export const failedChecks = <T extends { result: string }>(checks: T[]) => checks.filter((c) => c.result === "fail");

export type InspectionInput = {
  inspectorId: string;
  inspected: number;
  accepted: number;
  rework: number;
  rejected: number;
  checks: { id: string; result: "pass" | "fail" | ""; remarks: string }[];
  /** Left blank, the failed checks are used. */
  reworkReason: string;
  rejectReason: string;
  remarks: string;
  warehouseId: string;
  locationId: string;
  reworkOperationId: string;
};

const whole = (value: number, label: string) => check(Number.isInteger(value) && value >= 0, `${label} must be a whole number of zero or more.`);

export function completeInspection(data: OperationsData, masters: MasterData, orderId: string, input: InspectionInput, ctx: Context): Result {
  const order = findDoc(data, "workOrders", orderId);
  const position = qcPosition(data, order);
  check(position.awaiting > 0, `Nothing on ${order.number} is waiting for inspection.`);
  const inspector = masters.employees.find((e) => e.id === input.inspectorId && e.status === "active");
  check(inspector, "Select the inspector.");

  whole(input.inspected, "Quantity inspected");
  whole(input.accepted, "Accepted quantity");
  whole(input.rework, "Rework quantity");
  whole(input.rejected, "Rejected quantity");
  check(input.inspected > 0, "Enter how many units were inspected.");
  check(input.inspected <= position.awaiting, `Only ${position.awaiting} units are waiting for inspection.`);
  check(input.accepted + input.rework + input.rejected === input.inspected, `Accepted, rework and rejected must add up to the ${input.inspected} inspected.`);

  const product = masters.products.find((p) => p.id === order.productId);
  check(product, `${order.productName} is no longer in the Product Master.`);
  const list = checklistFor(data, masters, product.categoryId);
  const checks: CheckResult[] = list.items.map((item) => {
    const answer = input.checks.find((c) => c.id === item.id);
    check(answer?.result === "pass" || answer?.result === "fail", `Mark "${item.label}" as Pass or Fail.`);
    return { ...item, result: answer.result, remarks: answer.remarks.trim() };
  });
  const failed = failedChecks(checks).map((c) => c.label).join(", ");

  const reworkReason = input.rework > 0 ? input.reworkReason.trim() || failed : "";
  const rejectReason = input.rejected > 0 ? input.rejectReason.trim() || failed : "";
  check(input.rework === 0 || reworkReason, "Say why the units need rework.");
  check(input.rejected === 0 || rejectReason, "Say why the units are rejected.");
  const operation = input.rework > 0 ? order.operations.find((o) => o.id === input.reworkOperationId) : undefined;
  check(input.rework === 0 || operation, "Choose the operation the rework goes back to.");
  if (input.accepted > 0) activeWarehouse(masters, input.warehouseId, input.locationId);

  const unit = unitOf(masters, product.defaultUnitId).symbol;
  const receiptNumber = input.accepted > 0 ? nextNumber(data.inspections.filter((i) => i.receiptNumber).map((i) => ({ number: i.receiptNumber })), "FGR", ctx.today) : "";
  const inspection: Inspection = {
    ...docBase(undefined, data.inspections, "QC", ctx.today, ctx, "Inspection completed"),
    workOrderId: order.id,
    workOrderNumber: order.number,
    productId: order.productId,
    productCode: order.productCode,
    productName: order.productName,
    specs: order.specs,
    unit,
    inspectorId: inspector.id,
    round: position.inspections.length + 1,
    inspected: input.inspected,
    accepted: input.accepted,
    rework: input.rework,
    rejected: input.rejected,
    checks,
    reworkReason,
    rejectReason,
    remarks: input.remarks.trim(),
    warehouseId: input.accepted > 0 ? input.warehouseId : "",
    locationId: input.accepted > 0 ? input.locationId : "",
    receiptNumber,
    reworkOperationId: operation?.id ?? "",
    reworkOperationName: operation?.name ?? "",
    reworkStartedAt: "",
    reworkWorkerId: "",
    reworkLog: [],
  };

  let next = put(data, "inspections", inspection).data;
  if (input.accepted > 0) {
    next = postFinished(
      next,
      [{
        type: "qc_receipt", productId: order.productId, productCode: order.productCode, productName: order.productName, unit,
        warehouseId: inspection.warehouseId, locationId: inspection.locationId, workOrderId: order.id, workOrderNumber: order.number, quantity: input.accepted,
      }],
      { type: "inspection", id: inspection.id, number: inspection.number },
      ctx,
    );
  }

  const outcome = [input.accepted && `${input.accepted} accepted`, input.rework && `${input.rework} for rework`, input.rejected && `${input.rejected} rejected`].filter(Boolean).join(", ");
  let saved = stamp(order, ctx, `${inspection.round > 1 ? "Reinspection" : "Inspection"} ${inspection.number}: ${outcome}`, inspector.name);
  if (input.accepted > 0) saved = stamp(saved, ctx, `${input.accepted} added to finished goods (${receiptNumber})`);
  return { data: put(next, "workOrders", saved).data, id: inspection.id };
}

/* ====================== Rework ====================== */

export const reworkLeft = (inspection: Inspection) => inspection.rework - sum(inspection.reworkLog, (r) => r.quantity);

/** Rework still to be done, oldest first. */
export const openRework = (data: OperationsData, orderId?: string) =>
  data.inspections.filter((i) => (!orderId || i.workOrderId === orderId) && reworkLeft(i) > 0).toReversed();

function reworkRecord(data: OperationsData, masters: MasterData, inspectionId: string, workerId: string) {
  const inspection = findDoc(data, "inspections", inspectionId);
  check(reworkLeft(inspection) > 0, "This rework is already complete.");
  const worker = masters.employees.find((e) => e.id === workerId && e.status === "active");
  check(worker, "Select the worker or supervisor.");
  return { inspection, worker, order: findDoc(data, "workOrders", inspection.workOrderId) };
}

export function startRework(data: OperationsData, masters: MasterData, inspectionId: string, workerId: string, ctx: Context): Result {
  const { inspection, worker, order } = reworkRecord(data, masters, inspectionId, workerId);
  check(!inspection.reworkStartedAt, "This rework has already been started.");
  const next = put(data, "inspections", stamp({ ...inspection, reworkStartedAt: ctx.now, reworkWorkerId: worker.id }, ctx, "Rework started", worker.name)).data;
  return { data: put(next, "workOrders", stamp(order, ctx, `Rework started at ${inspection.reworkOperationName} (${inspection.number})`, worker.name)).data, id: inspection.id };
}

/** Sends reworked units back to be inspected. Nothing enters stock until then. */
export function completeRework(
  data: OperationsData,
  masters: MasterData,
  inspectionId: string,
  input: { quantity: number; workerId: string; remarks: string },
  ctx: Context,
): Result {
  const { inspection, worker, order } = reworkRecord(data, masters, inspectionId, input.workerId);
  check(Number.isInteger(input.quantity) && input.quantity > 0, "Reworked quantity must be a whole number above zero.");
  check(input.quantity <= reworkLeft(inspection), `Only ${reworkLeft(inspection)} units are waiting for this rework.`);
  const updated: Inspection = {
    ...inspection,
    reworkStartedAt: inspection.reworkStartedAt || ctx.now,
    reworkWorkerId: worker.id,
    reworkLog: [...inspection.reworkLog, { at: ctx.now, date: ctx.today, quantity: input.quantity, workerId: worker.id, remarks: input.remarks.trim() }],
  };
  const next = put(data, "inspections", stamp(updated, ctx, `Rework completed: ${input.quantity}`, worker.name)).data;
  const text = `Rework completed at ${inspection.reworkOperationName}: ${input.quantity} ready for reinspection`;
  return { data: put(next, "workOrders", stamp(order, ctx, text, worker.name)).data, id: inspection.id };
}
