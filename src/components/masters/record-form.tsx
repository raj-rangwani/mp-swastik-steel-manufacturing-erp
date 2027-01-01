"use client";

import { useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input, Textarea } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { recordsOf } from "@/masters/relations";
import { nextCode } from "@/masters/service";
import { save } from "@/masters/store";
import type { FieldDef, ModuleDef } from "@/masters/config/types";
import { fieldLabel, isVisible, type FieldErrors } from "@/masters/validation";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import type { AnyRecord, CustomerAddress, FormValues, MasterData, SpecEntry, StorageLocation } from "@/types/masters";
import { ConfirmDialog, type Confirmation } from "./confirm-dialog";
import { AddressesEditor, blankAddress, LocationsEditor, MultiRefPicker, newRowId, SpecListEditor } from "./editors";

export type FormMode =
  | { type: "create" }
  | { type: "edit"; record: AnyRecord }
  | { type: "duplicate"; record: AnyRecord };

const NONE = "__none";

function initialValues(module: ModuleDef, data: MasterData, mode: FormMode): FormValues {
  if (mode.type === "edit") return structuredClone(mode.record);

  // Units are identified by codes people know (KG, NOS), so none is suggested.
  const code = module.key === "units" ? "" : nextCode(data, module.key);
  if (mode.type === "duplicate") {
    const copy: FormValues = structuredClone(mode.record);
    for (const key of ["id", "createdAt", "updatedAt", "isSample"]) delete copy[key];
    const specs = (copy.specs as SpecEntry[] | undefined)?.map((spec) => ({ ...spec, id: newRowId() }));
    return { ...copy, code, name: `${mode.record.name} (Copy)`, status: "active", specs: specs ?? [] };
  }

  const values: FormValues = { code, status: "active", ...module.defaults?.(data) };
  if (module.key === "customers") values.addresses = [blankAddress(true)];
  return values;
}

/** Choices for a reference: active records of the right type, plus whatever is already selected. */
function refOptions(field: FieldDef, data: MasterData, current: unknown, ownId?: string) {
  const target = field.ref!;
  const selected = new Set(Array.isArray(current) ? current : [current]);
  return recordsOf(data, target.master)
    .filter((record) => !target.categoryType || record.categoryType === target.categoryType)
    .filter((record) => record.id !== ownId && (record.status !== "inactive" || selected.has(record.id)))
    .map((record) => ({
      value: record.id,
      label: record.status === "inactive" ? `${record.name} (inactive)` : record.name,
    }));
}

function Field({
  field,
  values,
  data,
  errors,
  locked,
  ownId,
  onChange,
}: {
  field: FieldDef;
  values: FormValues;
  data: MasterData;
  errors: FieldErrors;
  locked: boolean;
  ownId?: string;
  onChange: (value: unknown) => void;
}) {
  const id = useId();
  const label = fieldLabel(field, values, data);
  const value = values[field.key];
  const error = errors[field.key];
  const hint = typeof field.hint === "function" ? field.hint(values, data) : field.hint;
  const shared = { id, "aria-invalid": Boolean(error), "aria-describedby": error || hint ? `${id}-note` : undefined, disabled: locked };
  const text = String(value ?? "");

  let control: React.ReactNode;
  switch (field.type) {
    case "textarea":
      control = <Textarea {...shared} value={text} onChange={(event) => onChange(event.target.value)} />;
      break;
    case "select":
    case "ref": {
      const options = field.ref
        ? refOptions(field, data, value, ownId)
        : field.options!.map((option) => (typeof option === "string" ? { value: option, label: option } : option));
      control = (
        <Select
          id={id}
          label={label}
          className="w-full"
          invalid={Boolean(error)}
          disabled={locked}
          value={text}
          options={field.required ? options : [{ value: NONE, label: "None" }, ...options]}
          onValueChange={(next) => onChange(next === NONE ? "" : next)}
        />
      );
      break;
    }
    case "multiref":
      control = (
        <MultiRefPicker label={label} options={refOptions(field, data, value)} selected={(value as string[]) ?? []} onChange={onChange} />
      );
      break;
    case "addresses":
      control = <AddressesEditor name={field.key} errors={errors} rows={(value as CustomerAddress[]) ?? []} onChange={onChange} />;
      break;
    case "locations":
      control = <LocationsEditor name={field.key} errors={errors} rows={(value as StorageLocation[]) ?? []} onChange={onChange} />;
      break;
    case "specList":
      control = <SpecListEditor name={field.key} errors={errors} rows={(value as SpecEntry[]) ?? []} onChange={onChange} />;
      break;
    default:
      control = (
        <Input
          {...shared}
          type={field.type === "date" ? "date" : "text"}
          inputMode={field.type === "number" ? "decimal" : field.format === "phone" ? "tel" : undefined}
          placeholder={field.placeholder}
          value={text}
          onChange={(event) => onChange(event.target.value)}
        />
      );
  }

  const composite = ["multiref", "addresses", "locations", "specList"].includes(field.type);
  return (
    <div data-field={field.key} className={cn("min-w-0", field.wide && "sm:col-span-2")}>
      <label htmlFor={composite ? undefined : id} className={cn("mb-1.5 block text-[13px] font-medium", composite && "sr-only")}>
        {label}
        {field.required && <span className="ml-0.5 text-critical-dark">*</span>}
      </label>
      {control}
      {(error || hint) && (
        <p id={`${id}-note`} className={cn("mt-1 text-xs", error ? "font-medium text-critical-dark" : "text-muted")}>
          {error || hint}
        </p>
      )}
    </div>
  );
}

