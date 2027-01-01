"use client";

/* Upgraded Quotations list & detail workspace — executive UI, KPI cards, lifecycle stepper, centered modals. */
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  Copy,
  FileText,
  Pencil,
  Plus,
  Printer,
  Send,
  Trash2,
  TrendingUp,
  X,
} from "lucide-react";
import { ConfirmDialog, type Confirmation } from "@/components/masters/confirm-dialog";
import { PageHeader } from "@/components/masters/page-header";
import { DataTable, ErpGate, FormGrid, NotFound, num, rupees, StatusPill, statusOptions, TextField, type Erp } from "@/components/ops/kit";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { daysBetween } from "@/lib/date";
import { formatDate, formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { amountInWords } from "@/operations/billing-tax";
import { round, sum } from "@/operations/core";
import { orderFor, quotationStatus, salesTotals } from "@/operations/fulfilment";
import { acceptQuotation, createOrderFromQuotation, deleteQuotation, rejectQuotation, reviseQuotation, sendQuotation } from "@/operations/sales";
import { run } from "@/operations/store";
import type { Quotation } from "@/types/sales";
import { BASE, paths, SalesHeader, specText, todayDate } from "./common";
import { lineAmounts } from "@/operations/purchase";

const products = (q: Quotation) => q.lines.map((l) => `${l.productName} × ${l.quantity}`).join(", ");

/* ---------- KPI Card ---------- */

function QuoteKpi({
  label,
  value,
  hint,
  icon: Icon,
  tone,
}: {
  label: string;
  value: React.ReactNode;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
  tone: "copper" | "steel" | "amber" | "success";
}) {
  const styles = {
    copper: { bar: "from-copper to-copper-light", wash: "from-copper/[0.06]", icon: "bg-copper/15 text-copper-dark ring-1 ring-copper/20", hover: "hover:border-copper-light/70 hover:shadow-[0_14px_26px_-14px_rgb(196_116_63_/_0.42)]" },
    steel: { bar: "from-blue-700 to-sky-400", wash: "from-blue-600/[0.07]", icon: "bg-blue-600/12 text-blue-700 ring-1 ring-blue-600/25", hover: "hover:border-steel-light/70 hover:shadow-steel" },
    amber: { bar: "from-amber to-[#fbbf24]", wash: "from-amber/[0.08]", icon: "bg-amber/18 text-[#a35a00] ring-1 ring-amber/25", hover: "hover:border-amber/60 hover:shadow-amber" },
    success: { bar: "from-success to-[#34d399]", wash: "from-success/[0.07]", icon: "bg-success/16 text-[#047857] ring-1 ring-success/25", hover: "hover:border-success/55 hover:shadow-success" },
  }[tone];

  return (
    <Card className={cn("group relative animate-rise overflow-hidden bg-linear-to-br to-white px-4 py-3.5 transition-all duration-200 hover:-translate-y-0.5", styles.wash, styles.hover)}>
      <span className={cn("absolute inset-x-0 top-0 h-[3px] bg-linear-to-r opacity-90", styles.bar)} />
      <div className="flex items-start justify-between gap-2.5">
        <div className="min-w-0">
          <p className="text-xs font-medium text-muted">{label}</p>
          <p className="mt-1.5 text-[1.45rem] font-bold leading-tight tabular-nums tracking-tight text-charcoal">{value}</p>
        </div>
        <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl transition-transform group-hover:scale-105", styles.icon)}>
          <Icon className="size-4" />
        </span>
      </div>
      <p className="mt-1.5 truncate text-[11.5px] text-muted">{hint}</p>
    </Card>
  );
}

/* ---------- Quotations List ---------- */

function List(erp: Erp) {
  const { data } = erp;
  const today = useMemo(() => todayDate(), []);
  const [confirmDelete, setConfirmDelete] = useState<Confirmation | null>(null);
  const [rejectTarget, setRejectTarget] = useState<Quotation | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [orderTarget, setOrderTarget] = useState<Quotation | null>(null);

  const activeQuotes = data.quotations.filter((q) => q.status !== "revised" && q.status !== "rejected");
  const totalValue = round(sum(activeQuotes, (q) => salesTotals(q).grandTotal));
  const awaitingCount = data.quotations.filter((q) => quotationStatus(q, today) === "sent").length;
  const acceptedCount = data.quotations.filter((q) => quotationStatus(q, today) === "accepted").length;
  const draftCount = data.quotations.filter((q) => quotationStatus(q, today) === "draft").length;

  return (
    <div className="space-y-4">
      <SalesHeader
        tab="quotations"
        description="Priced offers, versions, validity tracking, and customer approvals."
        actions={
          <Button asChild className="shadow-copper">
            <Link href={paths.newQuotation()}>
              <Plus /> New quotation
            </Link>
          </Button>
        }
      />

      {/* 4 Upgraded KPI Cards */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <QuoteKpi
          label="Total Quotations"
          value={num(data.quotations.length)}
          hint={`${num(draftCount)} draft${draftCount === 1 ? "" : "s"}`}
          icon={FileText}
          tone="steel"
        />
        <QuoteKpi
          label="Active Quoted Value"
          value={formatMoney(totalValue)}
          hint={`${num(activeQuotes.length)} open offer${activeQuotes.length === 1 ? "" : "s"}`}
          icon={TrendingUp}
          tone="copper"
        />
        <QuoteKpi
          label="Awaiting Response"
          value={num(awaitingCount)}
          hint="Sent & waiting on customer"
          icon={Clock}
          tone="amber"
        />
        <QuoteKpi
          label="Accepted Offers"
          value={num(acceptedCount)}
          hint="Ready to convert to sales order"
          icon={CheckCircle2}
          tone="success"
        />
      </div>

      {/* Upgraded DataTable */}
      <DataTable<Quotation>
        rows={data.quotations}
        rowKey={(q) => q.id}
        href={(q) => paths.quotation(q.id)}
        searchLabel="Search quotations, customers or products"
        empty="No quotations yet. Create one from an enquiry, or directly."
        dateOf={(q) => q.date}
        initialSort={{ key: "number", descending: true }}
        filters={[{ label: "Status", value: (q) => quotationStatus(q, today), options: statusOptions("draft", "sent", "accepted", "rejected", "expired", "revised") }]}
        columns={[
          {
            key: "number",
            label: "Quotation No.",
            value: (q) => q.number,
            render: (q) => (
              <span className="inline-flex rounded-md bg-canvas px-2 py-0.5 font-mono text-[11.5px] font-bold text-charcoal ring-1 ring-line/80 group-hover:text-copper-dark">
                {q.number}
              </span>
            ),
          },
          {
            key: "date",
            label: "Date",
            value: (q) => q.date,
            render: (q) => <span className="whitespace-nowrap font-medium text-charcoal">{formatDate(q.date)}</span>,
          },
          {
            key: "customer",
            label: "Customer",
            value: (q) => `${q.customerName} ${q.projectName}`,
            render: (q) => (
              <div className="min-w-36">
                <p className="font-semibold text-charcoal">{q.customerName}</p>
                {q.projectName && <p className="truncate text-[11px] text-muted">{q.projectName}</p>}
              </div>
            ),
          },
          {
            key: "products",
            label: "Products",
            value: products,
            render: (q) => <span className="block min-w-52 text-xs text-steel">{products(q)}</span>,
          },
          {
            key: "amount",
            label: "Total Amount",
            value: (q) => salesTotals(q).grandTotal,
            align: "right",
            render: (q) => <span className="font-bold tabular-nums text-charcoal">{rupees(salesTotals(q).grandTotal)}</span>,
          },
          {
            key: "valid",
            label: "Valid Until",
            value: (q) => q.validUntil,
            render: (q) => {
              const st = quotationStatus(q, today);
              const diff = daysBetween(today, q.validUntil);
              const expired = st === "expired";
              const soon = !expired && (st === "draft" || st === "sent") && diff <= 3;
              return (
                <div className="whitespace-nowrap">
                  <p className={cn("text-xs font-semibold", expired ? "text-critical-dark" : soon ? "text-[#a35a00]" : "text-charcoal")}>
                    {formatDate(q.validUntil)}
                  </p>
                  {(expired || soon) && (
                    <p className={cn("text-[10.5px]", expired ? "text-critical-dark" : "text-[#a35a00]")}>
                      {expired ? "Expired" : diff === 0 ? "Expires today" : `${diff}d left`}
                    </p>
                  )}
                </div>
              );
            },
          },
          {
            key: "status",
            label: "Status",
            value: (q) => quotationStatus(q, today),
            render: (q) => <StatusPill status={quotationStatus(q, today)} />,
          },
        ]}
        actions={(q) => {
          const st = quotationStatus(q, today);
          const linkedOrder = orderFor(data, q.id);
          return (
            <div className="flex items-center justify-end gap-1.5">
              {/* Draft: Send + Edit + Delete */}
              {q.status === "draft" && (
                <>
                  {st === "draft" && (
                    <Button
                      size="sm"
                      className="h-8 gap-1 px-2.5 text-xs"
                      onClick={() => void run((d, ctx) => sendQuotation(d, q.id, ctx), `${q.number} marked as sent`)}
                    >
                      <Send className="size-3" /> Send
                    </Button>
                  )}
                  <Button asChild variant="ghost" size="icon" className="size-8" title="Edit draft">
                    <Link href={paths.editQuotation(q.id)} aria-label={`Edit ${q.number}`}>
                      <Pencil className="size-3.5" />
                    </Link>
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-8 text-critical-dark hover:bg-critical/10 hover:text-critical-dark"
                    title="Delete draft"
                    aria-label={`Delete ${q.number}`}
                    onClick={() =>
                      setConfirmDelete({
                        title: `Delete ${q.number}?`,
                        message: `This draft quotation for ${q.customerName} will be permanently removed.`,
                        confirmLabel: "Delete",
                        onConfirm: () => void run((d) => deleteQuotation(d, q.id), `${q.number} deleted`),
                      })
                    }
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </>
              )}

              {/* Sent: Accept + Reject directly in the list */}
              {st === "sent" && (
                <>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8 gap-1 border-success/40 bg-success/10 px-2.5 text-xs font-semibold text-[#047857] hover:bg-success/20"
                    onClick={() => void run((d, ctx) => acceptQuotation(d, q.id, ctx), `${q.number} accepted`)}
                  >
                    <Check className="size-3.5" /> Accept
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8 gap-1 border-critical/35 bg-critical/8 px-2.5 text-xs font-semibold text-critical-dark hover:bg-critical/15"
                    onClick={() => {
                      setRejectTarget(q);
                      setRejectReason("");
                    }}
                  >
                    <X className="size-3.5" /> Reject
                  </Button>
                </>
              )}

              {/* Expired sent: allow Reject */}
              {st === "expired" && q.status === "sent" && (
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 gap-1 border-critical/35 bg-critical/8 px-2.5 text-xs font-semibold text-critical-dark hover:bg-critical/15"
                  onClick={() => {
                    setRejectTarget(q);
                    setRejectReason("");
                  }}
                >
                  <X className="size-3.5" /> Reject
                </Button>
              )}

              {/* Accepted: quick Create Order or Open Order */}
              {st === "accepted" && !linkedOrder && (
                <Button
                  size="sm"
                  className="h-8 gap-1 px-2.5 text-xs"
                  onClick={() => setOrderTarget(q)}
                >
                  <ClipboardList className="size-3.5" /> Create Order
                </Button>
              )}
              {linkedOrder && (
                <Button asChild variant="outline" size="sm" className="h-8 px-2.5 text-xs">
                  <Link href={paths.order(linkedOrder.id)}>{linkedOrder.number}</Link>
                </Button>
              )}

              <Button asChild variant="outline" size="icon" className="size-8" title="Preview / Print">
                <Link href={paths.print("quotation", q.id)} aria-label={`Print ${q.number}`}>
                  <Printer className="size-3.5" />
                </Link>
              </Button>
            </div>
          );
        }}
      />

      <ConfirmDialog confirmation={confirmDelete} onClose={() => setConfirmDelete(null)} />
      {orderTarget && <OrderModal erp={erp} quotation={orderTarget} onClose={() => setOrderTarget(null)} />}
      {rejectTarget && (
        <Dialog open onOpenChange={(open) => !open && setRejectTarget(null)}>
          <DialogContent className="w-[calc(100%-2rem)] max-w-md rounded-2xl border border-line bg-white p-0 shadow-2xl">
            <div className="border-b border-line bg-canvas/60 px-5 py-4 pr-12">
              <DialogTitle className="text-base font-bold text-charcoal">Reject {rejectTarget.number}</DialogTitle>
              <DialogDescription className="text-xs text-muted">
                {rejectTarget.customerName} · optionally note why it was declined.
              </DialogDescription>
            </div>
            <div className="p-5">
              <TextField
                label="Reason"
                value={rejectReason}
                onChange={setRejectReason}
                placeholder="Optional: price, timeline, specification…"
              />
            </div>
            <div className="flex justify-end gap-2 border-t border-line bg-canvas/60 px-5 py-3">
              <Button variant="outline" onClick={() => setRejectTarget(null)}>
                Cancel
              </Button>
              <Button
                variant="outline"
                className="border-critical/40 bg-critical/10 text-critical-dark hover:bg-critical/15"
                onClick={async () => {
                  const id = await run((d, ctx) => rejectQuotation(d, rejectTarget.id, rejectReason, ctx), `${rejectTarget.number} rejected`);
                  if (id) setRejectTarget(null);
                }}
              >
                Record Rejection
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

/* ---------- Centered Create Order Modal ---------- */

function OrderModal({ erp: { data, masters }, quotation, onClose }: { erp: Erp; quotation: Quotation; onClose: () => void }) {
  const router = useRouter();
  const today = todayDate();
  const enquiry = data.enquiries.find((e) => e.id === quotation.enquiryId);
  const [head, setHead] = useState(() => ({
    date: today,
    requiredDate: enquiry?.expectedDate && enquiry.expectedDate >= today ? enquiry.expectedDate : "",
    customerPo: "",
  }));
  const set = (key: keyof typeof head) => (value: string) => setHead((h) => ({ ...h, [key]: value }));
  const create = async (confirm: boolean) => {
    const id = await run(
      (d, ctx) => createOrderFromQuotation(d, masters, quotation.id, { ...head, confirm }, ctx),
      confirm ? "Sales order confirmed" : "Sales order saved as draft",
    );
    if (!id) return;
    onClose();
    router.push(paths.order(id));
  };
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex w-[calc(100%-2rem)] max-w-lg flex-col overflow-hidden rounded-2xl border border-line/85 bg-white p-0 shadow-2xl">
        <div className="relative border-b border-line bg-canvas/60 px-5 py-4 pr-12">
          <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-linear-to-r from-copper via-copper-light to-steel" />
          <DialogTitle className="text-lg font-bold text-charcoal">Create Sales Order</DialogTitle>
          <DialogDescription className="text-[13px] text-muted">
            From {quotation.number} · {quotation.customerName}
          </DialogDescription>
        </div>
        <div className="space-y-4 p-5">
          <p className="rounded-xl border border-line/80 bg-canvas/55 px-3.5 py-2.5 text-[13px] text-steel">
            Products, specifications, rates, taxes &amp; delivery terms carry over automatically. Total:{" "}
            <strong className="text-charcoal">{rupees(salesTotals(quotation).grandTotal)}</strong>.
          </p>
          <FormGrid>
            <TextField label="Order date" required type="date" value={head.date} onChange={set("date")} />
            <TextField label="Required delivery date" required type="date" value={head.requiredDate} onChange={set("requiredDate")} />
            <TextField label="Customer PO reference" value={head.customerPo} onChange={set("customerPo")} placeholder="Optional" />
          </FormGrid>
        </div>
        <div className="flex items-center justify-end gap-2 border-t border-line bg-canvas/60 px-5 py-3">
          <Button variant="ghost" className="mr-auto" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="outline" onClick={() => void create(false)}>
            Save as draft
          </Button>
          <Button onClick={() => void create(true)}>Confirm Order</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/* ---------- Quotation Detail View ---------- */

function Record({ erp, quotation }: { erp: Erp; quotation: Quotation }) {
  const { data } = erp;
  const router = useRouter();
  const [ordering, setOrdering] = useState(false);
  const [rejecting, setRejecting] = useState<string | null>(null);
  const status = quotationStatus(quotation, todayDate());
  const order = orderFor(data, quotation.id);
  const enquiry = data.enquiries.find((e) => e.id === quotation.enquiryId);
  const totals = salesTotals(quotation);
  const stem = quotation.number.replace(/-R\d+$/, "");
  const versions = data.quotations
    .filter((q) => q.number.replace(/-R\d+$/, "") === stem)
    .toSorted((a, b) => a.revision - b.revision);
  const revisable = !order && status !== "draft" && status !== "revised";

  const revise = async () => {
    const id = await run((d, ctx) => reviseQuotation(d, quotation.id, ctx), "New version created.");
    if (id) router.push(paths.editQuotation(id));
  };

  // Lifecycle stepper
  const steps = [
    { label: "Draft", done: status !== "draft", active: status === "draft" },
    { label: "Sent", done: status === "accepted" || Boolean(order), active: status === "sent" || status === "expired" },
    { label: "Accepted", done: Boolean(order), active: status === "accepted" && !order },
    { label: "Sales Order", done: Boolean(order), active: false },
  ];

  // Clean non-empty reference rows for the right-aligned ledger (zero orphan grid holes!)
  const refRows: [string, React.ReactNode][] = [
    ["Quotation Date", formatDate(quotation.date)],
    ["Valid Until", formatDate(quotation.validUntil)],
    ["Project", quotation.projectName],
    [
      "Enquiry",
      enquiry ? (
        <Link className="font-mono font-bold text-copper-dark hover:underline" href={paths.enquiry(enquiry.id)}>
          {enquiry.number}
        </Link>
      ) : null,
    ],
    ["Customer Ref.", quotation.customerReference],
    ["Drawing Ref.", quotation.drawingReference],
  ].filter(([, value]) => Boolean(value)) as [string, React.ReactNode][];

  const termsItems: [string, string][] = [
    ["Payment terms", quotation.paymentTerms],
    ["Delivery terms", quotation.deliveryTerms],
    ["Notes", quotation.notes],
  ].filter(([, value]) => Boolean(value.trim())) as [string, string][];

  const summaryRows: [string, number, boolean?][] = [
    ["Subtotal", totals.subtotal],
    ["Discount", -totals.discount, totals.discount === 0],
    ["Taxable value", totals.taxable, totals.discount === 0],
    ["CGST", totals.cgst, totals.igst > 0],
    ["SGST", totals.sgst, totals.igst > 0],
    ["IGST", totals.igst, totals.igst === 0],
    ["Additional charges", quotation.additionalCharges, !quotation.additionalCharges],
    ["Delivery charges", quotation.deliveryCharges, !quotation.deliveryCharges],
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        icon={FileText}
        eyebrow={`Quotation · ${formatDate(quotation.date)}`}
        title={quotation.number}
        badge={<StatusPill status={status} />}
        description={`${quotation.customerName} · valid until ${formatDate(quotation.validUntil)}`}
        actions={
          <div className="flex flex-wrap justify-end gap-2">
            <Button asChild variant="outline">
              <Link href={paths.print("quotation", quotation.id)}>
                <Printer /> Preview / Print
              </Link>
            </Button>
            {quotation.status === "draft" && (
              <Button asChild variant="outline">
                <Link href={paths.editQuotation(quotation.id)}>
                  <Pencil /> Edit
                </Link>
              </Button>
            )}
            {status === "draft" && (
              <Button onClick={() => void run((d, ctx) => sendQuotation(d, quotation.id, ctx), "Quotation marked as sent")}>
                <Send /> Mark as Sent
              </Button>
            )}
            {revisable && (
              <Button variant="outline" onClick={() => void revise()}>
                <Copy /> Revise
              </Button>
            )}
            {(status === "sent" || (status === "expired" && quotation.status === "sent")) && (
              <Button variant="danger" onClick={() => setRejecting("")}>
                <X /> Reject
              </Button>
            )}
            {status === "sent" && (
              <Button variant="success" onClick={() => void run((d, ctx) => acceptQuotation(d, quotation.id, ctx), "Quotation accepted")}>
                <Check /> Accept
              </Button>
            )}
            {status === "accepted" && !order && (
              <Button onClick={() => setOrdering(true)}>
                <ClipboardList /> Create Sales Order
              </Button>
            )}
            {order && (
              <Button asChild>
                <Link href={paths.order(order.id)}>
                  <ClipboardList /> Open {order.number}
                </Link>
              </Button>
            )}
          </div>
        }
      />

      {/* Lifecycle Stepper */}
      {status !== "rejected" && status !== "revised" && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-line/80 bg-white/85 px-4 py-3 shadow-card">
          {steps.map((step, i) => (
            <div key={step.label} className="flex items-center gap-2">
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-all",
                  step.done
                    ? "bg-success/12 text-[#047857] ring-1 ring-success/25"
                    : step.active
                      ? "bg-linear-to-b from-graphite to-charcoal text-white shadow-xs"
                      : "bg-canvas text-muted",
                )}
              >
                {step.done ? <Check className="size-3.5" /> : <span className="size-1.5 rounded-full bg-current opacity-70" />}
                {step.label}
              </span>
              {i < steps.length - 1 && <span className="h-px w-6 bg-line" aria-hidden="true" />}
            </div>
          ))}
          <span className="ml-auto font-mono text-sm font-bold tabular-nums text-charcoal">
            {rupees(totals.grandTotal)}
          </span>
        </div>
      )}

      {status === "expired" && (
        <p role="status" className="flex items-center gap-2 rounded-xl border border-amber/45 bg-amber/10 px-4 py-2.5 text-[13px] text-[#945200]">
          <AlertTriangle className="size-4 shrink-0" />
          The validity date has passed. {quotation.status === "draft" ? "Edit it to set a new date." : "Revise it to offer it again."}
        </p>
      )}
      {quotation.status === "rejected" && quotation.rejectReason && (
        <p className="rounded-xl border border-critical/40 bg-critical/10 px-4 py-2.5 text-[13px] text-critical-dark">
          Rejected: {quotation.rejectReason}
        </p>
      )}

      {/* ONE Seamless Document Card — zero nested mini-boxes, pixel-aligned left/right edges */}
      <Card className="animate-rise overflow-hidden border border-line/90 bg-white shadow-card">
        {/* 1. Customer & Reference Split */}
        <div className="grid border-b border-line lg:grid-cols-[1.4fr_1fr]">
          <div className="space-y-4 px-5 py-5">
            <div>
              <p className="text-[10.5px] font-bold uppercase tracking-widest text-muted">Customer &amp; Delivery</p>
              <p className="mt-1.5 text-[15px] font-bold text-charcoal">{quotation.customerName}</p>
              {(quotation.contactPerson || quotation.mobile || quotation.gstin) && (
                <p className="mt-0.5 text-xs text-steel">
                  {[quotation.contactPerson, quotation.mobile].filter(Boolean).join(" · ")}
                  {quotation.gstin && (
                    <span className="ml-2 font-mono text-[11px] font-semibold text-charcoal">
                      GSTIN: {quotation.gstin}
                    </span>
                  )}
                </p>
              )}
            </div>

            <div className="grid gap-4 border-t border-line/65 pt-3.5 text-xs sm:grid-cols-2">
              {quotation.billingAddress && (
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted">Billing Address</p>
                  <p className="mt-1 leading-relaxed text-steel">{quotation.billingAddress}</p>
                </div>
              )}
              {(quotation.siteName || quotation.siteAddress) && (
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted">Delivery Site</p>
                  <p className="mt-1 leading-relaxed text-steel">
                    {quotation.siteName && <span className="font-semibold text-charcoal">{quotation.siteName}: </span>}
                    {quotation.siteAddress || quotation.billingAddress}
                  </p>
                </div>
              )}
            </div>
          </div>

          <div className="border-t border-line bg-canvas/35 px-5 py-5 lg:border-l lg:border-t-0">
            <p className="mb-2.5 text-[10.5px] font-bold uppercase tracking-widest text-muted">Reference Details</p>
            <dl className="divide-y divide-line/60 text-xs">
              {refRows.map(([label, value]) => (
                <div key={label} className="flex items-baseline justify-between gap-4 py-1.5">
                  <dt className="text-muted">{label}</dt>
                  <dd className="text-right font-semibold text-charcoal">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>

        {/* 2. Full-Bleed Products Table (edges aligned flush to card px-5) */}
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-[13px]">
            <thead>
              <tr className="border-b border-line bg-canvas/75 text-[10.5px] font-bold uppercase tracking-wider text-muted">
                <th className="w-12 py-2.5 pl-5 pr-2 text-left">#</th>
                <th className="px-3 py-2.5 text-left">Product &amp; Specifications</th>
                <th className="px-3 py-2.5 text-right">Qty</th>
                <th className="px-3 py-2.5 text-right">Rate</th>
                <th className="px-3 py-2.5 text-right">Disc.</th>
                <th className="px-3 py-2.5 text-right">GST</th>
                <th className="py-2.5 pl-3 pr-5 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/65">
              {quotation.lines.map((line, i) => (
                <tr key={line.id} className="transition-colors hover:bg-canvas/30">
                  <td className="py-3.5 pl-5 pr-2 align-top font-mono text-xs tabular-nums text-muted">
                    {String(i + 1).padStart(2, "0")}
                  </td>
                  <td className="px-3 py-3.5 align-top">
                    <p className="font-bold text-charcoal">
                      {line.productName}
                      <span className="ml-2 font-mono text-[11px] font-medium text-muted">{line.productCode}</span>
                    </p>
                    {specText(line.specs) && <p className="mt-0.5 text-xs leading-relaxed text-muted">{specText(line.specs)}</p>}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3.5 text-right align-top font-semibold tabular-nums text-charcoal">
                    {num(line.quantity)} <span className="text-xs font-normal text-muted">{line.unit}</span>
                  </td>
                  <td className="whitespace-nowrap px-3 py-3.5 text-right align-top tabular-nums text-charcoal">
                    {rupees(line.unitPrice)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3.5 text-right align-top tabular-nums text-muted">
                    {line.discountPercent ? `${line.discountPercent}%` : "—"}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3.5 text-right align-top tabular-nums text-muted">
                    {line.gstRate}%
                  </td>
                  <td className="whitespace-nowrap py-3.5 pl-3 pr-5 text-right align-top font-bold tabular-nums text-charcoal">
                    {rupees(lineAmounts(line).total)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* 3. Seamless Flush Totals & Terms Split (zero floating inner boxes!) */}
        <div className="grid border-t border-line lg:grid-cols-[1.4fr_1fr]">
          {/* Left: Amount in Words + Terms + Versions */}
          <div className="flex flex-col divide-y divide-line/65">
            <div className="bg-canvas/25 px-5 py-3.5">
              <p className="text-[10px] font-bold uppercase tracking-widest text-muted">Amount in Words</p>
              <p className="mt-1 text-[13px] font-semibold text-charcoal">{amountInWords(totals.grandTotal)}</p>
            </div>

            {termsItems.length > 0 && (
              <dl className="grid gap-x-6 gap-y-3 px-5 py-4 text-xs sm:grid-cols-2">
                {termsItems.map(([label, value]) => (
                  <div key={label} className={label === "Notes" ? "sm:col-span-2" : ""}>
                    <dt className="text-[10px] font-bold uppercase tracking-wider text-muted">{label}</dt>
                    <dd className="mt-0.5 leading-relaxed text-steel">{value}</dd>
                  </div>
                ))}
              </dl>
            )}

            {versions.length > 1 && (
              <div className="px-5 py-3.5">
                <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-muted">Versions</p>
                <div className="flex flex-wrap gap-1.5">
                  {versions.map((v) => (
                    <Button key={v.id} asChild variant={v.id === quotation.id ? "default" : "outline"} size="sm" className="h-7 text-xs">
                      <Link href={paths.quotation(v.id)}>
                        {v.number} · {rupees(salesTotals(v).grandTotal)}
                      </Link>
                    </Button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right: Flush Ledger Totals */}
          <div className="flex flex-col justify-between border-t border-line lg:border-l lg:border-t-0">
            <dl className="divide-y divide-line/60 text-[13px]">
              {summaryRows
                .filter(([, , hidden]) => !hidden)
                .map(([label, value]) => (
                  <div key={label} className="flex items-center justify-between gap-4 px-5 py-2.5">
                    <dt className="text-muted">{label}</dt>
                    <dd className="font-semibold tabular-nums text-charcoal">
                      {value < 0 ? `− ${rupees(-value)}` : rupees(value)}
                    </dd>
                  </div>
                ))}
            </dl>
            <div className="mt-auto flex items-center justify-between gap-4 border-t-2 border-copper bg-charcoal px-5 py-3.5 text-white">
              <span className="text-xs font-bold uppercase tracking-wider">Grand Total</span>
              <span className="text-lg font-bold tabular-nums">{rupees(totals.grandTotal)}</span>
            </div>
          </div>
        </div>
      </Card>

      {ordering && <OrderModal erp={erp} quotation={quotation} onClose={() => setOrdering(false)} />}
      {rejecting !== null && (
        <Dialog open onOpenChange={(open) => !open && setRejecting(null)}>
          <DialogContent className="w-[calc(100%-2rem)] max-w-md rounded-2xl border border-line bg-white p-0 shadow-2xl">
            <div className="border-b border-line bg-canvas/60 px-5 py-4 pr-12">
              <DialogTitle className="text-base font-bold text-charcoal">Reject {quotation.number}</DialogTitle>
              <DialogDescription className="text-xs text-muted">Optionally note why the customer declined.</DialogDescription>
            </div>
            <div className="p-5">
              <TextField label="Reason" value={rejecting} onChange={setRejecting} placeholder="Optional: price, timeline, specification…" />
            </div>
            <div className="flex justify-end gap-2 border-t border-line bg-canvas/60 px-5 py-3">
              <Button variant="outline" onClick={() => setRejecting(null)}>
                Cancel
              </Button>
              <Button
                variant="danger"
                onClick={async () => {
                  const id = await run((d, ctx) => rejectQuotation(d, quotation.id, rejecting, ctx), "Rejection recorded");
                  if (id) setRejecting(null);
                }}
              >
                Record Rejection
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

function View(erp: Erp) {
  const id = useSearchParams().get("id");
  const quotation = erp.data.quotations.find((q) => q.id === id);
  if (!quotation) return <NotFound back={`${BASE}/quotations`} label="Back to quotations" />;
  return <Record key={quotation.id} erp={erp} quotation={quotation} />;
}

export const QuotationList = () => <ErpGate>{(erp) => <List {...erp} />}</ErpGate>;
export const QuotationView = () => <ErpGate>{(erp) => <View {...erp} />}</ErpGate>;
