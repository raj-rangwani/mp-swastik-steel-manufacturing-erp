/*
 * The check every save passes through, whichever button or page started it.
 * It compares the records before and after, so a new screen or a new rule
 * cannot save something its user is not permitted to change.
 */
import type { MasterData } from "@/types/masters";
import type { OperationsData } from "@/types/operations";
import { can, NO_PERMISSION } from "./permission-check";
import { RESOURCES, type Resource } from "./permissions";
import type { Action, Actor, Subject } from "./types";

export class PermissionError extends Error {
  constructor() {
    super(NO_PERMISSION);
  }
}

export type AuditItem = { resource: Resource; action: Action; reference: string; summary: string };

type AnyDoc = { id: string; status?: string; history?: { at: string; action: string; actor?: unknown }[]; [field: string]: unknown };

/** Which resource a saved list belongs to. A list missing here is administrator-only. */
const DOCUMENTS: Partial<Record<keyof OperationsData, Resource>> = {
  requisitions: "purchase.requisition",
  orders: "purchase.order",
  receipts: "purchase.grn",
  invoices: "purchase.invoice",
  returns: "purchase.return",
  adjustments: "inventory.adjustment",
  transfers: "inventory.transfer",
  boms: "manufacturing.bom",
  routings: "manufacturing.routing",
  workOrders: "manufacturing.workOrder",
  materialIssues: "manufacturing.materialIssue",
  materialReturns: "manufacturing.materialIssue",
  inspections: "quality.inspection",
  checklists: "quality.checklist",
  enquiries: "sales.enquiry",
  quotations: "sales.quotation",
  salesOrders: "sales.order",
  dispatches: "dispatch",
  salesInvoices: "billing.invoice",
  payments: "billing.payment",
  compliance: "billing.compliance",
};

/** Stock ledgers: written only as the result of a document. */
const LEDGERS = new Set(["batches", "movements", "finishedMovements"]);

/**
 * What a permitted change may also touch. `"note"` allows only a history entry;
 * a list allows those fields.
 */
type Link = "ledger" | "note" | string[];
const LINKS: Partial<Record<Resource, Partial<Record<keyof OperationsData, Link>>>> = {
  "purchase.order": { requisitions: "note" },
  "purchase.grn": { batches: "ledger", movements: "ledger", orders: "note" },
  "purchase.invoice": { orders: "note", receipts: "note" },
  "purchase.return": { movements: "ledger" },
  "inventory.adjustment": { batches: "ledger", movements: "ledger" },
  "inventory.transfer": { movements: "ledger" },
  "manufacturing.workOrder": { salesOrders: "note" },
  "manufacturing.materialIssue": { movements: "ledger", workOrders: "note" },
  "quality.inspection": { finishedMovements: "ledger", workOrders: "note" },
  dispatch: { finishedMovements: "ledger", salesOrders: ["reservations"] },
  "billing.invoice": { dispatches: ["billingStatus"], salesOrders: "note" },
  "billing.payment": { salesInvoices: "note" },
};

function actionFor(before: AnyDoc | undefined, after: AnyDoc | undefined, isCustomerAnswer = false): Action[] {
  if (!after) return ["cancel"];
  if (!before) {
    // Saved and issued in one step needs both permissions.
    if (after.status === "confirmed" || after.status === "dispatched") return ["create", "confirm"];
    if (after.status === "approved" || after.status === "submitted") return ["create", "submit"];
    return ["create"];
  }
  if (before.paymentStatus !== after.paymentStatus) return ["manage"];
  if (!before.cancelled && after.cancelled) return ["cancel"];
  if (before.status === after.status) return ["edit"];
  switch (after.status) {
    case "approved":
      return [before.status === "draft" ? "submit" : "approve"];
    case "rejected":
      return [isCustomerAnswer ? "edit" : "approve"];
    case "cancelled":
    case "reversed":
    case "inactive":
      return ["cancel"];
    case "closed":
      return before.status === "draft" || before.status === "submitted" ? ["cancel"] : ["edit"];
    case "confirmed":
    case "dispatched":
    case "active":
      return ["confirm"];
    case "submitted":
    case "sent":
    case "pending_inspection":
      return ["submit"];
    default:
      return ["edit"];
  }
}

