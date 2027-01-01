"use client";

import { useSyncExternalStore } from "react";
import { currentUser, demand, recordAudit } from "@/auth/access-provider";
import { attribute, authorizeOperation, PermissionError, type AuditItem } from "@/auth/action-guard";
import { actorOf } from "@/auth/user-profiles";
import { toBusinessDate } from "@/lib/date";
import { toast } from "@/lib/toast";
import type { OperationsData } from "@/types/operations";
import type { Context, Result } from "./core";
import { LocalStorageOperationsRepository, OPERATIONS_KEY, type OperationsRepository } from "./repository";

export type OperationsState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; data: OperationsData; persistent: boolean; notice?: string };

/** The one place to swap in a database-backed repository. */
const repository: OperationsRepository = new LocalStorageOperationsRepository();

const LOADING: OperationsState = { status: "loading" };
let state: OperationsState = LOADING;
let started = false;
const listeners = new Set<() => void>();

function publish(next: OperationsState) {
  state = next;
  listeners.forEach((listener) => listener());
}

const messageOf = (error: unknown) => (error instanceof Error ? error.message : "Something went wrong.");

export async function loadOperations() {
  started = true;
  try {
    publish({ status: "ready", ...(await repository.load()) });
  } catch (error) {
    publish({ status: "error", message: messageOf(error) });
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!started) void loadOperations();
  const onStorage = (event: StorageEvent) => {
    if (event.key === OPERATIONS_KEY) void loadOperations();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export const useOperations = () => useSyncExternalStore(subscribe, () => state, () => LOADING);

export const context = (): Context => ({ today: toBusinessDate(new Date()), now: new Date().toISOString(), sample: false });

/** A second click while a save is running, or just after it, must not post twice. */
const REPEAT_WINDOW_MS = 600;
let saving = false;
let savedAt = 0;

/**
 * Applies one service call atomically. Returns the document id, or `null` after
 * showing why the rules refused it. A repeated click also returns `null`.
 */
export async function run(
  service: (data: OperationsData, ctx: Context) => Result,
  success: string | ((data: OperationsData, id: string) => string),
): Promise<string | null> {
  if (saving || Date.now() - savedAt < REPEAT_WINDOW_MS) return null;
  saving = true;
  let id = "";
  try {
    const user = currentUser();
    // Nothing is saved without a signed-in person.
    if (!user) throw new PermissionError();
    const actor = actorOf(user);
    const ctx = context();
    let audit: AuditItem[] = [];
    const data = await repository.transact((current) => {
      const result = service(current, ctx);
      id = result.id;
      // Every save passes here, so a role cannot write what it may not, whichever screen asked.
      audit = authorizeOperation(user, current, result.data);
      return attribute(result.data, current, actor, ctx.now);
    });
    recordAudit(actor, audit, ctx.now);
    savedAt = Date.now();
    if (state.status === "ready") publish({ ...state, data });
    // An empty message saves quietly, for bookkeeping the user did not ask for.
    const message = typeof success === "string" ? success : success(data, id);
    if (message) toast.success(message);
    return id;
  } catch (error) {
    toast.error(error instanceof PermissionError ? "Not allowed" : "Not saved", messageOf(error));
    return null;
  } finally {
    saving = false;
  }
}

/** Returns `false` when the role may not reset, so that nothing else is restored either. */
export async function resetOperations() {
  if (!demand("settings", "manage")) return false;
  try {
    const data = await repository.reset();
    publish({ status: "ready", data, persistent: state.status === "ready" ? state.persistent : true });
    return true;
  } catch (error) {
    toast.error("Reset failed", messageOf(error));
    return false;
  }
}
