/* Ready-made starting points when the owner adds a profile. Permissions can then be changed freely. */
import { NO_ACCESS } from "./permissions";
import type { Access } from "./types";

export const TEMPLATES: { id: string; jobTitle: string; access: Access }[] = [
  { id: "purchase", jobTitle: "Purchase Manager", access: { ...NO_ACCESS, purchase: "work", inventory: "work" } },
  { id: "production", jobTitle: "Production Manager", access: { ...NO_ACCESS, sales: "view", inventory: "view", manufacturing: "work", quality: "work", dispatch: "view" } },
  { id: "sales", jobTitle: "Sales Manager", access: { ...NO_ACCESS, sales: "work", quality: "view", dispatch: "view" } },
  { id: "accounts", jobTitle: "Accountant", access: { ...NO_ACCESS, billing: "work", sales: "view" } },
  { id: "dispatch", jobTitle: "Store & Dispatch", access: { ...NO_ACCESS, inventory: "work", quality: "view", dispatch: "work" } },
  { id: "custom", jobTitle: "", access: NO_ACCESS },
];
