"use client";

/* The invoice entry: the dispatch fills everything, the user checks it and confirms. */
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { CircleAlert, Eye, ReceiptText, Save } from "lucide-react";
import { ConfirmDialog, type Confirmation } from "@/components/masters/confirm-dialog";
import { PageHeader } from "@/components/masters/page-header";
import { ErpGate, Facts, Field, FormGrid, NotFound, num, rupees, TextField, toNumber, useFormRound, type Erp } from "@/components/ops/kit";
import { specText } from "@/components/sales/common";
import { More } from "@/components/sales/enquiries";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { formatDate } from "@/lib/format";
import { awaitingInvoice, billableLines, combinableWith, dueDateOf, saveInvoice, sellerFrom, unbilledCharges, type InvoiceInput } from "@/operations/billing";
import { invoiceTotals, lineTax, stateWithCode } from "@/operations/billing-tax";
import { run } from "@/operations/store";
import type { SalesInvoice } from "@/types/billing";
import type { Dispatch } from "@/types/dispatch";
import { BASE, BillingHeader, paths, todayDate } from "./common";

const keyOf = (dispatchId: string, lineId: string) => `${dispatchId}|${lineId}`;

function Editor({ erp: { data, masters }, primary, existing, onSaved }: { erp: Erp; primary: Dispatch; existing?: SalesInvoice; onSaved: (href: string) => void }) {
  const order = data.salesOrders.find((o) => o.id === primary.salesOrderId);
  const others = combinableWith(data, primary);
  const [extra, setExtra] = useState<string[]>(() => existing?.refs.map((r) => r.dispatchId).filter((id) => id !== primary.id) ?? []);
  const dispatches = [primary, ...data.dispatches.filter((d) => extra.includes(d.id))];
  const rows = dispatches.flatMap((dispatch) =>
    billableLines(data, dispatch, existing?.id)
      .filter((l) => l.open > 0)
      .map(({ line, open, billed }) => ({ dispatch, line, open, billed, key: keyOf(dispatch.id, line.id) })),
  );

  const [head, setHead] = useState(() => ({
    date: existing?.date ?? todayDate(),
    // Follows the date and terms until it is typed over.
    dueDate: existing?.dueDate ?? (null as string | null),
    paymentTerms: existing?.paymentTerms ?? order?.paymentTerms ?? "",
    terms: existing?.terms ?? data.settings.invoiceTerms,
    notes: existing?.notes ?? "",
    charges: String(existing?.otherCharges ?? unbilledCharges(data, primary.salesOrderId)),
    reverseCharge: existing?.reverseCharge ?? false,
  }));
  // Only what was changed is kept; everything else follows the dispatch.
  const [quantities, setQuantities] = useState<Record<string, string>>(() =>
    Object.fromEntries(existing?.lines.map((l) => [keyOf(l.dispatchId, l.dispatchLineId), String(l.quantity)]) ?? []),
  );
  const [hsn, setHsn] = useState<Record<string, string>>(() =>
    Object.fromEntries(existing?.lines.map((l) => [keyOf(l.dispatchId, l.dispatchLineId), l.hsnCode]) ?? []),
  );
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);

  const quantityOf = (row: (typeof rows)[number]) => quantities[row.key] ?? (existing ? "" : String(row.open));
  const hsnOf = (row: (typeof rows)[number]) => hsn[row.key] ?? (row.line.hsnCode || masters.products.find((p) => p.id === row.line.productId)?.hsnCode || "");
  const dueDate = head.dueDate ?? dueDateOf(masters, primary.customerId, head.paymentTerms, head.date);
  const charges = head.charges.trim() === "" ? 0 : toNumber(head.charges);

  const entered = rows.map((row) => {
    const quantity = toNumber(quantityOf(row));
    return {
      ...row,
      quantity: Number.isFinite(quantity) && quantity > 0 ? quantity : 0,
      tax: { quantity: Number.isFinite(quantity) && quantity > 0 ? quantity : 0, unitPrice: row.line.unitPrice, discountPercent: row.line.discountPercent, gstRate: row.line.gstRate, hsnCode: hsnOf(row) },
    };
  });
  const billing = entered.filter((r) => r.quantity > 0);
  const totals = invoiceTotals({
    lines: billing.map((r) => r.tax),
    otherCharges: Number.isFinite(charges) && charges > 0 && billing.length ? charges : 0,
    interState: primary.interState,
    roundToRupee: data.settings.roundInvoice,
  });

  const seller = sellerFrom(data.settings);
  const missing = [!seller.gstin && "company GSTIN", !seller.address && "company address", billing.some((r) => !r.tax.hsnCode) && "HSN code"].filter(Boolean);

  const input = (): InvoiceInput => ({
    date: head.date,
    dueDate,
    lines: rows.map((row) => ({ dispatchId: row.dispatch.id, dispatchLineId: row.line.id, quantity: quantityOf(row).trim() === "" ? 0 : toNumber(quantityOf(row)), hsnCode: hsnOf(row) })),
    otherCharges: charges,
    reverseCharge: head.reverseCharge,
    paymentTerms: head.paymentTerms,
    terms: head.terms,
    notes: head.notes,
  });
  const save = async (then: "view" | "print" | "confirm") => {
    const id = await run(
      (d, ctx) => saveInvoice(d, masters, input(), ctx, existing?.id, then === "confirm"),
      then === "confirm" ? (d, saved) => `${d.salesInvoices.find((i) => i.id === saved)?.invoiceNumber} confirmed` : "Draft saved",
    );
    if (id) onSaved(then === "print" ? paths.print(id) : paths.view(id));
  };
  const askConfirm = () =>
    setConfirmation({
      title: `Confirm tax invoice for ${rupees(totals.grandTotal)}?`,
      message: `It takes the next invoice number and cannot be edited afterwards. A mistake is corrected by cancelling it.${missing.length ? ` Still blank: ${missing.join(", ")}. A GST tax invoice needs these.` : ""}`,
      confirmLabel: "Confirm Invoice",
      onConfirm: () => void save("confirm"),
    });

  const tax = primary.interState ? "IGST" : "CGST + SGST";

  return (
    <div className="space-y-4">
      <SectionCard title="Invoice" description="Taken from the dispatch and its sales order.">
        <Facts
          items={[
            ["Invoice number", "Given on confirmation"],
            ["Customer", primary.customerName],
            ["GSTIN", primary.gstin || masters.customers.find((c) => c.id === primary.customerId)?.gstin || "Unregistered"],
            ["Billing address", primary.billingAddress],
            ["Delivery address", primary.siteAddress],
            ["Place of supply", stateWithCode(primary.siteState)],
            [
              "Sales order",
              <Link key="so" href={`/sales/orders/view?id=${primary.salesOrderId}`} className="font-semibold text-copper-dark hover:underline">
                {primary.salesOrderNumber}
              </Link>,
            ],
            ["Dispatch", dispatches.map((d) => `${d.number} (${d.challanNumber})`).join(", ")],
            ["Customer PO", primary.customerPo],
          ]}
        />
        <div className="mt-4 border-t border-line pt-4">
          <FormGrid>
            <TextField label="Invoice date" required type="date" value={head.date} onChange={(v) => setHead((h) => ({ ...h, date: v }))} />
            <TextField label="Due date" type="date" value={dueDate} onChange={(v) => setHead((h) => ({ ...h, dueDate: v }))} hint={dueDate ? "From the payment terms or the customer's credit days." : "No credit period is set."} />
            <TextField label="Payment terms" value={head.paymentTerms} onChange={(v) => setHead((h) => ({ ...h, paymentTerms: v }))} placeholder="e.g. 30 days" />
          </FormGrid>
        </div>
        {others.length > 0 && data.settings.combineDispatches && (
          <fieldset className="mt-3 rounded-xl border border-line px-3 py-2.5">
            <legend className="px-1 text-xs font-semibold text-steel">Also bill on this invoice</legend>
            {others.map((d) => (
              <label key={d.id} className="flex items-center gap-2 py-0.5 text-[13px]">
                <input type="checkbox" className="size-4 accent-copper" checked={extra.includes(d.id)} onChange={(e) => setExtra((list) => (e.target.checked ? [...list, d.id] : list.filter((id) => id !== d.id)))} />
                {d.number} · {d.challanNumber} · {formatDate(d.date)}
              </label>
            ))}
          </fieldset>
        )}
        {others.length > 0 && !data.settings.combineDispatches && (
          <p className="mt-3 text-xs text-muted">
            {others.length} other dispatch{others.length === 1 ? "" : "es"} of this order to the same site {others.length === 1 ? "is" : "are"} not yet invoiced. One invoice for several dispatches can be switched on in Settings → Advanced.
          </p>
        )}
      </SectionCard>

      <SectionCard title="Products" description="Quantities are what was dispatched and not yet invoiced. Rates and GST come from the sales order.">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-[13px]">
            <thead>
              <tr className="border-b border-line text-[10.5px] uppercase tracking-wide text-muted">
                {["Product", "HSN", "Quantity", "Unit price", "Discount", "Taxable", `GST (${tax})`, "Line total"].map((label, i) => (
                  <th key={label} className={`px-2 py-2 font-semibold first:pl-0 ${i < 2 ? "text-left" : "text-right"}`}>
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {entered.map((row, i) => {
                const amounts = lineTax(row.tax, primary.interState);
                return (
                  <tr key={row.key} className="border-b border-line/60 align-top last:border-0">
                    <td className="max-w-72 px-2 py-2 pl-0">
                      <span className="font-medium">{row.line.productName}</span> <span className="font-mono text-[11px] text-steel">{row.line.productCode}</span>
                      <span className="block text-xs text-muted">{specText(row.line.specs)}</span>
                      <span className="block text-xs text-muted">
                        {row.dispatch.challanNumber} · {num(row.line.quantity)} dispatched{row.billed > 0 ? `, ${num(row.billed)} already invoiced` : ""}
                      </span>
                    </td>
                    <td className="px-2 py-2">
                      <Input aria-label={`HSN code ${i + 1}`} inputMode="numeric" className="h-8 w-28 font-mono" value={hsnOf(row)} placeholder="Not set" onChange={(e) => setHsn((h) => ({ ...h, [row.key]: e.target.value }))} />
                    </td>
                    <td className="px-2 py-2 text-right">
                      <Input aria-label={`Invoice quantity ${i + 1}`} inputMode="decimal" className="ml-auto h-8 w-24 text-right tabular-nums" value={quantityOf(row)} onChange={(e) => setQuantities((q) => ({ ...q, [row.key]: e.target.value }))} />
                      <span className="mt-0.5 block text-[11px] text-muted">
                        {row.line.unit}, up to {num(row.open)}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-2 py-2 text-right tabular-nums">{rupees(row.line.unitPrice)}</td>
                    <td className="whitespace-nowrap px-2 py-2 text-right tabular-nums">{row.line.discountPercent ? `${row.line.discountPercent}%` : "—"}</td>
                    <td className="whitespace-nowrap px-2 py-2 text-right tabular-nums">{rupees(amounts.taxable)}</td>
                    <td className="whitespace-nowrap px-2 py-2 text-right tabular-nums">
                      {rupees(amounts.gst)}
                      <span className="block text-[11px] text-muted">{row.line.gstRate}%</span>
                    </td>
                    <td className="whitespace-nowrap px-2 py-2 text-right font-semibold tabular-nums">{rupees(amounts.total)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="mt-4 grid gap-4 border-t border-line pt-4 lg:grid-cols-[1fr_20rem]">
          <div className="space-y-3">
            <div className="max-w-xs">
              <TextField
                label="Delivery and other charges"
                value={head.charges}
                onChange={(v) => setHead((h) => ({ ...h, charges: v }))}
                hint={totals.otherCharges ? `GST at ${totals.chargesRate}% applies: charges are part of the value of supply.` : "Before GST. Filled from the order's charges not yet billed."}
              />
            </div>
            <More label="Notes, terms and tax options (optional)" open={Boolean(head.notes || head.reverseCharge)}>
              <Field label="Terms and conditions">{(id) => <Textarea id={id} rows={3} value={head.terms} placeholder="Printed on the invoice" onChange={(e) => setHead((h) => ({ ...h, terms: e.target.value }))} />}</Field>
              <Field label="Notes">{(id) => <Textarea id={id} rows={2} value={head.notes} onChange={(e) => setHead((h) => ({ ...h, notes: e.target.value }))} />}</Field>
              <label className="flex items-center gap-2 text-[13px]">
                <input type="checkbox" className="size-4 accent-copper" checked={head.reverseCharge} onChange={(e) => setHead((h) => ({ ...h, reverseCharge: e.target.checked }))} />
                Tax is payable on reverse charge
              </label>
            </More>
          </div>
          <dl className="space-y-1.5 text-[13px]" aria-label="Invoice totals">
            {(
              [
                ["Subtotal", totals.subtotal, true],
                ["Discount", -totals.discount, totals.discount > 0],
                ["Delivery and other charges", totals.otherCharges, totals.otherCharges > 0],
                ["Taxable amount", totals.taxable, true],
                ["CGST", totals.cgst, !primary.interState],
                ["SGST", totals.sgst, !primary.interState],
                ["IGST", totals.igst, primary.interState],
                ["Round off", totals.roundOff, totals.roundOff !== 0],
              ] as const
            )
              .filter(([, , shown]) => shown)
              .map(([label, value]) => (
                <div key={label} className="flex justify-between gap-4">
                  <dt className="text-muted">{label}</dt>
                  <dd className="tabular-nums">{value < 0 ? `− ${rupees(-value)}` : rupees(value)}</dd>
                </div>
              ))}
            <div className="flex justify-between gap-4 border-t border-line pt-2 text-base font-bold text-charcoal">
              <dt>Grand total</dt>
              <dd className="tabular-nums">{rupees(totals.grandTotal)}</dd>
            </div>
          </dl>
        </div>
      </SectionCard>

      {missing.length > 0 && (
        <p className="flex items-start gap-2 rounded-xl border border-amber/45 bg-amber/10 px-4 py-2.5 text-[13px]">
          <CircleAlert className="mt-0.5 size-4 shrink-0 text-[#7d5620]" />
          <span>
            A GST tax invoice needs the {missing.join(", ")}. Company details are added in{" "}
            <Link href="/settings" className="font-semibold text-copper-dark hover:underline">
              Settings
            </Link>
            ; HSN codes can be typed above or set in the Product Master.
          </span>
        </p>
      )}

      <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-white/95 px-4 py-3 shadow-card backdrop-blur">
        <Button asChild variant="ghost">
          <Link href={paths.invoices}>Cancel</Link>
        </Button>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" onClick={() => void save("view")}>
            <Save /> Save draft
          </Button>
          <Button variant="outline" onClick={() => void save("print")}>
            <Eye /> Preview
          </Button>
          <Button onClick={askConfirm} disabled={billing.length === 0}>
            <ReceiptText /> Confirm Invoice
          </Button>
        </div>
      </div>

      <ConfirmDialog confirmation={confirmation} onClose={() => setConfirmation(null)} />
    </div>
  );
}

function ChooseDispatch({ data }: Erp) {
  const waiting = awaitingInvoice(data);
  return (
    <SectionCard title="Choose what to invoice" description="Invoices are raised from confirmed dispatches.">
      {waiting.length === 0 ? (
        <p className="py-6 text-center text-[13px] text-muted">
          Every dispatched quantity is already on an invoice.{" "}
          <Link href="/dispatch/ready" className="font-semibold text-copper-dark hover:underline">
            See what is ready to dispatch
          </Link>
          .
        </p>
      ) : (
        <ul className="divide-y divide-line">
          {waiting.map(({ dispatch, open }) => (
            <li key={dispatch.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
              <div className="text-[13px]">
                <p className="font-semibold">
                  {dispatch.challanNumber} · {dispatch.customerName}
                </p>
                <p className="text-xs text-muted">
                  {dispatch.salesOrderNumber} · {formatDate(dispatch.date)} · {num(open)} units to invoice
                </p>
              </div>
              <Button asChild size="sm" variant="outline">
                <Link href={paths.create(dispatch.id)}>Create Sales Invoice</Link>
              </Button>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
}

function Form(erp: Erp) {
  const router = useRouter();
  const params = useSearchParams();
  const { round, next } = useFormRound();
  const id = params.get("id");
  const existing = id ? erp.data.salesInvoices.find((i) => i.id === id) : undefined;
  const dispatchId = existing?.refs[0]?.dispatchId ?? params.get("dispatch");
  const dispatch = erp.data.dispatches.find((d) => d.id === dispatchId);

  if (id && existing?.status !== "draft") return <NotFound back={existing ? paths.view(existing.id) : paths.invoices} label={existing ? "Open the invoice" : "Back to invoices"} title="Only a draft can be edited" />;
  if (dispatchId && !dispatch) return <NotFound back={paths.invoices} label="Back to invoices" title="Dispatch not found" />;

  const onSaved = (href: string) => {
    next();
    router.push(href);
  };
  const open = dispatch && billableLines(erp.data, dispatch, existing?.id).some((l) => l.open > 0);

  return (
    <div className="space-y-4">
      {dispatch ? (
        <PageHeader
          icon={ReceiptText}
          eyebrow="Billing & Accounts"
          title={existing ? `Edit draft ${existing.number}` : "Create Sales Invoice"}
          description={`${dispatch.customerName} · challan ${dispatch.challanNumber || "not issued"}`}
        />
      ) : (
        <BillingHeader tab="invoices" description="Pick a dispatch to bill." />
      )}
      {!dispatch ? (
        <ChooseDispatch {...erp} />
      ) : open ? (
        <Editor key={`${existing?.id ?? dispatch.id}-${round}`} erp={erp} primary={dispatch} existing={existing} onSaved={onSaved} />
      ) : (
        <NotFound back={BASE} label="Back to billing" title="Nothing left to invoice" note={dispatch.status === "dispatched" ? "All its quantity is already on an invoice or a draft." : "Only a confirmed dispatch can be invoiced."} />
      )}
    </div>
  );
}

export const InvoiceForm = () => <ErpGate>{(erp) => <Form {...erp} />}</ErpGate>;
