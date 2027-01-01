import type { AnyRecord, FormValues, MasterData, MasterKey, RecordStatus } from "@/types/masters";
import { moduleByKey } from "./config";
import { STATUS_LABELS } from "./config/shared";
import { findReferences, recordsOf } from "./relations";
import type { Change } from "./repository";
import { normalise, validateRecord, type FieldErrors } from "./validation";

/*
 * Business rules for master records. Each operation returns the changes to
 * commit, so it does not depend on where the data is stored.
 */

export type ServiceResult =
  | { ok: true; changes: Change[]; record: AnyRecord }
  | { ok: false; message: string; errors?: FieldErrors };

const fail = (message: string, errors?: FieldErrors): ServiceResult => ({ ok: false, message, errors });
const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export function nextCode(data: MasterData, key: MasterKey): string {
  const prefix = `${moduleByKey[key].codePrefix}-`;
  const highest = recordsOf(data, key)
    .map((record) => (record.code.startsWith(prefix) ? Number(record.code.slice(prefix.length)) : 0))
    .reduce((max, value) => (Number.isInteger(value) && value > max ? value : max), 0);
  return `${prefix}${String(highest + 1).padStart(3, "0")}`;
}

/** Keeps each preferred supplier's supply list in step with the material. */
function supplierLinks(data: MasterData, material: AnyRecord, now: string): Change[] {
  const supplier = data.suppliers.find((item) => item.id === material.preferredSupplierId);
  if (!supplier || supplier.materialIds?.includes(material.id)) return [];
  const record = { ...supplier, materialIds: [...(supplier.materialIds ?? []), material.id], updatedAt: now };
  return [{ type: "put", master: "suppliers", record }];
}

export function saveRecord(data: MasterData, key: MasterKey, values: FormValues, id?: string): ServiceResult {
  const moduleDef = moduleByKey[key];
  const existing = id ? recordsOf(data, key).find((record) => record.id === id) : undefined;
  if (id && !existing) return fail("This record no longer exists.");

  // Locked fields keep their saved value whatever was submitted.
  const locked = moduleDef.sections.flatMap((section) => section.fields).filter((field) => field.lockedOnEdit);
  const input = existing
    ? { ...values, ...Object.fromEntries(locked.map((field) => [field.key, existing[field.key]])) }
    : values;

  const errors = validateRecord(moduleDef, input, data, existing);

  if (key === "suppliers" && existing) {
    const supplied = new Set(input.materialIds as string[] | undefined);
    const dependent = data.materials.find((item) => item.preferredSupplierId === existing.id && !supplied.has(item.id));
    if (dependent) {
      errors.materialIds = `${dependent.name} names this supplier as its default, so it cannot be removed here.`;
    }
  }
  if (Object.keys(errors).length > 0) return fail("Please correct the highlighted fields.", errors);

  const now = new Date().toISOString();
  const clean = normalise(moduleDef, input, data);
  if (key === "materials") {
    if (clean.purchaseUnitId === clean.stockUnitId) clean.purchaseFactor = 1;
    if (clean.consumptionUnitId === clean.stockUnitId) clean.consumptionFactor = 1;
  }

  const record = {
    ...existing,
    ...clean,
    id: existing?.id ?? newId(),
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    isSample: existing?.isSample ?? false,
  } as AnyRecord;

  const changes: Change[] = [{ type: "put", master: key, record }];
  if (key === "materials") changes.push(...supplierLinks(data, record, now));
  return { ok: true, changes, record };
}

export function setStatus(data: MasterData, key: MasterKey, id: string, status: RecordStatus): ServiceResult {
  const existing = recordsOf(data, key).find((record) => record.id === id);
  if (!existing) return fail("This record no longer exists.");
  if (existing.status === status) return fail(`Already ${STATUS_LABELS[status].toLowerCase()}.`);
  const record = { ...existing, status, updatedAt: new Date().toISOString() };
  return { ok: true, changes: [{ type: "put", master: key, record }], record };
}

export function deleteRecord(data: MasterData, key: MasterKey, id: string): ServiceResult {
  const moduleDef = moduleByKey[key];
  const existing = recordsOf(data, key).find((record) => record.id === id);
  if (!existing) return fail("This record no longer exists.");
  if (!moduleDef.deletable) return fail(`A ${moduleDef.singular.toLowerCase()} can be deactivated, not deleted.`);

  const count = findReferences(data, key, id).length;
  if (count > 0) {
    return fail(
      `${existing.name} is used by ${count} other record${count === 1 ? "" : "s"} and cannot be deleted. Deactivate it instead.`,
    );
  }
  return { ok: true, changes: [{ type: "delete", master: key, id }], record: existing };
}
