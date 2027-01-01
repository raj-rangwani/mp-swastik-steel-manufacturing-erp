import type { LucideIcon } from "lucide-react";
import type { AnyRecord, CategoryType, FormValues, MasterData, MasterKey, RecordStatus } from "@/types/masters";

export type FieldType =
  | "text"
  | "textarea"
  | "number"
  | "date"
  | "select"
  | "ref"
  | "multiref"
  | "specList"
  | "addresses"
  | "locations";

export type TextFormat = "email" | "phone" | "gstin" | "pan" | "pin" | "url" | "code";

export interface Option {
  value: string;
  label: string;
}

export interface FieldDef {
  key: string;
  label: string | ((values: FormValues, data: MasterData) => string);
  type: FieldType;
  required?: boolean;
  options?: readonly (string | Option)[];
  ref?: { master: MasterKey; categoryType?: CategoryType };
  format?: TextFormat;
  /** Numeric limits. */
  min?: number;
  max?: number;
  integer?: boolean;
  positive?: boolean;
  placeholder?: string;
  hint?: string | ((values: FormValues, data: MasterData) => string | undefined);
  visible?: (values: FormValues, data: MasterData) => boolean;
  validate?: (value: unknown, values: FormValues, data: MasterData, recordId?: string) => string | undefined;
  wide?: boolean;
  /** Fields emptied when this one changes, because their values no longer apply. */
  resets?: string[];
  /** Set on creation and fixed afterwards. */
  lockedOnEdit?: boolean;
}

export interface SectionDef {
  title: string;
  description?: string;
  fields: FieldDef[];
}

export interface ColumnDef {
  key: string;
  label: string;
  /** Used for display, sorting and search. */
  value: (record: AnyRecord, data: MasterData) => string | number;
  format?: (value: string | number) => string;
  align?: "right";
  mono?: boolean;
}

export interface FilterDef {
  key: string;
  label: string;
  value: (record: AnyRecord) => string;
  options: (data: MasterData) => Option[];
}

export interface SummaryItem {
  label: string;
  value: number;
}

export interface ModuleDef {
  key: MasterKey;
  slug: string;
  title: string;
  singular: string;
  description: string;
  icon: LucideIcon;
  codePrefix: string;
  codeLabel: string;
  nameLabel: string;
  sections: SectionDef[];
  columns: ColumnDef[];
  filters: FilterDef[];
  summary: (data: MasterData) => SummaryItem[];
  /** Extra text matched by search, beyond the visible columns. */
  searchText?: (record: AnyRecord) => string;
  statuses?: RecordStatus[];
  defaults?: (data: MasterData) => FormValues;
  duplicable?: boolean;
  /** Unreferenced records may be permanently removed. */
  deletable?: boolean;
  /** Name need not be unique (people). */
  allowDuplicateNames?: boolean;
}
