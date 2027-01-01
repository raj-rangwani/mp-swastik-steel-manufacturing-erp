"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { FileText, Plus } from "lucide-react";
import { ConfirmDialog, type Confirmation } from "@/components/masters/confirm-dialog";
import { PageHeader } from "@/components/masters/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { addDays, toBusinessDate } from "@/lib/date";
import { formatDate } from "@/lib/format";
import { sum } from "@/operations/core";
import { billable, dueDateFor, invoiceAction, isInterState, lineAmounts, matchInvoice, orderTotals, saveInvoice, uninvoicedReceipts, type InvoiceInput } from "@/operations/purchase";
import { run } from "@/operations/store";
import type { Invoice, OperationsData } from "@/types/operations";
import {
  ApproveDialog,
  Cell,
  DataTable,
  ErpGate,
  Facts,
  FormGrid,
  Grid,
  History,
  NotFound,
  num,
  rupees,
  SampleTag,
  SelectField,
  StatusPill,
  statusLabel,
  statusOptions,
  TextField,
  toNumber,
  useFormRound,
  RequiredMark,
  type Erp,
} from "./kit";

const BASE = "/purchase/invoices";
const orderNo = (data: OperationsData, id: string) => data.orders.find((o) => o.id === id)?.number ?? "—";
const grnNos = (data: OperationsData, ids: string[]) => ids.map((id) => data.receipts.find((g) => g.id === id)?.number).join(", ");
const gstOf = (i: Invoice) => i.cgst + i.sgst + i.igst;

