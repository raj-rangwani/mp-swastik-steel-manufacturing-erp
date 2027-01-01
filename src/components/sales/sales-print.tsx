"use client";

/* Classic commercial A4 printable Quotation and Sales Order Confirmation. */
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Printer } from "lucide-react";
import { ErpGate, NotFound, type Erp } from "@/components/ops/kit";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/format";
import { amountInWords, stateWithCode } from "@/operations/billing-tax";
import { round, sum } from "@/operations/core";
import { salesTotals } from "@/operations/fulfilment";
import { lineAmounts } from "@/operations/purchase";
import type { Quotation, SalesOrder } from "@/types/sales";
import { BASE, paths, specText } from "./common";

const inr = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtMoney = (v: number) => `₹${inr.format(v)}`;
const fmtQty = (v: number) => new Intl.NumberFormat("en-IN", { maximumFractionDigits: 3 }).format(v);

type TaxSummaryRow = { rate: number; taxable: number; cgst: number; sgst: number; igst: number; total: number };

function Sheet({ erp: { data, masters } }: { erp: Erp }) {
  const router = useRouter();
  const params = useSearchParams();
  const isOrder = params.get("type") === "order";
  const id = params.get("id");
  const doc: Quotation | SalesOrder | undefined = isOrder
    ? data.salesOrders.find((o) => o.id === id)
    : data.quotations.find((q) => q.id === id);

  if (!doc) return <NotFound back={`${BASE}/${isOrder ? "orders" : "quotations"}`} label="Back to list" />;

  const { settings } = data;
  const totals = salesTotals(doc);
  const order = isOrder ? (doc as SalesOrder) : undefined;
  const quote = isOrder ? undefined : (doc as Quotation);
  const docTitle = order ? "SALES ORDER CONFIRMATION" : "QUOTATION";
  const docLabel = order ? "sales order confirmation" : "quotation";
  const isDraft = doc.status === "draft" || doc.status === "revised" || doc.status === "cancelled";

  const companyLegal = settings.legalName || settings.companyName;
  const companyFullAddress = [settings.companyAddress, settings.companyCity, settings.companyPincode]
    .filter(Boolean)
    .join(", ");

  // Optional HSN lookup from Product master (never fabricated if missing).
  const productHsn = new Map(masters.products.map((p) => [p.id, p.hsnCode || ""]));

  const metaRows: [string, string][] = (
    [
      [order ? "Order No." : "Quotation No.", doc.number],
      [order ? "Order Date" : "Dated", formatDate(doc.date)],
      quote ? ["Valid Until", formatDate(quote.validUntil)] : ["Delivery By", formatDate(order!.requiredDate)],
      quote?.customerReference ? ["Customer Ref.", quote.customerReference] : null,
      order?.customerPo ? ["Customer PO", order.customerPo] : null,
      order?.quotationNumber ? ["Quotation Ref.", order.quotationNumber] : null,
      doc.projectName ? ["Project", doc.projectName] : null,
      doc.drawingReference ? ["Drawing Ref.", doc.drawingReference] : null,
      doc.siteState ? ["Place of Supply", stateWithCode(doc.siteState)] : null,
    ].filter(Boolean) as [string, string][]
  );

  // Sum line calculations for the table footer row.
  const lineCalcs = doc.lines.map((line) => lineAmounts(line));
  const uniqueUnits = new Set(doc.lines.map((l) => l.unit));
  const totalQty = uniqueUnits.size === 1 ? sum(doc.lines, (l) => l.quantity) : null;
  const singleUnit = uniqueUnits.size === 1 ? doc.lines[0]?.unit ?? "" : "";
  const linesTotalAmount = round(sum(lineCalcs, (c) => c.total));

  // Group GST breakdown by rate for the classic tax summary table inside left column.
  const taxMap = new Map<number, TaxSummaryRow>();
  doc.lines.forEach((line, i) => {
    const calc = lineCalcs[i];
    const igst = doc.interState ? calc.gst : 0;
    const cgst = doc.interState ? 0 : round(calc.gst / 2);
    const sgst = doc.interState ? 0 : round(calc.gst - cgst);
    const prev = taxMap.get(line.gstRate) ?? { rate: line.gstRate, taxable: 0, cgst: 0, sgst: 0, igst: 0, total: 0 };
    taxMap.set(line.gstRate, {
      rate: line.gstRate,
      taxable: round(prev.taxable + calc.taxable),
      cgst: round(prev.cgst + cgst),
      sgst: round(prev.sgst + sgst),
      igst: round(prev.igst + igst),
      total: round(prev.total + calc.gst),
    });
  });
  const taxRows = [...taxMap.values()].toSorted((a, b) => a.rate - b.rate);

  const summaryRows: [string, number, boolean?][] = [
    ["Subtotal", totals.subtotal],
    ["Discount", -totals.discount, totals.discount === 0],
    ["Taxable Value", totals.taxable, totals.discount === 0],
    ["CGST", totals.cgst, doc.interState],
    ["SGST", totals.sgst, doc.interState],
    ["IGST", totals.igst, !doc.interState],
    ["Additional Charges", doc.additionalCharges, !doc.additionalCharges],
    ["Delivery Charges", doc.deliveryCharges, !doc.deliveryCharges],
  ];

  // Numbered Terms & Conditions block (compact, scannable, classic bill style).
  const termsItems: string[] = [
    doc.paymentTerms ? `Payment: ${doc.paymentTerms}` : "",
    doc.deliveryTerms ? `Delivery: ${doc.deliveryTerms}` : "",
    doc.notes ? doc.notes : "",
    quote
      ? "Prices quoted are valid until the validity date mentioned above."
      : "Delivery schedule is subject to receipt of advance payment and drawing approval.",
    "Material will be fabricated strictly as per approved drawings and specifications.",
  ].filter(Boolean);

  return (
    <div className="mx-auto max-w-[210mm] space-y-4 pb-8 print:max-w-none print:space-y-0 print:pb-0">
      {/* Screen-only toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-white px-4 py-2.5 shadow-card print:hidden">
        <div className="flex items-center gap-2.5">
          <Button
            variant="outline"
            size="sm"
            onClick={() => router.push(order ? paths.order(doc.id) : paths.quotation(doc.id))}
          >
            <ArrowLeft className="size-3.5" /> Back to {doc.number}
          </Button>
          <span className="hidden rounded border border-line bg-canvas px-2 py-0.5 font-mono text-xs font-semibold text-charcoal sm:inline">
            {doc.number}
          </span>
        </div>
        <div className="flex items-center gap-3">
          <p className="hidden text-xs text-muted md:block">
            Choose &ldquo;Save as PDF&rdquo; in print dialog to download.
          </p>
          <Button onClick={() => window.print()} size="sm" className="gap-1.5">
            <Printer className="size-4" /> Print / Save PDF
          </Button>
        </div>
      </div>

      {/* Pure White Commercial Sheet */}
      <article className="bg-white p-5 text-neutral-900 shadow-[0_10px_30px_-14px_rgb(0_0_0_/_0.18)] ring-1 ring-neutral-300/80 sm:p-8 print:p-0 print:shadow-none print:ring-0">
        {/* Top Document Label Bar */}
        <div className="mb-1.5 flex items-end justify-between gap-2">
          <h1 className="text-[14px] font-bold uppercase tracking-[0.14em] text-neutral-900">{docTitle}</h1>
          <span className="flex items-center gap-2 text-[10px]">
            {isDraft && (
              <span className="border border-neutral-700 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-neutral-800">
                {doc.status}
              </span>
            )}
            <span className="italic text-neutral-600">
              {order ? "Customer Copy" : "Original for Recipient"}
            </span>
          </span>
        </div>

        {/* Continuous Ruled Commercial Bill Frame — Zero Blue Boxes */}
        <div className="border border-neutral-800 bg-white">
          {/* 1. Header: Company Details + Document Meta Grid */}
          <header className="grid border-b border-neutral-800 sm:grid-cols-[1.25fr_1fr]">
            <div className="flex items-start gap-3 p-4">
              <div className="grid size-10 shrink-0 place-items-center border border-neutral-800 text-neutral-900">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                  <rect x="4" y="3" width="16" height="18" rx="0.5" />
                  <path d="M8 3v18M12 12h.01" strokeLinecap="round" />
                </svg>
              </div>
              <div className="min-w-0 text-[11px] leading-snug">
                <p className="text-[17px] font-bold tracking-tight text-neutral-950">{companyLegal}</p>
                <p className="text-neutral-600">Steel Doors &amp; Rolling Shutters Manufacturer</p>
                {companyFullAddress && <p className="mt-1 text-neutral-700">{companyFullAddress}</p>}
                {settings.companyState && (
                  <p className="text-neutral-700">State: {stateWithCode(settings.companyState)}</p>
                )}
                {settings.companyGstin && (
                  <p className="mt-0.5 font-mono text-[10.5px] font-bold text-neutral-950">
                    GSTIN/UIN: {settings.companyGstin}
                  </p>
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

          {/* 2. Party Section: Bill To / Prepared For + Delivery / Site */}
          <section className="grid border-b border-neutral-800 sm:grid-cols-2">
            <div className="p-3.5 text-[11px] leading-relaxed sm:border-r sm:border-neutral-800">
              <p className="text-[9px] font-bold uppercase tracking-widest text-neutral-500">
                {order ? "Buyer (Bill To)" : "Prepared For"}
              </p>
              <p className="mt-1 text-[12.5px] font-bold text-neutral-950">{doc.customerName}</p>
              {doc.billingAddress && <p className="text-neutral-700">{doc.billingAddress}</p>}
              {(doc.contactPerson || doc.mobile) && (
                <p className="mt-0.5 text-neutral-700">
                  Attn: {[doc.contactPerson, doc.mobile].filter(Boolean).join(" · ")}
                </p>
              )}
              {doc.gstin && (
                <p className="mt-0.5 font-mono text-[10.5px] font-semibold text-neutral-900">
                  GSTIN/UIN: {doc.gstin}
                </p>
              )}
            </div>

            <div className="border-t border-neutral-800 p-3.5 text-[11px] leading-relaxed sm:border-t-0">
              <p className="text-[9px] font-bold uppercase tracking-widest text-neutral-500">
                Delivery / Site Address
              </p>
              {doc.siteName && <p className="mt-1 text-[12px] font-bold text-neutral-950">{doc.siteName}</p>}
              <p className="text-neutral-700">{doc.siteAddress || doc.billingAddress}</p>
              {doc.siteState && (
                <p className="mt-0.5 text-neutral-700">State: {stateWithCode(doc.siteState)}</p>
              )}
            </div>
          </section>

          {/* 3. Continuous Ruled Line-Items Table (Neutral Header) */}
          <section className="overflow-x-auto">
            <table className="w-full border-collapse text-[10.5px]">
              <thead>
                <tr className="border-b border-neutral-800 bg-neutral-100 text-[9px] font-bold uppercase tracking-wider text-neutral-900 [print-color-adjust:exact]">
                  <th className="w-9 border-r border-neutral-300 px-2 py-2 text-center">#</th>
                  <th className="border-r border-neutral-300 px-2.5 py-2 text-left">Description of Goods &amp; Specifications</th>
                  <th className="w-16 border-r border-neutral-300 px-2 py-2 text-right">Qty</th>
                  <th className="w-22 border-r border-neutral-300 px-2 py-2 text-right">Rate</th>
                  <th className="w-14 border-r border-neutral-300 px-2 py-2 text-right">Disc.</th>
                  <th className="w-24 border-r border-neutral-300 px-2 py-2 text-right">Taxable</th>
                  <th className="w-14 border-r border-neutral-300 px-2 py-2 text-right">GST</th>
                  <th className="w-24 px-2.5 py-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {doc.lines.map((line, i) => {
                  const calc = lineCalcs[i];
                  const hsn = productHsn.get(line.productId);
                  return (
                    <tr key={line.id} className="break-inside-avoid border-b border-neutral-300">
                      <td className="border-r border-neutral-300 px-2 py-2.5 text-center align-top tabular-nums text-neutral-600">
                        {i + 1}
                      </td>
                      <td className="border-r border-neutral-300 px-2.5 py-2.5 align-top">
                        <p className="font-bold text-neutral-950">{line.productName}</p>
                        <p className="mt-0.5 text-[9.5px] leading-relaxed text-neutral-600">
                          <span className="font-mono font-medium text-neutral-700">{line.productCode}</span>
                          {hsn ? ` · HSN: ${hsn}` : ""}
                          {specText(line.specs) ? ` · ${specText(line.specs)}` : ""}
                        </p>
                      </td>
                      <td className="whitespace-nowrap border-r border-neutral-300 px-2 py-2.5 text-right align-top font-semibold tabular-nums text-neutral-950">
                        {fmtQty(line.quantity)} <span className="text-[9.5px] font-normal text-neutral-500">{line.unit}</span>
                      </td>
                      <td className="whitespace-nowrap border-r border-neutral-300 px-2 py-2.5 text-right align-top tabular-nums text-neutral-950">
                        {fmtMoney(line.unitPrice)}
                      </td>
                      <td className="whitespace-nowrap border-r border-neutral-300 px-2 py-2.5 text-right align-top tabular-nums text-neutral-500">
                        {line.discountPercent ? `${line.discountPercent}%` : "—"}
                      </td>
                      <td className="whitespace-nowrap border-r border-neutral-300 px-2 py-2.5 text-right align-top tabular-nums text-neutral-950">
                        {fmtMoney(calc.taxable)}
                      </td>
                      <td className="whitespace-nowrap border-r border-neutral-300 px-2 py-2.5 text-right align-top tabular-nums text-neutral-600">
                        {line.gstRate}%
                      </td>
                      <td className="whitespace-nowrap px-2.5 py-2.5 text-right align-top font-bold tabular-nums text-neutral-950">
                        {fmtMoney(calc.total)}
                      </td>
                    </tr>
                  );
                })}

                {/* Table Total Row */}
                <tr className="border-b border-neutral-800 bg-neutral-100 font-bold text-neutral-950 [print-color-adjust:exact]">
                  <td className="border-r border-neutral-300 px-2 py-1.5" />
                  <td className="border-r border-neutral-300 px-2.5 py-1.5 text-right text-[10px] uppercase tracking-wider text-neutral-700">
                    Total ({doc.lines.length} {doc.lines.length === 1 ? "item" : "items"})
                  </td>
                  <td className="whitespace-nowrap border-r border-neutral-300 px-2 py-1.5 text-right tabular-nums">
                    {totalQty !== null ? (
                      <>
                        {fmtQty(totalQty)} <span className="text-[9.5px] font-normal text-neutral-500">{singleUnit}</span>
                      </>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="border-r border-neutral-300 px-2 py-1.5" />
                  <td className="border-r border-neutral-300 px-2 py-1.5" />
                  <td className="whitespace-nowrap border-r border-neutral-300 px-2 py-1.5 text-right tabular-nums">
                    {fmtMoney(totals.taxable)}
                  </td>
                  <td className="border-r border-neutral-300 px-2 py-1.5" />
                  <td className="whitespace-nowrap px-2.5 py-1.5 text-right tabular-nums">
                    {fmtMoney(linesTotalAmount)}
                  </td>
                </tr>
              </tbody>
            </table>
          </section>

          {/* 4. Attached Split Footer: Words + Tax Summary + Bank + Terms | Ledger Totals */}
          <section className="grid break-inside-avoid sm:grid-cols-[1.45fr_1fr]">
            {/* Left Cell */}
            <div className="flex flex-col divide-y divide-neutral-300 sm:border-r sm:border-neutral-800">
              <div className="px-3.5 py-2.5">
                <p className="text-[9px] font-bold uppercase tracking-widest text-neutral-500">
                  Amount Chargeable (in words)
                </p>
                <p className="mt-0.5 text-[11px] font-bold text-neutral-950">
                  INR {amountInWords(totals.grandTotal)}
                </p>
                {totals.gst > 0 && (
                  <p className="mt-1 text-[10px] text-neutral-700">
                    <span className="font-semibold">Tax Amount:</span> {amountInWords(totals.gst)}
                  </p>
                )}
              </div>

              {totals.gst > 0 && taxRows.length > 0 && (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-[10px]">
                    <thead>
                      <tr className="border-b border-neutral-300 bg-neutral-100 text-[9px] font-bold uppercase tracking-wider text-neutral-700 [print-color-adjust:exact]">
                        <th className="border-r border-neutral-300 px-2.5 py-1 text-left">GST Rate</th>
                        <th className="border-r border-neutral-300 px-2 py-1 text-right">Taxable Value</th>
                        {doc.interState ? (
                          <th className="border-r border-neutral-300 px-2 py-1 text-right">IGST</th>
                        ) : (
                          <>
                            <th className="border-r border-neutral-300 px-2 py-1 text-right">CGST</th>
                            <th className="border-r border-neutral-300 px-2 py-1 text-right">SGST</th>
                          </>
                        )}
                        <th className="px-2.5 py-1 text-right">Total Tax</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-200 tabular-nums">
                      {taxRows.map((row) => (
                        <tr key={row.rate}>
                          <td className="border-r border-neutral-300 px-2.5 py-1 font-semibold text-neutral-950">
                            {row.rate}%
                          </td>
                          <td className="border-r border-neutral-300 px-2 py-1 text-right">
                            {fmtMoney(row.taxable)}
                          </td>
                          {doc.interState ? (
                            <td className="border-r border-neutral-300 px-2 py-1 text-right">
                              {fmtMoney(row.igst)}
                            </td>
                          ) : (
                            <>
                              <td className="border-r border-neutral-300 px-2 py-1 text-right">
                                {fmtMoney(row.cgst)}
                              </td>
                              <td className="border-r border-neutral-300 px-2 py-1 text-right">
                                {fmtMoney(row.sgst)}
                              </td>
                            </>
                          )}
                          <td className="px-2.5 py-1 text-right font-semibold text-neutral-950">
                            {fmtMoney(row.total)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {settings.bankAccountNumber && (
                <div className="px-3.5 py-2.5 text-[10px]">
                  <p className="text-[9px] font-bold uppercase tracking-widest text-neutral-500">
                    Company&apos;s Bank Details
                  </p>
                  <div className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-neutral-700">
                    {settings.bankName && (
                      <>
                        <span className="text-neutral-500">Bank Name</span>
                        <span className="font-semibold text-neutral-900">
                          {[settings.bankName, settings.bankBranch].filter(Boolean).join(", ")}
                        </span>
                      </>
                    )}
                    {settings.bankAccountName && (
                      <>
                        <span className="text-neutral-500">A/C Name</span>
                        <span className="font-semibold text-neutral-900">{settings.bankAccountName}</span>
                      </>
                    )}
                    <span className="text-neutral-500">A/C No.</span>
                    <span className="font-mono font-bold text-neutral-950">{settings.bankAccountNumber}</span>
                    {settings.bankIfsc && (
                      <>
                        <span className="text-neutral-500">IFSC Code</span>
                        <span className="font-mono font-bold text-neutral-950">{settings.bankIfsc}</span>
                      </>
                    )}
                  </div>
                </div>
              )}

              <div className="px-3.5 py-2.5 text-[10px] leading-relaxed">
                <p className="text-[9px] font-bold uppercase tracking-widest text-neutral-500">
                  Terms &amp; Conditions
                </p>
                <ol className="mt-1 list-decimal space-y-0.5 pl-3.5 text-neutral-700">
                  {termsItems.map((term, i) => (
                    <li key={i}>{term}</li>
                  ))}
                </ol>
              </div>
            </div>

            {/* Right Cell: Flush Accounting Totals Ledger */}
            <div className="flex flex-col justify-between border-t border-neutral-800 sm:border-t-0">
              <table className="w-full border-collapse text-[11px]">
                <tbody>
                  {summaryRows
                    .filter(([, , hidden]) => !hidden)
                    .map(([label, value], i) => (
                      <tr key={label} className={i > 0 ? "border-t border-neutral-200" : ""}>
                        <td className="px-3.5 py-1.5 text-neutral-700">{label}</td>
                        <td className="whitespace-nowrap px-3.5 py-1.5 text-right font-semibold tabular-nums text-neutral-950">
                          {value < 0 ? `− ${fmtMoney(-value)}` : fmtMoney(value)}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>

              <div className="mt-auto flex items-center justify-between gap-4 border-t-2 border-neutral-900 bg-neutral-100 px-3.5 py-2.5 text-neutral-950 [print-color-adjust:exact]">
                <span className="text-[11px] font-bold uppercase tracking-wider">Grand Total</span>
                <span className="text-[16px] font-bold tabular-nums">{fmtMoney(totals.grandTotal)}</span>
              </div>
            </div>
          </section>

          {/* 5. Attached Signature Block */}
          <footer className="grid break-inside-avoid border-t border-neutral-800 text-[10.5px] sm:grid-cols-2">
            <div className="flex flex-col justify-between p-3.5 sm:border-r sm:border-neutral-800">
              <p className="text-[9px] font-bold uppercase tracking-wider text-neutral-500">
                {order ? "Customer Acknowledgement" : "Customer Acceptance"}
              </p>
              <div className="h-14" />
              <div className="flex items-end justify-between border-t border-neutral-300 pt-1">
                <span className="font-semibold text-neutral-900">{doc.customerName}</span>
                <span className="text-[9.5px] text-neutral-500">Signature, Stamp &amp; Date</span>
              </div>
            </div>

            <div className="flex flex-col justify-between border-t border-neutral-800 p-3.5 text-right sm:border-t-0">
              <p className="text-[10.5px] font-bold text-neutral-950">For {companyLegal}</p>
              <div className="h-14" />
              <div className="border-t border-neutral-300 pt-1">
                <span className="text-[9.5px] font-semibold uppercase tracking-wide text-neutral-600">
                  Authorised Signatory
                </span>
              </div>
            </div>
          </footer>
        </div>

        {/* Bottom Legal Line */}
        <p className="mt-2 text-center text-[9.5px] text-neutral-500">
          {settings.companyCity ? `Subject to ${settings.companyCity} jurisdiction · ` : ""}
          This is a computer-generated {docLabel}.
        </p>
      </article>
    </div>
  );
}

export const SalesDocument = () => <ErpGate>{(erp) => <Sheet erp={erp} />}</ErpGate>;
