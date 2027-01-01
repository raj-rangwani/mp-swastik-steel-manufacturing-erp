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
const VERSION_KEY = `${OPERATIONS_KEY}.seed`;
const SEED_VERSION = "2";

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
  dispatchRequired: [],
  legalName: "",
  companyCity: "",
  companyPincode: "",
  bankName: "",
  bankAccountName: "",
  bankAccountNumber: "",
  bankIfsc: "",
  bankBranch: "",
  invoiceTerms: "",
  roundInvoice: true,
  combineDispatches: false,
  eInvoiceApplies: "unknown",
  // General limit between states, and Maharashtra's limit within the state. Confirm both.
  ewayInterLimit: 50000,
  ewayIntraLimit: 100000,
};

const LISTS = ["requisitions", "orders", "receipts", "invoices", "returns", "adjustments", "transfers", "batches", "movements"] as const;

/** Added after data was first being saved, so older data does not have them yet. */
const LATER_LISTS = ["boms", "routings", "workOrders", "materialIssues", "materialReturns", "inspections", "checklists", "finishedMovements", "enquiries", "quotations", "salesOrders", "dispatches", "salesInvoices", "payments", "compliance"] as const;

/** Returns the stored data, or `null` when it is not a usable data set. */
export function parseOperations(raw: string): OperationsData | null {
  try {
    const data = JSON.parse(raw) as OperationsData;
    for (const key of LATER_LISTS) if (data && data[key] === undefined) data[key] = [];
    const listsValid = [...LISTS, ...LATER_LISTS].every((key) => Array.isArray(data?.[key]) && data[key].every((item) => typeof item?.id === "string"));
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
      if (data) return { data: await this.upgrade(data), persistent: true };
    }

    const seed = await fetchSeed();
    try {
      // Another tab may have seeded while we were fetching.
      const latest = window.localStorage.getItem(OPERATIONS_KEY);
      const existing = latest === null ? null : parseOperations(latest);
      if (existing) return { data: existing, persistent: true };
      if (latest !== null) window.localStorage.setItem(`${OPERATIONS_KEY}.unreadable`, latest);
      this.write(seed);
      window.localStorage.setItem(VERSION_KEY, SEED_VERSION);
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

  /**
   * Populates newly introduced workflow sections (manufacturing, QC, finished
   * goods, sales, dispatch, billing) in existing browsers without deleting
   * records the user already created.
   */
  private async upgrade(data: OperationsData): Promise<OperationsData> {
    try {
      if (window.localStorage.getItem(VERSION_KEY) === SEED_VERSION) return data;
      const seed = await fetchSeed();
      const fillEmpty = <T>(current: T[], fresh: T[]) => (current.length > 0 ? current : fresh);

      const needsManufacturing = data.boms.length === 0 && data.routings.length === 0 && data.workOrders.length === 0;
      const needsSales = data.enquiries.length === 0 && data.quotations.length === 0 && data.salesOrders.length === 0;
      const needsDispatch = data.dispatches.length === 0 && needsSales;
      const needsBilling = data.salesInvoices.length === 0 && needsDispatch;

      const existingMovementIds = new Set(data.movements.map((m) => m.id));
      const issueMovements = needsManufacturing
        ? seed.movements.filter((m) => (m.sourceType === "material_issue" || m.sourceType === "material_return") && !existingMovementIds.has(m.id))
        : [];

      const next: OperationsData = {
        ...data,
        boms: needsManufacturing ? seed.boms : data.boms,
        routings: needsManufacturing ? seed.routings : data.routings,
        workOrders: needsManufacturing ? seed.workOrders : data.workOrders,
        materialIssues: needsManufacturing ? seed.materialIssues : data.materialIssues,
        materialReturns: needsManufacturing ? seed.materialReturns : data.materialReturns,
        inspections: needsManufacturing ? fillEmpty(data.inspections, seed.inspections) : data.inspections,
        checklists: fillEmpty(data.checklists, seed.checklists),
        finishedMovements: needsManufacturing ? fillEmpty(data.finishedMovements, seed.finishedMovements) : data.finishedMovements,
        movements: issueMovements.length > 0 ? [...data.movements, ...issueMovements] : data.movements,
        enquiries: needsSales ? seed.enquiries : data.enquiries,
        quotations: needsSales ? seed.quotations : data.quotations,
        salesOrders: needsSales ? seed.salesOrders : data.salesOrders,
        dispatches: needsDispatch ? seed.dispatches : data.dispatches,
        salesInvoices: needsBilling ? seed.salesInvoices : data.salesInvoices,
        payments: needsBilling ? seed.payments : data.payments,
      };
      this.write(next);
      window.localStorage.setItem(VERSION_KEY, SEED_VERSION);
      return next;
    } catch {
      return data;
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
    try {
      window.localStorage.setItem(VERSION_KEY, SEED_VERSION);
    } catch {
      // ignore
    }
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
