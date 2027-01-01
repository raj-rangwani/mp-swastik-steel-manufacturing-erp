/* Warehouse transfers and stock adjustments. */
import { isIsoDate } from "@/lib/date";
import type { MasterData } from "@/types/masters";
import type { Adjustment, Batch, OperationsData, Transfer, TransferLine } from "@/types/operations";
import {
  activeMaterial,
  activeWarehouse,
  approver,
  check,
  checkQuantity,
  docBase,
  findDoc,
  newId,
  put,
  qty,
  stamp,
  unitOf,
  type Context,
  type Result,
} from "./core";
import { balances, bucketKey, freeQuantity, post } from "./stock";

/* ====================== Transfers ====================== */

export type TransferInput = Pick<Transfer, "date" | "fromWarehouseId" | "fromLocationId" | "toWarehouseId" | "toLocationId" | "remarks"> & {
  lines: { id?: string; materialId: string; batchId: string; quantity: number }[];
};

export function saveTransfer(data: OperationsData, masters: MasterData, input: TransferInput, ctx: Context, id?: string): Result {
  const existing = id ? findDoc(data, "transfers", id) : undefined;
  check(!existing || existing.status === "draft", "Only a draft transfer can be edited.");
  check(isIsoDate(input.date), "Transfer date is required.");
  check(input.date <= ctx.today, "Transfer date cannot be in the future.");
  const source = masters.warehouses.find((w) => w.id === input.fromWarehouseId);
  check(source, "Select the source warehouse.");
  const destination = activeWarehouse(masters, input.toWarehouseId, input.toLocationId);
  check(
    input.fromWarehouseId !== input.toWarehouseId || input.fromLocationId !== input.toLocationId,
    "Source and destination are the same place.",
  );
  check(!destination.locations?.some((p) => p.active) || input.toLocationId, "Choose a destination location.");
  check(input.lines.length > 0, "Add at least one material.");
  check(new Set(input.lines.map((l) => `${l.materialId}|${l.batchId}`)).size === input.lines.length, "Each batch can appear only once.");

  const lines: TransferLine[] = input.lines.map((line) => {
    const material = activeMaterial(masters, line.materialId);
    checkQuantity(line.quantity, masters, material.stockUnitId, material.name);
    const unit = unitOf(masters, material.stockUnitId).symbol;
    const free = freeQuantity(
      data,
      { materialId: material.id, warehouseId: input.fromWarehouseId, locationId: input.fromLocationId, batchId: line.batchId },
      existing?.id,
    );
    check(line.quantity <= free, `${material.name}: only ${free} ${unit} is available at the source.`);
    return {
      id: line.id ?? newId(),
      materialId: material.id,
      materialCode: material.code,
      materialName: material.name,
      unit,
      batchId: line.batchId,
      quantity: line.quantity,
    };
  });

  return put(data, "transfers", {
    ...docBase(existing, data.transfers, "TRF", input.date, ctx, existing ? "Edited" : "Created"),
    fromWarehouseId: input.fromWarehouseId,
    fromLocationId: input.fromLocationId,
    toWarehouseId: input.toWarehouseId,
    toLocationId: input.toLocationId,
    remarks: input.remarks.trim(),
    status: "draft",
    lines,
  });
}

export function transferAction(data: OperationsData, masters: MasterData, ctx: Context, id: string, action: "submit" | "confirm" | "cancel"): Result {
  const doc = findDoc(data, "transfers", id);
  check(doc.status !== "confirmed", `${doc.number} has already been posted.`);
  check(doc.status !== "cancelled", "This transfer is cancelled.");
  if (action === "cancel") return put(data, "transfers", stamp({ ...doc, status: "cancelled" }, ctx, "Cancelled"));
  // Re-validate against current stock and masters, ignoring this transfer's own reservation.
  const asDraft = { ...data, transfers: data.transfers.map((t) => (t.id === id ? { ...t, status: "draft" as const } : t)) };
  saveTransfer(asDraft, masters, doc, ctx, id);
  if (action === "submit") {
    check(doc.status === "draft", "Already submitted.");
    return put(data, "transfers", stamp({ ...doc, status: "submitted" }, ctx, "Submitted; source stock reserved"));
  }
  check(doc.status === "submitted", "Submit the transfer before confirming it.");

  const posted = post(
    data,
    doc.lines.flatMap((line) => {
      const common = { materialId: line.materialId, batchId: line.batchId, unit: line.unit, remarks: doc.remarks };
      return [
        { ...common, type: "transfer_out" as const, warehouseId: doc.fromWarehouseId, locationId: doc.fromLocationId, quantity: -line.quantity },
        { ...common, type: "transfer_in" as const, warehouseId: doc.toWarehouseId, locationId: doc.toLocationId, quantity: line.quantity },
      ];
    }),
    { type: "transfer", id: doc.id, number: doc.number },
    ctx,
  );
  return put(posted, "transfers", stamp({ ...doc, status: "confirmed" }, ctx, "Confirmed and posted to stock"));
}

