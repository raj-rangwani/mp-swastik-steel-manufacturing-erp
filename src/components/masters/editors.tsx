"use client";

import { useState } from "react";
import { Plus, Search, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { STATES, toOptions } from "@/masters/config/shared";
import { LOCATION_KINDS } from "@/masters/config/operations";
import { ADDRESS_KINDS } from "@/masters/config/parties";
import type { FieldErrors } from "@/masters/validation";
import { cn } from "@/lib/utils";
import type { CustomerAddress, SpecEntry, StorageLocation } from "@/types/masters";

export const newRowId = () => `row-${Math.random().toString(36).slice(2, 9)}`;

export const blankAddress = (isFirst: boolean): CustomerAddress => ({
  id: newRowId(),
  label: isFirst ? "Head Office" : "",
  kind: isFirst ? "Billing" : "Delivery",
  address: "",
  city: "",
  state: "Maharashtra",
  pin: "",
  siteContact: "",
  siteContactNumber: "",
  siteLocation: "",
  isDefaultBilling: isFirst,
  isDefaultShipping: isFirst,
});

interface EditorProps<T> {
  rows: T[];
  onChange: (rows: T[]) => void;
  errors: FieldErrors;
  /** Field key, used to find row errors such as `addresses.0.city`. */
  name: string;
}

function Cell({ label, error, className, children }: { label: string; error?: string; className?: string; children: React.ReactNode }) {
  return (
    <label className={cn("block min-w-0", className)}>
      <span className="mb-1 block text-xs font-medium text-muted">{label}</span>
      {children}
      {error && <span className="mt-1 block text-xs font-medium text-critical-dark">{error}</span>}
    </label>
  );
}

function useRows<T extends { id: string }>({ rows, onChange, errors, name }: EditorProps<T>) {
  return {
    update: (id: string, patch: Partial<T>) => onChange(rows.map((row) => (row.id === id ? { ...row, ...patch } : row))),
    remove: (id: string) => onChange(rows.filter((row) => row.id !== id)),
    errorAt: (index: number, key: string) => errors[`${name}.${index}.${key}`],
  };
}

function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Button variant="ghost" size="icon" aria-label={label} onClick={onClick} className="shrink-0 hover:text-critical-dark">
      <Trash2 />
    </Button>
  );
}

export function AddressesEditor(props: EditorProps<CustomerAddress>) {
  const { rows, onChange } = props;
  const { update, remove, errorAt } = useRows(props);
  const setDefault = (id: string, key: "isDefaultBilling" | "isDefaultShipping") =>
    onChange(rows.map((row) => ({ ...row, [key]: row.id === id })));

  return (
    <div className="space-y-3">
      {rows.map((row, index) => {
        const text = (key: keyof CustomerAddress, label: string, className?: string) => (
          <Cell label={label} error={errorAt(index, key)} className={className}>
            <Input
              value={String(row[key] ?? "")}
              aria-invalid={Boolean(errorAt(index, key))}
              data-row={`${index}.${key}`}
              onChange={(event) => update(row.id, { [key]: event.target.value })}
            />
          </Cell>
        );
        const site = row.kind !== "Billing";
        return (
          <fieldset key={row.id} className="rounded-xl border border-line bg-canvas/50 p-3">
            <legend className="px-1 text-xs font-semibold text-steel">Address {index + 1}</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              <Cell label="Address Type">
                <Select label="Address Type" className="w-full" value={row.kind} options={toOptions(ADDRESS_KINDS)} onValueChange={(kind) => update(row.id, { kind })} />
              </Cell>
              {text("label", site ? "Site / Project Name" : "Address Label")}
              {text("address", "Address", "sm:col-span-2")}
              {text("city", "City")}
              <Cell label="State">
                <Select label="State" className="w-full" value={row.state ?? ""} options={toOptions(STATES)} onValueChange={(state) => update(row.id, { state })} />
              </Cell>
              {text("pin", "PIN Code")}
              {site && (
                <>
                  {text("siteContact", "Site Contact Person")}
                  {text("siteContactNumber", "Site Contact Number")}
                  {text("siteLocation", "Site Location / Landmark")}
                </>
              )}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px]">
              <label className="flex items-center gap-2">
                <input type="radio" className="accent-copper" name="default-billing" checked={row.isDefaultBilling} onChange={() => setDefault(row.id, "isDefaultBilling")} />
                Default billing
              </label>
              <label className="flex items-center gap-2">
                <input type="radio" className="accent-copper" name="default-shipping" checked={row.isDefaultShipping} onChange={() => setDefault(row.id, "isDefaultShipping")} />
                Default shipping
              </label>
              {rows.length > 1 && (
                <span className="ml-auto">
                  <RemoveButton label={`Remove address ${index + 1}`} onClick={() => remove(row.id)} />
                </span>
              )}
            </div>
          </fieldset>
        );
      })}
      <Button variant="outline" size="sm" onClick={() => onChange([...rows, blankAddress(rows.length === 0)])}>
        <Plus /> Add address
      </Button>
    </div>
  );
}

