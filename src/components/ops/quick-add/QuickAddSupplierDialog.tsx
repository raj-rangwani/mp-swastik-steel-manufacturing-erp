"use client";

import { useEffect, useId, useRef, useState } from "react";
import { AlertCircle, Check, CheckCircle2, Handshake, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { QuickAddSaveResult } from "./QuickAddMaterialDialog";

export interface QuickAddSupplierFormData {
  name: string;
  contactPerson: string;
  mobile: string;
  email: string;
  gstin: string;
  city: string;
}

export type QuickAddSupplierField = keyof QuickAddSupplierFormData;
type SupplierFieldErrors = Partial<Record<QuickAddSupplierField | string, string>>;

export interface QuickAddSupplierDialogProps {
  open: boolean;
  onClose: () => void;
  onSave: (
    data: QuickAddSupplierFormData,
  ) => void | QuickAddSaveResult | Promise<void | QuickAddSaveResult>;
  /** Optional initial values (e.g., pre-filling supplier name or city). */
  defaultValues?: Partial<QuickAddSupplierFormData>;
  /** Optional list of existing supplier names for instant duplicate validation. */
  existingNames?: readonly string[];
  /** Optional list of existing supplier GSTINs for instant duplicate validation. */
  existingGstins?: readonly string[];
}

const PHONE_REGEX = /^\+?[\d\s-]+$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const GSTIN_REGEX = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const SUCCESS_CLOSE_DELAY_MS = 750;

const digitCount = (value: string) => value.replace(/\D/g, "").length;

function createInitialDraft(defaultValues?: Partial<QuickAddSupplierFormData>): QuickAddSupplierFormData {
  return {
    name: defaultValues?.name ?? "",
    contactPerson: defaultValues?.contactPerson ?? "",
    mobile: defaultValues?.mobile ?? "",
    email: defaultValues?.email ?? "",
    gstin: defaultValues?.gstin ?? "",
    city: defaultValues?.city ?? "",
  };
}

function validateSupplier(
  draft: QuickAddSupplierFormData,
  existingNames: readonly string[] = [],
  existingGstins: readonly string[] = [],
): SupplierFieldErrors {
  const errors: SupplierFieldErrors = {};

  const name = draft.name.trim();
  if (!name) {
    errors.name = "Supplier Name is required.";
  } else if (name.length < 2) {
    errors.name = "Enter at least 2 characters.";
  } else if (existingNames.some((item) => item.trim().toLowerCase() === name.toLowerCase())) {
    errors.name = "A supplier with this name already exists.";
  }

  const mobile = draft.mobile.trim();
  if (!mobile) {
    errors.mobile = "Mobile Number is required.";
  } else if (!PHONE_REGEX.test(mobile) || digitCount(mobile) < 10 || digitCount(mobile) > 13) {
    errors.mobile = "Enter a valid phone number (10 to 13 digits).";
  }

  const email = draft.email.trim();
  if (email && !EMAIL_REGEX.test(email)) {
    errors.email = "Enter a valid email address.";
  }

  const gstin = draft.gstin.trim().toUpperCase();
  if (gstin) {
    if (!GSTIN_REGEX.test(gstin)) {
      errors.gstin = "GSTIN must be 15 characters, e.g. 27ABCDE1234F1Z5.";
    } else if (existingGstins.some((item) => item.trim().toUpperCase() === gstin)) {
      errors.gstin = "This GSTIN is already recorded for another supplier.";
    }
  }

  return errors;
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

function SupplierFormBody({
  defaultValues,
  existingNames,
  existingGstins,
  onCancel,
  onSave,
  onBusyChange,
}: Omit<QuickAddSupplierDialogProps, "open" | "onClose"> & {
  onCancel: () => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const formId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const closeTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  const [draft, setDraft] = useState<QuickAddSupplierFormData>(() => createInitialDraft(defaultValues));
  const [touched, setTouched] = useState<Partial<Record<QuickAddSupplierField, boolean>>>({});
  const [errors, setErrors] = useState<SupplierFieldErrors>({});
  const [banner, setBanner] = useState<{ kind: "error" | "success"; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
    };
  }, []);

  const updateField = (field: QuickAddSupplierField, value: string) => {
    const nextDraft = { ...draft, [field]: value };
    setDraft(nextDraft);
    setBanner((current) => (current?.kind === "error" ? null : current));
    if (errors[field] || touched[field]) {
      const nextErrors = validateSupplier(nextDraft, existingNames, existingGstins);
      setErrors((current) => ({ ...current, [field]: nextErrors[field] }));
    }
  };

  const handleBlur = (field: QuickAddSupplierField) => {
    setTouched((current) => ({ ...current, [field]: true }));
    const nextErrors = validateSupplier(draft, existingNames, existingGstins);
    setErrors((current) => ({ ...current, [field]: nextErrors[field] }));
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving || saved) return;

    const found = validateSupplier(draft, existingNames, existingGstins);
    const errorKeys = Object.keys(found).filter((key) => Boolean(found[key]));
    setErrors(found);
    setTouched({
      name: true,
      contactPerson: true,
      mobile: true,
      email: true,
      gstin: true,
      city: true,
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

    const payload: QuickAddSupplierFormData = {
      name: draft.name.trim(),
      contactPerson: draft.contactPerson.trim(),
      mobile: draft.mobile.trim(),
      email: draft.email.trim(),
      gstin: draft.gstin.trim().toUpperCase(),
      city: draft.city.trim(),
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
          text: result.message || "Could not save supplier. Please check the details and try again.",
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
        text: (result && result.message) || `${payload.name} added successfully.`,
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
            : "Something went wrong while saving the supplier. Please try again.",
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
                ? "border-success/30 bg-success/10 text-[#047857]"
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
            label="Supplier Name"
            required
            error={errors.name}
            className="sm:col-span-2"
          >
            <Input
              id={fieldId("name")}
              autoFocus
              placeholder="e.g. Bharat Steel Traders"
              value={draft.name}
              disabled={locked}
              aria-invalid={Boolean(errors.name)}
              aria-describedby={errors.name ? `${fieldId("name")}-note` : undefined}
              onChange={(event) => updateField("name", event.target.value)}
              onBlur={() => handleBlur("name")}
            />
          </FormField>

          <FormField
            id={fieldId("mobile")}
            label="Mobile Number"
            required
            error={errors.mobile}
            hint="10 to 13 digits (e.g. 9876543210)"
          >
            <Input
              id={fieldId("mobile")}
              type="tel"
              inputMode="tel"
              placeholder="e.g. 9876543210"
              className="tabular-nums"
              value={draft.mobile}
              disabled={locked}
              aria-invalid={Boolean(errors.mobile)}
              aria-describedby={`${fieldId("mobile")}-note`}
              onChange={(event) => updateField("mobile", event.target.value)}
              onBlur={() => handleBlur("mobile")}
            />
          </FormField>

          <FormField
            id={fieldId("contactPerson")}
            label="Contact Person"
            error={errors.contactPerson}
          >
            <Input
              id={fieldId("contactPerson")}
              placeholder="e.g. Rajesh Sharma"
              value={draft.contactPerson}
              disabled={locked}
              aria-invalid={Boolean(errors.contactPerson)}
              aria-describedby={errors.contactPerson ? `${fieldId("contactPerson")}-note` : undefined}
              onChange={(event) => updateField("contactPerson", event.target.value)}
              onBlur={() => handleBlur("contactPerson")}
            />
          </FormField>

          <div className="sm:col-span-2 border-t border-line pt-3.5">
            <p className="eyebrow mb-3 text-steel">Optional Details</p>
            <div className="grid grid-cols-1 gap-x-4 gap-y-4 sm:grid-cols-2">
              <FormField
                id={fieldId("email")}
                label="Email"
                error={errors.email}
              >
                <Input
                  id={fieldId("email")}
                  type="email"
                  inputMode="email"
                  placeholder="e.g. sales@supplier.com"
                  value={draft.email}
                  disabled={locked}
                  aria-invalid={Boolean(errors.email)}
                  aria-describedby={errors.email ? `${fieldId("email")}-note` : undefined}
                  onChange={(event) => updateField("email", event.target.value)}
                  onBlur={() => handleBlur("email")}
                />
              </FormField>

              <FormField
                id={fieldId("city")}
                label="City"
                error={errors.city}
              >
                <Input
                  id={fieldId("city")}
                  placeholder="e.g. Indore"
                  value={draft.city}
                  disabled={locked}
                  aria-invalid={Boolean(errors.city)}
                  aria-describedby={errors.city ? `${fieldId("city")}-note` : undefined}
                  onChange={(event) => updateField("city", event.target.value)}
                  onBlur={() => handleBlur("city")}
                />
              </FormField>

              <FormField
                id={fieldId("gstin")}
                label="GSTIN"
                error={errors.gstin}
                hint="15-character tax registration number"
                className="sm:col-span-2"
              >
                <Input
                  id={fieldId("gstin")}
                  placeholder="27ABCDE1234F1Z5"
                  className="font-mono text-[13px] uppercase"
                  maxLength={15}
                  value={draft.gstin}
                  disabled={locked}
                  aria-invalid={Boolean(errors.gstin)}
                  aria-describedby={`${fieldId("gstin")}-note`}
                  onChange={(event) => updateField("gstin", event.target.value.toUpperCase())}
                  onBlur={() => handleBlur("gstin")}
                />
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
              "Save Supplier"
            )}
          </Button>
        </div>
      </footer>
    </form>
  );
}

/** Reusable modal for quickly adding a supplier without leaving the active workflow. */
export function QuickAddSupplierDialog({
  open,
  onClose,
  onSave,
  defaultValues,
  existingNames,
  existingGstins,
}: QuickAddSupplierDialogProps) {
  const [busy, setBusy] = useState(false);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && !busy) onClose();
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      {open && (
        <DialogContent
          className="flex max-h-[calc(100vh-2.5rem)] w-[calc(100%-2rem)] max-w-lg flex-col overflow-hidden p-0"
          onInteractOutside={(event) => {
            if (busy) event.preventDefault();
          }}
          onEscapeKeyDown={(event) => {
            if (busy) event.preventDefault();
          }}
        >
          <header className="flex items-start gap-3.5 border-b border-line bg-white px-6 py-4 pr-12">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-graphite text-copper-light shadow-card">
              <Handshake className="size-5" />
            </span>
            <div className="min-w-0">
              <p className="eyebrow text-copper-dark">Supplier Master</p>
              <DialogTitle className="text-lg font-semibold tracking-tight text-charcoal">
                Quick Add Supplier
              </DialogTitle>
              <DialogDescription className="mt-0.5 text-xs text-muted">
                Add a vendor on the spot without losing your current work.
              </DialogDescription>
            </div>
          </header>

          <SupplierFormBody
            defaultValues={defaultValues}
            existingNames={existingNames}
            existingGstins={existingGstins}
            onCancel={onClose}
            onSave={onSave}
            onBusyChange={setBusy}
          />
        </DialogContent>
      )}
    </Dialog>
  );
}