/* ====================== Adjustments ====================== */

export type AdjustmentInput = Pick<
  Adjustment,
  "date" | "warehouseId" | "locationId" | "materialId" | "batchId" | "physicalQuantity" | "reason" | "remarks"
>;

export const ADJUSTMENT_REASONS = ["Physical Stock Difference", "Damaged Material", "Missing Material", "Counting Correction", "Other"];

export const systemQuantity = (data: OperationsData, input: Pick<Adjustment, "materialId" | "warehouseId" | "locationId" | "batchId">) =>
  input.batchId ? (balances(data.movements).get(bucketKey(input))?.quantity ?? 0) : 0;

export function saveAdjustment(data: OperationsData, masters: MasterData, input: AdjustmentInput, ctx: Context, id?: string): Result {
  const existing = id ? findDoc(data, "adjustments", id) : undefined;
  check(!existing || existing.status === "draft", "Only a draft adjustment can be edited.");
  check(isIsoDate(input.date), "Adjustment date is required.");
  check(input.date <= ctx.today, "Adjustment date cannot be in the future.");
  const material = activeMaterial(masters, input.materialId);
  activeWarehouse(masters, input.warehouseId, input.locationId);
  checkQuantity(input.physicalQuantity, masters, material.stockUnitId, "Physical quantity", true);
  check(input.reason, "Choose a reason.");
  check(input.reason !== "Other" || input.remarks.trim(), "Explain the reason in the remarks.");
  const system = systemQuantity(data, input);
  check(input.physicalQuantity !== system, "Physical quantity matches the system quantity; there is nothing to adjust.");
  const unit = unitOf(masters, material.stockUnitId).symbol;
  if (input.batchId) {
    const reserved = qty(system - freeQuantity(data, input));
    check(input.physicalQuantity >= reserved, `${reserved} ${unit} is reserved for a submitted transfer.`);
  }

  return put(data, "adjustments", {
    ...docBase(existing, data.adjustments, "ADJ", input.date, ctx, existing ? "Edited" : "Created"),
    ...input,
    materialCode: material.code,
    materialName: material.name,
    unit,
    systemQuantity: system,
    remarks: input.remarks.trim(),
    status: "draft",
  });
}

export function adjustmentAction(data: OperationsData, masters: MasterData, ctx: Context, id: string, action: "confirm" | "cancel", approverId = ""): Result {
  const doc = findDoc(data, "adjustments", id);
  check(doc.status === "draft", doc.status === "confirmed" ? `${doc.number} has already been posted.` : "This adjustment is cancelled.");
  if (action === "cancel") return put(data, "adjustments", stamp({ ...doc, status: "cancelled" }, ctx, "Cancelled"));
  const by = approver(masters, approverId);
  check(systemQuantity(data, doc) === doc.systemQuantity, "Stock has changed since this count was entered. Edit the draft and recount.");
  saveAdjustment(data, masters, doc, ctx, id);

  const material = activeMaterial(masters, doc.materialId);
  let batchId = doc.batchId;
  let batches: Batch[] = data.batches;
  if (!batchId) {
    batchId = newId();
    batches = [
      ...batches,
      {
        id: batchId,
        number: doc.number,
        materialId: material.id,
        supplierId: "",
        supplierName: "",
        grnId: "",
        grnNumber: "",
        receivedDate: ctx.today,
        unit: doc.unit,
        grade: material.grade ?? "",
        thickness: material.thickness ?? null,
      },
    ];
  }
  const difference = qty(doc.physicalQuantity - doc.systemQuantity);
  const posted = post(
    { ...data, batches },
    [
      {
        type: difference > 0 ? "adjustment_in" : "adjustment_out",
        materialId: doc.materialId,
        warehouseId: doc.warehouseId,
        locationId: doc.locationId,
        batchId,
        quantity: difference,
        unit: doc.unit,
        remarks: doc.reason,
      },
    ],
    { type: "adjustment", id: doc.id, number: doc.number },
    ctx,
    // Used only for a material that has never held stock.
    () => (Number(material.purchaseRate) || 0) / (Number(material.purchaseFactor) || 1),
  );
  return put(posted, "adjustments", stamp({ ...doc, batchId, status: "confirmed" }, ctx, "Confirmed and posted to stock", by));
}
