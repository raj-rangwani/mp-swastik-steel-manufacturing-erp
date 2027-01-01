"use client";

/* Rarely changed rules, and restoring the starting records. */
import { useState } from "react";
import { RotateCcw, SlidersHorizontal, TriangleAlert } from "lucide-react";
import { ConfirmDialog, type Confirmation } from "@/components/masters/confirm-dialog";
import { FormGrid, SelectField, TextField, toNumber, type Erp } from "@/components/ops/kit";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { resetMasters } from "@/masters/store";
import { check } from "@/operations/core";
import { resetOperations, run } from "@/operations/store";
import type { OperationsSettings } from "@/types/operations";

const fields = (s: OperationsSettings) => ({
  criticalPercent: String(s.criticalPercent),
  allowOverReceipt: s.allowOverReceipt ? "yes" : "no",
  overReceiptPercent: String(s.overReceiptPercent),
  combineDispatches: s.combineDispatches ? "yes" : "no",
  eInvoiceApplies: s.eInvoiceApplies as string,
  ewayInterLimit: String(s.ewayInterLimit),
  ewayIntraLimit: String(s.ewayIntraLimit),
});

const yesNo = [
  { value: "yes", label: "Yes" },
  { value: "no", label: "No" },
];

function Form({ initial }: { initial: ReturnType<typeof fields> }) {
  const [form, setForm] = useState(initial);
  const set = (key: keyof typeof form) => (value: string) => setForm((f) => ({ ...f, [key]: value }));

  const save = () =>
    void run((current) => {
      const criticalPercent = toNumber(form.criticalPercent);
      const overReceiptPercent = toNumber(form.overReceiptPercent);
      const ewayInterLimit = toNumber(form.ewayInterLimit);
      const ewayIntraLimit = toNumber(form.ewayIntraLimit);
      check(criticalPercent >= 0 && criticalPercent <= 100, "Critical threshold must be from 0 to 100%.");
      check(overReceiptPercent >= 0 && overReceiptPercent <= 100, "Over-receipt tolerance must be from 0 to 100%.");
      check(ewayInterLimit >= 0 && ewayIntraLimit >= 0, "E-way bill limits must be zero or more.");
      return {
        data: {
          ...current,
          settings: {
            ...current.settings,
            criticalPercent,
            allowOverReceipt: form.allowOverReceipt === "yes",
            overReceiptPercent,
            combineDispatches: form.combineDispatches === "yes",
            eInvoiceApplies: form.eInvoiceApplies as OperationsSettings["eInvoiceApplies"],
            ewayInterLimit,
            ewayIntraLimit,
          },
        },
        id: "settings",
      };
    }, "Advanced settings saved");

  return (
    <SectionCard title="Advanced rules" icon={SlidersHorizontal} description="Rarely changed. Leave as they are unless you need to.">
      <h3 className="mb-3 text-sm font-semibold">Stock &amp; Purchase rules</h3>
      <FormGrid>
        <TextField label="Critical stock threshold (% of minimum)" value={form.criticalPercent} onChange={set("criticalPercent")} />
        <SelectField
          label="Allow over-receipt"
          value={form.allowOverReceipt}
          onChange={set("allowOverReceipt")}
          options={[
            { value: "no", label: "No" },
            { value: "yes", label: "Yes, within tolerance" },
          ]}
        />
        <TextField label="Over-receipt tolerance (% of ordered)" value={form.overReceiptPercent} onChange={set("overReceiptPercent")} />
      </FormGrid>

      <div className="mt-5 border-t border-line pt-4">
        <h3 className="mb-3 text-sm font-semibold">GST compliance rules</h3>
        <FormGrid>
          <SelectField label="One invoice for several dispatches" value={form.combineDispatches} onChange={set("combineDispatches")} options={yesNo} hint="Same order and delivery site only." />
          <SelectField
            label="E-invoicing applies to the company"
            value={form.eInvoiceApplies}
            onChange={set("eInvoiceApplies")}
            options={[{ value: "unknown", label: "Not confirmed yet" }, ...yesNo]}
            hint="It depends on turnover (currently above ₹5 crore in any year since 2017-18). Confirm with your accountant."
          />
          <TextField label="E-way bill limit between states (₹)" value={form.ewayInterLimit} onChange={set("ewayInterLimit")} />
          <TextField label="E-way bill limit within the state (₹)" value={form.ewayIntraLimit} onChange={set("ewayIntraLimit")} hint="₹1,00,000 is Maharashtra's. Check the current notification." />
        </FormGrid>
        <p className="mt-3 text-xs text-muted">No GST service is connected: e-invoice and e-way bill data is only prepared here. Nothing is submitted, and no IRN or e-way bill number is created.</p>
      </div>

      <Button className="mt-5 w-full sm:w-auto" onClick={save}>
        Save
      </Button>
    </SectionCard>
  );
}

export function AdvancedSettings({ data }: Erp) {
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const initial = fields(data.settings);

  return (
    <div className="space-y-4">
      <Form key={JSON.stringify(initial)} initial={initial} />

      <SectionCard title="Reset Data (Danger Zone)" icon={TriangleAlert} className="border-critical/30">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="min-w-0 max-w-2xl flex-1 basis-64 text-xs text-muted">
            Records are saved on this computer only. They are not shared with other users or devices, and clearing the browser&apos;s site data removes them.
          </p>
          <Button
            variant="outline"
            className="w-full text-critical-dark sm:w-auto"
            onClick={() =>
              setConfirmation({
                title: "Restore starting records?",
                message:
                  "All master records, purchases, stock transactions and settings you added or changed will be discarded and the starting records restored. This cannot be undone.",
                confirmLabel: "Restore starting records",
                onConfirm: () => void resetOperations().then((done) => (done ? resetMasters() : undefined)),
              })
            }
          >
            <RotateCcw /> Restore starting records
          </Button>
        </div>
      </SectionCard>

      <ConfirmDialog confirmation={confirmation} onClose={() => setConfirmation(null)} />
    </div>
  );
}
