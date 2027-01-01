/*
 * The one permission matrix: what each level of each area allows. Anything not
 * granted here is denied. Pages, buttons, navigation and saves all ask this file
 * (through `permission-check.ts`); components never test a job title.
 */
import type { Access, Action, AreaId, FieldKey, Level, ModuleId, Subject } from "./types";

export const ACTIONS: Action[] = ["view", "create", "edit", "submit", "confirm", "approve", "cancel", "print", "export", "manage"];

/** Every thing that can be permitted, and the module it belongs to. */
export const RESOURCES = {
  dashboard: { module: "dashboard", label: "Dashboard" },
  "sales.enquiry": { module: "sales", label: "Enquiry" },
  "sales.quotation": { module: "sales", label: "Quotation" },
  "sales.order": { module: "sales", label: "Sales order" },
  "purchase.requisition": { module: "purchase", label: "Purchase requisition" },
  "purchase.order": { module: "purchase", label: "Purchase order" },
  "purchase.grn": { module: "purchase", label: "Goods receipt" },
  "purchase.invoice": { module: "purchase", label: "Supplier invoice" },
  "purchase.return": { module: "purchase", label: "Purchase return" },
  "inventory.stock": { module: "inventory", label: "Raw material stock" },
  "inventory.valuation": { module: "inventory", label: "Stock value and ledger" },
  "inventory.adjustment": { module: "inventory", label: "Stock adjustment" },
  "inventory.transfer": { module: "inventory", label: "Stock transfer" },
  "manufacturing.bom": { module: "manufacturing", label: "Bill of materials" },
  "manufacturing.routing": { module: "manufacturing", label: "Routing" },
  "manufacturing.workOrder": { module: "manufacturing", label: "Work order" },
  "manufacturing.materialIssue": { module: "manufacturing", label: "Material issue" },
  "quality.inspection": { module: "quality", label: "Quality inspection" },
  "quality.checklist": { module: "quality", label: "Quality checklist" },
  finishedGoods: { module: "finishedGoods", label: "Finished goods" },
  dispatch: { module: "dispatch", label: "Dispatch" },
  "billing.invoice": { module: "billing", label: "Sales invoice" },
  "billing.payment": { module: "billing", label: "Customer payment" },
  "billing.compliance": { module: "billing", label: "E-invoice and e-way bill" },
  "reports.purchase": { module: "reports", label: "Purchase report" },
  "reports.stock": { module: "reports", label: "Stock report" },
  "reports.history": { module: "reports", label: "Stock history report" },
  "reports.production": { module: "reports", label: "Production reports" },
  "master.products": { module: "masters", label: "Product" },
  "master.materials": { module: "masters", label: "Raw material" },
  "master.suppliers": { module: "masters", label: "Supplier" },
  "master.customers": { module: "masters", label: "Customer" },
  "master.employees": { module: "masters", label: "Employee" },
  "master.machines": { module: "masters", label: "Machine" },
  "master.warehouses": { module: "masters", label: "Warehouse" },
  "master.categories": { module: "masters", label: "Category" },
  "master.units": { module: "masters", label: "Unit" },
  settings: { module: "settings", label: "Settings" },
  users: { module: "users", label: "Users and access" },
  /** Anything this file does not know about yet. The owner only. */
  system: { module: "settings", label: "System" },
} as const satisfies Record<string, { module: ModuleId; label: string }>;

export type Resource = keyof typeof RESOURCES;

export const MODULES: Record<ModuleId, string> = {
  dashboard: "Dashboard",
  sales: "Sales & Orders",
  purchase: "Purchase",
  inventory: "Inventory",
  manufacturing: "Manufacturing",
  quality: "Quality Control",
  finishedGoods: "Finished Goods",
  dispatch: "Dispatch",
  billing: "Billing & Accounts",
  reports: "Reports",
  masters: "Masters",
  settings: "Settings",
  users: "Users & Access",
};

type Grants = Partial<Record<Resource, readonly Action[]>>;

const grant = (actions: Action[], ...resources: Resource[]) => Object.fromEntries(resources.map((r) => [r, actions])) as Grants;

const VIEW: Action[] = ["view"];
const REPORT: Action[] = ["view", "print", "export"];
const WORK: Action[] = ["view", "create", "edit", "submit", "confirm", "cancel", "print", "export"];
/** Adding and correcting a master. Deleting and deactivating stay with the owner. */
const MASTER: Action[] = ["view", "create", "edit"];

const purchaseWork: Grants = {
  ...grant(["view", "create", "edit", "submit", "approve", "cancel", "print", "export"], "purchase.requisition"),
  ...grant(WORK, "purchase.order", "purchase.grn", "purchase.return"),
  // Recording only: approving, cancelling and marking paid need the full level.
  ...grant(["view", "create", "edit", "print", "export"], "purchase.invoice"),
  ...grant(REPORT, "reports.purchase"),
  ...grant(MASTER, "master.materials", "master.suppliers"),
  ...grant(VIEW, "master.products", "master.warehouses", "master.units"),
};

export type AreaDef = {
  label: string;
  /** The levels offered for this area, with what each one means to the owner. */
  levels: { level: Level; label: string; grants: Grants }[];
};

const none = { level: "none", label: "No access", grants: {} } as const;

