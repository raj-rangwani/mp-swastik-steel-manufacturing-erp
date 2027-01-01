"use client";

/* The everyday rules: GST rates, invoice rounding and terms, and what a dispatch needs. */
import { useState } from "react";
import { IndianRupee } from "lucide-react";
import { Field, FormGrid, SelectField, TextField, toNumber, type Erp } from "@/components/ops/kit";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { check } from "@/operations/core";
import { TRANSPORT_FIELDS } from "@/operations/dispatch";
import { run } from "@/operations/store";
import type { OperationsSettings } from "@/types/operations";

const fields = (s: OperationsSettings) => ({
  gstRates: s.gstRates.join(", "),
  roundInvoice: s.roundInvoice ? "yes" : "no",
  invoiceTerms: s.invoiceTerms,
  dispatchRequired: s.dispatchRequired,
});

function Form({ initial }: { initial: ReturnType<typeof fields> }) {
  const [form, setForm] = useState(initial);
  const set = (key: "gstRates" | "roundInvoice" | "invoiceTerms") => (value: string) => setForm((f) => ({ ...f, [key]: value }));
  const require = (field: string, needed: boolean) =>
    setForm((f) => ({ ...f, dispatchRequired: needed ? [...f.dispatchRequired, field] : f.dispatchRequired.filter((k) => k !== field) }));

  const save = () =>
    void run((current) => {
      const gstRates = [...new Set(form.gstRates.split(",").map(toNumber))].sort((a, b) => a - b);
      check(gstRates.every((r) => r >= 0 && r <= 100), "GST rates must be numbers from 0 to 100, separated by commas.");
      return {
        data: {
          ...current,
          settings: {
            ...current.settings,
            gstRates,
            roundInvoice: form.roundInvoice === "yes",
            invoiceTerms: form.invoiceTerms.trim(),
            dispatchRequired: form.dispatchRequired,
          },
        },
        id: "settings",
      };
    }, "Rules saved");

  return (
    <SectionCard title="Rules & Billing" icon={IndianRupee} description="Used on everyday sales, billing and dispatch.">
      <FormGrid>
        <TextField label="GST rates offered (%)" value={form.gstRates} onChange={set("gstRates")} hint="Separate the rates with commas." />
        <SelectField
          label="Round invoice total to the rupee"
          value={form.roundInvoice}
          onChange={set("roundInvoice")}
          options={[
            { value: "yes", label: "Yes" },
            { value: "no", label: "No" },
          ]}
        />
        <div className="sm:col-span-2 lg:col-span-3">
          <Field label="Invoice Terms & Conditions">{(id) => <Textarea id={id} rows={3} value={form.invoiceTerms} onChange={(e) => set("invoiceTerms")(e.target.value)} />}</Field>
        </div>
      </FormGrid>

      <fieldset className="mt-5 border-t border-line pt-4">
        <legend className="sr-only">Transport details required for dispatch</legend>
        <h3 className="text-sm font-semibold">Transport details required for dispatch</h3>
        <p className="text-xs text-muted">Ticked details must be filled before a dispatch is confirmed. Customer pickup never asks for them.</p>
        <div className="mt-3 grid gap-x-5 gap-y-2.5 sm:flex sm:flex-wrap">
          {TRANSPORT_FIELDS.map((f) => (
            <label key={f.key} className="flex items-center gap-2 text-[13px]">
              <input type="checkbox" className="size-4 shrink-0 accent-copper" checked={form.dispatchRequired.includes(f.key)} onChange={(e) => require(f.key, e.target.checked)} />
              {f.label}
            </label>
          ))}
        </div>
      </fieldset>

      <Button className="mt-5 w-full sm:w-auto" onClick={save}>
        Save
      </Button>
    </SectionCard>
  );
}

export function RulesSettings({ data }: Erp) {
  const initial = fields(data.settings);
  return <Form key={JSON.stringify(initial)} initial={initial} />;
}
