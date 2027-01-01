/*
 * The stock ledger. Every quantity and value in the app is derived from
 * `movements`, and `post` is the only function that adds to it.
 *
 * Valuation is company-wide weighted average cost per material. An inward
 * movement with a purchase cost adds quantity × cost. Every other movement is
 * priced at the average held when it is posted.
 */
import type { MasterData, MaterialMaster } from "@/types/masters";
import type { Movement, MovementType, OperationsData, OperationsSettings, SourceType } from "@/types/operations";
import { check, newId, nextNumber, qty, round, sum, type Context } from "./core";

export interface Bucket {
  materialId: string;
  warehouseId: string;
  locationId: string;
  batchId: string;
}

export const bucketKey = (b: Bucket) => `${b.materialId}|${b.warehouseId}|${b.locationId}|${b.batchId}`;

export interface MovementInput extends Bucket {
  type: MovementType;
  /** Signed: positive in, negative out. */
  quantity: number;
  unit: string;
  /** Purchase cost per stock unit, for receipts and opening stock. */
  unitCost?: number;
  remarks: string;
}

/** Quantity and value held, per material. */
function totals(movements: Movement[]) {
  const result = new Map<string, { quantity: number; value: number }>();
  for (const movement of movements) {
    const current = result.get(movement.materialId) ?? { quantity: 0, value: 0 };
    result.set(movement.materialId, {
      quantity: qty(current.quantity + movement.quantity),
      value: round(current.value + movement.value),
    });
  }
  return result;
}

/** Quantity in every warehouse, location and batch that has ever held stock. */
export function balances(movements: Movement[]) {
  const result = new Map<string, Bucket & { quantity: number }>();
  for (const movement of movements) {
    const key = bucketKey(movement);
    const current = result.get(key);
    result.set(key, {
      materialId: movement.materialId,
      warehouseId: movement.warehouseId,
      locationId: movement.locationId,
      batchId: movement.batchId,
      quantity: qty((current?.quantity ?? 0) + movement.quantity),
    });
  }
  return result;
}

/** Quantities promised to submitted, unconfirmed transfers. */
export function reservations(data: OperationsData, exceptId?: string) {
  const result = new Map<string, number>();
  for (const transfer of data.transfers) {
    if (transfer.status !== "submitted" || transfer.id === exceptId) continue;
    for (const line of transfer.lines) {
      const key = bucketKey({ materialId: line.materialId, warehouseId: transfer.fromWarehouseId, locationId: transfer.fromLocationId, batchId: line.batchId });
      result.set(key, qty((result.get(key) ?? 0) + line.quantity));
    }
  }
  return result;
}

/** On hand less reservations in one bucket. */
export function freeQuantity(data: OperationsData, bucket: Bucket, exceptId?: string) {
  const onHand = balances(data.movements).get(bucketKey(bucket))?.quantity ?? 0;
  return qty(onHand - (reservations(data, exceptId).get(bucketKey(bucket)) ?? 0));
}

/** Latest purchase cost per stock unit, if the material was ever received. */
export function lastPurchaseCost(movements: Movement[], materialId: string) {
  const receipt = movements.findLast((m) => m.materialId === materialId && (m.type === "grn" || m.type === "opening"));
  return receipt && receipt.quantity > 0 ? receipt.value / receipt.quantity : undefined;
}

const PREFIX: Record<SourceType, string> = {
  opening: "OPN", grn: "STK", return: "STK", adjustment: "STK", transfer: "STK", material_issue: "STK", material_return: "STK",
};

/**
 * Posts all movements of one source document, or none of them. A source can be
 * posted once, and no bucket may go below zero.
 */