export const AREAS: Record<AreaId, AreaDef> = {
  sales: {
    label: "Sales & Orders",
    levels: [
      none,
      { level: "view", label: "Order requirements only (no prices)", grants: grant(VIEW, "sales.order") },
      {
        level: "work",
        label: "Enquiries, quotations and orders",
        grants: { ...grant(WORK, "sales.enquiry", "sales.quotation", "sales.order"), ...grant(MASTER, "master.customers"), ...grant(VIEW, "master.products") },
      },
    ],
  },
  purchase: {
    label: "Purchase",
    levels: [
      none,
      { level: "work", label: "Requisitions, orders, receipts and supplier invoices", grants: purchaseWork },
      {
        level: "full",
        label: "All purchase work, with approvals and payments",
        grants: { ...purchaseWork, ...grant([...ACTIONS], "purchase.requisition", "purchase.order", "purchase.grn", "purchase.return", "purchase.invoice") },
      },
    ],
  },
  inventory: {
    label: "Raw material stock",
    levels: [
      none,
      { level: "view", label: "Stock quantities only (no values)", grants: grant(VIEW, "inventory.stock") },
      {
        level: "work",
        label: "Stock, values, transfers and adjustments",
        grants: {
          ...grant(["view", "export"], "inventory.stock", "inventory.valuation"),
          ...grant(WORK, "inventory.adjustment", "inventory.transfer"),
          ...grant(REPORT, "reports.stock", "reports.history"),
          ...grant(VIEW, "master.warehouses", "master.units"),
        },
      },
    ],
  },
  manufacturing: {
    label: "Manufacturing",
    levels: [
      none,
      {
        level: "work",
        label: "BOM, work orders, material issue and progress",
        grants: {
          ...grant(WORK, "manufacturing.bom", "manufacturing.routing", "manufacturing.workOrder", "manufacturing.materialIssue"),
          ...grant(VIEW, "inventory.stock", "sales.order"),
          ...grant(REPORT, "reports.production"),
          // Production enters its own workers and machines.
          ...grant(MASTER, "master.employees", "master.machines"),
        },
      },
    ],
  },
  quality: {
    label: "Quality & finished goods",
    levels: [
      none,
      { level: "view", label: "Finished goods stock only", grants: grant(VIEW, "finishedGoods") },
      {
        level: "work",
        label: "Inspections and finished goods",
        grants: {
          ...grant(["view", "create", "edit", "confirm", "print", "export"], "quality.inspection"),
          ...grant(["view", "create", "edit", "cancel"], "quality.checklist"),
          ...grant(["view", "export"], "finishedGoods"),
          ...grant(VIEW, "manufacturing.workOrder"),
          ...grant(REPORT, "reports.production"),
        },
      },
    ],
  },
  dispatch: {
    label: "Dispatch",
    levels: [
      none,
      { level: "view", label: "Readiness only", grants: grant(VIEW, "dispatch", "sales.order") },
      { level: "work", label: "Create and confirm dispatches", grants: { ...grant(WORK, "dispatch"), ...grant(VIEW, "sales.order") } },
    ],
  },
  billing: {
    label: "Billing & Accounts",
    levels: [none, { level: "work", label: "Invoices, payments and e-way bills", grants: grant([...ACTIONS], "billing.invoice", "billing.payment", "billing.compliance") }],
  },
};

export const AREA_IDS = Object.keys(AREAS) as AreaId[];

export const NO_ACCESS = Object.fromEntries(AREA_IDS.map((id) => [id, "none"])) as Access;

const everything = grant([...ACTIONS], ...(Object.keys(RESOURCES) as Resource[]));

export function grantsOf({ isOwner, access }: Subject): Grants {
  if (isOwner) return everything;
  const merged: Partial<Record<Resource, Set<Action>>> = {};
  const add = (grants: Grants) => {
    for (const [resource, actions] of Object.entries(grants) as [Resource, Action[]][]) {
      const set = (merged[resource] ??= new Set());
      actions.forEach((action) => set.add(action));
    }
  };
  add(grant(VIEW, "dashboard"));
  // Any signed-in staff member can submit and cancel their own material request;
  // reviewing/handling the central queue stays with Purchase Manager ("approve") and Owner.
  add(grant(["create", "submit", "cancel"], "purchase.requisition"));
  for (const area of AREA_IDS) add(AREAS[area].levels.find((l) => l.level === access[area])?.grants ?? {});
  return Object.fromEntries(Object.entries(merged).map(([resource, actions]) => [resource, [...actions]])) as Grants;
}

/** Money follows the work: whoever enters a price may see it, no one else. */
export function fieldsOf({ isOwner, access }: Subject): FieldKey[] {
  if (isOwner) return ["purchase.rates", "sales.prices", "customer.finance", "production.cost"];
  const rates = access.purchase !== "none" || access.inventory === "work";
  return [
    ...(rates ? (["purchase.rates"] as const) : []),
    ...(access.sales === "work" || access.billing !== "none" ? (["sales.prices"] as const) : []),
    ...(access.billing !== "none" ? (["customer.finance"] as const) : []),
    ...(rates && access.manufacturing !== "none" ? (["production.cost"] as const) : []),
  ];
}
