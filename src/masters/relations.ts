import type { AnyRecord, MasterData, MasterKey } from "@/types/masters";
import { masterModules } from "./config";

export interface Reference {
  master: MasterKey;
  record: AnyRecord;
  field: string;
}

export const recordsOf = (data: MasterData, key: MasterKey) => data[key] as unknown as AnyRecord[];

/** Every record that points at `id`, found through the `ref` fields of each module. */
export function findReferences(data: MasterData, target: MasterKey, id: string): Reference[] {
  const references: Reference[] = [];
  for (const moduleDef of masterModules) {
    const refFields = moduleDef.sections
      .flatMap((section) => section.fields)
      .filter((field) => field.ref?.master === target);
    if (refFields.length === 0) continue;

    for (const record of recordsOf(data, moduleDef.key)) {
      for (const field of refFields) {
        const value = record[field.key];
        if (Array.isArray(value) ? value.includes(id) : value === id) {
          const label = typeof field.label === "string" ? field.label : field.key;
          references.push({ master: moduleDef.key, record, field: label });
        }
      }
    }
  }
  return references;
}