export function post(
  data: OperationsData,
  inputs: MovementInput[],
  source: { type: SourceType; id: string; number: string },
  ctx: Context,
  fallbackCost: (materialId: string) => number = () => 0,
): OperationsData {
  check(
    !data.movements.some((m) => m.sourceType === source.type && m.sourceId === source.id),
    `${source.number} has already been posted to stock.`,
  );
  check(inputs.length > 0 || source.type === "grn", "There is nothing to post.");

  const movements = [...data.movements];
  const held = balances(movements);
  const stock = totals(movements);
  // Both sides of a transfer are priced before either is applied, so they cancel exactly.
  const prices = new Map([...stock].map(([id, t]) => [id, t.quantity > 0 ? t.value / t.quantity : 0]));

  for (const input of inputs) {
    const quantity = qty(input.quantity);
    check(quantity !== 0, "A movement cannot be for zero quantity.");
    const key = bucketKey(input);
    const balance = qty((held.get(key)?.quantity ?? 0) + quantity);
    check(balance >= 0, "Not enough stock: this would take the balance below zero.");
    held.set(key, { ...input, quantity: balance });

    const total = stock.get(input.materialId) ?? { quantity: 0, value: 0 };
    const average = prices.get(input.materialId) || lastPurchaseCost(movements, input.materialId) || fallbackCost(input.materialId);
    const after = qty(total.quantity + quantity);
    const transfer = input.type === "transfer_in" || input.type === "transfer_out";
    // Taking the last of a material takes its whole value, so no residue is left by rounding.
    const value =
      !transfer && after === 0 ? -total.value : round(quantity * (quantity > 0 && input.unitCost !== undefined ? input.unitCost : average));
    stock.set(input.materialId, { quantity: after, value: round(total.value + value) });

    movements.push({
      seq: movements.length + 1,
      id: newId(),
      number: nextNumber(movements, PREFIX[source.type], ctx.today),
      date: ctx.today,
      type: input.type,
      materialId: input.materialId,
      warehouseId: input.warehouseId,
      locationId: input.locationId,
      batchId: input.batchId,
      quantity,
      value,
      unit: input.unit,
      sourceType: source.type,
      sourceId: source.id,
      sourceNumber: source.number,
      remarks: input.remarks,
      createdAt: ctx.now,
      isSample: ctx.sample,
    });
  }
  return { ...data, movements };
}

/* ---------- Stock position ---------- */

export type StockStatus = "in" | "low" | "critical" | "out";

export const STOCK_STATUS_LABELS: Record<StockStatus, string> = {
  in: "In Stock",
  low: "Low Stock",
  critical: "Critical",
  out: "Out of Stock",
};

/**
 * First match wins: zero is Out of Stock; at or below the critical share of
 * minimum stock is Critical; at or below the reorder level (or minimum stock,
 * whichever is higher) is Low Stock.
 */
export function stockStatus(quantity: number, material: MaterialMaster, settings: OperationsSettings): StockStatus {
  if (quantity <= 0) return "out";
  const minimum = Number(material.minimumStock) || 0;
  if (minimum > 0 && quantity <= (minimum * settings.criticalPercent) / 100) return "critical";
  const level = Math.max(Number(material.reorderLevel) || 0, minimum);
  return level > 0 && quantity <= level ? "low" : "in";
}

export interface StockRow {
  material: MaterialMaster;
  total: number;
  reserved: number;
  available: number;
  averageCost: number;
  value: number;
  status: StockStatus;
  shortage: number;
}

/**
 * One row per raw material. With `warehouseId`, quantities and value cover that
 * warehouse only; status always reflects company-wide available stock.
 */
export function stockRows(data: OperationsData, masters: MasterData, warehouseId?: string): StockRow[] {
  const company = totals(data.movements);
  const held = [...balances(data.movements).values()];
  const reserved = [...reservations(data)].map(([key, quantity]) => {
    const [materialId, warehouse] = key.split("|");
    return { materialId, warehouse, quantity };
  });

  return masters.materials.map((material) => {
    const all = company.get(material.id) ?? { quantity: 0, value: 0 };
    const averageCost = all.quantity > 0 ? all.value / all.quantity : 0;
    const companyReserved = qty(sum(reserved.filter((r) => r.materialId === material.id), (r) => r.quantity));
    const total = warehouseId
      ? qty(sum(held.filter((b) => b.materialId === material.id && b.warehouseId === warehouseId), (b) => b.quantity))
      : all.quantity;
    const inScope = warehouseId
      ? qty(sum(reserved.filter((r) => r.materialId === material.id && r.warehouse === warehouseId), (r) => r.quantity))
      : companyReserved;
    const companyAvailable = qty(all.quantity - companyReserved);
    const level = Math.max(Number(material.reorderLevel) || 0, Number(material.minimumStock) || 0);
    return {
      material,
      total,
      reserved: inScope,
      available: qty(total - inScope),
      averageCost,
      value: warehouseId ? round(total * averageCost) : all.value,
      status: stockStatus(companyAvailable, material, data.settings),
      shortage: qty(Math.max(level - companyAvailable, 0)),
    };
  });
}

/** Ledger entries oldest first, with running balances for the warehouse and the whole company. */
export function ledger(movements: Movement[]) {
  const warehouse = new Map<string, number>();
  const company = new Map<string, number>();
  return movements.map((movement) => {
    const key = `${movement.materialId}|${movement.warehouseId}`;
    warehouse.set(key, qty((warehouse.get(key) ?? 0) + movement.quantity));
    company.set(movement.materialId, qty((company.get(movement.materialId) ?? 0) + movement.quantity));
    return { ...movement, warehouseBalance: warehouse.get(key)!, totalBalance: company.get(movement.materialId)! };
  });
}
