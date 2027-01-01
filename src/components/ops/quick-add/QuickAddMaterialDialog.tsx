"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { AlertCircle, Check, CheckCircle2, ChevronDown, Layers, Loader2, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export interface QuickAddOption {
  value: string;
  label: string;
  /** Optional secondary hint shown in the dropdown list (e.g., unit symbol or description). */
  hint?: string;
}

export interface QuickAddSaveResult {
  ok: boolean;
  /** Optional feedback message displayed inside the dialog. */
  message?: string;
  /** Optional per-field error messages keyed by form field name. */
  fieldErrors?: Partial<Record<string, string>>;
}

export interface QuickAddMaterialFormData {
  name: string;
  code: string;
  categoryId: string;
  defaultUnitId: string;
  grade: string;
  thickness: number | null;
  minimumStock: number | null;
}

export type QuickAddMaterialField = keyof QuickAddMaterialFormData;
type MaterialFieldErrors = Partial<Record<QuickAddMaterialField | string, string>>;

export interface QuickAddMaterialDialogProps {
  open: boolean;
  onClose: () => void;
  onSave: (
    data: QuickAddMaterialFormData,
  ) => void | QuickAddSaveResult | Promise<void | QuickAddSaveResult>;
  /** Searchable category choices. Falls back to standard industrial categories if omitted. */
  categories?: readonly QuickAddOption[];
  /** Default unit choices. Falls back to standard manufacturing units if omitted. */
  units?: readonly QuickAddOption[];
  /** Optional material grade presets. Defaults to standard steel & door grades. */
  grades?: readonly string[];
  /** Optional initial values (e.g., pre-filling name from a search query or a suggested code). */
  defaultValues?: Partial<QuickAddMaterialFormData>;
  /** Optional list of existing material codes for instant duplicate validation. */
  existingCodes?: readonly string[];
  /** Optional list of existing material names for instant duplicate validation. */
  existingNames?: readonly string[];
}

const DEFAULT_CATEGORIES: readonly QuickAddOption[] = [
  { value: "steel-sheets", label: "Steel Sheets & Coils" },
  { value: "sections-pipes", label: "Sections, Bars & Pipes" },
  { value: "hardware", label: "Door Hardware & Fittings" },
  { value: "insulation", label: "Core & Insulation" },
  { value: "coatings", label: "Paints & Powder Coatings" },
  { value: "consumables", label: "Welding & Consumables" },
  { value: "packaging", label: "Packaging Materials" },
];

const DEFAULT_UNITS: readonly QuickAddOption[] = [
  { value: "KG", label: "Kilogram (KG)", hint: "KG" },
  { value: "SH", label: "Sheet (SH)", hint: "SH" },
  { value: "PCS", label: "Pieces (PCS)", hint: "PCS" },
  { value: "NOS", label: "Numbers (NOS)", hint: "NOS" },
  { value: "MTR", label: "Meter (MTR)", hint: "MTR" },
  { value: "LTR", label: "Liter (LTR)", hint: "LTR" },
  { value: "SET", label: "Set (SET)", hint: "SET" },
];

const DEFAULT_GRADES: readonly string[] = [
  "IS 513 CR1",
  "IS 277 Z120",
  "SS 304",
  "IS 2062 E250",
  "AZ150",
  "Standard",
  "Fire Rated",
];

const CODE_REGEX = /^[A-Z0-9][A-Z0-9._/-]{0,19}$/;
const SUCCESS_CLOSE_DELAY_MS = 750;

interface MaterialDraft {
  name: string;
  code: string;
  categoryId: string;
  defaultUnitId: string;
  grade: string;
  thickness: string;
  minimumStock: string;
}

