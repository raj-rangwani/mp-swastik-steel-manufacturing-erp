"use client";

/* Company profile and bank account: what is printed on invoices, quotations and other documents. */
import { useState } from "react";
import { Building2 } from "lucide-react";
import { FormGrid, TextField, type Erp } from "@/components/ops/kit";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { check } from "@/operations/core";
import { run } from "@/operations/store";
import type { OperationsSettings } from "@/types/operations";

const fields = (s: OperationsSettings) => ({
  companyName: s.companyName,
  legalName: s.legalName,
  companyGstin: s.companyGstin,
  companyState: s.companyState,
  companyAddress: s.companyAddress,
  companyCity: s.companyCity,
  companyPincode: s.companyPincode,
  bankName: s.bankName,
  bankAccountName: s.bankAccountName,
  bankAccountNumber: s.bankAccountNumber,
  bankIfsc: s.bankIfsc,
  bankBranch: s.bankBranch,
});

function Form({ initial }: { initial: ReturnType<typeof fields> }) {
  const [form, setForm] = useState(initial);
  const set = (key: keyof typeof form) => (value: string) => setForm((f) => ({ ...f, [key]: value }));

  const save = () =>
    void run((current) => {
      const pin = form.companyPincode.trim();
      const ifsc = form.bankIfsc.trim().toUpperCase();
      check(form.companyName.trim() && form.companyState.trim(), "Company name and state are required.");
      check(!pin || /^\d{6}$/.test(pin), "A PIN code is 6 digits.");
      check(!ifsc || /^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc), "An IFSC is 11 characters, such as ABCD0123456.");
      return {
        data: {
          ...current,
          settings: {
            ...current.settings,
            companyName: form.companyName.trim(),
            legalName: form.legalName.trim(),
            companyGstin: form.companyGstin.trim().toUpperCase(),
            companyState: form.companyState.trim(),
            companyAddress: form.companyAddress.trim(),
            companyCity: form.companyCity.trim(),
            companyPincode: pin,
            bankName: form.bankName.trim(),
            bankAccountName: form.bankAccountName.trim(),
            bankAccountNumber: form.bankAccountNumber.trim(),
            bankIfsc: ifsc,
            bankBranch: form.bankBranch.trim(),
          },
        },
        id: "settings",
      };
    }, "Company details saved");

  return (
    <SectionCard title="Company Profile" icon={Building2} description="Printed on invoices, quotations and other documents.">
      <FormGrid>
        <TextField label="Company name" value={form.companyName} onChange={set("companyName")} />
        <TextField label="Registered business name" value={form.legalName} onChange={set("legalName")} placeholder="If different from the company name" />
        <TextField label="Company GSTIN" value={form.companyGstin} onChange={set("companyGstin")} hint="Left blank, documents show a placeholder." />
        <TextField label="Registered address" wide value={form.companyAddress} onChange={set("companyAddress")} />
        <TextField label="City" value={form.companyCity} onChange={set("companyCity")} />
        <TextField label="PIN code" value={form.companyPincode} onChange={set("companyPincode")} />
        <TextField label="Company state" value={form.companyState} onChange={set("companyState")} hint="Confirm this: it decides whether CGST/SGST or IGST applies." />
      </FormGrid>

      <div className="mt-5 border-t border-line pt-4">
        <h3 className="text-sm font-semibold">Bank Details</h3>
        <p className="mb-3 text-xs text-muted">Printed on GST invoices and quotations, once an account number is entered.</p>
        <FormGrid>
          <TextField label="Bank name" value={form.bankName} onChange={set("bankName")} />
          <TextField label="Account name" value={form.bankAccountName} onChange={set("bankAccountName")} />
          <TextField label="Account number" value={form.bankAccountNumber} onChange={set("bankAccountNumber")} />
          <TextField label="IFSC" value={form.bankIfsc} onChange={set("bankIfsc")} />
          <TextField label="Branch" value={form.bankBranch} onChange={set("bankBranch")} />
        </FormGrid>
      </div>

      <Button className="mt-5 w-full sm:w-auto" onClick={save}>
        Save
      </Button>
    </SectionCard>
  );
}

/* Remounted when the stored values change (a save, or restoring records), so the form never shows stale values. */
export function CompanySettings({ data }: Erp) {
  const initial = fields(data.settings);
  return <Form key={JSON.stringify(initial)} initial={initial} />;
}
