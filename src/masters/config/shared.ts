import type { CategoryType, MasterData, MasterKey, RecordStatus } from "@/types/masters";
import type { ColumnDef, FieldDef, FilterDef, Option, SummaryItem } from "./types";

export const STATUS_LABELS: Record<RecordStatus, string> = {
  active: "Active",
  inactive: "Inactive",
  maintenance: "Under Maintenance",
};

export const GST_RATES = ["0", "5", "12", "18", "28"].map((value) => ({ value, label: `${value}%` }));

export const PAYMENT_TERMS = [
  "Advance",
  "50% advance, balance before dispatch",
  "Against delivery",
  "15 days credit",
  "30 days credit",
  "45 days credit",
  "60 days credit",
];

export const STATES = [
  "Maharashtra",
  "Gujarat",
  "Goa",
  "Karnataka",
  "Madhya Pradesh",
  "Rajasthan",
  "Delhi",
  "Tamil Nadu",
  "Telangana",
  "Uttar Pradesh",
  "West Bengal",
  "Other",
];

export const toOptions = (values: readonly string[]): Option[] => values.map((value) => ({ value, label: value }));

/** Name of a referenced record, or a dash. */
export function nameOf(data: MasterData, master: MasterKey, id: unknown): string {
  return data[master].find((record) => record.id === id)?.name ?? "—";
}

export function unitSymbol(data: MasterData, id: unknown): string {
  return data.units.find((unit) => unit.id === id)?.symbol ?? "—";
}

export function categoriesOf(data: MasterData, type: CategoryType): Option[] {
  return data.categories
    .filter((category) => category.categoryType === type)
    .map((category) => ({ value: category.id, label: category.name }));
}

export const codeColumn = (label: string): ColumnDef => ({
  key: "code",
  label,
  value: (record) => record.code,
  mono: true,
});

export const nameColumn = (label: string): ColumnDef => ({ key: "name", label, value: (record) => record.name });

export function textColumn(key: string, label: string): ColumnDef {
  return { key, label, value: (record) => String(record[key] ?? "") || "—" };
}

export function statusFilter(statuses: RecordStatus[] = ["active", "inactive"]): FilterDef {
  return {
    key: "status",
    label: "Status",
    value: (record) => record.status,
    options: () => statuses.map((value) => ({ value, label: STATUS_LABELS[value] })),
  };
}

export function categoryFilter(type: CategoryType, field = "categoryId", label = "Category"): FilterDef {
  return {
    key: field,
    label,
    value: (record) => String(record[field] ?? ""),
    options: (data) => categoriesOf(data, type),
  };
}

export function fieldFilter(key: string, label: string, values: readonly string[]): FilterDef {
  return { key, label, value: (record) => String(record[key] ?? ""), options: () => toOptions(values) };
}

export function countSummary(noun: string, records: { status: string }[]): SummaryItem[] {
  return [
    { label: `Total ${noun}`, value: records.length },
    { label: `Active ${noun}`, value: records.filter((record) => record.status === "active").length },
    { label: `Inactive ${noun}`, value: records.filter((record) => record.status !== "active").length },
  ];
}

export const distinct = (values: unknown[]) => new Set(values.filter(Boolean)).size;

export function codeField(label: string): FieldDef {
  return {
    key: "code",
    label,
    type: "text",
    required: true,
    format: "code",
    lockedOnEdit: true,
    hint: "Suggested automatically. Fixed once saved.",
  };
}

export const nameField = (label: string): FieldDef => ({ key: "name", label, type: "text", required: true });

export function statusField(statuses: RecordStatus[] = ["active", "inactive"]): FieldDef {
  return {
    key: "status",
    label: "Status",
    type: "select",
    required: true,
    options: statuses.map((value) => ({ value, label: STATUS_LABELS[value] })),
  };
}