function createInitialDraft(
  units: readonly QuickAddOption[],
  defaultValues?: Partial<QuickAddMaterialFormData>,
): MaterialDraft {
  const fallbackUnit = units[0]?.value ?? "";
  return {
    name: defaultValues?.name ?? "",
    code: defaultValues?.code ?? "",
    categoryId: defaultValues?.categoryId ?? "",
    defaultUnitId: defaultValues?.defaultUnitId ?? fallbackUnit,
    grade: defaultValues?.grade ?? "",
    thickness:
      defaultValues?.thickness !== undefined && defaultValues?.thickness !== null
        ? String(defaultValues.thickness)
        : "",
    minimumStock:
      defaultValues?.minimumStock !== undefined && defaultValues?.minimumStock !== null
        ? String(defaultValues.minimumStock)
        : "",
  };
}

function parseOptionalNumber(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : Number.NaN;
}

function validateMaterial(
  draft: MaterialDraft,
  existingCodes: readonly string[] = [],
  existingNames: readonly string[] = [],
): MaterialFieldErrors {
  const errors: MaterialFieldErrors = {};

  const name = draft.name.trim();
  if (!name) {
    errors.name = "Material Name is required.";
  } else if (name.length < 2) {
    errors.name = "Enter at least 2 characters.";
  } else if (existingNames.some((item) => item.trim().toLowerCase() === name.toLowerCase())) {
    errors.name = "A material with this name already exists.";
  }

  const code = draft.code.trim().toUpperCase();
  if (!code) {
    errors.code = "Material Code is required.";
  } else if (!CODE_REGEX.test(code)) {
    errors.code = "Use up to 20 letters, digits, '.', '-', '_' or '/'.";
  } else if (existingCodes.some((item) => item.trim().toUpperCase() === code)) {
    errors.code = "This material code is already in use.";
  }

  if (!draft.categoryId.trim()) {
    errors.categoryId = "Select a category.";
  }

  if (!draft.defaultUnitId.trim()) {
    errors.defaultUnitId = "Select a default unit.";
  }

  if (draft.thickness.trim() !== "") {
    const thickness = parseOptionalNumber(draft.thickness);
    if (thickness === null || !Number.isFinite(thickness)) {
      errors.thickness = "Enter a valid number.";
    } else if (thickness <= 0) {
      errors.thickness = "Thickness must be greater than zero.";
    }
  }

  if (draft.minimumStock.trim() !== "") {
    const minimumStock = parseOptionalNumber(draft.minimumStock);
    if (minimumStock === null || !Number.isFinite(minimumStock)) {
      errors.minimumStock = "Enter a valid number.";
    } else if (minimumStock < 0) {
      errors.minimumStock = "Minimum stock cannot be negative.";
    }
  }

  return errors;
}

function shortUnitLabel(unit: QuickAddOption | undefined): string {
  if (!unit) return "";
  if (unit.hint) return unit.hint;
  const match = unit.label.match(/\(([^)]+)\)\s*$/);
  return match ? match[1] : unit.label;
}

