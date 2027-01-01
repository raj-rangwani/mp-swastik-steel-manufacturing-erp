/* The questions the rest of the app asks. Deny by default. */
import { moduleBySlug } from "@/masters/config";
import { fieldsOf, grantsOf, MODULES, RESOURCES, type Resource } from "./permissions";
import type { Action, FieldKey, ModuleId, Subject } from "./types";

export const NO_PERMISSION = "You do not have permission to perform this action.";

export const can = (who: Subject, resource: Resource, action: Action): boolean => Boolean(grantsOf(who)[resource]?.includes(action));

export const canViewField = (who: Subject, resource: "purchase" | "sales" | "customer" | "production", field: "rates" | "prices" | "finance" | "cost"): boolean =>
  fieldsOf(who).includes(`${resource}.${field}` as FieldKey);

const RESOURCE_IDS = Object.keys(RESOURCES) as Resource[];

/** A module is open when anything inside it may be viewed. */
export const canAccessModule = (who: Subject, module: ModuleId): boolean =>
  RESOURCE_IDS.some((r) => r !== "system" && RESOURCES[r].module === module && can(who, r, "view"));

export const allowedModules = (who: Subject): ModuleId[] => (Object.keys(MODULES) as ModuleId[]).filter((m) => canAccessModule(who, m));

/* ---------- Pages ---------- */

type Need = [Resource, Action];

const PURCHASE: Record<string, Resource> = {
  requisitions: "purchase.requisition",
  orders: "purchase.order",
  receipts: "purchase.grn",
  invoices: "purchase.invoice",
  returns: "purchase.return",
};

const INVENTORY: Record<string, Resource> = {
  stock: "inventory.stock",
  "low-stock": "inventory.stock",
  warehouses: "inventory.stock",
  batches: "inventory.stock",
  ledger: "inventory.valuation",
  valuation: "inventory.valuation",
  transfers: "inventory.transfer",
  adjustments: "inventory.adjustment",
};

const MASTER_RESOURCES = RESOURCE_IDS.filter((r) => r.startsWith("master."));

/** What opening this address needs: any one of the listed grants. */
export function pageNeeds(pathname: string): Need[] | "public" {
  const [area, second, third] = pathname.split("?")[0].split("/").filter(Boolean);
  const action: Action = [second, third].includes("new") ? "create" : [second, third].includes("print") ? "print" : "view";
  const one = (resource: Resource, needed: Action = action): Need[] => [[resource, needed]];
  const unknown = one("system", "manage");

  switch (area) {
    case undefined:
      return one("dashboard", "view");
    case "profile":
      return "public";
    case "settings":
      return one("settings", "manage");
    case "purchase":
      if (!second) return one("purchase.order", "view");
      // The central request handling queue is restricted to Purchase Managers and Owner.
      if (second === "requisitions") {
        if (third === "new") return one("purchase.requisition", "create");
        return one("purchase.requisition", "approve");
      }
      return PURCHASE[second] ? one(PURCHASE[second]) : unknown;
    case "inventory":
      // The inventory overview is a value dashboard.
      return !second ? one("inventory.valuation", "view") : INVENTORY[second] ? one(INVENTORY[second]) : unknown;
    case "masters": {
      if (!second) return MASTER_RESOURCES.map((r): Need => [r, "view"]);
      const master = moduleBySlug(second);
      return master ? one(`master.${master.key}` as Resource, "view") : unknown;
    }
    case "manufacturing":
      if (second === "bom") return one("manufacturing.bom", "view");
      if (second === "finished-goods") return one("finishedGoods", "view");
      if (second === "reports") return one("reports.production", "view");
      if (second === "print") return one("quality.inspection", "print");
      return one("manufacturing.workOrder", "view");
    case "sales":
      // New, edit and print show prices, so viewing orders does not open them.
      if (second === "orders") return one("sales.order", third === "edit" ? "edit" : action);
      if (second === "enquiries") return one("sales.enquiry", "view");
      if (second === "quotations") return one("sales.quotation", third === "edit" ? "create" : "view");
      if (second === "print") return one("sales.quotation", "print");
      // The sales overview is full of values.
      return !second ? one("sales.quotation", "view") : unknown;
    case "dispatch":
      // Records are delivery documents; "ready" is the read-only readiness view.
      if (!second || second === "ready") return one("dispatch", "view");
      if (second === "new") return one("dispatch", "create");
      return one("dispatch", "print");
    case "billing":
      if (["payments", "customers", "statement", "receipts"].includes(second ?? "")) return one("billing.payment", action);
      if (second === "eway") return one("billing.compliance", "view");
      return one("billing.invoice", action);
    case "reports":
      if (second === "stock") return one("reports.stock", "view");
      if (second === "history") return one("reports.history", "view");
      return second ? unknown : [["reports.purchase", "view"], ["reports.production", "view"]];
    default:
      return unknown;
  }
}

export function canAccessPath(who: Subject, pathname: string): boolean {
  const needs = pageNeeds(pathname);
  return needs === "public" || needs.some(([resource, action]) => can(who, resource, action));
}

/** The same menu for everyone, with what cannot be opened left out. A section with one page left is shown as that page. */
export function filterNavigation<T extends { href: string; children?: T[] }>(who: Subject, items: T[]): T[] {
  return items.flatMap((item) => {
    if (!item.children) return canAccessPath(who, item.href) ? [item] : [];
    const children = item.children.filter((child) => canAccessPath(who, child.href));
    if (children.length > 1) return [{ ...item, children }];
    // "Overview" alone would say nothing, so it keeps the section's name.
    return children.map((child) => (child.href === item.href ? { ...item, children: undefined } : child));
  });
}
