import { isIsoDate } from "@/lib/date";
import type { AnyRecord, CustomerAddress, FormValues, MasterData, SpecEntry, StorageLocation } from "@/types/masters";
import type { FieldDef, ModuleDef, TextFormat } from "./config/types";
import { recordsOf } from "./relations";

/*
 * Pure functions, so the same rules can run on a server once a database exists.
 */

export type FieldErrors = Record<string, string>;

const isEmpty = (value: unknown) =>
  value === undefined || value === null || (typeof value === "string" && value.trim() === "") || (Array.isArray(value) && value.length === 0);

const digitCount = (value: string) => value.replace(/\D/g, "").length;

const FORMATS: Record<TextFormat, { test: (value: string) => boolean; message: string }> = {
  email: { test: (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v), message: "Enter a valid email address." },
  phone: {
    test: (v) => /^\+?[\d\s-]+$/.test(v) && digitCount(v) >= 10 && digitCount(v) <= 13,
    message: "Enter a valid phone number (10 to 13 digits).",
  },
  gstin: {
    test: (v) => /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(v),
    message: "GSTIN has 15 characters, e.g. 27ABCDE1234F1Z5.",
  },
  pan: { test: (v) => /^[A-Z]{5}\d{4}[A-Z]$/.test(v), message: "PAN looks like ABCDE1234F." },
  pin: { test: (v) => /^[1-9]\d{5}$/.test(v), message: "PIN code has 6 digits." },
  url: { test: (v) => /^(https?:\/\/)?[\w-]+(\.[\w-]+)+(\/\S*)?$/i.test(v), message: "Enter a valid website address." },
  code: { test: (v) => /^[A-Z0-9][A-Z0-9._/-]{0,19}$/.test(v), message: "Use up to 20 letters, digits, '.', '-', '_' or '/'." },
};

const UPPERCASE: TextFormat[] = ["code", "gstin", "pan"];

export const fieldLabel = (field: FieldDef, values: FormValues, data: MasterData) =>
  typeof field.label === "function" ? field.label(values, data) : field.label;

export const isVisible = (field: FieldDef, values: FormValues, data: MasterData) =>
  field.visible?.(values, data) ?? true;

function validateNumber(field: FieldDef, value: unknown): string | undefined {
  const number = Number(value);
  if (!Number.isFinite(number)) return "Enter a number.";
  if (field.integer && !Number.isInteger(number)) return "Enter a whole number.";
  if (field.positive && number <= 0) return "Must be greater than zero.";
  if (number < (field.min ?? 0)) return `Cannot be less than ${field.min ?? 0}.`;
  if (field.max !== undefined && number > field.max) return `Cannot be more than ${field.max}.`;
  return undefined;
}

/** A referenced record must exist, and must be active unless it was already selected. */
function validateRef(field: FieldDef, value: unknown, data: MasterData, previous: unknown): string | undefined {
  const target = field.ref!;
  const ids = Array.isArray(value) ? value : [value];
  const kept = new Set(Array.isArray(previous) ? previous : [previous]);
  for (const id of ids) {
    const record = recordsOf(data, target.master).find((item) => item.id === id);
    if (!record) return "The selected record no longer exists.";
    if (target.categoryType && record.categoryType !== target.categoryType) return "This category is of the wrong type.";
    if (record.status === "inactive" && !kept.has(id)) return `${record.name} is inactive and cannot be selected.`;
  }
  return undefined;
}

function validateAddresses(addresses: CustomerAddress[], errors: FieldErrors) {
  if (!addresses.some((item) => item.isDefaultBilling)) errors.addresses = "Mark one address as the default billing address.";
  else if (!addresses.some((item) => item.isDefaultShipping)) errors.addresses = "Mark one address as the default shipping address.";

  addresses.forEach((item, index) => {
    const at = (key: string) => `addresses.${index}.${key}`;
    if (!item.label.trim()) errors[at("label")] = "Required.";
    if (!item.address.trim()) errors[at("address")] = "Required.";
    if (!item.city.trim()) errors[at("city")] = "Required.";
    if (item.pin?.trim() && !FORMATS.pin.test(item.pin.trim())) errors[at("pin")] = FORMATS.pin.message;
    const phone = item.siteContactNumber?.trim();
    if (phone && !FORMATS.phone.test(phone)) errors[at("siteContactNumber")] = FORMATS.phone.message;
  });
}