const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);
const changedFields = (before: AnyDoc, after: AnyDoc) =>
  [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((f) => f !== "history" && f !== "updatedAt" && !same(before[f], after[f]));

const referenceOf = (record: AnyDoc) =>
  String(record.invoiceNumber || record.number || record.challanNumber || record.name || record.id);

type Change = { list: keyof OperationsData; before?: AnyDoc; after?: AnyDoc; fields: string[] };

function changesBetween(before: OperationsData, after: OperationsData): Change[] {
  const changes: Change[] = [];
  for (const list of new Set([...Object.keys(before), ...Object.keys(after)]) as Set<keyof OperationsData>) {
    const a = before[list];
    const b = after[list];
    if (a === b || list === "settings") continue;
    const old = new Map(((a ?? []) as AnyDoc[]).map((r) => [r.id, r]));
    for (const record of (b ?? []) as AnyDoc[]) {
      const previous = old.get(record.id);
      old.delete(record.id);
      if (!previous) changes.push({ list, after: record, fields: [] });
      else if (!same(previous, record)) changes.push({ list, before: previous, after: record, fields: changedFields(previous, record) });
    }
    for (const removed of old.values()) changes.push({ list, before: removed, fields: [] });
  }
  return changes;
}

/** True when the change could be a side effect of something else. */
const isSideEffect = (change: Change) => LEDGERS.has(change.list) || Boolean(change.before && change.after);

function linkCovers(link: Link, change: Change) {
  if (link === "ledger") return !change.before;
  if (!change.before || !change.after) return false;
  return link === "note" ? change.fields.length === 0 : change.fields.every((f) => link.includes(f));
}

const describe = (change: Change, resource: Resource, action: Action) => {
  const known = change.before?.history?.length ?? 0;
  const latest = change.after?.history && change.after.history.length > known ? change.after.history.at(-1)?.action : undefined;
  const verb = { create: "Created", cancel: "Cancelled", confirm: "Confirmed", approve: "Approved or rejected", submit: "Submitted", manage: "Payment status changed" }[action as string] ?? "Updated";
  return latest ?? `${verb} ${RESOURCES[resource].label.toLowerCase()}`;
};

/** Throws unless every change is permitted. Returns what to record in the audit trail. */
export function authorizeOperation(who: Subject, before: OperationsData, after: OperationsData): AuditItem[] {
  const demand = (resource: Resource, action: Action) => {
    if (!can(who, resource, action)) throw new PermissionError();
  };
  const changes = changesBetween(before, after);
  const audit: AuditItem[] = [];
  const primaries: Resource[] = [];

  if (!same(before.settings, after.settings)) {
    demand("settings", "manage");
    audit.push({ resource: "settings", action: "manage", reference: "Settings", summary: "Changed settings" });
  }

  const primary = (change: Change) => {
    const resource = DOCUMENTS[change.list] ?? "system";
    const actions = DOCUMENTS[change.list] ? actionFor(change.before, change.after, change.list === "quotations") : (["manage"] as Action[]);
    actions.forEach((action) => demand(resource, action));
    primaries.push(resource);
    const action = actions.at(-1)!;
    audit.push({ resource, action, reference: referenceOf((change.after ?? change.before)!), summary: describe(change, resource, action) });
  };

  // Changes that can only be intended come first; they decide what may follow.
  const linked = new Set(Object.values(LINKS).flatMap((links) => Object.keys(links)));
  const sideEffect = (change: Change) =>
    isSideEffect(change) && (LEDGERS.has(change.list) || (linked.has(change.list) && Object.values(LINKS).some((links) => links[change.list] && linkCovers(links[change.list]!, change))));
  changes.filter((c) => !sideEffect(c)).forEach(primary);

  for (const change of changes.filter(sideEffect)) {
    const covered = primaries.some((resource) => {
      const link = LINKS[resource]?.[change.list];
      return link !== undefined && linkCovers(link, change);
    });
    if (covered) continue;
    // Not explained by anything permitted: it needs its own permission.
    if (LEDGERS.has(change.list)) demand("system", "manage");
    else primary(change);
  }

  return audit;
}

/** Adds who did it to the history entries written by this save. */
export function attribute(after: OperationsData, before: OperationsData, actor: Actor, now: string): OperationsData {
  let next = after;
  for (const list of Object.keys(DOCUMENTS) as (keyof OperationsData)[]) {
    if (after[list] === before[list] || !Array.isArray(after[list])) continue;
    let touched = false;
    const records = (after[list] as AnyDoc[]).map((record) => {
      if (!record.history?.some((entry) => entry.at === now && !entry.actor)) return record;
      touched = true;
      return { ...record, history: record.history.map((entry) => (entry.at === now && !entry.actor ? { ...entry, actor } : entry)) };
    });
    if (touched) next = { ...next, [list]: records };
  }
  return next;
}

/* ---------- Masters ---------- */

type MasterChange = { type: "put"; master: keyof MasterData; record: AnyDoc } | { type: "delete"; master: keyof MasterData; id: string };

export function authorizeMasters(who: Subject, data: MasterData, changes: MasterChange[]): AuditItem[] {
  return changes.map((change) => {
    const resource = `master.${change.master}` as Resource;
    const id = change.type === "put" ? change.record.id : change.id;
    const existing = (data[change.master] as unknown as AnyDoc[]).find((r) => r.id === id);
    // Deleting, deactivating and reactivating are "manage".
    const action: Action = change.type === "delete" ? "manage" : !existing ? "create" : existing.status !== change.record.status ? "manage" : "edit";
    if (!can(who, resource, action)) throw new PermissionError();
    const record = change.type === "put" ? change.record : existing!;
    const verb = change.type === "delete" ? "Deleted" : !existing ? "Created" : action === "manage" ? `Status changed to ${String(change.record.status)} for` : "Updated";
    return { resource, action, reference: String(record.code ?? record.name ?? id), summary: `${verb} ${RESOURCES[resource]?.label.toLowerCase() ?? "record"} ${String(record.name ?? "")}`.trim() };
  });
}