function Form({
  module,
  data,
  mode,
  onDirty,
  onCancel,
  onSaved,
}: {
  module: ModuleDef;
  data: MasterData;
  mode: FormMode;
  onDirty: () => void;
  onCancel: () => void;
  onSaved: (record: AnyRecord) => void;
}) {
  const [values, setValues] = useState(() => initialValues(module, data, mode));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saving, setSaving] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const editing = mode.type === "edit" ? mode.record : undefined;

  const set = (key: string, value: unknown, resets: string[] = []) => {
    onDirty();
    setValues((current) => ({ ...current, ...Object.fromEntries(resets.map((name) => [name, undefined])), [key]: value }));
    setErrors((current) =>
      Object.fromEntries(Object.entries(current).filter(([name]) => name !== key && !name.startsWith(`${key}.`))),
    );
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    const result = await save(module.key, values, editing?.id);
    setSaving(false);
    if (result.ok) return onSaved(result.record);

    const found = result.errors ?? {};
    setErrors(found);
    const count = Object.keys(found).length;
    if (count > 0) toast.error("Not saved", `Please correct ${count} field${count === 1 ? "" : "s"}.`);
    else toast.error("Not saved", result.message);
    requestAnimationFrame(() =>
      formRef.current?.querySelector('[aria-invalid="true"]')?.scrollIntoView({ block: "center", behavior: "smooth" }),
    );
  };

  return (
    <form ref={formRef} onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
      <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
        {module.sections.map((section) => {
          const fields = section.fields.filter((field) => isVisible(field, values, data));
          if (fields.length === 0) return null;
          return (
            <section key={section.title}>
              <div className="mb-3 border-b border-line pb-2">
                <h3 className="eyebrow text-copper-dark">{section.title}</h3>
                {section.description && <p className="mt-0.5 text-xs text-muted">{section.description}</p>}
              </div>
              <div className="grid gap-x-4 gap-y-3.5 sm:grid-cols-2">
                {fields.map((field) => (
                  <Field
                    key={field.key}
                    field={field}
                    values={values}
                    data={data}
                    errors={errors}
                    locked={Boolean(editing && field.lockedOnEdit)}
                    ownId={field.ref?.master === module.key ? editing?.id : undefined}
                    onChange={(value) => set(field.key, value, field.resets)}
                  />
                ))}
              </div>
            </section>
          );
        })}
      </div>
      <footer className="flex items-center justify-between gap-3 border-t border-line bg-canvas/60 px-6 py-3">
        <p className="text-xs text-muted">* Required</p>
        <div className="flex gap-2">
          <Button variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving}>
            {editing ? "Save changes" : `Create ${module.singular.toLowerCase()}`}
          </Button>
        </div>
      </footer>
    </form>
  );
}

/** Slide-over for adding, editing and duplicating a master record. */
export function RecordForm({
  module,
  data,
  mode,
  onClose,
  onSaved,
}: {
  module: ModuleDef;
  data: MasterData;
  mode: FormMode | null;
  onClose: () => void;
  onSaved?: (record: AnyRecord) => void;
}) {
  const dirty = useRef(false);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);

  const close = () => {
    dirty.current = false;
    onClose();
  };
  const requestClose = () => {
    if (!dirty.current) return close();
    setConfirmation({
      title: "Discard changes?",
      message: "What you have entered will be lost.",
      confirmLabel: "Discard",
      onConfirm: close,
    });
  };

  const title =
    mode?.type === "edit" ? `Edit ${module.singular}` : mode?.type === "duplicate" ? `Duplicate ${module.singular}` : `Add ${module.singular}`;

  return (
    <>
      <Dialog open={mode !== null} onOpenChange={(open) => !open && requestClose()}>
        {mode && (
          <DialogContent side="right" onInteractOutside={(event) => event.preventDefault()}>
            <header className="border-b border-line px-6 py-4 pr-12">
              <DialogTitle className="text-lg font-semibold tracking-tight">{title}</DialogTitle>
              <DialogDescription className="text-xs text-muted">
                {mode.type === "create" ? `New entry in the ${module.title}.` : `${mode.record.code} · ${mode.record.name}`}
              </DialogDescription>
            </header>
            <Form
              module={module}
              data={data}
              mode={mode}
              onDirty={() => (dirty.current = true)}
              onCancel={requestClose}
              onSaved={(record) => {
                close();
                onSaved?.(record);
              }}
            />
          </DialogContent>
        )}
      </Dialog>
      <ConfirmDialog confirmation={confirmation} onClose={() => setConfirmation(null)} />
    </>
  );
}
