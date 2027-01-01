"use client";

/*
 * Holds the profiles, who is signed in and the activity list in this browser.
 * A server sign-in would replace this file: everything else only asks "who is
 * signed in" and "may they".
 */
import { useSyncExternalStore } from "react";
import { toast } from "@/lib/toast";
import { RuleError } from "@/operations/core";
import type { AuditItem } from "./action-guard";
import { can, NO_PERMISSION } from "./permission-check";
import type { Resource } from "./permissions";
import type { Action, Actor, UserProfile } from "./types";
import {
  actorOf,
  changePassword,
  markSignedIn,
  parseDirectory,
  removeProfile,
  saveDetails,
  saveProfile,
  SESSION_KEY,
  userById,
  USERS_KEY,
  verify,
  type Directory,
  type OwnDetails,
  type ProfileInput,
} from "./user-profiles";

export type AuditEntry = AuditItem & { id: string; at: string; actor: Actor };

const AUDIT_KEY = "mpsd.audit.v1";
const AUDIT_LIMIT = 300;

const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

// Kept in memory as well, for browsers that block storage.
const memory: Record<string, string> = {};
const readRaw = (key: string) => {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return memory[key] ?? null;
  }
};
const writeRaw = (key: string, value: string) => {
  memory[key] = value;
  try {
    window.localStorage.setItem(key, value);
  } catch {}
};

/** Parsed once per stored value, so snapshots stay the same between changes. */
function cached<T>(key: string, parse: (raw: string | null) => T) {
  let raw: string | null | undefined;
  let value: T;
  return () => {
    const next = readRaw(key);
    if (next !== raw) {
      raw = next;
      value = parse(next);
    }
    return value;
  };
}

const readDirectory = cached(USERS_KEY, parseDirectory);
const readSession = cached(SESSION_KEY, (raw) => raw ?? "");

const readAudit = cached(AUDIT_KEY, (raw): AuditEntry[] => {
  try {
    const entries = raw ? (JSON.parse(raw) as AuditEntry[]) : [];
    return Array.isArray(entries) ? entries : [];
  } catch {
    return [];
  }
});

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === USERS_KEY || event.key === SESSION_KEY || event.key === AUDIT_KEY) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** `null` while rendering on the server: nobody is known and nothing is permitted yet. */
export const useDirectory = (): Directory | null => useSyncExternalStore(subscribe, readDirectory, () => null);
export const useSessionId = (): string | null => useSyncExternalStore(subscribe, readSession, () => null);

const NONE: AuditEntry[] = [];
export const useAudit = () => useSyncExternalStore(subscribe, readAudit, () => NONE);

/** The signed-in person, as long as they are still allowed to sign in. */
export const currentUser = (): UserProfile | null => readDirectory().users.find((u) => u.id === readSession() && u.canLogin) ?? null;

export function recordAudit(actor: Actor, items: AuditItem[], at: string) {
  if (!items.length) return;
  const entries = items.map((item, i) => ({ ...item, id: `${at}-${i}-${Math.random().toString(36).slice(2, 7)}`, at, actor }));
  writeRaw(AUDIT_KEY, JSON.stringify([...entries, ...readAudit()].slice(0, AUDIT_LIMIT)));
  notify();
}

/** For actions that are not a save of records, such as restoring the starting data. */
export function demand(resource: Resource, action: Action) {
  const user = currentUser();
  if (user && can(user, resource, action)) return true;
  toast.error("Not allowed", NO_PERMISSION);
  return false;
}

const messageOf = (error: unknown) => (error instanceof RuleError ? error.message : "Something went wrong.");

function write(next: Directory) {
  writeRaw(USERS_KEY, JSON.stringify(next));
  notify();
}

/* ---------- Signing in and out ---------- */

function open(user: UserProfile) {
  write(markSignedIn(readDirectory(), user.id, new Date().toISOString()));
  writeRaw(SESSION_KEY, user.id);
  notify();
}

/** Returns why it was refused, or `null` when signed in. */
export function signIn(loginId: string, password: string): string | null {
  try {
    open(verify(readDirectory(), loginId, password));
    return null;
  } catch (error) {
    return messageOf(error);
  }
}

/** One click on a card, only while the owner keeps that switched on. */
export function signInAs(id: string): string | null {
  const data = readDirectory();
  const user = data.users.find((u) => u.id === id);
  if (!data.quickSignIn || !user?.canLogin) return "Please sign in with your Login ID and password.";
  open(user);
  return null;
}

export function signOut() {
  writeRaw(SESSION_KEY, "");
  notify();
}

/* ---------- The owner manages profiles ---------- */

function manage(apply: (data: Directory) => Directory, summary: string, reference: string, done: string) {
  if (!demand("users", "manage")) return false;
  const actor = actorOf(currentUser()!);
  try {
    write(apply(readDirectory()));
  } catch (error) {
    toast.error("Not saved", messageOf(error));
    return false;
  }
  recordAudit(actor, [{ resource: "users", action: "manage", reference, summary }], new Date().toISOString());
  toast.success(done);
  return true;
}

export const saveUser = (input: ProfileInput, id: string | null) =>
  manage((data) => saveProfile(data, input, id, `usr-${Date.now().toString(36)}`), id ? "Profile or permissions changed" : "Profile added", input.displayName.trim(), id ? "Profile saved" : "Profile added");

export const deleteUser = (id: string) => {
  const name = readDirectory().users.find((u) => u.id === id)?.displayName ?? "Profile";
  return manage((data) => removeProfile(data, id), "Profile removed", name, "Profile removed");
};

export const setQuickSignIn = (quickSignIn: boolean) =>
  manage((data) => ({ ...data, quickSignIn }), quickSignIn ? "One-click sign in switched on" : "One-click sign in switched off", "Sign-in page", "Saved");

/* ---------- Anyone keeps their own details ---------- */

function own(apply: (data: Directory, id: string) => Directory, done: string) {
  const user = currentUser();
  if (!user) return false;
  try {
    write(apply(readDirectory(), user.id));
  } catch (error) {
    toast.error("Not saved", messageOf(error));
    return false;
  }
  recordAudit(actorOf(userById(readDirectory(), user.id)), [{ resource: "users", action: "edit", reference: user.displayName, summary: done }], new Date().toISOString());
  toast.success(done);
  return true;
}

export const saveMyDetails = (input: OwnDetails) => own((data, id) => saveDetails(data, id, input), "Details saved");
export const changeMyPassword = (current: string, next: string) => own((data, id) => changePassword(data, id, current, next), "Password changed");