function Comparison({ match }: { match: ReturnType<typeof matchInvoice> }) {
  return (
    <div className="space-y-3">
      <Grid
        head={["Material", "PO qty", "GRN accepted", "Unbilled", "Invoice qty", "PO rate", "Invoice rate", "PO GST", "Invoice GST", "Differences"]}
        numeric={[1, 2, 3, 4, 5, 6, 7, 8]}
        rows={match.rows.map((r) => [
          r.materialName,
          `${num(r.orderedQuantity)} ${r.unit}`,
          num(r.acceptedQuantity),
          num(r.billableQuantity),
          num(r.quantity),
          rupees(r.orderRate),
          rupees(r.unitPrice),
          `${r.orderGst}%`,
          `${r.gstRate}%`,
          r.issues.length ? <span key="i" className="text-critical-dark">{r.issues.join("; ")}</span> : r.quantity < r.billableQuantity ? "Billed short" : "None",
        ])}
      />
      {match.differences.length > 0 && (
        <ul className="rounded-lg border border-critical/40 bg-critical/10 px-4 py-2 text-[13px] text-critical-dark">
          {match.differences.map((d) => (
            <li key={d}>{d}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

function List({ data }: Erp) {
  const pending = uninvoicedReceipts(data);
  return (
    <div className="space-y-4">
      <PageHeader
        icon={FileText}
        eyebrow="Purchase Management"
        title="Purchase Invoice Register"
        description="Supplier invoices checked against the order and receipt. No payments are processed."
        actions={
          <Button asChild>
            <Link href={`${BASE}/new`}>
              <Plus /> Record Invoice
            </Link>
          </Button>
        }
      />
      {pending.length > 0 && (
        <p className="text-[13px] text-muted">
          Awaiting a supplier invoice:{" "}
          {pending.map((g, i) => (
            <span key={g.id}>
              {i > 0 && ", "}
              <Link href={`${BASE}/new?grn=${g.id}`} className="font-medium text-copper-dark hover:underline">
                {g.number}
              </Link>
            </span>
          ))}
        </p>
      )}
      <DataTable
        rows={data.invoices}
        rowKey={(i) => i.id}
        href={(i) => `${BASE}/view?id=${i.id}`}
        searchLabel="Search invoices"
        initialSort={{ key: "number", descending: true }}
        dateOf={(i) => i.invoiceDate}
        filters={[
          { label: "Matching", value: (i) => matchInvoice(data, i, i.id).status, options: statusOptions("matched", "partial", "mismatch") },
          { label: "Payment", value: (i) => i.paymentStatus, options: statusOptions("unpaid", "paid") },
        ]}
        columns={[
          { key: "number", label: "Record No.", value: (i) => i.number, mono: true },
          { key: "supplierNo", label: "Invoice No.", value: (i) => i.supplierInvoiceNumber },
          { key: "supplier", label: "Supplier", value: (i) => i.supplierName },
          { key: "date", label: "Invoice Date", value: (i) => i.invoiceDate, render: (i) => formatDate(i.invoiceDate) },
          { key: "po", label: "PO", value: (i) => orderNo(data, i.orderId), mono: true },
          { key: "grn", label: "GRN", value: (i) => grnNos(data, i.grnIds), mono: true },
          { key: "amount", label: "Amount", value: (i) => i.total, render: (i) => rupees(i.total), align: "right" },
          { key: "gst", label: "GST", value: gstOf, render: (i) => rupees(gstOf(i)), align: "right" },
          { key: "match", label: "Matching", value: (i) => statusLabel(matchInvoice(data, i, i.id).status), render: (i) => <StatusPill status={matchInvoice(data, i, i.id).status} /> },
          { key: "status", label: "Record", value: (i) => statusLabel(i.status), render: (i) => <StatusPill status={i.status} /> },
          { key: "payment", label: "Payment", value: (i) => statusLabel(i.paymentStatus), render: (i) => <StatusPill status={i.paymentStatus} /> },
        ]}
      />
    </div>
  );
}

function View({ masters, data }: Erp) {
  const id = useSearchParams().get("id");
  const [approving, setApproving] = useState(false);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const doc = data.invoices.find((i) => i.id === id);
  if (!doc) return <NotFound back={BASE} label="Back to the invoice register" />;
  const match = matchInvoice(data, doc, doc.id);
  const act = (action: "cancel" | "paid" | "unpaid", done: string) =>
    void run((d, ctx) => invoiceAction(d, masters, ctx, doc.id, action), `${doc.number} ${done}`);

  return (
    <div className="space-y-4">
      <PageHeader
        icon={FileText}
        eyebrow={`Purchase Invoice · ${doc.number}`}
        title={doc.supplierInvoiceNumber}
        badge={
          <>
            <StatusPill status={match.status} />
            <StatusPill status={doc.status} />
            <StatusPill status={doc.paymentStatus} />
            <SampleTag record={doc} />
          </>
        }
        description={doc.supplierName}
        actions={
          <div className="flex flex-wrap justify-end gap-2">
            {doc.status !== "cancelled" && doc.paymentStatus === "unpaid" && (
              <Button
                variant="outline"
                onClick={() =>
                  setConfirmation({
                    title: `Cancel ${doc.number}?`,
                    message: "The received quantities become available to bill again.",
                    confirmLabel: "Cancel record",
                    onConfirm: () => act("cancel", "cancelled"),
                  })
                }
              >
                Cancel record
              </Button>
            )}
            {doc.status === "recorded" && <Button onClick={() => setApproving(true)}>Approve</Button>}
            {doc.status === "approved" &&
              (doc.paymentStatus === "unpaid" ? (
                <Button onClick={() => act("paid", "marked paid")}>Mark as paid</Button>
              ) : (
                <Button variant="outline" onClick={() => act("unpaid", "marked unpaid")}>
                  Mark as unpaid
                </Button>
              ))}
          </div>
        }
      />
      <SectionCard title="Invoice details">
        <Facts
          items={[
            ["Invoice date", formatDate(doc.invoiceDate)],
            ["Due date", formatDate(doc.dueDate)],
            [
              "Purchase order",
              <Link key="po" href={`/purchase/orders/view?id=${doc.orderId}`} className="font-medium text-copper-dark">
                {orderNo(data, doc.orderId)}
              </Link>,
            ],
            ["Goods receipts", grnNos(data, doc.grnIds)],
            ["Taxable amount", rupees(doc.taxable)],
            ["CGST / SGST", `${rupees(doc.cgst)} / ${rupees(doc.sgst)}`],
            ["IGST", rupees(doc.igst)],
            ["Other charges", rupees(doc.otherCharges)],
            ["Invoice total", <strong key="t">{rupees(doc.total)}</strong>],
            ["Notes", doc.notes],
            ["Approval reason", doc.approvalNote],
          ]}
        />
      </SectionCard>
      <SectionCard title="Order, receipt and invoice comparison" description="Differences under ₹1 are treated as rounding.">
        <Comparison match={match} />
      </SectionCard>
      <SectionCard title="History">
        <History record={doc} />
      </SectionCard>
      <ApproveDialog
        masters={masters}
        onClose={() => setApproving(false)}
        request={
          approving
            ? {
                title: `Approve ${doc.number}?`,
                message: match.status === "matched" ? "The invoice matches the order and receipt." : "This invoice does not fully match. A reason is required.",
                confirmLabel: "Approve",
                askReason: match.status !== "matched",
                onConfirm: (approverId, reason) =>
                  void run((d, ctx) => invoiceAction(d, masters, ctx, doc.id, "approve", approverId, reason), `${doc.number} approved`),
              }
            : null
        }
      />
      <ConfirmDialog confirmation={confirmation} onClose={() => setConfirmation(null)} />
    </div>
  );
}

type Amounts = { taxable: string; cgst: string; sgst: string; igst: string; total: string };

function Editor({ masters, data, grnId: grnParam, onSaved }: Erp & { grnId?: string; onSaved: () => void }) {
  const router = useRouter();
  const today = toBusinessDate(new Date());
  const awaiting = uninvoicedReceipts(data);
  /** The only receipt of an order still waiting for its invoice, when there is just one. */
  const soleReceipt = (orderId: string) => {
    const mine = awaiting.filter((g) => g.orderId === orderId);
    return mine.length === 1 ? [mine[0].id] : [];
  };
  const fromGrn = data.receipts.find((g) => g.id === grnParam);
  const onlyOrder = new Set(awaiting.map((g) => g.orderId)).size === 1 ? awaiting[0].orderId : "";
  const firstOrder = fromGrn?.orderId ?? onlyOrder;

  const [head, setHead] = useState({ supplierInvoiceNumber: "", invoiceDate: today, dueDate: "", orderId: firstOrder, otherCharges: "0", notes: "" });
  const [grnIds, setGrnIds] = useState<string[]>(fromGrn ? [fromGrn.id] : soleReceipt(firstOrder));
  const [lineEdits, setLineEdits] = useState<Record<string, { quantity?: string; unitPrice?: string; gstRate?: string }>>({});
  const [amountEdits, setAmountEdits] = useState<Partial<Amounts>>({});
  const [override, setOverride] = useState(false);
  const set = (key: keyof typeof head) => (value: string) => setHead((h) => ({ ...h, [key]: value }));

  const order = data.orders.find((o) => o.id === head.orderId);
  const receipts = data.receipts.filter((g) => g.orderId === head.orderId && g.status === "confirmed");
  const dueDate = head.dueDate || (order ? dueDateFor(masters, order.supplierId, head.invoiceDate, order.paymentTerms) : addDays(today, 30));
  const lines = (order?.lines ?? [])
    .map((source) => {
      const unbilled = billable(data, grnIds, source.materialId);
      const edit = lineEdits[source.materialId] ?? {};
      return {
        source,
        unbilled,
        quantity: edit.quantity ?? String(unbilled),
        unitPrice: edit.unitPrice ?? String(Math.round(source.unitPrice * (100 - source.discountPercent)) / 100),
        gstRate: edit.gstRate ?? String(source.gstRate),
      };
    })
    .filter((l) => l.unbilled > 0 || lineEdits[l.source.materialId]?.quantity);
  const parsed = lines.map((l) => ({
    materialId: l.source.materialId,
    materialName: l.source.materialName,
    unit: l.source.unit,
    quantity: Number(l.quantity) || 0,
    unitPrice: Number(l.unitPrice) || 0,
    gstRate: Number(l.gstRate) || 0,
  }));

  // Amounts follow the lines unless overridden with the figures printed on the invoice.
  const computed = orderTotals({ lines: parsed, otherCharges: Number(head.otherCharges) || 0, interState: isInterState(data, masters, order?.supplierId ?? "") });
  const taxable = amountEdits.taxable ?? String(computed.taxable);
  const cgst = amountEdits.cgst ?? String(computed.cgst);
  const sgst = amountEdits.sgst ?? String(computed.sgst);
  const igst = amountEdits.igst ?? String(computed.igst);
  const total = amountEdits.total ?? String(Math.round(sum([taxable, cgst, sgst, igst, head.otherCharges], (v) => Number(v) || 0) * 100) / 100);
  const amounts: Amounts = { taxable, cgst, sgst, igst, total };

  const input: InvoiceInput = {
    ...head,
    dueDate,
    grnIds,
    lines: parsed.filter((l) => l.quantity > 0),
    taxable: toNumber(taxable),
    cgst: toNumber(cgst),
    sgst: toNumber(sgst),
    igst: toNumber(igst),
    otherCharges: toNumber(head.otherCharges),
    total: toNumber(total),
  };
  const match = order && input.lines.length ? matchInvoice(data, input) : null;

  const save = async () => {
    const id = await run((d, ctx) => saveInvoice(d, masters, input, ctx), "Invoice recorded");
    if (id) {
      onSaved();
      router.push(`${BASE}/view?id=${id}`);
    }
  };

  const orders = data.orders.filter((o) => awaiting.some((g) => g.orderId === o.id) || o.id === head.orderId);
  const summary: [string, string][] = [
    ["Taxable value", taxable],
    ...(Number(igst) ? ([["IGST", igst]] as [string, string][]) : ([["CGST", cgst], ["SGST", sgst]] as [string, string][])),
    ["Other charges", head.otherCharges],
  ];

  return (
    <div className="space-y-4">
      <PageHeader icon={FileText} eyebrow="Purchase Invoice" title="Record Invoice" description="Quantities and rates are filled from the receipt and order." />
      <SectionCard title="Invoice details">
        <FormGrid>
          <SelectField
            label="Purchase order"
            required
            value={head.orderId}
            onChange={(value) => {
              setHead((h) => ({ ...h, orderId: value, dueDate: "" }));
              setGrnIds(soleReceipt(value));
              setLineEdits({});
              setAmountEdits({});
            }}
            options={orders.map((o) => ({ value: o.id, label: `${o.number} · ${o.supplierName}` }))}
            hint={orders.length === 0 ? "Every confirmed receipt has been billed." : order?.supplierName}
          />
          <TextField label="Supplier invoice number" required value={head.supplierInvoiceNumber} onChange={set("supplierInvoiceNumber")} />
          <TextField label="Invoice date" required type="date" value={head.invoiceDate} onChange={set("invoiceDate")} />
          <TextField label="Due date" required type="date" value={dueDate} onChange={set("dueDate")} hint={head.dueDate ? undefined : "From the supplier's payment terms."} />
          <TextField label="Notes" value={head.notes} onChange={set("notes")} placeholder="Optional" />
        </FormGrid>
        {order && (
          <fieldset className="mt-4">
            <legend className="mb-1 text-[13px] font-medium">
              Goods receipts covered
              <RequiredMark />
            </legend>
            <div className="flex flex-wrap gap-4">
              {receipts.map((g) => (
                <label key={g.id} className="flex items-center gap-2 text-[13px]">
                  <input
                    type="checkbox"
                    className="accent-copper"
                    checked={grnIds.includes(g.id)}
                    onChange={() => {
                      setGrnIds((ids) => (ids.includes(g.id) ? ids.filter((x) => x !== g.id) : [...ids, g.id]));
                      setLineEdits({});
                      setAmountEdits({});
                    }}
                  />
                  {g.number} · {formatDate(g.date)}
                  {!awaiting.some((a) => a.id === g.id) && <span className="text-xs text-muted">(billed)</span>}
                </label>
              ))}
            </div>
          </fieldset>
        )}
      </SectionCard>
      {order && grnIds.length > 0 && (
        <SectionCard title="Billed quantities and amounts">
          <Grid
            head={["Material", "Unbilled accepted", "Invoice qty *", "Invoice rate *", "GST %", "Line total"]}
            numeric={[1, 5]}
            empty="Everything on these receipts has already been billed."
            rows={lines.map((l, i) => {
              const patch = (key: "quantity" | "unitPrice" | "gstRate") => (value: string) => {
                setLineEdits((all) => ({ ...all, [l.source.materialId]: { ...all[l.source.materialId], [key]: value } }));
                setAmountEdits({});
              };
              return [
                l.source.materialName,
                `${num(l.unbilled)} ${l.source.unit}`,
                <Cell key="q" label={`Invoice quantity, row ${i + 1}`} value={l.quantity} onChange={patch("quantity")} />,
                <Cell key="p" label={`Invoice rate, row ${i + 1}`} value={l.unitPrice} onChange={patch("unitPrice")} />,
                <Cell key="g" label={`Invoice GST, row ${i + 1}`} value={l.gstRate} onChange={patch("gstRate")} />,
                rupees(lineAmounts(parsed[i]).total),
              ];
            })}
          />
          <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
            <div className="w-52">
              <TextField label="Other charges (₹)" value={head.otherCharges} onChange={set("otherCharges")} />
              <label className="mt-3 flex items-center gap-2 text-[13px]">
                <input
                  type="checkbox"
                  className="accent-copper"
                  checked={override}
                  onChange={() => {
                    setOverride((v) => !v);
                    setAmountEdits({});
                  }}
                />
                Override figures
              </label>
            </div>
            <dl className="ml-auto w-full max-w-xs space-y-1 text-[13px] tabular-nums" data-invoice-summary>
              {summary.map(([label, value]) => (
                <div key={label} className="flex justify-between">
                  <dt className="text-muted">{label}</dt>
                  <dd>{rupees(Number(value) || 0)}</dd>
                </div>
              ))}
              <div className="flex justify-between border-t border-line pt-1.5 text-base font-semibold">
                <dt>Invoice total</dt>
                <dd>{rupees(Number(total) || 0)}</dd>
              </div>
            </dl>
          </div>
          {override && (
            <div className="mt-4 border-t border-line pt-4">
              <p className="mb-3 text-xs text-muted">Enter the figures printed on the supplier&apos;s invoice. They are compared with the order when matching.</p>
              <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-5">
                {(
                  [
                    ["taxable", "Taxable amount"],
                    ["cgst", "CGST"],
                    ["sgst", "SGST"],
                    ["igst", "IGST"],
                    ["total", "Invoice total"],
                  ] as const
                ).map(([key, label]) => (
                  <TextField key={key} label={label} value={amounts[key]} onChange={(v) => setAmountEdits((a) => ({ ...a, [key]: v }))} />
                ))}
              </div>
            </div>
          )}
        </SectionCard>
      )}
      {match && (
        <SectionCard title="Matching preview" action={<StatusPill status={match.status} />}>
          <Comparison match={match} />
        </SectionCard>
      )}
      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={() => router.back()}>
          Cancel
        </Button>
        <Button onClick={() => void save()}>Record invoice</Button>
      </div>
    </div>
  );
}

function Form(erp: Erp) {
  const params = useSearchParams();
  const { round: saved, next } = useFormRound();
  return <Editor key={`${params.toString()}|${saved}`} {...erp} grnId={params.get("grn") ?? undefined} onSaved={next} />;
}

export const InvoiceList = () => <ErpGate>{(erp) => <List {...erp} />}</ErpGate>;
export const InvoiceView = () => <ErpGate>{(erp) => <View {...erp} />}</ErpGate>;
export const InvoiceForm = () => <ErpGate>{(erp) => <Form {...erp} />}</ErpGate>;
