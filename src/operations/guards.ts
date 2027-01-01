/* Master changes that would corrupt recorded stock are refused. */
import type { FieldErrors } from "@/masters/validation";
import type { FormValues, MasterData, MasterKey } from "@/types/masters";
import type { StorageLocation } from "@/types/masters";
import { OPERATIONS_KEY, parseOperations } from "./repository";
import { balances } from "./stock";

export function stockGuard(masters: MasterData, key: MasterKey, values: FormValues, id?: string): FieldErrors {
  if (!id || (key !== "materials" && key !== "warehouses")) return {};
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(OPERATIONS_KEY);
  } catch {}
  const data = raw ? parseOperations(raw) : null;
  if (!data) return {};

  if (key === "materials") {
    const material = masters.materials.find((m) => m.id === id);
    if (material && values.stockUnitId !== material.stockUnitId && data.movements.some((m) => m.materialId === id)) {
      return { stockUnitId: "The stock unit cannot change once the material has stock history." };
    }
    return {};
  }
  const kept = new Set(((values.locations as StorageLocation[] | undefined) ?? []).map((l) => l.id));
  const stranded = [...balances(data.movements).values()].some((b) => b.warehouseId === id && b.quantity > 0 && b.locationId && !kept.has(b.locationId));
  return stranded ? { locations: "A location that holds stock cannot be removed. Transfer the stock out first." } : {};
}
