"use client";

/* Executive two-column editor for Quotations and Sales Orders with live sticky summary & animations. */
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  ChevronDown,
  Circle,
  ClipboardCheck,
  Eye,
  FileText,
  Handshake,
  MapPin,
  Package,
  ReceiptIndianRupee,
  Save,
  Sparkles,
} from "lucide-react";
import { ErpGate, Field, NotFound, num, rupees, SelectField, TextField, toNumber, useFormRound, type Erp } from "@/components/ops/kit";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/input";
import { PAYMENT_TERMS, toOptions } from "@/masters/config/shared";
import { addDays } from "@/lib/date";
import { cn } from "@/lib/utils";
import { amountInWords } from "@/operations/billing-tax";
import { sum } from "@/operations/core";
import { salesTotals } from "@/operations/fulfilment";
import { addressesFor, isInterStateSale, saveQuotation, saveSalesOrder, VALIDITY_DAYS } from "@/operations/sales";
import { run } from "@/operations/store";
import type { Enquiry, PricedLine, Quotation, SalesOrder } from "@/types/sales";
import { BASE, PartyFields, paths, todayDate, type PartyValue } from "./common";
import { blankLine, draftFrom, lastPrice, LineEditor, previewLine, pricedInput, type LineDraft } from "./lines";

const NONE = "__none";
const amount = (text: string) => (text.trim() ? toNumber(text) : 0);

type Kind = "quotation" | "order";

function StepCard({
  step,
  title,
  description,
  icon: Icon,
  tone,
  badge,
  children,
}: {
  step: string;
  title: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  tone: "steel" | "copper" | "amber";
  badge?: React.ReactNode;
  children: React.ReactNode;
}) {
  const accent = {
    steel: { bar: "from-steel to-steel-light", icon: "bg-steel/12 text-steel ring-1 ring-steel/20", step: "bg-steel/10 text-steel" },
    copper: { bar: "from-copper to-copper-light", icon: "bg-copper/12 text-copper-dark ring-1 ring-copper/20", step: "bg-copper/12 text-copper-dark" },
    amber: { bar: "from-amber to-[#e3b165]", icon: "bg-amber/15 text-[#8a5b1d] ring-1 ring-amber/25", step: "bg-amber/15 text-[#8a5b1d]" },
  }[tone];

  return (
    <Card className="relative animate-rise overflow-hidden border-line/90 bg-white shadow-card transition-shadow duration-200 hover:shadow-[0_10px_28px_-16px_rgb(19_29_38_/_0.18)]">
      <span className={cn("absolute inset-x-0 top-0 h-[3px] bg-linear-to-r", accent.bar)} />
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line/70 bg-canvas/35 px-5 py-3.5">
        <div className="flex items-center gap-3">
          <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl", accent.icon)}>
            <Icon className="size-4" />
          </span>
          <div>
            <div className="flex items-center gap-2">
              <span className={cn("rounded px-1.5 py-0.5 font-mono text-[10px] font-bold tracking-wider", accent.step)}>
                {step}
              </span>
              <h2 className="text-[14.5px] font-bold tracking-tight text-charcoal">{title}</h2>
            </div>
            <p className="mt-0.5 text-xs text-muted">{description}</p>
          </div>
        </div>
        {badge}
      </div>
      <div className="p-5">{children}</div>
    </Card>
  );
}

