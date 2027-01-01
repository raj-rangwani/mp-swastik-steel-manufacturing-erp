import type { AnyRecord, MasterData, MasterKey } from "@/types/masters";

export type Change =
  | { type: "put"; master: MasterKey; record: AnyRecord }
  | { type: "delete"; master: MasterKey; id: string };

export interface LoadResult {
  data: MasterData;
  /** `false` when changes cannot survive a reload. */
  persistent: boolean;
  /** Something the user should know about how the data was loaded. */
  notice?: string;
}

/**
 * Storage for master records. Implement this against a database (or an HTTP API
 * in front of one) to replace the browser adapter. `commit` is one transaction.
 */
export interface MasterRepository {
  load(): Promise<LoadResult>;
  commit(changes: Change[]): Promise<MasterData>;
  reset(): Promise<MasterData>;
}

export function applyChanges(data: MasterData, changes: Change[]): MasterData {
  const next = { ...data } as unknown as Record<MasterKey, AnyRecord[]>;
  for (const change of changes) {
    const records = next[change.master];
    if (change.type === "delete") {
      next[change.master] = records.filter((record) => record.id !== change.id);
    } else {
      const index = records.findIndex((record) => record.id === change.record.id);
      next[change.master] = index === -1 ? [change.record, ...records] : records.with(index, change.record);
    }
  }
  return next as unknown as MasterData;
}