function validateNamedRows(
  field: "specs" | "locations",
  rows: (SpecEntry | StorageLocation)[],
  errors: FieldErrors,
) {
  const names = new Set<string>();
  const codes = new Set<string>();
  rows.forEach((row, index) => {
    const at = (key: string) => `${field}.${index}.${key}`;
    const name = row.name.trim().toLowerCase();
    if (!name) errors[at("name")] = "Required.";
    else if (names.has(name)) errors[at("name")] = "Used twice.";
    names.add(name);
    if ("code" in row) {
      const code = row.code.trim().toLowerCase();
      if (!code) errors[at("code")] = "Required.";
      else if (codes.has(code)) errors[at("code")] = "Used twice.";
      codes.add(code);
    } else if (!row.value.trim()) {
      errors[at("value")] = "Required.";
    }
  });
}

/** Trims text, converts numbers and clears fields that do not apply. */
export function normalise(module: ModuleDef, values: FormValues, data: MasterData): FormValues {
  const result: FormValues = {};
  for (const field of module.sections.flatMap((section) => section.fields)) {
    let value = values[field.key];
    if (!isVisible(field, values, data)) {
      value = field.type === "number" ? null : field.type === "multiref" ? [] : "";
    } else if (typeof value === "string") {
      value = value.trim();
      if (field.format && UPPERCASE.includes(field.format)) value = (value as string).toUpperCase();
    }
    if (field.type === "number") value = isEmpty(value) || !Number.isFinite(Number(value)) ? null : Number(value);
    result[field.key] = value;
  }
  return result;
}

export function validateRecord(
  module: ModuleDef,
  values: FormValues,
  data: MasterData,
  existing?: AnyRecord,
): FieldErrors {
  const errors: FieldErrors = {};
  const others = recordsOf(data, module.key).filter((record) => record.id !== existing?.id);

  for (const field of module.sections.flatMap((section) => section.fields)) {
    if (!isVisible(field, values, data)) continue;
    const raw = values[field.key];
    const value = typeof raw === "string" ? raw.trim() : raw;

    if (isEmpty(value)) {
      if (field.required) errors[field.key] = `${fieldLabel(field, values, data)} is required.`;
      continue;
    }

    let message: string | undefined;
    if (field.type === "number") message = validateNumber(field, value);
    else if (field.type === "date" && !isIsoDate(String(value))) message = "Enter a valid date.";
    else if (field.ref) message = validateRef(field, value, data, existing?.[field.key]);
    else if (field.format) {
      const format = FORMATS[field.format];
      const text = UPPERCASE.includes(field.format) ? String(value).toUpperCase() : String(value);
      if (!format.test(text)) message = format.message;
    } else if (field.type === "addresses") validateAddresses(value as CustomerAddress[], errors);
    else if (field.type === "specList") validateNamedRows("specs", value as SpecEntry[], errors);
    else if (field.type === "locations") validateNamedRows("locations", value as StorageLocation[], errors);

    message ??= field.validate?.(value, values, data, existing?.id);
    if (message) errors[field.key] = message;
  }

  const duplicate = (key: "code" | "name" | "gstin") => {
    const wanted = String(values[key] ?? "").trim().toLowerCase();
    if (!wanted) return undefined;
    return others.find(
      (record) =>
        String(record[key] ?? "").trim().toLowerCase() === wanted &&
        // Category names only need to be unique within their type.
        !(module.key === "categories" && key === "name" && record.categoryType !== values.categoryType),
    );
  };

  const sameCode = duplicate("code");
  if (sameCode) errors.code = `Code already used by ${sameCode.name}.`;
  if (!module.allowDuplicateNames) {
    const sameName = duplicate("name");
    if (sameName) errors.name = `A ${module.singular.toLowerCase()} with this name already exists (${sameName.code}).`;
  }
  if (module.key === "suppliers" || module.key === "customers") {
    const sameGstin = duplicate("gstin");
    if (sameGstin) errors.gstin = `GSTIN already recorded for ${sameGstin.name}.`;
  }

  return errors;
}
