"use client";

/* Classic real-world printable GST tax invoice, payment receipt and customer statement. */
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, Printer } from "lucide-react";
import { ErpGate, NotFound, num, rupees, type Erp } from "@/components/ops/kit";
import { specText } from "@/components/sales/common";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/format";
import { AGE_BUCKETS, customerAccounts, invoiceBalance, markInvoicePrinted, modeLabel, totalsOf, withBlanksFilled } from "@/operations/billing";
import { amountInWords, stateWithCode } from "@/operations/billing-tax";
import { einvoiceRecord, ewayRecord } from "@/operations/compliance";
import { run } from "@/operations/store";
import type { SalesInvoice } from "@/types/billing";
import { paths, todayDate } from "./common";

const COPIES = ["Original for Recipient", "Duplicate for Transporter", "Triplicate for Supplier"];

const company = (data: Erp["data"]) => ({
  name: data.settings.legalName || data.settings.companyName,
  address: [data.settings.companyAddress, data.settings.companyCity, data.settings.companyPincode].filter(Boolean).join(", "),
  city: data.settings.companyCity || "",
  state: data.settings.companyState ? stateWithCode(data.settings.companyState) : "",
  gstin: data.settings.companyGstin || "",
});

/** Shared screen-only toolbar + pure white classic paper sheet wrapper. */
function PaperLayout({
  title,
  copyLabel,
  stamp,
  notice,
  backLabel,
  docBadge,
  footerNote,
  onBack,
  onPrint,
  extraControls,
  children,
}: {
  title: string;
  copyLabel?: string;
  stamp?: string;
  notice?: string;
  backLabel: string;
  docBadge: string;
  footerNote: string;
  onBack: () => void;
  onPrint?: () => void;
  extraControls?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto max-w-[210mm] space-y-4 pb-8 print:max-w-none print:space-y-0 print:pb-0">
      {/* Screen-only toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-white px-4 py-2.5 shadow-card print:hidden">
        <div className="flex items-center gap-2.5">
          <Button variant="outline" size="sm" onClick={onBack}>
            <ArrowLeft className="size-3.5" /> {backLabel}
          </Button>
          <span className="hidden rounded border border-line bg-canvas px-2 py-0.5 font-mono text-xs font-semibold text-charcoal sm:inline">
            {docBadge}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {extraControls}
          <Button onClick={onPrint ?? (() => window.print())} size="sm" className="gap-1.5">
            <Printer className="size-4" /> Print / Save PDF
          </Button>
        </div>
      </div>

      {/* Pure White Commercial Bill Sheet */}
      <article className="bg-white p-5 text-neutral-900 shadow-[0_10px_30px_-14px_rgb(0_0_0_/_0.18)] ring-1 ring-neutral-300/80 sm:p-8 print:p-0 print:shadow-none print:ring-0">
        {/* Top Title Strip */}
        <div className="mb-1.5 flex items-end justify-between gap-3">
          <h1 className="text-[14px] font-bold uppercase tracking-[0.14em] text-neutral-900">{title}</h1>
          <div className="flex items-center gap-2 text-[10px]">
            {stamp && (
              <span className="border border-neutral-700 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-neutral-800">
                {stamp}
              </span>
            )}
            {copyLabel && <span className="italic text-neutral-600">{copyLabel}</span>}
          </div>
        </div>

        {/* Single Continuous Ruled Border Frame — Zero Blue Boxes, Zero Rounded Cards */}
        <div className="border border-neutral-800 bg-white">
          {notice && (
            <div className="border-b border-neutral-800 bg-neutral-100 px-3 py-1.5 text-[10.5px] font-semibold text-neutral-900 [print-color-adjust:exact]">
              {notice}
            </div>
          )}
          {children}
        </div>

        <p className="mt-2 text-center text-[9.5px] text-neutral-500">{footerNote}</p>
      </article>
    </div>
  );
}

