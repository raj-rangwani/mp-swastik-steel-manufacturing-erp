/*
 * Who may do what. These types describe access control inside the application:
 * the data lives in this browser, so it is not a security boundary.
 */

export type Action = "view" | "create" | "edit" | "submit" | "confirm" | "approve" | "cancel" | "print" | "export" | "manage";

export type ModuleId =
  | "dashboard"
  | "sales"
  | "purchase"
  | "inventory"
  | "manufacturing"
  | "quality"
  | "finishedGoods"
  | "dispatch"
  | "billing"
  | "reports"
  | "masters"
  | "settings"
  | "users";

/** Sensitive information, granted separately from the pages that might show it. */
export type FieldKey = "purchase.rates" | "sales.prices" | "customer.finance" | "production.cost";

/** The parts of the business the owner gives out, one level each. */
export type AreaId = "sales" | "purchase" | "inventory" | "manufacturing" | "quality" | "dispatch" | "billing";

/** `view` looks, `work` does the job, `full` also approves and records payments. */
export type Level = "none" | "view" | "work" | "full";

export type Access = Record<AreaId, Level>;

/** All that permission checks need to know about a person. */
export type Subject = { isOwner: boolean; access: Access };

export type UserProfile = Subject & {
  id: string;
  displayName: string;
  jobTitle: string;
  loginId: string;
  salt: string;
  passwordHash: string;
  canLogin: boolean;
  email: string;
  phone: string;
  address: string;
  lastLoginAt?: string;
};

/** The person a saved record is attributed to, as they were at that moment. */
export type Actor = { id: string; name: string; roleName: string };