export function LocationsEditor(props: EditorProps<StorageLocation>) {
  const { rows, onChange } = props;
  const { update, remove, errorAt } = useRows(props);

  return (
    <div className="space-y-2">
      {rows.map((row, index) => (
        <div key={row.id} className="flex flex-wrap items-start gap-2 rounded-xl border border-line bg-canvas/50 p-2.5">
          <Cell label="Code" error={errorAt(index, "code")} className="w-28">
            <Input value={row.code} aria-invalid={Boolean(errorAt(index, "code"))} data-row={`${index}.code`} onChange={(event) => update(row.id, { code: event.target.value })} />
          </Cell>
          <Cell label="Location Name" error={errorAt(index, "name")} className="min-w-40 flex-1">
            <Input value={row.name} aria-invalid={Boolean(errorAt(index, "name"))} data-row={`${index}.name`} onChange={(event) => update(row.id, { name: event.target.value })} />
          </Cell>
          <Cell label="Kind" className="w-36">
            <Select label="Location kind" className="w-full" value={row.kind} options={toOptions(LOCATION_KINDS)} onValueChange={(kind) => update(row.id, { kind })} />
          </Cell>
          <label className="mt-6 flex h-9 items-center gap-2 text-[13px]">
            <input type="checkbox" className="accent-copper" checked={row.active} onChange={(event) => update(row.id, { active: event.target.checked })} />
            Active
          </label>
          <span className="mt-6">
            <RemoveButton label={`Remove location ${index + 1}`} onClick={() => remove(row.id)} />
          </span>
        </div>
      ))}
      <Button variant="outline" size="sm" onClick={() => onChange([...rows, { id: newRowId(), code: "", name: "", kind: "Rack", active: true }])}>
        <Plus /> Add location
      </Button>
    </div>
  );
}

export function SpecListEditor(props: EditorProps<SpecEntry>) {
  const { rows, onChange } = props;
  const { update, remove, errorAt } = useRows(props);

  return (
    <div className="space-y-2">
      {rows.map((row, index) => (
        <div key={row.id} className="flex items-start gap-2">
          <Cell label="Name" error={errorAt(index, "name")} className="flex-1">
            <Input value={row.name} data-row={`${index}.name`} placeholder="e.g. Vision panel" onChange={(event) => update(row.id, { name: event.target.value })} />
          </Cell>
          <Cell label="Value" error={errorAt(index, "value")} className="flex-1">
            <Input value={row.value} data-row={`${index}.value`} placeholder="e.g. 200 × 300 mm" onChange={(event) => update(row.id, { value: event.target.value })} />
          </Cell>
          <span className="mt-5">
            <RemoveButton label={`Remove specification ${index + 1}`} onClick={() => remove(row.id)} />
          </span>
        </div>
      ))}
      <Button variant="outline" size="sm" onClick={() => onChange([...rows, { id: newRowId(), name: "", value: "" }])}>
        <Plus /> Add specification
      </Button>
    </div>
  );
}

export function MultiRefPicker({
  options,
  selected,
  onChange,
  label,
}: {
  options: { value: string; label: string }[];
  selected: string[];
  onChange: (values: string[]) => void;
  label: string;
}) {
  const [query, setQuery] = useState("");
  const term = query.trim().toLowerCase();
  const visible = options.filter((option) => option.label.toLowerCase().includes(term));
  const toggle = (value: string) =>
    onChange(selected.includes(value) ? selected.filter((item) => item !== value) : [...selected, value]);

  return (
    <div role="group" aria-label={label} className="rounded-xl border border-line">
      <div className="relative border-b border-line p-2">
        <Search className="pointer-events-none absolute left-4.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
        <Input aria-label={`Search ${label}`} placeholder="Search…" className="pl-9" value={query} onChange={(event) => setQuery(event.target.value)} />
      </div>
      <ul className="grid max-h-48 gap-x-3 overflow-y-auto p-2 sm:grid-cols-2">
        {visible.map((option) => (
          <li key={option.value}>
            <label className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-[13px] hover:bg-canvas">
              <input type="checkbox" className="accent-copper" checked={selected.includes(option.value)} onChange={() => toggle(option.value)} />
              {option.label}
            </label>
          </li>
        ))}
        {visible.length === 0 && <li className="px-2 py-2 text-[13px] text-muted">No match.</li>}
      </ul>
      <p className="border-t border-line px-3 py-1.5 text-xs text-muted">{selected.length} selected</p>
    </div>
  );
}
