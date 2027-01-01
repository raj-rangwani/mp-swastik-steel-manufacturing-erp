import { fetchApi } from "@/lib/api-client";
import type { MasterData, MasterKey } from "@/types/masters";
import { masterModules } from "./config";
import { applyChanges, type Change, type LoadResult, type MasterRepository } from "./repository";

export const STORAGE_KEY = "mpsd.masters.v1";
const BACKUP_KEY = `${STORAGE_KEY}.unreadable`;

const VERSION_KEY = `${STORAGE_KEY}.seed`;
const SEED_VERSION = "4";

const fetchSeed = () => fetchApi<MasterData>("/api/masters/seed");

/** Returns the stored data, or `null` when it is not a usable master data set. */
function parse(raw: string): MasterData | null {
  try {
    const data = JSON.parse(raw) as Record<MasterKey, unknown>;
    const valid = masterModules.every((module) => {
      const records = data?.[module.key];
      return (
        Array.isArray(records) &&
        records.every((item) => typeof item?.id === "string" && typeof item.code === "string" && typeof item.name === "string")
      );
    });
    return valid ? (data as unknown as MasterData) : null;
  } catch {
    return null;
  }
}

/** Keeps master records in this browser only. */
export class LocalStorageMasterRepository implements MasterRepository {
  /** Used instead of storage when the browser blocks it. */
  private memory: MasterData | null = null;

  async load(): Promise<LoadResult> {
    let raw: string | null;
    try {
      raw = window.localStorage.getItem(STORAGE_KEY);
    } catch {
      this.memory ??= await fetchSeed();
      return {
        data: this.memory,
        persistent: false,
        notice: "Browser storage is unavailable, so changes will be lost when the page is closed or reloaded.",
      };
    }

    if (raw !== null) {
      const data = parse(raw);
      if (data) return { data: await this.upgrade(data), persistent: true };
    }

    const seed = await fetchSeed();
    let notice: string | undefined;
    try {
      if (raw !== null) {
        window.localStorage.setItem(BACKUP_KEY, raw);
        notice = "Saved master data could not be read and was replaced with the starting records. A copy of the old data was kept.";
      }
      this.write(seed);
      window.localStorage.setItem(VERSION_KEY, SEED_VERSION);
      return { data: seed, persistent: true, notice };
    } catch {
      this.memory = seed;
      return { data: seed, persistent: false, notice: "Browser storage is full, so changes will not be saved." };
    }
  }

  /**
   * Refreshes untouched starting records when the seed revision advances, while
   * keeping every record the user created or edited completely intact.
   */
  private async upgrade(data: MasterData): Promise<MasterData> {
    try {
      if (window.localStorage.getItem(VERSION_KEY) === SEED_VERSION) return data;
      const seed = await fetchSeed();
      const refresh = <T extends { id: string; isSample: boolean; createdAt: string; updatedAt: string }>(
        current: T[],
        fresh: T[],
      ): T[] =>
        current.map((record) =>
          record.isSample && record.updatedAt === record.createdAt
            ? (fresh.find((item) => item.id === record.id) ?? record)
            : record,
        );
      const next: MasterData = {
        ...data,
        materials: refresh(data.materials, seed.materials),
        products: refresh(data.products, seed.products),
        suppliers: refresh(data.suppliers, seed.suppliers),
        customers: refresh(data.customers, seed.customers),
        employees: refresh(data.employees, seed.employees),
        machines: refresh(data.machines, seed.machines),
        warehouses: refresh(data.warehouses, seed.warehouses),
      };
      this.write(next);
      window.localStorage.setItem(VERSION_KEY, SEED_VERSION);
      return next;
    } catch {
      return data;
    }
  }

  async commit(changes: Change[]): Promise<MasterData> {
    if (this.memory) return (this.memory = applyChanges(this.memory, changes));
    // Re-read first, so edits made in another tab are not overwritten.
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const current = raw === null ? null : parse(raw);
    if (!current) throw new Error("Saved data is missing or unreadable. Reload the page and try again.");
    const next = applyChanges(current, changes);
    this.write(next);
    return next;
  }

  async reset(): Promise<MasterData> {
    const seed = await fetchSeed();
    if (this.memory) return (this.memory = seed);
    this.write(seed);
    return seed;
  }

  private write(data: MasterData) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      throw new Error("The browser refused to save. Its storage may be full or blocked.");
    }
  }
}