/** Classic Letterhead + Flush Key-Value Meta Table. */
function BillHeader({
  seller,
  metaRows,
}: {
  seller: ReturnType<typeof company>;
  metaRows: [string, React.ReactNode][];
}) {
  return (
    <header className="grid border-b border-neutral-800 sm:grid-cols-[1.25fr_1fr]">
      <div className="flex items-start gap-3 p-4">
        <div className="grid size-10 shrink-0 place-items-center border border-neutral-800 text-neutral-900">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <rect x="4" y="3" width="16" height="18" rx="0.5" />
            <path d="M8 3v18M12 12h.01" strokeLinecap="round" />
          </svg>
        </div>
        <div className="min-w-0 text-[11px] leading-snug">
          <p className="text-[17px] font-bold tracking-tight text-neutral-950">{seller.name}</p>
          <p className="text-neutral-600">Steel Doors &amp; Rolling Shutters Manufacturer</p>
          {seller.address && <p className="mt-1 text-neutral-700">{seller.address}</p>}
          {seller.state && <p className="text-neutral-700">State: {seller.state}</p>}
          {seller.gstin && (
            <p className="mt-0.5 font-mono text-[10.5px] font-bold text-neutral-950">GSTIN/UIN: {seller.gstin}</p>
          )}
        </div>
      </div>

      <div className="border-t border-neutral-800 sm:border-l sm:border-t-0">
        <table className="w-full border-collapse text-[10.5px]">
          <tbody>
            {metaRows.map(([label, value], i) => (
              <tr key={label} className={i > 0 ? "border-t border-neutral-300" : ""}>
                <th className="w-[42%] border-r border-neutral-300 bg-neutral-50 px-2.5 py-1 text-left text-[9.5px] font-semibold uppercase tracking-wide text-neutral-600 [print-color-adjust:exact]">
                  {label}
                </th>
                <td className={`px-2.5 py-1 text-neutral-950 ${i === 0 ? "font-mono text-[11.5px] font-bold" : "font-semibold"}`}>
                  {value}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </header>
  );
}

/* ====================== 1. GST Tax Invoice ====================== */

function InvoiceDocument({ erp: { data, masters }, invoice: stored }: { erp: Erp; invoice: SalesInvoice }) {
  const router = useRouter();
  const [copy, setCopy] = useState(COPIES[0]);
  const invoice = withBlanksFilled(data, masters, stored);
  const { seller: rawSeller, bank } = invoice;
  const seller = {
    name: rawSeller.legalName || rawSeller.name,
    address: [rawSeller.address, rawSeller.city, rawSeller.pincode].filter(Boolean).join(", "),
    city: rawSeller.city || "",
    state: rawSeller.state ? stateWithCode(rawSeller.state) : "",
    gstin: rawSeller.gstin || "",
  };
  const totals = totalsOf(invoice);
  const draft = invoice.status !== "confirmed";
  const order = data.salesOrders.find((o) => o.id === invoice.refs[0]?.salesOrderId);
  const irn = einvoiceRecord(data, invoice.id)?.response;
  const eway = ewayRecord(data, invoice.id, invoice.refs[0]?.dispatchId ?? "")?.response;
  const taxHead = invoice.interState ? ["IGST"] : ["CGST", "SGST"];
  const docNo = invoice.invoiceNumber || `Draft ${invoice.number}`;
  const notice =
    invoice.status === "cancelled"
      ? "CANCELLED — This document is not a valid tax invoice."
      : invoice.status === "draft"
        ? "DRAFT FOR CHECKING — This is not a valid tax invoice."
        : !seller.gstin
          ? "Company GSTIN is not configured. Add it in Settings before issuing as a GST tax invoice."
          : undefined;

  const print = () => {
    window.print();
    if (!draft) void run((d, ctx) => markInvoicePrinted(d, invoice.id, ctx), "");
  };

  const metaRows: [string, React.ReactNode][] = (
    [
      ["Invoice No.", docNo],
      ["Invoice Date", formatDate(invoice.date)],
      invoice.dueDate ? ["Due Date", formatDate(invoice.dueDate)] : null,
      invoice.siteState ? ["Place of Supply", stateWithCode(invoice.siteState)] : null,
      ["Reverse Charge", invoice.reverseCharge ? "Yes" : "No"],
      invoice.refs.length > 0 ? ["Sales Order", [...new Set(invoice.refs.map((r) => r.salesOrderNumber))].join(", ")] : null,
      order ? ["Order Date", formatDate(order.date)] : null,
      invoice.refs.length > 0 ? ["Delivery Challan", invoice.refs.map((r) => r.challanNumber).join(", ")] : null,
      invoice.customerPo ? ["Customer PO", invoice.customerPo] : null,
      invoice.projectName ? ["Project", invoice.projectName] : null,
      eway?.ewayBillNumber ? ["E-Way Bill No.", eway.ewayBillNumber] : null,
    ].filter(Boolean) as [string, React.ReactNode][]
  );

  const ledgerRows: [string, number, boolean][] = [
    ["Subtotal", totals.subtotal, true],
    ["Discount", -totals.discount, totals.discount > 0],
    ["Other Charges", totals.otherCharges, totals.otherCharges > 0],
    ["Taxable Value", totals.taxable, true],
    ["CGST", totals.cgst, !invoice.interState],
    ["SGST", totals.sgst, !invoice.interState],
    ["IGST", totals.igst, invoice.interState],
    ["Round Off", totals.roundOff, totals.roundOff !== 0],
  ];

  const colCount = invoice.interState ? 9 : 10;

  return (
    <PaperLayout
      title="Tax Invoice"
      copyLabel={copy}
      stamp={draft ? invoice.status : undefined}
      notice={notice}
      backLabel={`Back to ${invoice.invoiceNumber || invoice.number}`}
      docBadge={docNo}
      footerNote={`${seller.city ? `Subject to ${seller.city} jurisdiction · ` : ""}This is a computer-generated invoice.`}
      onBack={() => router.push(paths.view(invoice.id))}
      onPrint={print}
      extraControls={
        <label className="flex items-center gap-2 text-xs text-muted">
          <span className="hidden sm:inline">Copy</span>
          <select
            className="h-8 rounded-lg border border-line bg-white px-2 text-xs font-medium text-ink focus:border-copper focus:outline-none"
            value={copy}
            onChange={(e) => setCopy(e.target.value)}
          >
            {COPIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
      }
    >
      {/* 1. Letterhead & Invoice Meta Grid */}
      <BillHeader seller={seller} metaRows={metaRows} />

      {/* Optional E-Invoice IRN Strip */}
      {irn?.irn && (
        <div className="grid gap-1 border-b border-neutral-800 bg-neutral-50 px-3.5 py-2 text-[10px] sm:grid-cols-[1.6fr_0.7fr_0.7fr] [print-color-adjust:exact]">
          <p className="break-all">
            <span className="font-bold uppercase tracking-wide text-neutral-600">IRN: </span>
            <span className="font-mono font-semibold text-neutral-900">{irn.irn}</span>
          </p>
          <p>
            <span className="font-bold uppercase tracking-wide text-neutral-600">Ack No.: </span>
            <span className="font-mono font-semibold text-neutral-900">{irn.ackNumber}</span>
          </p>
          <p>
            <span className="font-bold uppercase tracking-wide text-neutral-600">Ack Date: </span>
            <span className="font-semibold text-neutral-900">{irn.ackDate}</span>
          </p>
        </div>
      )}

      {/* 2. Bill To | Ship To — Flush 2-Column Split */}
      <section className="grid border-b border-neutral-800 sm:grid-cols-2">
        <div className="p-3.5 text-[11px] leading-relaxed sm:border-r sm:border-neutral-800">
          <p className="text-[9px] font-bold uppercase tracking-widest text-neutral-500">Buyer (Bill To)</p>
          <p className="mt-1 text-[12.5px] font-bold text-neutral-950">{invoice.customerName}</p>
          {invoice.billingAddress && <p className="text-neutral-700">{invoice.billingAddress}</p>}
          {(invoice.contactPerson || invoice.mobile) && (
            <p className="mt-0.5 text-neutral-700">
              Attn: {[invoice.contactPerson, invoice.mobile].filter(Boolean).join(" · ")}
            </p>
          )}
          <p className="mt-0.5 font-mono text-[10.5px] font-semibold text-neutral-900">
            GSTIN/UIN: {invoice.gstin || "Unregistered"}
          </p>
        </div>

        <div className="border-t border-neutral-800 p-3.5 text-[11px] leading-relaxed sm:border-t-0">
          <p className="text-[9px] font-bold uppercase tracking-widest text-neutral-500">Consignee (Ship To)</p>
          {invoice.siteName && <p className="mt-1 text-[12px] font-bold text-neutral-950">{invoice.siteName}</p>}
          <p className="text-neutral-700">{invoice.siteAddress || invoice.billingAddress || "—"}</p>
          {invoice.siteState && <p className="mt-0.5 text-neutral-700">State: {stateWithCode(invoice.siteState)}</p>}
        </div>
      </section>

      {/* 3. Continuous Ruled Line-Items Table (Neutral Header — No Blue Boxes) */}
      <section className="overflow-x-auto">
        <table className="w-full border-collapse text-[10.5px]">
          <thead>
            <tr className="border-b border-neutral-800 bg-neutral-100 text-[9px] font-bold uppercase tracking-wider text-neutral-900 [print-color-adjust:exact]">
              <th className="w-8 border-r border-neutral-300 px-1.5 py-2 text-center">#</th>
              <th className="border-r border-neutral-300 px-2.5 py-2 text-left">Description of Goods</th>
              <th className="w-16 border-r border-neutral-300 px-1.5 py-2 text-center">HSN/SAC</th>
              <th className="w-14 border-r border-neutral-300 px-2 py-2 text-right">Qty</th>
              <th className="w-12 border-r border-neutral-300 px-1.5 py-2 text-center">Unit</th>
              <th className="w-20 border-r border-neutral-300 px-2 py-2 text-right">Rate</th>
              <th className="w-22 border-r border-neutral-300 px-2 py-2 text-right">Taxable</th>
              <th className="w-12 border-r border-neutral-300 px-1.5 py-2 text-right">GST</th>
              {taxHead.map((h) => (
                <th key={h} className="w-20 border-r border-neutral-300 px-2 py-2 text-right">
                  {h}
                </th>
              ))}
              <th className="w-22 px-2.5 py-2 text-right">Total</th>
            </tr>
          </thead>
          <tbody>
            {invoice.lines.map((line, i) => {
              const row = totals.rows[i];
              return (
                <tr key={line.id} className="break-inside-avoid border-b border-neutral-300">
                  <td className="border-r border-neutral-300 px-1.5 py-2.5 text-center align-top tabular-nums text-neutral-600">
                    {i + 1}
                  </td>
                  <td className="border-r border-neutral-300 px-2.5 py-2.5 align-top">
                    <p className="font-bold text-neutral-950">{line.productName}</p>
                    <p className="mt-0.5 text-[9.5px] leading-relaxed text-neutral-600">
                      {[line.productCode, specText(line.specs)].filter(Boolean).join(" · ")}
                    </p>
                  </td>
                  <td className="whitespace-nowrap border-r border-neutral-300 px-1.5 py-2.5 text-center align-top font-mono text-[10px] text-neutral-700">
                    {line.hsnCode || "—"}
                  </td>
                  <td className="whitespace-nowrap border-r border-neutral-300 px-2 py-2.5 text-right align-top font-semibold tabular-nums">
                    {num(line.quantity)}
                  </td>
                  <td className="whitespace-nowrap border-r border-neutral-300 px-1.5 py-2.5 text-center align-top text-neutral-600">
                    {line.unit}
                  </td>
                  <td className="whitespace-nowrap border-r border-neutral-300 px-2 py-2.5 text-right align-top tabular-nums">
                    {rupees(line.unitPrice)}
                    {line.discountPercent > 0 && (
                      <span className="block text-[9px] text-neutral-500">−{line.discountPercent}%</span>
                    )}
                  </td>
                  <td className="whitespace-nowrap border-r border-neutral-300 px-2 py-2.5 text-right align-top tabular-nums">
                    {rupees(row.taxable)}
                  </td>
                  <td className="whitespace-nowrap border-r border-neutral-300 px-1.5 py-2.5 text-right align-top tabular-nums text-neutral-700">
                    {line.gstRate}%
                  </td>
                  {(invoice.interState ? [row.igst] : [row.cgst, row.sgst]).map((v, n) => (
                    <td key={n} className="whitespace-nowrap border-r border-neutral-300 px-2 py-2.5 text-right align-top tabular-nums">
                      {rupees(v)}
                    </td>
                  ))}
                  <td className="whitespace-nowrap px-2.5 py-2.5 text-right align-top font-bold tabular-nums text-neutral-950">
                    {rupees(row.total)}
                  </td>
                </tr>
              );
            })}

            {totals.otherCharges > 0 && (
              <tr className="border-b border-neutral-300">
                <td className="border-r border-neutral-300 px-1.5 py-2" />
                <td colSpan={5} className="border-r border-neutral-300 px-2.5 py-2 text-neutral-700">
                  Delivery and other charges
                </td>
                <td className="whitespace-nowrap border-r border-neutral-300 px-2 py-2 text-right tabular-nums">
                  {rupees(totals.otherCharges)}
                </td>
                <td className="whitespace-nowrap border-r border-neutral-300 px-1.5 py-2 text-right tabular-nums text-neutral-700">
                  {totals.chargesRate}%
                </td>
                {(invoice.interState ? [totals.charges.igst] : [totals.charges.cgst, totals.charges.sgst]).map((v, n) => (
                  <td key={n} className="whitespace-nowrap border-r border-neutral-300 px-2 py-2 text-right tabular-nums">
                    {rupees(v)}
                  </td>
                ))}
                <td className="whitespace-nowrap px-2.5 py-2 text-right font-semibold tabular-nums">
                  {rupees(totals.charges.total)}
                </td>
              </tr>
            )}

            {/* Vertical filler for balanced real-world printed bill appearance */}
            {invoice.lines.length < 3 && (
              <tr aria-hidden="true" className="border-b border-neutral-800">
                {Array.from({ length: colCount }, (_, idx) => (
                  <td key={idx} className={`h-14 ${idx < colCount - 1 ? "border-r border-neutral-300" : ""}`} />
                ))}
              </tr>
            )}
          </tbody>
        </table>
      </section>

      {/* 4. Attached Split Footer: Words + Bank + Terms | Accounting Ledger */}
      <section className="grid break-inside-avoid border-b border-neutral-800 sm:grid-cols-[1.4fr_1fr]">
        <div className="flex flex-col divide-y divide-neutral-300 sm:border-r sm:border-neutral-800">
          <div className="px-3.5 py-2.5">
            <p className="text-[9px] font-bold uppercase tracking-widest text-neutral-500">
              Amount Chargeable (in words)
            </p>
            <p className="mt-0.5 text-[11px] font-bold text-neutral-950">{amountInWords(totals.grandTotal)}</p>
            {totals.gst > 0 && (
              <p className="mt-1 text-[10px] text-neutral-700">
                <span className="font-semibold">Tax Amount:</span> {amountInWords(totals.gst)}
              </p>
            )}
            {invoice.paymentTerms && (
              <p className="mt-1 text-[10px] text-neutral-600">Payment terms: {invoice.paymentTerms}</p>
            )}
            {invoice.reverseCharge && (
              <p className="mt-0.5 text-[10px] font-medium text-neutral-700">
                Tax on this supply is payable by the recipient under reverse charge.
              </p>
            )}
          </div>

          {bank.accountNumber && (
            <div className="px-3.5 py-2.5 text-[10px]">
              <p className="text-[9px] font-bold uppercase tracking-widest text-neutral-500">
                Company&apos;s Bank Details
              </p>
              <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
                {bank.bankName && (
                  <>
                    <dt className="text-neutral-500">Bank</dt>
                    <dd className="font-semibold text-neutral-900">{[bank.bankName, bank.branch].filter(Boolean).join(", ")}</dd>
                  </>
                )}
                {bank.accountName && (
                  <>
                    <dt className="text-neutral-500">A/C Name</dt>
                    <dd className="font-semibold text-neutral-900">{bank.accountName}</dd>
                  </>
                )}
                <dt className="text-neutral-500">A/C No.</dt>
                <dd className="font-mono font-bold text-neutral-950">{bank.accountNumber}</dd>
                {bank.ifsc && (
                  <>
                    <dt className="text-neutral-500">IFSC</dt>
                    <dd className="font-mono font-bold text-neutral-950">{bank.ifsc}</dd>
                  </>
                )}
              </dl>
            </div>
          )}

          {(invoice.terms || invoice.notes) && (
            <div className="px-3.5 py-2.5 text-[10px] leading-relaxed">
              <p className="text-[9px] font-bold uppercase tracking-widest text-neutral-500">
                Terms &amp; Conditions
              </p>
              {invoice.terms && <p className="mt-0.5 text-neutral-700">{invoice.terms}</p>}
              {invoice.notes && <p className="mt-0.5 text-neutral-600">{invoice.notes}</p>}
            </div>
          )}
        </div>

        {/* Flush Ledger Totals */}
        <div className="flex flex-col justify-between border-t border-neutral-800 sm:border-t-0">
          <table className="w-full border-collapse text-[11px]">
            <tbody>
              {ledgerRows
                .filter(([, , shown]) => shown)
                .map(([label, value], i) => (
                  <tr key={label} className={i > 0 ? "border-t border-neutral-200" : ""}>
                    <td className="px-3.5 py-1.5 text-neutral-700">{label}</td>
                    <td className="whitespace-nowrap px-3.5 py-1.5 text-right font-semibold tabular-nums text-neutral-950">
                      {value < 0 ? `− ${rupees(-value)}` : rupees(value)}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>

          <div className="mt-auto flex items-center justify-between gap-4 border-t-2 border-neutral-900 bg-neutral-100 px-3.5 py-2.5 text-neutral-950 [print-color-adjust:exact]">
            <span className="text-[11px] font-bold uppercase tracking-wider">Grand Total</span>
            <span className="text-[16px] font-bold tabular-nums">{rupees(totals.grandTotal)}</span>
          </div>
        </div>
      </section>

      {/* 5. Attached HSN / SAC Tax Summary Sub-Table */}
      <section className="overflow-x-auto break-inside-avoid border-b border-neutral-800">
        <table className="w-full border-collapse text-[10px]">
          <thead>
            <tr className="border-b border-neutral-300 bg-neutral-100 text-[9px] font-bold uppercase tracking-wider text-neutral-700 [print-color-adjust:exact]">
              <th className="border-r border-neutral-300 px-2.5 py-1.5 text-left">HSN/SAC</th>
              <th className="border-r border-neutral-300 px-2 py-1.5 text-right">Taxable Value</th>
              <th className="border-r border-neutral-300 px-2 py-1.5 text-right">GST Rate</th>
              {taxHead.map((h) => (
                <th key={h} className="border-r border-neutral-300 px-2 py-1.5 text-right">
                  {h}
                </th>
              ))}
              <th className="px-2.5 py-1.5 text-right">Total Tax</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-200 tabular-nums">
            {totals.hsnSummary.map((row) => (
              <tr key={`${row.hsnCode}-${row.rate}`}>
                <td className="border-r border-neutral-300 px-2.5 py-1.5 font-mono font-semibold text-neutral-900">
                  {row.hsnCode || "—"}
                </td>
                <td className="border-r border-neutral-300 px-2 py-1.5 text-right">{rupees(row.taxable)}</td>
                <td className="border-r border-neutral-300 px-2 py-1.5 text-right">{row.rate}%</td>
                {(invoice.interState ? [row.igst] : [row.cgst, row.sgst]).map((v, n) => (
                  <td key={n} className="border-r border-neutral-300 px-2 py-1.5 text-right">
                    {rupees(v)}
                  </td>
                ))}
                <td className="px-2.5 py-1.5 text-right font-semibold text-neutral-950">{rupees(row.gst)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {/* 6. Attached Dual Signature Block */}
      <footer className="grid break-inside-avoid text-[10.5px] sm:grid-cols-2">
        <div className="flex flex-col justify-between p-3.5 sm:border-r sm:border-neutral-800">
          <p className="text-[9px] font-bold uppercase tracking-wider text-neutral-500">
            Receiver&apos;s Signature &amp; Stamp
          </p>
          <div className="h-14" />
          <div className="flex items-end justify-between border-t border-neutral-300 pt-1">
            <span className="font-semibold text-neutral-900">{invoice.customerName}</span>
            <span className="text-[9.5px] text-neutral-500">Authorised Receiver</span>
          </div>
        </div>

        <div className="flex flex-col justify-between border-t border-neutral-800 p-3.5 text-right sm:border-t-0">
          <p className="text-[10.5px] font-bold text-neutral-950">For {seller.name}</p>
          <div className="h-14" />
          <div className="border-t border-neutral-300 pt-1">
            <span className="text-[9.5px] font-semibold uppercase tracking-wide text-neutral-600">
              Authorised Signatory
            </span>
          </div>
        </div>
      </footer>
    </PaperLayout>
  );
}

function InvoicePrintView(erp: Erp) {
  const id = useSearchParams().get("id");
  const invoice = erp.data.salesInvoices.find((i) => i.id === id);
  if (!invoice) return <NotFound back={paths.invoices} label="Back to invoices" />;
  return <InvoiceDocument key={invoice.id} erp={erp} invoice={invoice} />;
}

/* ====================== 2. Payment Receipt ====================== */

function ReceiptPrintView({ data }: Erp) {
  const router = useRouter();
  const id = useSearchParams().get("id");
  const payment = data.payments.find((p) => p.id === id);
  const invoice = payment && data.salesInvoices.find((i) => i.id === payment.invoiceId);
  if (!payment || !invoice) return <NotFound back={paths.payments} label="Back to payments" />;
  const balance = invoiceBalance(data, invoice, todayDate());
  const reversed = payment.status === "reversed";
  const seller = company(data);

  return (
    <PaperLayout
      title="Payment Receipt"
      copyLabel="Customer Copy"
      stamp={reversed ? "reversed" : undefined}
      notice={reversed ? `REVERSED: ${payment.reversalReason}. This receipt is no longer valid.` : undefined}
      backLabel={`Back to ${invoice.invoiceNumber}`}
      docBadge={payment.number}
      footerNote="This is a computer-generated payment receipt."
      onBack={() => router.push(paths.view(invoice.id))}
    >
      <BillHeader
        seller={seller}
        metaRows={[
          ["Receipt No.", payment.number],
          ["Receipt Date", formatDate(payment.date)],
          ["Payment Mode", modeLabel(payment.mode)],
          ...(payment.reference ? ([["Reference No.", payment.reference]] as [string, string][]) : []),
          ["Against Invoice", invoice.invoiceNumber],
          ["Invoice Date", formatDate(invoice.date)],
        ]}
      />

      <section className="grid border-b border-neutral-800 sm:grid-cols-[1.35fr_1fr]">
        <div className="flex flex-col divide-y divide-neutral-300 sm:border-r sm:border-neutral-800">
          <div className="p-3.5 text-[11px] leading-relaxed">
            <p className="text-[9px] font-bold uppercase tracking-widest text-neutral-500">Received With Thanks From</p>
            <p className="mt-1 text-[13px] font-bold text-neutral-950">{payment.customerName}</p>
            {invoice.billingAddress && <p className="text-neutral-700">{invoice.billingAddress}</p>}
            {invoice.gstin && <p className="mt-0.5 font-mono text-[10.5px] font-semibold">GSTIN/UIN: {invoice.gstin}</p>}
          </div>
          <div className="px-3.5 py-2.5 text-[11px]">
            <p className="text-[9px] font-bold uppercase tracking-widest text-neutral-500">Amount Received (in words)</p>
            <p className="mt-0.5 font-bold text-neutral-950">{amountInWords(payment.amount)}</p>
            {payment.mode === "cheque" && (
              <p className="mt-1 text-[10px] text-neutral-600">Subject to realisation of cheque.</p>
            )}
            {payment.remarks && <p className="mt-1 text-[10px] text-neutral-700">Remarks: {payment.remarks}</p>}
          </div>
        </div>

        <div className="flex flex-col justify-between border-t border-neutral-800 sm:border-t-0">
          <table className="w-full border-collapse text-[11px]">
            <tbody>
              <tr className="border-b border-neutral-200">
                <td className="px-3.5 py-2 text-neutral-700">Invoice Total</td>
                <td className="whitespace-nowrap px-3.5 py-2 text-right font-semibold tabular-nums">{rupees(balance.total)}</td>
              </tr>
              <tr className="border-b border-neutral-200">
                <td className="px-3.5 py-2 text-neutral-700">Received to Date</td>
                <td className="whitespace-nowrap px-3.5 py-2 text-right font-semibold tabular-nums">{rupees(balance.received)}</td>
              </tr>
              <tr>
                <td className="px-3.5 py-2 text-neutral-700">Balance Outstanding</td>
                <td className="whitespace-nowrap px-3.5 py-2 text-right font-semibold tabular-nums">{rupees(balance.outstanding)}</td>
              </tr>
            </tbody>
          </table>

          <div className="mt-auto flex items-center justify-between gap-4 border-t-2 border-neutral-900 bg-neutral-100 px-3.5 py-2.5 text-neutral-950 [print-color-adjust:exact]">
            <span className="text-[11px] font-bold uppercase tracking-wider">Amount Received</span>
            <span className="text-[16px] font-bold tabular-nums">{rupees(payment.amount)}</span>
          </div>
        </div>
      </section>

      <footer className="grid break-inside-avoid text-[10.5px] sm:grid-cols-2">
        <div className="flex flex-col justify-between p-3.5 sm:border-r sm:border-neutral-800">
          <p className="text-[9px] font-bold uppercase tracking-wider text-neutral-500">Payer&apos;s Signature</p>
          <div className="h-14" />
          <div className="border-t border-neutral-300 pt-1">
            <span className="font-semibold text-neutral-900">{payment.customerName}</span>
          </div>
        </div>
        <div className="flex flex-col justify-between border-t border-neutral-800 p-3.5 text-right sm:border-t-0">
          <p className="text-[10.5px] font-bold text-neutral-950">For {seller.name}</p>
          <div className="h-14" />
          <div className="border-t border-neutral-300 pt-1">
            <span className="text-[9.5px] font-semibold uppercase tracking-wide text-neutral-600">
              Authorised Signatory
            </span>
          </div>
        </div>
      </footer>
    </PaperLayout>
  );
}

/* ====================== 3. Customer Statement ====================== */

function StatementView({ data }: Erp) {
  const router = useRouter();
  const customerId = useSearchParams().get("customer");
  const today = todayDate();
  const account = customerAccounts(data, today).find((a) => a.customerId === customerId);
  if (!account) return <NotFound back={paths.payments} label="Back to payments" title="No invoices for this customer" />;
  const latest = account.rows.at(-1)!.invoice;
  const seller = company(data);
  const buckets = AGE_BUCKETS.filter((b) => b.key !== "undated" || account.ages.undated > 0);

  return (
    <PaperLayout
      title="Statement of Account"
      copyLabel="Customer Ledger"
      backLabel="Back to customer"
      docBadge={account.customerName}
      footerNote={`${seller.name} · Please report any discrepancy within 7 days.`}
      onBack={() => router.push(paths.customer(account.customerId))}
    >
      <BillHeader
        seller={seller}
        metaRows={[
          ["As On Date", formatDate(today)],
          ["Total Invoiced", rupees(account.invoiced)],
          ["Total Received", rupees(account.received)],
          ["Outstanding", rupees(account.outstanding)],
          ...(account.overdue > 0 ? ([["Overdue", rupees(account.overdue)]] as [string, string][]) : []),
        ]}
      />

      <section className="border-b border-neutral-800 p-3.5 text-[11px] leading-relaxed">
        <p className="text-[9px] font-bold uppercase tracking-widest text-neutral-500">Customer Account</p>
        <p className="mt-0.5 text-[13px] font-bold text-neutral-950">{account.customerName}</p>
        {latest.billingAddress && <p className="text-neutral-700">{latest.billingAddress}</p>}
        {latest.gstin && <p className="mt-0.5 font-mono text-[10.5px] font-semibold">GSTIN/UIN: {latest.gstin}</p>}
      </section>

      <section className="overflow-x-auto border-b border-neutral-800">
        <table className="w-full border-collapse text-[10.5px]">
          <thead>
            <tr className="border-b border-neutral-800 bg-neutral-100 text-[9px] font-bold uppercase tracking-wider text-neutral-900 [print-color-adjust:exact]">
              <th className="border-r border-neutral-300 px-2.5 py-2 text-left">Invoice No.</th>
              <th className="border-r border-neutral-300 px-2 py-2 text-left">Date</th>
              <th className="border-r border-neutral-300 px-2 py-2 text-left">Due Date</th>
              <th className="border-r border-neutral-300 px-2 py-2 text-right">Amount</th>
              <th className="border-r border-neutral-300 px-2 py-2 text-right">Received</th>
              <th className="border-r border-neutral-300 px-2 py-2 text-right">Outstanding</th>
              <th className="px-2 py-2 text-right">Days Overdue</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-300 tabular-nums">
            {account.rows.map((r) => (
              <tr key={r.invoice.id}>
                <td className="border-r border-neutral-300 px-2.5 py-2 font-mono font-semibold text-neutral-900">
                  {r.invoice.invoiceNumber}
                </td>
                <td className="border-r border-neutral-300 px-2 py-2">{formatDate(r.invoice.date)}</td>
                <td className="border-r border-neutral-300 px-2 py-2">{r.invoice.dueDate ? formatDate(r.invoice.dueDate) : "—"}</td>
                <td className="border-r border-neutral-300 px-2 py-2 text-right">{rupees(r.total)}</td>
                <td className="border-r border-neutral-300 px-2 py-2 text-right">{rupees(r.received)}</td>
                <td className="border-r border-neutral-300 px-2 py-2 text-right font-semibold">{rupees(r.outstanding)}</td>
                <td className="px-2 py-2 text-right">{r.daysOverdue || "—"}</td>
              </tr>
            ))}
            <tr className="border-t border-neutral-800 bg-neutral-100 font-bold text-neutral-950 [print-color-adjust:exact]">
              <td colSpan={3} className="border-r border-neutral-300 px-2.5 py-2 text-right text-[10px] uppercase tracking-wider">
                Total
              </td>
              <td className="border-r border-neutral-300 px-2 py-2 text-right">{rupees(account.invoiced)}</td>
              <td className="border-r border-neutral-300 px-2 py-2 text-right">{rupees(account.received)}</td>
              <td className="border-r border-neutral-300 px-2 py-2 text-right">{rupees(account.outstanding)}</td>
              <td className="px-2 py-2" />
            </tr>
          </tbody>
        </table>
      </section>

      {/* Ageing Breakdown Table */}
      <section className="overflow-x-auto border-b border-neutral-800">
        <div className="border-b border-neutral-300 bg-neutral-50 px-3.5 py-1 [print-color-adjust:exact]">
          <p className="text-[9px] font-bold uppercase tracking-widest text-neutral-600">Ageing Summary</p>
        </div>
        <table className="w-full border-collapse text-[10.5px] tabular-nums">
          <thead>
            <tr className="border-b border-neutral-300 text-[9px] font-semibold uppercase tracking-wide text-neutral-600">
              {buckets.map((b, i) => (
                <th key={b.key} className={`px-2.5 py-1.5 text-right ${i < buckets.length - 1 ? "border-r border-neutral-300" : ""}`}>
                  {b.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              {buckets.map((b, i) => (
                <td key={b.key} className={`px-2.5 py-1.5 text-right font-semibold text-neutral-900 ${i < buckets.length - 1 ? "border-r border-neutral-300" : ""}`}>
                  {rupees(account.ages[b.key])}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </section>

      <section className="grid break-inside-avoid text-[10.5px] sm:grid-cols-[1.4fr_1fr]">
        <div className="p-3.5 sm:border-r sm:border-neutral-800">
          <p className="text-[9px] font-bold uppercase tracking-widest text-neutral-500">Outstanding (in words)</p>
          <p className="mt-0.5 text-[11px] font-bold text-neutral-950">{amountInWords(account.outstanding)}</p>
        </div>
        <div className="flex flex-col justify-between border-t border-neutral-800 p-3.5 text-right sm:border-t-0">
          <p className="text-[10.5px] font-bold text-neutral-950">For {seller.name}</p>
          <div className="h-12" />
          <div className="border-t border-neutral-300 pt-1">
            <span className="text-[9.5px] font-semibold uppercase tracking-wide text-neutral-600">
              Authorised Signatory
            </span>
          </div>
        </div>
      </section>
    </PaperLayout>
  );
}

export const InvoicePrint = () => <ErpGate>{(erp) => <InvoicePrintView {...erp} />}</ErpGate>;
export const ReceiptPrint = () => <ErpGate>{(erp) => <ReceiptPrintView {...erp} />}</ErpGate>;
export const StatementPrint = () => <ErpGate>{(erp) => <StatementView {...erp} />}</ErpGate>;
