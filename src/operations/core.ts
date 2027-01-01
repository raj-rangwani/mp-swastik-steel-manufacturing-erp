/*
 * Shared rule helpers. Services are pure functions:
 * (data, masters, input, context) → new data. They throw `RuleError`.
 */
import type { DocBase, ItemRef, OperationsData } from "@/types/operations";
import type { MasterData, MaterialMaster } from "@/types/masters";

export class RuleError extends Error {}

export function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new RuleError(message);
}

export interface Context {
  /** Business date, `YYYY-MM-DD`. */
  today: string;
  /** ISO instant. */
  now: string;
  sample: boolean;
}

export type Result = { data: OperationsData; id: string };

export const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export const round = (value: number, places = 2) => Math.round((value + Number.EPSILON) * 10 ** places) / 10 ** places;
export const qty = (value: number) => round(value, 3);
export const sum = <T>(items: T[], of: (item: T) => number) => items.reduce((total, item) => total + of(item), 0);

export function nextNumber(records: { number: string }[], prefix: string, date: string): string {
  const stem = `${prefix}-${date.slice(0, 4)}-`;
  const highest = records.reduce(
    (max, record) => (record.number.startsWith(stem) ? Math.max(max, Number(record.number.slice(stem.length)) || 0) : max),
    0,
  );
  return `${stem}${String(highest + 1).padStart(4, "0")}`;
}

type Collection =
  | "requisitions" | "orders" | "receipts" | "invoices" | "returns" | "adjustments" | "transfers"
  | "boms" | "routings" | "workOrders" | "materialIssues" | "materialReturns" | "inspections" | "enquiries" | "quotations" | "salesOrders" | "dispatches";

export function findDoc<K extends Collection>(data: OperationsData, key: K, id: string): OperationsData[K][number] {
  const record = (data[key] as DocBase[]).find((item) => item.id === id);
  check(record, "This record no longer exists.");
  return record as OperationsData[K][number];
}

/** Inserts or replaces a document. */
export function put<K extends Collection>(data: OperationsData, key: K, record: OperationsData[K][number]): Result {
  const list = data[key] as DocBase[];
  const index = list.findIndex((item) => item.id === record.id);
  const next = index === -1 ? [record as DocBase, ...list] : list.with(index, record as DocBase);
  return { data: { ...data, [key]: next }, id: record.id };
}

/** Common document fields, keeping number and history when editing. */
export function docBase(
  existing: DocBase | undefined,
  records: DocBase[],
  prefix: string,
  date: string,
  ctx: Context,
  action: string,
): DocBase {
  return {
    id: existing?.id ?? newId(),
    number: existing?.number ?? nextNumber(records, prefix, date),
    date,
    createdAt: existing?.createdAt ?? ctx.now,
    updatedAt: ctx.now,
    isSample: existing?.isSample ?? ctx.sample,
    history: [...(existing?.history ?? []), { at: ctx.now, action }],
  };
}

export function stamp<T extends DocBase>(record: T, ctx: Context, action: string, by?: string): T {
  return { ...record, updatedAt: ctx.now, history: [...record.history, { at: ctx.now, action, by }] };
}

/* ---------- Master lookups ---------- */

export function unitOf(masters: MasterData, id: string) {
  const unit = masters.units.find((item) => item.id === id);
  return { symbol: unit?.symbol ?? "?", precision: unit?.precision ?? 3 };
}

export function activeMaterial(masters: MasterData, id: string): MaterialMaster {
  const material = masters.materials.find((item) => item.id === id);
  check(material, "Select a material from the Raw Material Master.");
  check(material.status === "active", `${material.name} is inactive and cannot be used in new transactions.`);
  return material;
}

export function activeSupplier(masters: MasterData, id: string) {
  const supplier = masters.suppliers.find((item) => item.id === id);
  check(supplier, "Select a supplier from the Supplier Master.");
  check(supplier.status === "active", `${supplier.name} is inactive and cannot be used in new transactions.`);
  return supplier;
}

export function activeWarehouse(masters: MasterData, id: string, locationId = "") {
  const warehouse = masters.warehouses.find((item) => item.id === id);
  check(warehouse, "Select a warehouse.");
  check(warehouse.status === "active", `${warehouse.name} is inactive.`);
  const places = (warehouse.locations ?? []).filter((place) => place.active);
  if (locationId) check(places.some((place) => place.id === locationId), `That storage location is not part of ${warehouse.name}.`);
  return warehouse;
}

/** An authorised approver is an active production manager or administrator. */
export const approvers = (masters: MasterData) =>
  masters.employees.filter(
    (employee) => employee.status === "active" && ["Production Manager", "Administrator"].includes(employee.employeeType),
  );

export function approver(masters: MasterData, id: string): string {
  const employee = approvers(masters).find((item) => item.id === id);
  check(employee, "Choose an authorised approver (a production manager or administrator).");
  return employee.name;
}

export function itemRef(masters: MasterData, material: MaterialMaster): ItemRef {
  const factor = material.purchaseUnitId === material.stockUnitId ? 1 : Number(material.purchaseFactor);
  check(factor > 0, `Set the purchase conversion for ${material.name} in the Raw Material Master.`);
  return {
    materialId: material.id,
    materialCode: material.code,
    materialName: material.name,
    unit: unitOf(masters, material.purchaseUnitId).symbol,
    stockUnit: unitOf(masters, material.stockUnitId).symbol,
    factor,
  };
}

/** A positive quantity with no more decimals than its unit allows. */
export function checkQuantity(value: number, masters: MasterData, unitId: string, label: string, allowZero = false) {
  check(Number.isFinite(value) && (allowZero ? value >= 0 : value > 0), `${label}: enter a quantity ${allowZero ? "of zero or more" : "greater than zero"}.`);
  const { precision, symbol } = unitOf(masters, unitId);
  check(Math.abs(value - round(value, precision)) < 1e-9, `${label}: ${symbol} allows ${precision} decimal place${precision === 1 ? "" : "s"}.`);
}