function SearchableSelect({
  id,
  label,
  value,
  options,
  placeholder = "Search or select…",
  searchPlaceholder = "Type to search…",
  emptyText = "No matching options.",
  clearable = false,
  allowCustom = false,
  invalid = false,
  disabled = false,
  describedBy,
  onChange,
  onBlur,
}: {
  id: string;
  label: string;
  value: string;
  options: readonly QuickAddOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  clearable?: boolean;
  allowCustom?: boolean;
  invalid?: boolean;
  disabled?: boolean;
  describedBy?: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
}) {
  const listId = useId();
  const searchInputRef = useRef<HTMLInputElement>(null);
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlightedIndex, setHighlightedIndex] = useState(0);

  const selected = options.find((option) => option.value === value);
  const displayLabel = selected ? selected.label : value || "";

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return options;
    return options.filter(
      (option) =>
        option.label.toLowerCase().includes(term) ||
        option.value.toLowerCase().includes(term) ||
        option.hint?.toLowerCase().includes(term),
    );
  }, [options, query]);

  const trimmedQuery = query.trim();
  const canCreateCustom =
    allowCustom &&
    trimmedQuery.length > 0 &&
    !options.some(
      (option) =>
        option.value.toLowerCase() === trimmedQuery.toLowerCase() ||
        option.label.toLowerCase() === trimmedQuery.toLowerCase(),
    );

  const totalItems = filtered.length + (canCreateCustom ? 1 : 0);
  const safeIndex = totalItems > 0 ? Math.min(highlightedIndex, totalItems - 1) : -1;

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (!nextOpen) {
      setQuery("");
      setHighlightedIndex(0);
      onBlur?.();
    } else {
      const selectedIdx = options.findIndex((option) => option.value === value);
      setHighlightedIndex(selectedIdx >= 0 ? selectedIdx : 0);
    }
  };

  const selectValue = (nextValue: string) => {
    onChange(nextValue);
    handleOpenChange(false);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      handleOpenChange(false);
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (totalItems === 0) return;
      const next = (safeIndex + 1) % totalItems;
      setHighlightedIndex(next);
      optionRefs.current[next]?.scrollIntoView({ block: "nearest" });
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      if (totalItems === 0) return;
      const next = (safeIndex - 1 + totalItems) % totalItems;
      setHighlightedIndex(next);
      optionRefs.current[next]?.scrollIntoView({ block: "nearest" });
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      if (safeIndex >= 0 && safeIndex < filtered.length) {
        selectValue(filtered[safeIndex].value);
      } else if (canCreateCustom && safeIndex === filtered.length) {
        selectValue(trimmedQuery);
      }
    }
  };

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <div className="relative">
        <PopoverTrigger asChild>
          <button
            id={id}
            type="button"
            role="combobox"
            aria-label={label}
            aria-expanded={open}
            aria-controls={open ? listId : undefined}
            aria-invalid={invalid || undefined}
            aria-describedby={describedBy}
            disabled={disabled}
            className={cn(
              "flex h-9 w-full items-center gap-2 rounded-lg border border-line bg-white px-3 text-left text-sm shadow-card transition-colors hover:border-steel/40 focus:border-steel disabled:cursor-not-allowed disabled:bg-canvas disabled:text-muted",
              invalid && "border-critical-dark",
              clearable && value && !disabled && "pr-14",
            )}
          >
            <span
              className={cn(
                "min-w-0 flex-1 truncate",
                displayLabel ? "font-medium text-ink" : "font-normal text-muted/80",
              )}
            >
              {displayLabel || placeholder}
            </span>
            {!(clearable && value && !disabled) && (
              <ChevronDown
                className={cn(
                  "size-4 shrink-0 text-muted transition-transform duration-150",
                  open && "rotate-180",
                )}
              />
            )}
          </button>
        </PopoverTrigger>
        {clearable && value && !disabled && (
          <div className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-0.5">
            <button
              type="button"
              aria-label={`Clear ${label}`}
              onClick={(event) => {
                event.stopPropagation();
                onChange("");
              }}
              className="rounded p-0.5 text-muted transition-colors hover:bg-canvas hover:text-ink"
            >
              <X className="size-3.5" />
            </button>
            <ChevronDown
              className={cn(
                "pointer-events-none size-4 text-muted transition-transform duration-150",
                open && "rotate-180",
              )}
            />
          </div>
        )}
      </div>

      <PopoverContent
        align="start"
        sideOffset={6}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          searchInputRef.current?.focus();
        }}
        className="z-60 w-(--radix-popover-trigger-width) min-w-56 overflow-hidden p-0"
      >
        <div className="flex items-center gap-2 border-b border-line px-2.5 py-2">
          <Search className="size-3.5 shrink-0 text-muted" />
          <input
            ref={searchInputRef}
            type="text"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setHighlightedIndex(0);
            }}
            onKeyDown={handleKeyDown}
            placeholder={searchPlaceholder}
            aria-label={`Search ${label}`}
            aria-controls={listId}
            aria-activedescendant={safeIndex >= 0 ? `${listId}-opt-${safeIndex}` : undefined}
            className="w-full bg-transparent text-sm text-ink placeholder:text-muted/75 focus:outline-none"
          />
          {query && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => {
                setQuery("");
                setHighlightedIndex(0);
                searchInputRef.current?.focus();
              }}
              className="rounded p-0.5 text-muted hover:bg-canvas hover:text-ink"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>

        <div
          id={listId}
          role="listbox"
          aria-label={label}
          onWheel={(event) => event.stopPropagation()}
          className="max-h-56 overflow-y-auto p-1"
        >
          {filtered.map((option, index) => {
            const isSelected = option.value === value;
            const isHighlighted = index === safeIndex;
            return (
              <button
                key={option.value}
                id={`${listId}-opt-${index}`}
                ref={(element) => {
                  optionRefs.current[index] = element;
                }}
                type="button"
                role="option"
                aria-selected={isSelected}
                onMouseEnter={() => setHighlightedIndex(index)}
                onClick={() => selectValue(option.value)}
                className={cn(
                  "flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left text-sm transition-colors",
                  isHighlighted && "bg-canvas",
                  isSelected ? "font-semibold text-charcoal" : "text-ink",
                )}
              >
                <span className="min-w-0 truncate">{option.label}</span>
                <span className="flex shrink-0 items-center gap-2">
                  {option.hint && option.hint !== option.label && (
                    <span className="font-mono text-[11px] text-muted">{option.hint}</span>
                  )}
                  {isSelected && <Check className="size-4 text-copper" />}
                </span>
              </button>
            );
          })}

          {canCreateCustom && (
            <button
              id={`${listId}-opt-${filtered.length}`}
              ref={(element) => {
                optionRefs.current[filtered.length] = element;
              }}
              type="button"
              role="option"
              aria-selected={false}
              onMouseEnter={() => setHighlightedIndex(filtered.length)}
              onClick={() => selectValue(trimmedQuery)}
              className={cn(
                "flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-sm text-copper-dark transition-colors",
                safeIndex === filtered.length && "bg-canvas",
              )}
            >
              <span className="truncate">
                Use &ldquo;<span className="font-semibold">{trimmedQuery}</span>&rdquo;
              </span>
            </button>
          )}

          {totalItems === 0 && (
            <p className="px-2.5 py-4 text-center text-xs text-muted">{emptyText}</p>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function FormField({
  id,
  label,
  required = false,
  error,
  hint,
  className,
  children,
}: {
  id: string;
  label: string;
  required?: boolean;
  error?: string;
  hint?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("min-w-0", className)}>
      <label htmlFor={id} className="mb-1.5 block text-[13px] font-medium text-ink">
        {label}
        {required && (
          <span className="ml-0.5 text-critical-dark" aria-hidden="true">
            *
          </span>
        )}
      </label>
      {children}
      {(error || hint) && (
        <p
          id={`${id}-note`}
          role={error ? "alert" : undefined}
          className={cn("mt-1 text-xs", error ? "font-medium text-critical-dark" : "text-muted")}
        >
          {error || hint}
        </p>
      )}
    </div>
  );
}

function MaterialFormBody({
  categories,
  units,
  grades,
  defaultValues,
  existingCodes,
  existingNames,
  onCancel,
  onSave,
  onBusyChange,
}: Omit<QuickAddMaterialDialogProps, "open" | "onClose"> & {
  categories: readonly QuickAddOption[];
  units: readonly QuickAddOption[];
  grades: readonly string[];
  onCancel: () => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const formId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const closeTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  const [draft, setDraft] = useState<MaterialDraft>(() => createInitialDraft(units, defaultValues));
  const [touched, setTouched] = useState<Partial<Record<QuickAddMaterialField, boolean>>>({});
  const [errors, setErrors] = useState<MaterialFieldErrors>({});
  const [banner, setBanner] = useState<{ kind: "error" | "success"; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const gradeOptions = useMemo<QuickAddOption[]>(
    () => grades.map((grade) => ({ value: grade, label: grade })),
    [grades],
  );
  const selectedUnit = units.find((unit) => unit.value === draft.defaultUnitId);
  const unitSuffix = shortUnitLabel(selectedUnit);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
    };
  }, []);

  const updateField = <K extends QuickAddMaterialField>(field: K, value: string) => {
    const nextDraft = { ...draft, [field]: value };
    setDraft(nextDraft);
    setBanner((current) => (current?.kind === "error" ? null : current));
    if (errors[field] || touched[field]) {
      const nextErrors = validateMaterial(nextDraft, existingCodes, existingNames);
      setErrors((current) => ({ ...current, [field]: nextErrors[field] }));
    }
  };

  const handleBlur = (field: QuickAddMaterialField) => {
    setTouched((current) => ({ ...current, [field]: true }));
    const nextErrors = validateMaterial(draft, existingCodes, existingNames);
    setErrors((current) => ({ ...current, [field]: nextErrors[field] }));
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving || saved) return;

    const found = validateMaterial(draft, existingCodes, existingNames);
    const errorKeys = Object.keys(found).filter((key) => Boolean(found[key]));
    setErrors(found);
    setTouched({
      name: true,
      code: true,
      categoryId: true,
      defaultUnitId: true,
      grade: true,
      thickness: true,
      minimumStock: true,
    });

    if (errorKeys.length > 0) {
      setBanner({
        kind: "error",
        text: `Please correct ${errorKeys.length} highlighted field${errorKeys.length === 1 ? "" : "s"}.`,
      });
      requestAnimationFrame(() => {
        const target = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
        target?.focus();
        target?.scrollIntoView({ block: "center", behavior: "smooth" });
      });
      return;
    }

    const payload: QuickAddMaterialFormData = {
      name: draft.name.trim(),
      code: draft.code.trim().toUpperCase(),
      categoryId: draft.categoryId.trim(),
      defaultUnitId: draft.defaultUnitId.trim(),
      grade: draft.grade.trim(),
      thickness: parseOptionalNumber(draft.thickness),
      minimumStock: parseOptionalNumber(draft.minimumStock),
    };

    setSaving(true);
    onBusyChange(true);
    setBanner(null);

    try {
      const result = await onSave(payload);
      if (!mountedRef.current) return;

      if (result && !result.ok) {
        if (result.fieldErrors) setErrors((current) => ({ ...current, ...result.fieldErrors }));
        setBanner({
          kind: "error",
          text: result.message || "Could not save material. Please check the details and try again.",
        });
        setSaving(false);
        onBusyChange(false);
        return;
      }

      setSaving(false);
      setSaved(true);
      onBusyChange(false);
      setBanner({
        kind: "success",
        text: (result && result.message) || `${payload.name} (${payload.code}) added successfully.`,
      });
      closeTimerRef.current = window.setTimeout(() => {
        if (mountedRef.current) onCancel();
      }, SUCCESS_CLOSE_DELAY_MS);
    } catch (error) {
      if (!mountedRef.current) return;
      setSaving(false);
      onBusyChange(false);
      setBanner({
        kind: "error",
        text:
          error instanceof Error && error.message
            ? error.message
            : "Something went wrong while saving the material. Please try again.",
      });
    }
  };

  const locked = saving || saved;
  const fieldId = (name: string) => `${formId}-${name}`;

  return (
    <form ref={formRef} onSubmit={handleSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
      <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
        {banner && (
          <div
            role={banner.kind === "error" ? "alert" : "status"}
            aria-live="polite"
            className={cn(
              "flex items-start gap-2.5 rounded-lg border px-3 py-2.5 text-[13px] animate-fade",
              banner.kind === "success"
                ? "border-success/30 bg-success/10 text-[#3d6652]"
                : "border-critical/35 bg-critical/10 text-critical-dark",
            )}
          >
            {banner.kind === "success" ? (
              <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
            ) : (
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
            )}
            <p className="font-medium leading-snug">{banner.text}</p>
          </div>
        )}

        <div className="grid grid-cols-1 gap-x-4 gap-y-4 sm:grid-cols-2">
          <FormField
            id={fieldId("name")}
            label="Material Name"
            required
            error={errors.name}
            className="sm:col-span-2"
          >
            <Input
              id={fieldId("name")}
              autoFocus
              placeholder="e.g. Galvanized Steel Sheet 1.2 mm"
              value={draft.name}
              disabled={locked}
              aria-invalid={Boolean(errors.name)}
              aria-describedby={errors.name ? `${fieldId("name")}-note` : undefined}
              onChange={(event) => updateField("name", event.target.value)}
              onBlur={() => handleBlur("name")}
            />
          </FormField>

          <FormField
            id={fieldId("code")}
            label="Material Code"
            required
            error={errors.code}
            hint="Auto-formatted to uppercase"
          >
            <Input
              id={fieldId("code")}
              placeholder="e.g. RM-GI-12"
              className="font-mono text-[13px] uppercase"
              maxLength={20}
              value={draft.code}
              disabled={locked}
              aria-invalid={Boolean(errors.code)}
              aria-describedby={`${fieldId("code")}-note`}
              onChange={(event) => updateField("code", event.target.value.toUpperCase())}
              onBlur={() => handleBlur("code")}
            />
          </FormField>

          <FormField
            id={fieldId("defaultUnitId")}
            label="Default Unit"
            required
            error={errors.defaultUnitId}
          >
            <SearchableSelect
              id={fieldId("defaultUnitId")}
              label="Default Unit"
              value={draft.defaultUnitId}
              options={units}
              placeholder="Select unit…"
              searchPlaceholder="Search units…"
              invalid={Boolean(errors.defaultUnitId)}
              disabled={locked}
              describedBy={errors.defaultUnitId ? `${fieldId("defaultUnitId")}-note` : undefined}
              onChange={(value) => updateField("defaultUnitId", value)}
              onBlur={() => handleBlur("defaultUnitId")}
            />
          </FormField>

          <FormField
            id={fieldId("categoryId")}
            label="Category"
            required
            error={errors.categoryId}
            className="sm:col-span-2"
          >
            <SearchableSelect
              id={fieldId("categoryId")}
              label="Category"
              value={draft.categoryId}
              options={categories}
              placeholder="Search and select category…"
              searchPlaceholder="Search categories…"
              invalid={Boolean(errors.categoryId)}
              disabled={locked}
              describedBy={errors.categoryId ? `${fieldId("categoryId")}-note` : undefined}
              onChange={(value) => updateField("categoryId", value)}
              onBlur={() => handleBlur("categoryId")}
            />
          </FormField>

          <div className="sm:col-span-2 border-t border-line pt-3.5">
            <p className="eyebrow mb-3 text-steel">Optional Specifications</p>
            <div className="grid grid-cols-1 gap-x-4 gap-y-4 sm:grid-cols-3">
              <FormField
                id={fieldId("grade")}
                label="Material Grade"
                error={errors.grade}
              >
                <SearchableSelect
                  id={fieldId("grade")}
                  label="Material Grade"
                  value={draft.grade}
                  options={gradeOptions}
                  placeholder="Select grade…"
                  searchPlaceholder="Search or type grade…"
                  clearable
                  allowCustom
                  invalid={Boolean(errors.grade)}
                  disabled={locked}
                  describedBy={errors.grade ? `${fieldId("grade")}-note` : undefined}
                  onChange={(value) => updateField("grade", value)}
                />
              </FormField>

              <FormField
                id={fieldId("thickness")}
                label="Thickness"
                error={errors.thickness}
              >
                <div className="relative">
                  <Input
                    id={fieldId("thickness")}
                    inputMode="decimal"
                    placeholder="e.g. 1.2"
                    className="pr-11 tabular-nums"
                    value={draft.thickness}
                    disabled={locked}
                    aria-invalid={Boolean(errors.thickness)}
                    aria-describedby={errors.thickness ? `${fieldId("thickness")}-note` : undefined}
                    onChange={(event) => updateField("thickness", event.target.value)}
                    onBlur={() => handleBlur("thickness")}
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-muted">
                    mm
                  </span>
                </div>
              </FormField>

              <FormField
                id={fieldId("minimumStock")}
                label="Minimum Stock"
                error={errors.minimumStock}
              >
                <div className="relative">
                  <Input
                    id={fieldId("minimumStock")}
                    inputMode="decimal"
                    placeholder="e.g. 50"
                    className={cn("tabular-nums", unitSuffix && "pr-12")}
                    value={draft.minimumStock}
                    disabled={locked}
                    aria-invalid={Boolean(errors.minimumStock)}
                    aria-describedby={errors.minimumStock ? `${fieldId("minimumStock")}-note` : undefined}
                    onChange={(event) => updateField("minimumStock", event.target.value)}
                    onBlur={() => handleBlur("minimumStock")}
                  />
                  {unitSuffix && (
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-mono text-[11px] font-medium text-muted">
                      {unitSuffix}
                    </span>
                  )}
                </div>
              </FormField>
            </div>
          </div>
        </div>
      </div>

      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-canvas/70 px-6 py-3.5">
        <p className="text-xs text-muted">
          <span className="text-critical-dark">*</span> Required fields
        </p>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={onCancel} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" disabled={locked}>
            {saving ? (
              <>
                <Loader2 className="animate-spin" />
                Saving…
              </>
            ) : saved ? (
              <>
                <Check />
                Saved
              </>
            ) : (
              "Save Material"
            )}
          </Button>
        </div>
      </footer>
    </form>
  );
}

