"use client";

import { useState } from "react";
import { ReceiptText } from "lucide-react";
import { ErpGate, FormGrid, SelectField, TextField, toNumber, type Erp } from "@/components/ops/kit";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { check } from "@/operations/core";
import { run } from "@/operations/store";

function Settings({ data }: Erp) {
  const s = data.settings;
  const [form, setForm] = useState({
    companyName: s.companyName,
    companyAddress: s.companyAddress,
    companyGstin: s.companyGstin,
    companyState: s.companyState,
    gstRates: s.gstRates.join(", "),
    criticalPercent: String(s.criticalPercent),
    allowOverReceipt: s.allowOverReceipt ? "yes" : "no",
    overReceiptPercent: String(s.overReceiptPercent),
  });
  const set = (key: keyof typeof form) => (value: string) => setForm((f) => ({ ...f, [key]: value }));

  const save = () =>
    void run((current) => {
      const gstRates = [...new Set(form.gstRates.split(",").map(toNumber))].sort((a, b) => a - b);
      const criticalPercent = toNumber(form.criticalPercent);
      const overReceiptPercent = toNumber(form.overReceiptPercent);
      check(form.companyName.trim() && form.companyState.trim(), "Company name and state are required.");
      check(gstRates.every((r) => r >= 0 && r <= 100), "GST rates must be numbers from 0 to 100, separated by commas.");
      check(criticalPercent >= 0 && criticalPercent <= 100, "Critical threshold must be from 0 to 100%.");
      check(overReceiptPercent >= 0 && overReceiptPercent <= 100, "Over-receipt tolerance must be from 0 to 100%.");
      return {
        data: {
          ...current,
          settings: {
            companyName: form.companyName.trim(),
            companyAddress: form.companyAddress.trim(),
            companyGstin: form.companyGstin.trim().toUpperCase(),
            companyState: form.companyState.trim(),
            gstRates,
            criticalPercent,
            overReceiptPercent,
            allowOverReceipt: form.allowOverReceipt === "yes",
          },
        },
        id: "settings",
      };
    }, "Settings saved");

  return (
    <SectionCard title="Purchase and inventory" icon={ReceiptText} description="Printed on documents and used by the purchase rules">
      <FormGrid>
        <TextField label="Company name" value={form.companyName} onChange={set("companyName")} />
        <TextField label="Company GSTIN" value={form.companyGstin} onChange={set("companyGstin")} hint="Left blank, documents show a placeholder." />
        <TextField label="Company state" value={form.companyState} onChange={set("companyState")} hint="Confirm this: it decides whether CGST/SGST or IGST applies." />
        <TextField label="Registered address" wide value={form.companyAddress} onChange={set("companyAddress")} />
        <TextField label="GST rates offered (%)" value={form.gstRates} onChange={set("gstRates")} />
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
      <Button className="mt-4" onClick={save}>
        Save settings
      </Button>
    </SectionCard>
  );
}

export const OperationsSettingsCard = () => <ErpGate>{(erp) => <Settings {...erp} />}</ErpGate>;