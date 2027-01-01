"use client";

/* Pieces shared by the billing screens: paths, the workspace header and the payment form. */
import { useState } from "react";
import { ReceiptText } from "lucide-react";
import { Drawer } from "@/components/manufacturing/common";
import { PageHeader } from "@/components/masters/page-header";
import { Field, FormGrid, rupees, SelectField, TextField, toNumber, type Erp } from "@/components/ops/kit";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { toBusinessDate } from "@/lib/date";
import { formatDate } from "@/lib/format";
import { invoiceBalance, invoiceRows, PAYMENT_MODES, recordPayment } from "@/operations/billing";
import { newId } from "@/operations/core";
import { run } from "@/operations/store";
import type { PaymentMode } from "@/types/billing";

export const BASE = "/billing";
export const paths = {
  invoices: `${BASE}/invoices`,
  payments: `${BASE}/payments`,
  create: (dispatchId?: string) => `${BASE}/invoices/new${dispatchId ? `?dispatch=${dispatchId}` : ""}`,
  edit: (id: string) => `${BASE}/invoices/new?id=${id}`,
  view: (id: string) => `${BASE}/invoices/view?id=${id}`,
  print: (id: string) => `${BASE}/invoices/print?id=${id}`,
  eway: (dispatchId: string) => `${BASE}/eway?dispatch=${dispatchId}`,
  customer: (id: string) => `${BASE}/customers/view?id=${id}`,
  statement: (id: string) => `${BASE}/statement?customer=${id}`,
  receipt: (id: string) => `${BASE}/receipts/print?id=${id}`,
};

export const todayDate = () => toBusinessDate(new Date());

const TITLES = {
  invoices: "Sales Invoices",
  payments: "Payments & Outstanding",
} as const;

export type BillingTab = keyof typeof TITLES;

/** Workspace header (navigation lives inside the Billing & Accounts sidebar dropdown). */
export function BillingHeader({ tab, description, actions }: { tab: BillingTab; description: string; actions?: React.ReactNode }) {
  return <PageHeader icon={ReceiptText} eyebrow="Billing & Accounts" title={TITLES[tab]} description={description} actions={actions} />;
}

/** Which invoice the money is for: a given one, or any pending invoice of a customer. */
export type PaymentTarget = { invoiceId?: string; customerId?: string };

function PaymentForm({ data, target, onClose }: { data: Erp["data"]; target: PaymentTarget; onClose: () => void }) {
  const today = todayDate();
  const pending = invoiceRows(data, today)
    .filter((r) => r.outstanding > 0 && (!target.customerId || r.invoice.customerId === target.customerId))
    .toSorted((a, b) => a.invoice.date.localeCompare(b.invoice.date));
  const first = data.salesInvoices.find((i) => i.id === target.invoiceId) ?? pending[0]?.invoice;
  const [invoiceId, setInvoiceId] = useState(first?.id ?? "");
  const invoice = data.salesInvoices.find((i) => i.id === invoiceId);
  const balance = invoice && invoiceBalance(data, invoice, today);
  // One id for the life of the form, so a repeated submit cannot save twice.
  const [requestId] = useState(newId);
  const [form, setForm] = useState<{ date: string; amount: string; mode: PaymentMode; reference: string; remarks: string }>(() => ({
    date: today,
    amount: first ? String(invoiceBalance(data, first, today).outstanding) : "",
    mode: "bank",
    reference: "",
    remarks: "",
  }));
  const [saving, setSaving] = useState(false);
  const set = (key: "date" | "amount" | "reference" | "remarks") => (value: string) => setForm((f) => ({ ...f, [key]: value }));
  const amount = toNumber(form.amount);
  const left = balance && Number.isFinite(amount) ? Math.max(balance.outstanding - amount, 0) : balance?.outstanding;

  const save = async () => {
    if (saving) return;
    setSaving(true);
    const id = await run(
      (d, ctx) => recordPayment(d, { requestId, invoiceId, date: form.date, amount, mode: form.mode, reference: form.reference, remarks: form.remarks }, ctx),
      "Payment recorded",
    );
    setSaving(false);
    if (id) onClose();
  };

  return (
    <Drawer
      title="Record Payment"
      description={invoice ? `${invoice.customerName} · ${invoice.invoiceNumber}` : "No invoice is waiting for payment"}
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void save()} disabled={!invoice || saving}>
            Save payment
          </Button>
        </>
      }
    >
      {!invoice || !balance ? (
        <p className="text-[13px] text-muted">There is nothing outstanding.</p>
      ) : (
        <>
          {!target.invoiceId && pending.length > 1 && (
            <SelectField
              label="Invoice"
              required
              value={invoiceId}
              onChange={(value) => {
                setInvoiceId(value);
                const next = pending.find((r) => r.invoice.id === value);
                if (next) set("amount")(String(next.outstanding));
              }}
              options={pending.map((r) => ({ value: r.invoice.id, label: `${r.invoice.invoiceNumber} · ${formatDate(r.invoice.date)} · ${rupees(r.outstanding)}` }))}
            />
          )}
          <dl className="grid grid-cols-3 gap-2 rounded-xl bg-canvas px-3 py-2.5 text-[13px]">
            {(
              [
                ["Invoice total", balance.total],
                ["Already received", balance.received],
                ["Outstanding", balance.outstanding],
              ] as const
            ).map(([label, value]) => (
              <div key={label}>
                <dt className="text-[11px] text-muted">{label}</dt>
                <dd className="font-semibold tabular-nums">{rupees(value)}</dd>
              </div>
            ))}
          </dl>
          <FormGrid>
            <TextField label="Amount received" required value={form.amount} onChange={set("amount")} />
            <TextField label="Payment date" required type="date" value={form.date} onChange={set("date")} />
            <SelectField label="Payment mode" required value={form.mode} onChange={(v) => setForm((f) => ({ ...f, mode: v as PaymentMode }))} options={PAYMENT_MODES} />
          </FormGrid>
          <p className="text-xs text-muted" aria-live="polite">
            Outstanding after this payment: <span className="font-semibold text-charcoal">{rupees(left ?? 0)}</span>
          </p>
          <Field label="Transaction reference">
            {(id) => <Input id={id} value={form.reference} placeholder="UTR, cheque number or UPI reference (optional)" onChange={(e) => set("reference")(e.target.value)} />}
          </Field>
          <Field label="Remarks">{(id) => <Textarea id={id} rows={2} value={form.remarks} placeholder="Optional" onChange={(e) => set("remarks")(e.target.value)} />}</Field>
        </>
      )}
    </Drawer>
  );
}

/** Mounted only while open, so every opening starts a fresh form. */
export function PaymentDialog({ data, target, onClose }: { data: Erp["data"]; target: PaymentTarget | null; onClose: () => void }) {
  return target ? <PaymentForm data={data} target={target} onClose={onClose} /> : null;
}