/** Reusable modal for quickly adding a raw material without leaving the active workflow. */
export function QuickAddMaterialDialog({
  open,
  onClose,
  onSave,
  categories = DEFAULT_CATEGORIES,
  units = DEFAULT_UNITS,
  grades = DEFAULT_GRADES,
  defaultValues,
  existingCodes,
  existingNames,
}: QuickAddMaterialDialogProps) {
  const [busy, setBusy] = useState(false);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && !busy) onClose();
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      {open && (
        <DialogContent
          className="flex max-h-[calc(100vh-2.5rem)] w-[calc(100%-2rem)] max-w-xl flex-col overflow-hidden p-0"
          onInteractOutside={(event) => {
            if (busy) event.preventDefault();
          }}
          onEscapeKeyDown={(event) => {
            if (busy) event.preventDefault();
          }}
        >
          <header className="flex items-start gap-3.5 border-b border-line bg-white px-6 py-4 pr-12">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-graphite text-copper-light shadow-card">
              <Layers className="size-5" />
            </span>
            <div className="min-w-0">
              <p className="eyebrow text-copper-dark">Raw Material Master</p>
              <DialogTitle className="text-lg font-semibold tracking-tight text-charcoal">
                Quick Add Material
              </DialogTitle>
              <DialogDescription className="mt-0.5 text-xs text-muted">
                Create a raw material record without losing your current work.
              </DialogDescription>
            </div>
          </header>

          <MaterialFormBody
            categories={categories}
            units={units}
            grades={grades}
            defaultValues={defaultValues}
            existingCodes={existingCodes}
            existingNames={existingNames}
            onCancel={onClose}
            onSave={onSave}
            onBusyChange={setBusy}
          />
        </DialogContent>
      )}
    </Dialog>
  );
}
