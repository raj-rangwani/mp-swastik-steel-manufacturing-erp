"use client";

/* One sales invoice: its references, amounts, payments and GST compliance. */
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { FileCheck2, HandCoins, Pencil, Printer, ReceiptText, Truck, XCircle } from "lucide-react";
import { Drawer } from "@/components/manufacturing/common";
import { ConfirmDialog, type Confirmation } from "@/components/masters/confirm-dialog";
import { PageHeader } from "@/components/masters/page-header";
import { ErpGate, Facts, Grid, History, NotFound, num, rupees, StatusPill, TextField, type Erp } from "@/components/ops/kit";
import { specText } from "@/components/sales/common";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/format";
import { cancelInvoice, confirmInvoice, invoiceBalance, invoiceQuantity, missingDetails, modeLabel, reversePayment, totalsOf, withBlanksFilled } from "@/operations/billing";
import { stateWithCode } from "@/operations/billing-tax";
import { run } from "@/operations/store";
import type { SalesInvoice } from "@/types/billing";
import { EinvoiceSection, EwaySection } from "./compliance";
import { PaymentDialog, paths, todayDate, type PaymentTarget } from "./common";

const link = (href: string, text: string) => (
  <Link href={href} className="font-semibold text-copper-dark hover:underline">
    {text}
  </Link>
);

/** A reason is asked before anything confirmed is undone. */
function ReasonDrawer({ title, note, action, onClose, onSubmit }: { title: string; note: string; action: string; onClose: () => void; onSubmit: (reason: string) => Promise<boolean> }) {
  const [reason, setReason] = useState("");
  return (
    <Drawer
      title={title}
      description={note}
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Keep it
          </Button>
          <Button onClick={async () => (await onSubmit(reason)) && onClose()}>{action}</Button>
        </>
      }
    >
      <TextField label="Reason" required value={reason} onChange={setReason} />
    </Drawer>
  );
}