function Editor({
  erp: { data, masters },
  kind,
  existing,
  enquiry,
  onSaved,
}: {
  erp: Erp;
  kind: Kind;
  existing?: Quotation | SalesOrder;
  enquiry?: Enquiry;
  onSaved: (href: string) => void;
}) {
  const quote = kind === "quotation" ? (existing as Quotation | undefined) : undefined;
  const order = kind === "order" ? (existing as SalesOrder | undefined) : undefined;
  const source = existing ?? enquiry;
  const [party, setParty] = useState<PartyValue>(() => ({ customerId: source?.customerId ?? "", addressId: source?.addressId ?? "" }));
  const [lines, setLines] = useState<LineDraft[]>(() => {
    if (existing) return existing.lines.map((l: PricedLine) => draftFrom(masters, l));
    if (enquiry) {
      return enquiry.lines.map((l) => {
        const draft = draftFrom(masters, l);
        const last = lastPrice(data, l.productId, enquiry.customerId);
        return last ? { ...draft, unitPrice: String(last.unitPrice), gstRate: String(last.gstRate), priceNote: `Last rate on ${last.number}` } : draft;
      });
    }
    return [blankLine()];
  });
  const [head, setHead] = useState(() => ({
    date: existing?.date ?? todayDate(),
    validUntil: quote?.validUntil ?? addDays(todayDate(), VALIDITY_DAYS),
    requiredDate: order?.requiredDate ?? "",
    customerPo: order?.customerPo ?? "",
    customerReference: quote?.customerReference ?? enquiry?.customerReference ?? "",
    projectName: source?.projectName ?? "",
    drawingReference: source?.drawingReference ?? "",
    additionalCharges: existing?.additionalCharges ? String(existing.additionalCharges) : "",
    deliveryCharges: existing?.deliveryCharges ? String(existing.deliveryCharges) : "",
    paymentTerms: existing ? existing.paymentTerms : (null as string | null),
    deliveryTerms: existing?.deliveryTerms ?? "",
    notes: existing?.notes ?? "",
  }));
  const [termsOpen, setTermsOpen] = useState(
    Boolean(existing?.additionalCharges || existing?.deliveryCharges || existing?.deliveryTerms || existing?.notes || existing?.drawingReference || quote?.customerReference),
  );
  const [busy, setBusy] = useState<"" | "draft" | "primary">("");

  const set = (key: keyof typeof head) => (value: string) => setHead((h) => ({ ...h, [key]: value }));

  const customer = masters.customers.find((c) => c.id === party.customerId);
  const paymentTerms = head.paymentTerms ?? customer?.paymentTerms ?? "";
  const { list, shipping, billing } = addressesFor(masters, party.customerId);
  const site = list.find((a) => a.id === party.addressId) ?? shipping;
  const interState = isInterStateSale(data, site?.state ?? billing?.state ?? "");
  const totals = salesTotals({
    lines: lines.map((l) => previewLine(l) as PricedLine),
    additionalCharges: amount(head.additionalCharges) || 0,
    deliveryCharges: amount(head.deliveryCharges) || 0,
    interState,
  });

  const validLines = lines.filter((l) => l.productId && toNumber(l.quantity) > 0);
  const pricedLines = validLines.filter((l) => toNumber(l.unitPrice) > 0 && l.gstRate !== "");
  const totalQty = sum(lines, (l) => (Number.isFinite(toNumber(l.quantity)) ? Math.max(0, toNumber(l.quantity)) : 0));

  const readyCustomer = Boolean(party.customerId);
  const readyDate = kind === "quotation" ? Boolean(head.date && head.validUntil) : Boolean(head.date && head.requiredDate);
  const readyLines = pricedLines.length > 0 && pricedLines.length === lines.length;

  const cancelHref = existing
    ? kind === "quotation"
      ? paths.quotation(existing.id)
      : paths.order(existing.id)
    : `${BASE}/${kind === "quotation" ? "quotations" : "orders"}`;

  const input = () => ({
    ...party,
    date: head.date,
    projectName: head.projectName,
    drawingReference: head.drawingReference,
    additionalCharges: amount(head.additionalCharges),
    deliveryCharges: amount(head.deliveryCharges),
    paymentTerms,
    deliveryTerms: head.deliveryTerms,
    notes: head.notes,
    lines: lines.map(pricedInput),
  });

  const saveQuote = async (preview: boolean) => {
    setBusy(preview ? "primary" : "draft");
    const id = await run(
      (d, ctx) =>
        saveQuotation(d, masters, { ...input(), validUntil: head.validUntil, enquiryId: quote?.enquiryId ?? enquiry?.id ?? "", customerReference: head.customerReference }, ctx, existing?.id),
      "Quotation saved as draft",
    );
    setBusy("");
    if (id) onSaved(preview ? paths.print("quotation", id) : paths.quotation(id));
  };

  const saveOrder = async (confirm: boolean) => {
    setBusy(confirm ? "primary" : "draft");
    const id = await run(
      (d, ctx) => saveSalesOrder(d, masters, { ...input(), requiredDate: head.requiredDate, customerPo: head.customerPo, quotationId: order?.quotationId ?? "" }, ctx, existing?.id, confirm),
      confirm ? "Sales order confirmed" : "Sales order saved as draft",
    );
    setBusy("");
    if (id) onSaved(paths.order(id));
  };

  const summaryRows: [string, number, boolean?][] = [
    ["Subtotal", totals.subtotal],
    ["Discount", -totals.discount, totals.discount === 0],
    ["Taxable Value", totals.taxable, totals.discount === 0],
    ["CGST", totals.cgst, interState],
    ["SGST", totals.sgst, interState],
    ["IGST", totals.igst, !interState],
    ["Charges", totals.otherCharges, totals.otherCharges === 0],
  ];

  const termsSummary = [
    totals.otherCharges > 0 ? `${rupees(totals.otherCharges)} extra charges` : null,
    paymentTerms || null,
    head.deliveryTerms ? "Delivery terms set" : null,
    head.notes ? "Notes added" : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const title = existing
    ? `Edit ${existing.number}`
    : kind === "quotation"
      ? "New Quotation"
      : "New Sales Order";
  const subtitle = existing
    ? `Updating draft ${kind === "quotation" ? "quotation" : "sales order"} · changes recalculate GST automatically.`
    : enquiry
      ? `Prepared from ${enquiry.number} — customer and product specs are pre-filled.`
      : kind === "quotation"
        ? "Create a priced customer offer with live GST breakdown and print-ready PDF."
        : "Record a direct customer order with delivery schedule, live totals and instant confirmation.";

  return (
    <div className="space-y-5 pb-24 xl:pb-8">
      {/* Upgraded Executive Header Banner */}
      <header className="relative animate-rise overflow-hidden rounded-2xl border border-line/90 bg-linear-to-br from-white via-white to-copper/[0.045] px-5 py-4 shadow-card sm:px-6 sm:py-5">
        <span className="absolute inset-x-0 top-0 h-[3px] bg-linear-to-r from-charcoal via-steel to-copper" />
        <div className="pointer-events-none absolute -right-14 -top-14 size-44 rounded-full bg-copper/[0.07] blur-2xl" />

        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="grid size-11 shrink-0 place-items-center rounded-2xl bg-charcoal text-copper-light shadow-lift ring-1 ring-white/10">
              {kind === "quotation" ? <FileText className="size-5" /> : <Handshake className="size-5" />}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href={cancelHref}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-steel transition-colors hover:text-copper-dark"
                >
                  <ArrowLeft className="size-3" /> {kind === "quotation" ? "Quotations" : "Sales Orders"}
                </Link>
                <span className="text-line">/</span>
                <span className="inline-flex items-center gap-1 rounded-full bg-copper/12 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-copper-dark">
                  {existing ? "Editing Draft" : enquiry ? `From ${enquiry.number}` : kind === "order" ? "Direct Order" : "Draft Offer"}
                </span>
              </div>
              <h1 className="mt-1 text-xl font-bold tracking-tight text-charcoal sm:text-[1.45rem]">{title}</h1>
              <p className="mt-0.5 max-w-2xl text-xs text-muted sm:text-[13px]">{subtitle}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="rounded-xl border border-line/80 bg-white/90 px-3 py-1.5 text-center shadow-xs">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">Items</p>
              <p className="font-mono text-sm font-bold tabular-nums text-charcoal">{lines.length}</p>
            </div>
            <div className="rounded-xl border border-line/80 bg-white/90 px-3 py-1.5 text-center shadow-xs">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">Qty</p>
              <p className="font-mono text-sm font-bold tabular-nums text-charcoal">{num(totalQty)}</p>
            </div>
            <div
              className={cn(
                "rounded-xl border px-3 py-1.5 text-center shadow-xs",
                interState ? "border-amber/40 bg-amber/10 text-[#8a5b1d]" : "border-steel/25 bg-steel/[0.08] text-steel",
              )}
            >
              <p className="text-[10px] font-semibold uppercase tracking-wider opacity-80">Tax Mode</p>
              <p className="text-xs font-bold">{interState ? "IGST" : "CGST + SGST"}</p>
            </div>
          </div>
        </div>
      </header>

      {/* Main 2-Column Workspace */}
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_348px] xl:items-start">
        {/* Left Column: Numbered Step Cards */}
        <div className="min-w-0 space-y-5">
          {/* Step 01: Customer & Schedule */}
          <StepCard
            step="01"
            title="Customer & Schedule"
            description="Addresses, GSTIN and contact sync automatically from Customer Master."
            icon={Building2}
            tone="steel"
            badge={
              customer ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-success/12 px-2.5 py-1 text-[11px] font-semibold text-[#2b684d] ring-1 ring-success/25">
                  <CheckCircle2 className="size-3.5" /> {customer.name}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-canvas px-2.5 py-1 text-[11px] font-medium text-muted ring-1 ring-line">
                  Required
                </span>
              )
            }
          >
            <div className="space-y-4">
              <PartyFields
                masters={masters}
                value={party}
                onChange={setParty}
                lockCustomer={Boolean(enquiry || quote?.enquiryId || order?.quotationId)}
              />

              {/* Balanced 4-column single row — zero orphan inputs! */}
              <div className="grid gap-3.5 border-t border-line/70 pt-4 sm:grid-cols-2 lg:grid-cols-4">
                <TextField
                  label={kind === "quotation" ? "Quotation date" : "Order date"}
                  required
                  type="date"
                  value={head.date}
                  onChange={set("date")}
                />
                {kind === "quotation" ? (
                  <TextField label="Valid until" required type="date" value={head.validUntil} onChange={set("validUntil")} />
                ) : (
                  <TextField label="Required delivery" required type="date" value={head.requiredDate} onChange={set("requiredDate")} />
                )}
                <TextField label="Project name" value={head.projectName} onChange={set("projectName")} placeholder="Optional" />
                {kind === "order" ? (
                  <TextField label="Customer PO ref." value={head.customerPo} onChange={set("customerPo")} placeholder="Optional" />
                ) : (
                  <TextField label="Customer ref." value={head.customerReference} onChange={set("customerReference")} placeholder="Optional" />
                )}
              </div>
            </div>
          </StepCard>

          {/* Step 02: Products & Pricing */}
          <StepCard
            step="02"
            title="Products & Pricing"
            description="Specifications auto-fill from Product Master; adjust size, hardware, discount or GST per line."
            icon={Package}
            tone="copper"
            badge={
              <span className="inline-flex items-center gap-1.5 rounded-full bg-copper/10 px-2.5 py-1 text-[11px] font-semibold text-copper-dark ring-1 ring-copper/20">
                {lines.length} {lines.length === 1 ? "line" : "lines"} · {num(totalQty)} units
              </span>
            }
          >
            <LineEditor lines={lines} onChange={setLines} priced data={data} masters={masters} customerId={party.customerId} />
          </StepCard>

          {/* Step 03: Charges, Terms & Notes (Sleek Expandable Card) */}
          <Card className="relative animate-rise overflow-hidden border-line/90 bg-white shadow-card transition-shadow duration-200 hover:shadow-[0_10px_28px_-16px_rgb(19_29_38_/_0.18)]">
            <span className="absolute inset-x-0 top-0 h-[3px] bg-linear-to-r from-amber to-[#e3b165]" />
            <button
              type="button"
              aria-expanded={termsOpen}
              onClick={() => setTermsOpen((v) => !v)}
              className="flex w-full items-center justify-between gap-3 bg-canvas/35 px-5 py-3.5 text-left transition-colors hover:bg-canvas/70"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-amber/15 text-[#8a5b1d] ring-1 ring-amber/25">
                  <ReceiptIndianRupee className="size-4" />
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-amber/15 px-1.5 py-0.5 font-mono text-[10px] font-bold tracking-wider text-[#8a5b1d]">
                      03
                    </span>
                    <h2 className="text-[14.5px] font-bold tracking-tight text-charcoal">Charges, Terms &amp; Notes</h2>
                    <span className="hidden rounded-full bg-canvas px-2 py-0.5 text-[10px] font-medium text-muted ring-1 ring-line sm:inline">
                      Optional
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-muted">
                    {termsSummary || "Add delivery/extra charges, payment terms, drawing reference or notes."}
                  </p>
                </div>
              </div>
              <ChevronDown className={cn("size-4 shrink-0 text-muted transition-transform duration-200", termsOpen && "rotate-180")} />
            </button>

            {termsOpen && (
              <div className="animate-rise space-y-4 border-t border-line/70 p-5">
                <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                  <TextField label="Additional charges (₹)" value={head.additionalCharges} onChange={set("additionalCharges")} placeholder="0.00" />
                  <TextField label="Delivery charges (₹)" value={head.deliveryCharges} onChange={set("deliveryCharges")} placeholder="0.00" hint="Added after GST" />
                  <SelectField
                    label="Payment terms"
                    value={paymentTerms || NONE}
                    onChange={(value) => set("paymentTerms")(value === NONE ? "" : value)}
                    options={[{ value: NONE, label: "Not stated" }, ...toOptions([...new Set([...PAYMENT_TERMS, ...(paymentTerms ? [paymentTerms] : [])])])]}
                  />
                  <TextField label="Delivery terms" value={head.deliveryTerms} onChange={set("deliveryTerms")} placeholder="e.g. Ex-works, transport extra" />
                  <TextField label="Drawing reference" value={head.drawingReference} onChange={set("drawingReference")} placeholder="Optional" />
                </div>
                <Field label="Internal / customer notes">
                  {(id) => <Textarea id={id} rows={2} value={head.notes} onChange={(e) => set("notes")(e.target.value)} placeholder="Lead time, site conditions, special instructions…" />}
                </Field>
              </div>
            )}
          </Card>
        </div>

        {/* Right Sticky Live Summary Rail */}
        <aside className="space-y-4 xl:sticky xl:top-4">
          <Card className="animate-rise overflow-hidden border-line/90 bg-white shadow-[0_14px_34px_-18px_rgb(19_29_38_/_0.26)]">
            {/* Dark Executive Header */}
            <div className="relative bg-linear-to-br from-charcoal via-[#1b2733] to-[#223140] px-5 py-4 text-white">
              <span className="absolute inset-x-0 top-0 h-[3px] bg-linear-to-r from-copper via-copper-light to-amber" />
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-copper-light">
                    Live {kind === "quotation" ? "Quotation" : "Order"} Summary
                  </p>
                  <p className="mt-1 text-[13px] font-semibold text-white/95">
                    {customer ? customer.name : "No customer selected yet"}
                  </p>
                  {site && (
                    <p className="mt-0.5 flex items-center gap-1 text-[11px] text-white/65">
                      <MapPin className="size-3 shrink-0" /> {site.label}{site.city ? `, ${site.city}` : ""}
                    </p>
                  )}
                </div>
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-white/10 text-copper-light ring-1 ring-white/15">
                  <Sparkles className="size-4" />
                </span>
              </div>

              {/* Hero Grand Total Readout */}
              <div className="mt-4 rounded-xl bg-white/[0.07] px-3.5 py-3 ring-1 ring-white/10">
                <div className="flex items-center justify-between text-[10.5px] uppercase tracking-wider text-white/65">
                  <span>Grand Total</span>
                  <span>{interState ? "IGST" : "CGST + SGST"}</span>
                </div>
                <p className="mt-1 text-[1.65rem] font-bold leading-none tabular-nums tracking-tight text-white">
                  {rupees(totals.grandTotal)}
                </p>
                {totals.grandTotal > 0 && (
                  <p className="mt-1.5 text-[10.5px] leading-snug text-white/65">
                    {amountInWords(totals.grandTotal)}
                  </p>
                )}
              </div>
            </div>

            {/* Accounting Breakdown */}
            <div className="space-y-4 p-5">
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-lg bg-canvas/70 px-2.5 py-2 text-center">
                  <p className="text-[10px] font-medium text-muted">Products</p>
                  <p className="mt-0.5 text-sm font-bold tabular-nums text-charcoal">{lines.length}</p>
                </div>
                <div className="rounded-lg bg-canvas/70 px-2.5 py-2 text-center">
                  <p className="text-[10px] font-medium text-muted">Total Qty</p>
                  <p className="mt-0.5 text-sm font-bold tabular-nums text-charcoal">{num(totalQty)}</p>
                </div>
                <div className="rounded-lg bg-canvas/70 px-2.5 py-2 text-center">
                  <p className="text-[10px] font-medium text-muted">GST</p>
                  <p className="mt-0.5 text-sm font-bold tabular-nums text-charcoal">{rupees(totals.gst)}</p>
                </div>
              </div>

              <dl className="divide-y divide-line/65 border-y border-line/70 text-[12.5px]">
                {summaryRows
                  .filter(([, , hidden]) => !hidden)
                  .map(([label, value]) => (
                    <div key={label} className="flex items-center justify-between gap-3 py-2">
                      <dt className="text-muted">{label}</dt>
                      <dd className={cn("font-semibold tabular-nums", value < 0 ? "text-[#2b684d]" : "text-charcoal")}>
                        {value < 0 ? `− ${rupees(-value)}` : rupees(value)}
                      </dd>
                    </div>
                  ))}
              </dl>

              {/* Readiness Checklist */}
              <div className="space-y-1.5 rounded-xl bg-canvas/55 px-3.5 py-3">
                <p className="text-[10px] font-bold uppercase tracking-widest text-muted">Checklist</p>
                {[
                  { ok: readyCustomer, text: "Customer selected" },
                  { ok: readyDate, text: kind === "quotation" ? "Quotation & validity dates set" : "Order & delivery dates set" },
                  { ok: readyLines, text: "Product, qty & GST rate filled" },
                ].map((item) => (
                  <p key={item.text} className={cn("flex items-center gap-2 text-xs", item.ok ? "font-medium text-[#2b684d]" : "text-muted")}>
                    {item.ok ? <CheckCircle2 className="size-3.5 shrink-0 text-success" /> : <Circle className="size-3.5 shrink-0 text-slate-300" />}
                    {item.text}
                  </p>
                ))}
              </div>

              {/* Desktop Action Buttons (zero overlapping footer!) */}
              <div className="hidden space-y-2 xl:block">
                {kind === "quotation" ? (
                  <>
                    <Button
                      className="h-10 w-full gap-2 shadow-copper transition-transform active:scale-[0.99]"
                      disabled={busy !== ""}
                      onClick={() => void saveQuote(true)}
                    >
                      <Eye className="size-4" /> Save &amp; Preview PDF
                    </Button>
                    <Button
                      variant="outline"
                      className="h-9.5 w-full gap-2"
                      disabled={busy !== ""}
                      onClick={() => void saveQuote(false)}
                    >
                      <Save className="size-4" /> Save as Draft
                    </Button>
                  </>
                ) : (
                  <>
                    <Button
                      className="h-10 w-full gap-2 shadow-copper transition-transform active:scale-[0.99]"
                      disabled={busy !== ""}
                      onClick={() => void saveOrder(true)}
                    >
                      <ClipboardCheck className="size-4" /> Confirm Order
                    </Button>
                    <Button
                      variant="outline"
                      className="h-9.5 w-full gap-2"
                      disabled={busy !== ""}
                      onClick={() => void saveOrder(false)}
                    >
                      <Save className="size-4" /> Save as Draft
                    </Button>
                  </>
                )}
                <Button asChild variant="ghost" className="h-8.5 w-full text-xs text-muted hover:text-charcoal">
                  <Link href={cancelHref}>Cancel &amp; go back</Link>
                </Button>
              </div>
            </div>
          </Card>
        </aside>
      </div>

      {/* Mobile/Tablet Floating Action Bar */}
      <div className="fixed inset-x-0 bottom-0 z-20 flex flex-wrap items-center justify-between gap-3 border-t border-line bg-white/95 px-4 py-3 shadow-[0_-8px_24px_-12px_rgb(19_29_38_/_0.22)] backdrop-blur-md xl:hidden">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">Grand Total</p>
          <p className="text-base font-bold tabular-nums text-charcoal">{rupees(totals.grandTotal)}</p>
        </div>
        <div className="flex items-center gap-2">
          <Button asChild variant="ghost" size="sm">
            <Link href={cancelHref}>Cancel</Link>
          </Button>
          {kind === "quotation" ? (
            <>
              <Button variant="outline" size="sm" disabled={busy !== ""} onClick={() => void saveQuote(false)}>
                <Save className="size-3.5" /> Draft
              </Button>
              <Button size="sm" className="shadow-copper" disabled={busy !== ""} onClick={() => void saveQuote(true)}>
                <Eye className="size-3.5" /> Save &amp; Preview
              </Button>
            </>
          ) : (
            <>
              <Button variant="outline" size="sm" disabled={busy !== ""} onClick={() => void saveOrder(false)}>
                <Save className="size-3.5" /> Draft
              </Button>
              <Button size="sm" className="shadow-copper" disabled={busy !== ""} onClick={() => void saveOrder(true)}>
                <ClipboardCheck className="size-3.5" /> Confirm Order
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function Screen({ erp, kind }: { erp: Erp; kind: Kind }) {
  const router = useRouter();
  const params = useSearchParams();
  const { round: formRound, next } = useFormRound();
  const id = params.get("id") ?? "";
  const enquiryId = params.get("enquiry") ?? "";
  const list: (Quotation | SalesOrder)[] = kind === "quotation" ? erp.data.quotations : erp.data.salesOrders;
  const existing = id ? list.find((d) => d.id === id) : undefined;
  const enquiry = !existing && enquiryId ? erp.data.enquiries.find((e) => e.id === enquiryId) : undefined;
  const back = `${BASE}/${kind === "quotation" ? "quotations" : "orders"}`;

  if (id && !existing) return <NotFound back={back} label="Back to the list" />;
  if (existing && existing.status !== "draft") {
    return (
      <NotFound
        back={kind === "quotation" ? paths.quotation(existing.id) : paths.order(existing.id)}
        label={`Open ${existing.number}`}
        title="This document can no longer be edited"
        note={kind === "quotation" ? "Revise it to make a new version." : "A confirmed order keeps what was agreed."}
      />
    );
  }
  return (
    <Editor
      key={`${id}|${enquiryId}|${formRound}`}
      erp={erp}
      kind={kind}
      existing={existing}
      enquiry={enquiry}
      onSaved={(href) => {
        router.push(href);
        next();
      }}
    />
  );
}

export const QuotationEditor = () => <ErpGate>{(erp) => <Screen erp={erp} kind="quotation" />}</ErpGate>;
export const SalesOrderEditor = () => <ErpGate>{(erp) => <Screen erp={erp} kind="order" />}</ErpGate>;
