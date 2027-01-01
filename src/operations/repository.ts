import { fetchApi } from "@/lib/api-client";
import type { OperationsData, OperationsSettings } from "@/types/operations";

/**
 * Storage for transactions. `transact` must apply the change to the latest data
 * and save all of it or none, which a database repository would do in one
 * database transaction.
 */
export interface OperationsRepository {
  load(): Promise<{ data: OperationsData; persistent: boolean; notice?: string }>;
  transact(change: (current: OperationsData) => OperationsData): Promise<OperationsData>;
  reset(): Promise<OperationsData>;
}

export const OPERATIONS_KEY = "mpsd.operations.v1";

export const DEFAULT_SETTINGS: OperationsSettings = {
  companyName: "MP Swastik Doors",
  companyAddress: "",
  companyGstin: "",
  // Assumed: confirm it, since it decides CGST/SGST against IGST.
  companyState: "Maharashtra",
  gstRates: [0, 5, 12, 18, 28],
  criticalPercent: 50,
  allowOverReceipt: false,
  overReceiptPercent: 5,
};

const LISTS = ["requisitions", "orders", "receipts", "invoices", "returns", "adjustments", "transfers", "batches", "movements"] as const;

/** Returns the stored data, or `null` when it is not a usable data set. */
export function parseOperations(raw: string): OperationsData | null {
  try {
    const data = JSON.parse(raw) as OperationsData;
    const listsValid = LISTS.every((key) => Array.isArray(data?.[key]) && data[key].every((item) => typeof item?.id === "string"));
    const movementsValid = listsValid && data.movements.every((m) => Number.isFinite(m.quantity) && Number.isFinite(m.value));
    return movementsValid ? { ...data, settings: { ...DEFAULT_SETTINGS, ...data.settings } } : null;
  } catch {
    return null;
  }
}

const fetchSeed = () => fetchApi<OperationsData>("/api/operations/seed");

export class LocalStorageOperationsRepository implements OperationsRepository {
  private memory: OperationsData | null = null;

  async load() {
    let raw: string | null;
    try {
      raw = window.localStorage.getItem(OPERATIONS_KEY);
    } catch {
      this.memory ??= await fetchSeed();
      return { data: this.memory, persistent: false, notice: "Browser storage is unavailable, so transactions will be lost on reload." };
    }
    if (raw !== null) {
      const data = parseOperations(raw);
      if (data) return { data, persistent: true };
    }

    const seed = await fetchSeed();
    try {
      // Another tab may have seeded while we were fetching.
      const latest = window.localStorage.getItem(OPERATIONS_KEY);
      const existing = latest === null ? null : parseOperations(latest);
      if (existing) return { data: existing, persistent: true };
      if (latest !== null) window.localStorage.setItem(`${OPERATIONS_KEY}.unreadable`, latest);
      this.write(seed);
      return {
        data: seed,
        persistent: true,
        notice: raw === null ? undefined : "Saved transactions could not be read and were replaced with the starting records. A copy of the old data was kept.",
      };
    } catch {
      this.memory = seed;
      return { data: seed, persistent: false, notice: "Browser storage is full, so transactions will not be saved." };
    }
  }

  async transact(change: (current: OperationsData) => OperationsData) {
    if (this.memory) return (this.memory = change(this.memory));
    // Read, change and write without awaiting in between, so nothing can interleave.
    const raw = window.localStorage.getItem(OPERATIONS_KEY);
    const current = raw === null ? null : parseOperations(raw);
    if (!current) throw new Error("Saved data is missing or unreadable. Reload the page and try again.");
    const next = change(current);
    this.write(next);
    return next;
  }

  async reset() {
    const seed = await fetchSeed();
    if (this.memory) return (this.memory = seed);
    this.write(seed);
    return seed;
  }

  private write(data: OperationsData) {
    try {
      window.localStorage.setItem(OPERATIONS_KEY, JSON.stringify(data));
    } catch {
      throw new Error("The browser refused to save. Its storage may be full or blocked.");
    }
  }
}
