"use client";

import { useSyncExternalStore } from "react";
import { currentUser, demand, recordAudit } from "@/auth/access-provider";
import { authorizeMasters, PermissionError } from "@/auth/action-guard";
import { actorOf } from "@/auth/user-profiles";
import { toast } from "@/lib/toast";
import { stockGuard } from "@/operations/guards";
import type { FormValues, MasterData, MasterKey, RecordStatus } from "@/types/masters";
import { moduleByKey } from "./config";
import { STATUS_LABELS } from "./config/shared";
import { LocalStorageMasterRepository, STORAGE_KEY } from "./local-storage.repository";
import type { MasterRepository } from "./repository";
import { deleteRecord, saveRecord, setStatus, type ServiceResult } from "./service";

export type MasterState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; data: MasterData; persistent: boolean; notice?: string };

/** The one place to swap in a database-backed repository. */
const repository: MasterRepository = new LocalStorageMasterRepository();

const LOADING: MasterState = { status: "loading" };
let state: MasterState = LOADING;
let started = false;
const listeners = new Set<() => void>();

function publish(next: MasterState) {
  state = next;
  listeners.forEach((listener) => listener());
}

const messageOf = (error: unknown) => (error instanceof Error ? error.message : "Something went wrong.");

export async function loadMasters() {
  started = true;
  try {
    const result = await repository.load();
    publish({ status: "ready", ...result });
  } catch (error) {
    publish({ status: "error", message: messageOf(error) });
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!started) void loadMasters();
  // Pick up changes saved by another tab.
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) void loadMasters();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** The server always renders the loading state, so hydration cannot disagree. */
export const useMasters = () => useSyncExternalStore(subscribe, () => state, () => LOADING);

async function commit(result: ServiceResult, success: (result: ServiceResult & { ok: true }) => string) {
  if (!result.ok) return result;
  try {
    const user = currentUser();
    if (!user) throw new PermissionError();
    const audit = state.status === "ready" ? authorizeMasters(user, state.data, result.changes) : [];
    const data = await repository.commit(result.changes);
    recordAudit(actorOf(user), audit, new Date().toISOString());
    if (state.status === "ready") publish({ ...state, data });
    toast.success(success(result));
    return result;
  } catch (error) {
    const message = messageOf(error);
    // Every caller shows a refusal itself, so it is not announced twice.
    if (!(error instanceof PermissionError)) toast.error("Not saved", message);
    return { ok: false as const, message };
  }
}

const notReady: ServiceResult = { ok: false, message: "Master data is still loading." };

export function save(key: MasterKey, values: FormValues, id?: string) {
  let result = state.status === "ready" ? saveRecord(state.data, key, values, id) : notReady;
  if (result.ok && state.status === "ready") {
    const errors = stockGuard(state.data, key, values, id);
    if (Object.keys(errors).length) result = { ok: false, message: "Please correct the highlighted fields.", errors };
  }
  const verb = id ? "updated" : "created";
  return commit(result, ({ record }) => `${moduleByKey[key].singular} ${record.code} ${verb}`);
}

export async function changeStatus(key: MasterKey, id: string, status: RecordStatus) {
  const result = state.status === "ready" ? setStatus(state.data, key, id, status) : notReady;
  const outcome = await commit(result, ({ record }) => `${record.name} is now ${STATUS_LABELS[status].toLowerCase()}`);
  if (!outcome.ok) toast.error("Status not changed", outcome.message);
  return outcome;
}

export async function remove(key: MasterKey, id: string) {
  const result = state.status === "ready" ? deleteRecord(state.data, key, id) : notReady;
  const outcome = await commit(result, ({ record }) => `${record.name} deleted`);
  if (!outcome.ok) toast.error("Cannot delete", outcome.message);
  return outcome;
}

export async function resetMasters() {
  if (!demand("settings", "manage")) return;
  try {
    const data = await repository.reset();
    publish({ status: "ready", data, persistent: state.status === "ready" ? state.persistent : true });
    toast.success("Starting records restored");
  } catch (error) {
    toast.error("Reset failed", messageOf(error));
  }
}
