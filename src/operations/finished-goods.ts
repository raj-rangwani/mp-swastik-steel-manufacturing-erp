/*
 * The finished goods ledger. Available quantities are derived from
 * `finishedMovements`, and `postFinished` is the only function that adds to it.
 * A dispatch will post negative quantities through the same function.
 */
import { addDays } from "@/lib/date";
import type { OperationsData } from "@/types/operations";
import type { FinishedMovement } from "@/types/quality";
import { check, newId, nextNumber, qty, sum, type Context } from "./core";

export type FinishedBucket = Pick<FinishedMovement, "productId" | "warehouseId" | "locationId" | "workOrderId">;

export const finishedKey = (b: FinishedBucket) => `${b.productId}|${b.warehouseId}|${b.locationId}|${b.workOrderId}`;

export type FinishedInput = Omit<FinishedMovement, "seq" | "id" | "number" | "date" | "createdAt" | "isSample" | "sourceType" | "sourceId" | "sourceNumber">;

/**
 * Posts all movements of one source document, or none of them. A source can be
 * posted once, and no balance may go below zero.
 */
export function postFinished(
  data: OperationsData,
  inputs: FinishedInput[],
  source: { type: FinishedMovement["sourceType"]; id: string; number: string },
  ctx: Context,
): OperationsData {
  check(!data.finishedMovements.some((m) => m.sourceType === source.type && m.sourceId === source.id), `${source.number} has already been posted to stock.`);
  check(inputs.length > 0, "There is nothing to post.");

  const movements = [...data.finishedMovements];
  for (const input of inputs) {
    const quantity = qty(input.quantity);
    check(quantity !== 0, "A movement cannot be for zero quantity.");
    const key = finishedKey(input);
    const held = sum(movements.filter((m) => finishedKey(m) === key), (m) => m.quantity);
    check(qty(held + quantity) >= 0, `${input.productName}: not enough finished stock.`);
    movements.push({
      ...input,
      quantity,
      seq: movements.length + 1,
      id: newId(),
      number: nextNumber(movements, "FGS", ctx.today),
      date: ctx.today,
      sourceType: source.type,
      sourceId: source.id,
      sourceNumber: source.number,
      createdAt: ctx.now,
      isSample: ctx.sample,
    });
  }
  return { ...data, finishedMovements: movements };
}

/** What one work order has in one place. */
export type FinishedRow = FinishedBucket & {
  key: string;
  productCode: string;
  productName: string;
  unit: string;
  workOrderNumber: string;
  quantity: number;
  /** When the first of it was accepted into stock. */
  receivedDate: string;
};

export function finishedStock(data: OperationsData): FinishedRow[] {
  const rows = new Map<string, FinishedRow>();
  for (const m of data.finishedMovements) {
    const key = finishedKey(m);
    const row = rows.get(key) ?? {
      key,
      productId: m.productId,
      productCode: m.productCode,
      productName: m.productName,
      unit: m.unit,
      warehouseId: m.warehouseId,
      locationId: m.locationId,
      workOrderId: m.workOrderId,
      workOrderNumber: m.workOrderNumber,
      quantity: 0,
      receivedDate: m.date,
    };
    rows.set(key, { ...row, quantity: qty(row.quantity + m.quantity) });
  }
  return [...rows.values()];
}

/** Days counted as "recently approved". */
export const RECENT_DAYS = 7;

export function finishedSummary(data: OperationsData, today: string) {
  const held = finishedStock(data).filter((r) => r.quantity > 0);
  const since = addDays(today, -(RECENT_DAYS - 1));
  return {
    productTypes: new Set(held.map((r) => r.productId)).size,
    available: qty(sum(held, (r) => r.quantity)),
    recentlyApproved: qty(sum(data.finishedMovements.filter((m) => m.type === "qc_receipt" && m.date >= since), (m) => m.quantity)),
  };
}