function Record({ erp, invoice: stored }: { erp: Erp; invoice: SalesInvoice }) {
  const { data } = erp;
  const invoice = withBlanksFilled(data, erp.masters, stored);
  const today = todayDate();
  const balance = invoiceBalance(data, invoice, today);
  const totals = totalsOf(invoice);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [payment, setPayment] = useState<PaymentTarget | null>(null);
  const [undo, setUndo] = useState<{ kind: "invoice" } | { kind: "receipt"; id: string; number: string } | null>(null);
  const draft = invoice.status === "draft";
  const confirmed = invoice.status === "confirmed";
  const receipts = data.payments.filter((p) => p.invoiceId === invoice.id);
  const missing = missingDetails(invoice);
  const consignment = data.dispatches.find((d) => d.id === invoice.refs[0]?.dispatchId);
  const title = invoice.invoiceNumber || invoice.number;

  const confirm = () =>
    setConfirmation({
      title: `Confirm tax invoice for ${rupees(totals.grandTotal)}?`,
      message: `It takes the next invoice number and cannot be edited afterwards.${missing.length ? ` Still blank: ${missing.join(", ")}.` : ""}`,
      confirmLabel: "Confirm Invoice",
      onConfirm: () => void run((d, ctx) => confirmInvoice(d, invoice.id, ctx), "Invoice confirmed"),
    });
  const cancelDraft = () =>
    setConfirmation({
      title: `Cancel draft ${invoice.number}?`,
      message: "Its quantity becomes available to invoice again.",
      confirmLabel: "Cancel draft",
      onConfirm: () => void run((d, ctx) => cancelInvoice(d, invoice.id, "", ctx), "Draft cancelled"),
    });

  return (
    <div className="space-y-4">
      <PageHeader
        icon={ReceiptText}
        eyebrow={`${draft ? "Draft invoice" : "Tax invoice"} · ${formatDate(invoice.date)}`}
        title={title}
        badge={<StatusPill status={confirmed ? (balance.overdue ? "overdue" : balance.state === "paid" ? "invoice_paid" : balance.state) : invoice.status} />}
        description={`${invoice.customerName} · ${rupees(totals.grandTotal)}${confirmed ? ` · ${rupees(balance.outstanding)} outstanding` : ""}`}
        actions={
          <div className="flex flex-wrap justify-end gap-2">
            {confirmed && balance.outstanding > 0 && (
              <Button variant="success" onClick={() => setPayment({ invoiceId: invoice.id })}>
                <HandCoins /> Record Payment
              </Button>
            )}
            <Button asChild variant="outline">
              <Link href={paths.print(invoice.id)}>
                <Printer /> {confirmed ? "Print Invoice" : "Preview Invoice"}
              </Link>
            </Button>
            {confirmed && (
              <>
                <Button asChild variant="outline">
                  <a href="#einvoice">
                    <FileCheck2 /> E-Invoice
                  </a>
                </Button>
                <Button asChild variant="outline">
                  <a href="#eway">
                    <Truck /> E-Way Bill
                  </a>
                </Button>
              </>
            )}
            {draft && (
              <>
                <Button asChild variant="outline">
                  <Link href={paths.edit(invoice.id)}>
                    <Pencil /> Edit
                  </Link>
                </Button>
                <Button variant="ghost" onClick={cancelDraft}>
                  <XCircle /> Cancel draft
                </Button>
                <Button onClick={confirm}>
                  <ReceiptText /> Confirm Invoice
                </Button>
              </>
            )}
            {confirmed && (
              <Button variant="danger" onClick={() => setUndo({ kind: "invoice" })}>
                <XCircle /> Cancel invoice
              </Button>
            )}
          </div>
        }
      />

      {invoice.status === "cancelled" && (
        <p className="rounded-xl border border-critical/40 bg-critical/10 px-4 py-2.5 text-[13px] text-critical-dark">
          Cancelled{invoice.cancelReason ? `: ${invoice.cancelReason}` : ""}. Its quantity can be invoiced again.
        </p>
      )}

      <SectionCard title="References">
        <Facts
          items={[
            ["Customer", link(paths.customer(invoice.customerId), invoice.customerName)],
            ["GSTIN", invoice.gstin || "Unregistered"],
            ["Place of supply", stateWithCode(invoice.siteState)],
            ["Billing address", invoice.billingAddress],
            ["Delivery address", invoice.siteAddress],
            ["Due date", invoice.dueDate ? `${formatDate(invoice.dueDate)}${balance.overdue ? ` · ${balance.daysOverdue} days overdue` : ""}` : "No credit period set"],
            [
              "Sales order",
              <span key="so">{[...new Map(invoice.refs.map((r) => [r.salesOrderId, r])).values()].map((r) => <span key={r.salesOrderId}>{link(`/sales/orders/view?id=${r.salesOrderId}`, r.salesOrderNumber)}</span>)}</span>,
            ],
            ["Dispatch", <span key="d" className="flex flex-wrap gap-x-2">{invoice.refs.map((r) => <span key={r.dispatchId}>{link(`/dispatch/view?id=${r.dispatchId}`, r.dispatchNumber)}</span>)}</span>],
            ["Delivery challan", <span key="c" className="flex flex-wrap gap-x-2">{invoice.refs.map((r) => <span key={r.dispatchId}>{link(`/dispatch/print?id=${r.dispatchId}`, r.challanNumber)}</span>)}</span>],
            ["Customer PO", invoice.customerPo],
            ["Payment terms", invoice.paymentTerms],
            ["Notes", invoice.notes],
          ]}
        />
      </SectionCard>

      <SectionCard title="Products and tax" description={`${num(invoiceQuantity(invoice))} units`}>
        <Grid
          head={["Product and specifications", "HSN", "Quantity", "Rate", "Taxable", "GST", "Total"]}
          numeric={[2, 3, 4, 5, 6]}
          rows={invoice.lines.map((line, i) => [
            <span key="p" className="block min-w-52">
              <span className="font-medium">{line.productName}</span> <span className="font-mono text-[11px] text-steel">{line.productCode}</span>
              <span className="block text-xs text-muted">{specText(line.specs)}</span>
            </span>,
            line.hsnCode || "—",
            `${num(line.quantity)} ${line.unit}`,
            <span key="r">
              {rupees(line.unitPrice)}
              {line.discountPercent > 0 && <span className="block text-[11px] text-muted">less {line.discountPercent}%</span>}
            </span>,
            rupees(totals.rows[i].taxable),
            <span key="g">
              {rupees(totals.rows[i].gst)}
              <span className="block text-[11px] text-muted">{line.gstRate}%</span>
            </span>,
            rupees(totals.rows[i].total),
          ])}
        />
        <dl className="ml-auto mt-3 max-w-xs space-y-1 border-t border-line pt-3 text-[13px]">
          {(
            [
              ["Delivery and other charges", totals.otherCharges, totals.otherCharges > 0],
              ["Taxable amount", totals.taxable, true],
              ["CGST", totals.cgst, !invoice.interState],
              ["SGST", totals.sgst, !invoice.interState],
              ["IGST", totals.igst, invoice.interState],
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
      </SectionCard>

      {confirmed && (
        <SectionCard title="Payments" description={`${rupees(balance.received)} received · ${rupees(balance.outstanding)} outstanding`}>
          <Grid
            head={["Receipt", "Date", "Mode", "Reference", "Amount", "", ""]}
            numeric={[4]}
            empty="No payment has been recorded."
            rows={receipts.map((p) => [
              <span key="n" className="font-mono text-xs">{p.number}</span>,
              formatDate(p.date),
              modeLabel(p.mode),
              p.reference || "—",
              <span key="a" className={p.status === "reversed" ? "text-muted line-through" : ""}>{rupees(p.amount)}</span>,
              p.status === "reversed" ? <StatusPill key="s" status="reversed" /> : link(paths.receipt(p.id), "Print"),
              p.status === "recorded" ? (
                <Button key="r" variant="danger" size="sm" onClick={() => setUndo({ kind: "receipt", id: p.id, number: p.number })}>
                  Reverse
                </Button>
              ) : (
                ""
              ),
            ])}
          />
        </SectionCard>
      )}

      {confirmed && <EinvoiceSection erp={erp} invoice={invoice} />}
      {confirmed && consignment && <EwaySection key={invoice.id} erp={erp} invoice={invoice} dispatch={consignment} />}

      <SectionCard title="History">
        <History record={stored} />
      </SectionCard>

      <ConfirmDialog confirmation={confirmation} onClose={() => setConfirmation(null)} />
      <PaymentDialog data={data} target={payment} onClose={() => setPayment(null)} />
      {undo?.kind === "invoice" && (
        <ReasonDrawer
          title={`Cancel ${title}`}
          note="The number stays with this record and is not used again. Stock and dispatch are not changed."
          action="Cancel invoice"
          onClose={() => setUndo(null)}
          onSubmit={async (reason) => Boolean(await run((d, ctx) => cancelInvoice(d, invoice.id, reason, ctx), "Invoice cancelled"))}
        />
      )}
      {undo?.kind === "receipt" && (
        <ReasonDrawer
          title={`Reverse ${undo.number}`}
          note="For a wrong entry or a payment that failed. The amount becomes outstanding again."
          action="Reverse receipt"
          onClose={() => setUndo(null)}
          onSubmit={async (reason) => Boolean(await run((d, ctx) => reversePayment(d, undo.id, reason, ctx), "Receipt reversed"))}
        />
      )}
    </div>
  );
}

function View(erp: Erp) {
  const id = useSearchParams().get("id");
  const invoice = erp.data.salesInvoices.find((i) => i.id === id);
  if (!invoice) return <NotFound back={paths.invoices} label="Back to invoices" />;
  return <Record key={invoice.id} erp={erp} invoice={invoice} />;
}

export const InvoiceView = () => <ErpGate>{(erp) => <View {...erp} />}</ErpGate>;
