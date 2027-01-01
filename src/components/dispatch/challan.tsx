"use client";

/* Classic commercial A4 printable Delivery Challan — real-world ruled slip format. */
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, Printer } from "lucide-react";
import { ErpGate, NotFound, type Erp } from "@/components/ops/kit";
import { specText } from "@/components/sales/common";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/format";
import { stateWithCode } from "@/operations/billing-tax";
import { dispatchQuantity } from "@/operations/dispatch";
import { MODE_LABELS, paths } from "./common";

const fmtQty = (v: number) => new Intl.NumberFormat("en-IN", { maximumFractionDigits: 3 }).format(v);

const COPIES = [
  "Original for Consignee",
  "Duplicate for Transporter",
  "Triplicate for Consignor",
] as const;

function Sheet({ erp: { data } }: { erp: Erp }) {
  const router = useRouter();
  const id = useSearchParams().get("id");
  const [copy, setCopy] = useState<string>(COPIES[0]);
  const dispatch = data.dispatches.find((d) => d.id === id);
  if (!dispatch) return <NotFound back={paths.records} label="Back to dispatch records" />;

  const { settings } = data;
  const { transport } = dispatch;
  const order = data.salesOrders.find((o) => o.id === dispatch.salesOrderId);
  const oneUnit = new Set(dispatch.lines.map((l) => l.unit)).size === 1;
  const isDraft = dispatch.status === "draft";
  const isCancelled = dispatch.status === "cancelled";

  const companyLegal = settings.legalName || settings.companyName;
  const companyFullAddress = [settings.companyAddress, settings.companyCity, settings.companyPincode]
    .filter(Boolean)
    .join(", ");

  const metaRows: [string, string][] = (
    [
      ["Challan No.", dispatch.challanNumber || "Pending confirmation"],
      ["Challan Date", formatDate(dispatch.date)],
      ["Dispatch No.", dispatch.number],
      ["Sales Order", dispatch.salesOrderNumber],
      order ? ["Order Date", formatDate(order.date)] : null,
      dispatch.customerPo ? ["Customer PO", dispatch.customerPo] : null,
      dispatch.projectName ? ["Project", dispatch.projectName] : null,
      order?.siteState ? ["Place of Supply", stateWithCode(order.siteState)] : null,
    ].filter(Boolean) as [string, string][]
  );

  const transportCells: [string, string][] = [
    ["Mode of Transport", MODE_LABELS[transport.mode]],
    ["Vehicle No.", transport.vehicleNumber || "—"],
    ["Transporter", transport.transporter || "—"],
    [transport.mode === "pickup" ? "Collected By" : "Driver Name", transport.driverName || "—"],
    ["Contact No.", transport.driverPhone || "—"],
    ["LR / Consignment No.", transport.lrNumber || "—"],
  ];

  const remarkText = [dispatch.remarks, transport.remarks].filter(Boolean).join(" · ");

  return (
    <div className="mx-auto max-w-[210mm] space-y-4 pb-8 print:max-w-none print:space-y-0 print:pb-0">
      {/* Screen-only toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-white px-4 py-2.5 shadow-card print:hidden">
        <div className="flex items-center gap-2.5">
          <Button variant="outline" size="sm" onClick={() => router.push(paths.view(dispatch.id))}>
            <ArrowLeft className="size-3.5" /> Back to {dispatch.number}
          </Button>
          <span className="hidden rounded border border-line bg-canvas px-2 py-0.5 font-mono text-xs font-semibold text-charcoal sm:inline">
            {dispatch.challanNumber || dispatch.number}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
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
          <Button onClick={() => window.print()} size="sm" className="gap-1.5">
            <Printer className="size-4" /> Print / Save PDF
          </Button>
        </div>
      </div>

      {/* Pure White Commercial Challan Sheet */}
      <article className="bg-white p-5 text-neutral-900 shadow-[0_10px_30px_-14px_rgb(0_0_0_/_0.18)] ring-1 ring-neutral-300/80 sm:p-8 print:p-0 print:shadow-none print:ring-0">
        {/* Top Document Label Bar */}
        <div className="mb-1.5 flex items-end justify-between gap-2">
          <h1 className="text-[14px] font-bold uppercase tracking-[0.14em] text-neutral-900">Delivery Challan</h1>
          <span className="flex items-center gap-2 text-[10px]">
            {(isDraft || isCancelled) && (
              <span className="border border-neutral-700 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-neutral-800">
                {isCancelled ? "CANCELLED" : "DRAFT PREVIEW"}
              </span>
            )}
            <span className="italic text-neutral-600">{copy}</span>
          </span>
        </div>

        {/* Continuous Ruled Commercial Challan Frame */}
        <div className="border border-neutral-800 bg-white">
          {/* Draft / Cancelled Notice Banner (flush inside ruled frame) */}
          {(isDraft || isCancelled) && (
            <div className="border-b border-neutral-800 bg-neutral-100 px-3.5 py-1.5 text-[10.5px] font-semibold text-neutral-900 [print-color-adjust:exact]">
              {isCancelled
                ? "This delivery challan has been cancelled and is not valid for movement of goods."
                : "Draft preview only — the official challan number is assigned when this dispatch is confirmed."}
            </div>
          )}

          {/* 1. Letterhead + Document Meta Grid */}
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
                      <td
                        className={`px-2.5 py-1 text-neutral-950 ${
                          i === 0 ? "font-mono text-[11.5px] font-bold" : "font-semibold"
                        }`}
                      >
                        {value}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </header>

          {/* 2. Party Section: Consignee (Bill To) + Delivery / Ship To */}
          <section className="grid border-b border-neutral-800 sm:grid-cols-2">
            <div className="p-3.5 text-[11px] leading-relaxed sm:border-r sm:border-neutral-800">
              <p className="text-[9px] font-bold uppercase tracking-widest text-neutral-500">
                Consignee / Buyer (Bill To)
              </p>
              <p className="mt-1 text-[12.5px] font-bold text-neutral-950">{dispatch.customerName}</p>
              {dispatch.billingAddress && <p className="text-neutral-700">{dispatch.billingAddress}</p>}
              {(dispatch.contactPerson || dispatch.mobile) && (
                <p className="mt-0.5 text-neutral-700">
                  Attn: {[dispatch.contactPerson, dispatch.mobile].filter(Boolean).join(" · ")}
                </p>
              )}
              {dispatch.gstin && (
                <p className="mt-0.5 font-mono text-[10.5px] font-semibold text-neutral-900">
                  GSTIN/UIN: {dispatch.gstin}
                </p>
              )}
            </div>

            <div className="border-t border-neutral-800 p-3.5 text-[11px] leading-relaxed sm:border-t-0">
              <p className="text-[9px] font-bold uppercase tracking-widest text-neutral-500">
                Delivery Address (Ship To)
              </p>
              {dispatch.siteName && <p className="mt-1 text-[12px] font-bold text-neutral-950">{dispatch.siteName}</p>}
              <p className="text-neutral-700">{dispatch.siteAddress || dispatch.billingAddress || "—"}</p>
              {order?.siteState && (
                <p className="mt-0.5 text-neutral-700">State: {stateWithCode(order.siteState)}</p>
              )}
            </div>
          </section>

          {/* 3. Continuous Ruled Transport & Vehicle Details Strip */}
          <section className="border-b border-neutral-800">
            <div className="border-b border-neutral-300 bg-neutral-50 px-3.5 py-1 [print-color-adjust:exact]">
              <p className="text-[9px] font-bold uppercase tracking-widest text-neutral-600">
                Transport &amp; Dispatch Details
              </p>
            </div>
            <div className="grid grid-cols-2 text-[10.5px] sm:grid-cols-3 lg:grid-cols-6">
              {transportCells.map(([label, value], i) => (
                <div
                  key={label}
                  className={`px-3 py-2 ${i % 2 === 1 ? "border-l border-neutral-300" : ""} ${
                    i >= 2 ? "border-t border-neutral-300 sm:border-t-0" : ""
                  } sm:border-l sm:first:border-l-0 ${
                    i >= 3 ? "sm:border-t sm:border-neutral-300 lg:border-t-0" : ""
                  } ${i === 3 ? "sm:border-l-0 lg:border-l" : ""}`}
                >
                  <p className="text-[9px] font-semibold uppercase tracking-wide text-neutral-500">{label}</p>
                  <p className={`mt-0.5 truncate font-semibold text-neutral-950 ${label === "Vehicle No." || label === "LR / Consignment No." ? "font-mono" : ""}`}>
                    {value}
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* 4. Continuous Ruled Items Table */}
          <section className="overflow-x-auto">
            <table className="w-full border-collapse text-[10.5px]">
              <thead>
                <tr className="border-b border-neutral-800 bg-neutral-100 text-[9px] font-bold uppercase tracking-wider text-neutral-900 [print-color-adjust:exact]">
                  <th className="w-9 border-r border-neutral-300 px-2 py-2 text-center">#</th>
                  <th className="w-24 border-r border-neutral-300 px-2.5 py-2 text-left">Item Code</th>
                  <th className="border-r border-neutral-300 px-2.5 py-2 text-left">Description of Goods &amp; Specifications</th>
                  <th className="w-22 border-r border-neutral-300 px-2 py-2 text-center">HSN/SAC</th>
                  <th className="w-20 border-r border-neutral-300 px-2.5 py-2 text-right">Qty</th>
                  <th className="w-16 px-2 py-2 text-center">Unit</th>
                </tr>
              </thead>
              <tbody>
                {dispatch.lines.map((line, i) => (
                  <tr key={line.id} className="break-inside-avoid border-b border-neutral-300">
                    <td className="border-r border-neutral-300 px-2 py-2.5 text-center align-top tabular-nums text-neutral-600">
                      {i + 1}
                    </td>
                    <td className="whitespace-nowrap border-r border-neutral-300 px-2.5 py-2.5 align-top font-mono text-[10px] font-semibold text-neutral-700">
                      {line.productCode}
                    </td>
                    <td className="border-r border-neutral-300 px-2.5 py-2.5 align-top">
                      <p className="font-bold text-neutral-950">{line.productName}</p>
                      {(line.description || specText(line.specs)) && (
                        <p className="mt-0.5 text-[9.5px] leading-relaxed text-neutral-600">
                          {[line.description, specText(line.specs)].filter(Boolean).join(" · ")}
                        </p>
                      )}
                    </td>
                    <td className="whitespace-nowrap border-r border-neutral-300 px-2 py-2.5 text-center align-top font-mono text-[10px] text-neutral-700">
                      {line.hsnCode || "—"}
                    </td>
                    <td className="whitespace-nowrap border-r border-neutral-300 px-2.5 py-2.5 text-right align-top text-[12px] font-bold tabular-nums text-neutral-950">
                      {fmtQty(line.quantity)}
                    </td>
                    <td className="whitespace-nowrap px-2 py-2.5 text-center align-top text-[10px] text-neutral-600">
                      {line.unit}
                    </td>
                  </tr>
                ))}

                {/* Minimum vertical breathing space like a real printed challan slip */}
                {dispatch.lines.length < 4 && (
                  <tr aria-hidden="true" className="border-b border-neutral-300">
                    <td className="h-20 border-r border-neutral-300" />
                    <td className="border-r border-neutral-300" />
                    <td className="border-r border-neutral-300" />
                    <td className="border-r border-neutral-300" />
                    <td className="border-r border-neutral-300" />
                    <td />
                  </tr>
                )}

                {/* Total Row */}
                <tr className="border-b border-neutral-800 bg-neutral-100 font-bold text-neutral-950 [print-color-adjust:exact]">
                  <td className="border-r border-neutral-300 px-2 py-2" />
                  <td className="border-r border-neutral-300 px-2.5 py-2" />
                  <td className="border-r border-neutral-300 px-2.5 py-2 text-right text-[10px] uppercase tracking-wider text-neutral-700">
                    Total Quantity ({dispatch.lines.length} {dispatch.lines.length === 1 ? "item" : "items"})
                  </td>
                  <td className="border-r border-neutral-300 px-2 py-2" />
                  <td className="whitespace-nowrap border-r border-neutral-300 px-2.5 py-2 text-right text-[12.5px] tabular-nums">
                    {oneUnit ? fmtQty(dispatchQuantity(dispatch)) : "—"}
                  </td>
                  <td className="whitespace-nowrap px-2 py-2 text-center text-[10px] font-semibold text-neutral-700">
                    {oneUnit ? dispatch.lines[0].unit : ""}
                  </td>
                </tr>
              </tbody>
            </table>
          </section>

          {/* 5. Remarks & Declaration Strip */}
          <section className="grid break-inside-avoid border-b border-neutral-800 text-[10.5px] sm:grid-cols-[1.2fr_1fr]">
            <div className="px-3.5 py-2.5 sm:border-r sm:border-neutral-800">
              <p className="text-[9px] font-bold uppercase tracking-widest text-neutral-500">Remarks / Notes</p>
              <p className="mt-1 leading-relaxed text-neutral-700">
                {remarkText || "Supplied against approved sales order & specifications. Please verify quantity and physical condition at the time of delivery."}
              </p>
            </div>
            <div className="border-t border-neutral-800 bg-neutral-50 px-3.5 py-2.5 sm:border-t-0 [print-color-adjust:exact]">
              <p className="text-[9px] font-bold uppercase tracking-widest text-neutral-500">Declaration</p>
              <p className="mt-1 leading-relaxed text-neutral-700">
                Goods listed above have been inspected and dispatched from our factory in good order and condition. Not a tax invoice.
              </p>
            </div>
          </section>

          {/* 6. Receiver's Acknowledgement Form Strip */}
          <section className="break-inside-avoid border-b border-neutral-800">
            <div className="border-b border-neutral-300 bg-neutral-50 px-3.5 py-1 [print-color-adjust:exact]">
              <p className="text-[9px] font-bold uppercase tracking-widest text-neutral-600">
                Received in Good Condition (To be filled at delivery site)
              </p>
            </div>
            <div className="grid grid-cols-1 divide-y divide-neutral-300 text-[10.5px] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
              {["Receiver's Name", "Date & Time", "Contact / Mobile"].map((label) => (
                <div key={label} className="px-3.5 pb-3 pt-2">
                  <p className="text-[9px] font-semibold uppercase tracking-wide text-neutral-500">{label}</p>
                  <div className="mt-4 border-b border-dashed border-neutral-400" />
                </div>
              ))}
            </div>
          </section>

          {/* 7. Attached Signature Footer */}
          <footer className="grid break-inside-avoid text-[10.5px] sm:grid-cols-2">
            <div className="flex flex-col justify-between p-3.5 sm:border-r sm:border-neutral-800">
              <p className="text-[9px] font-bold uppercase tracking-wider text-neutral-500">
                Receiver&apos;s Signature &amp; Stamp
              </p>
              <div className="h-14" />
              <div className="flex items-end justify-between border-t border-neutral-300 pt-1">
                <span className="font-semibold text-neutral-900">{dispatch.customerName}</span>
                <span className="text-[9.5px] text-neutral-500">Authorised Receiver</span>
              </div>
            </div>

            <div className="flex flex-col justify-between border-t border-neutral-800 p-3.5 text-right sm:border-t-0">
              <p className="text-[10.5px] font-bold text-neutral-950">For {companyLegal}</p>
              <div className="h-14" />
              <div className="flex items-end justify-between border-t border-neutral-300 pt-1">
                <span className="text-[9.5px] text-neutral-500">Dispatched By</span>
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
          This is a computer-generated Delivery Challan.
        </p>
      </article>
    </div>
  );
}

export const DeliveryChallan = () => <ErpGate>{(erp) => <Sheet erp={erp} />}</ErpGate>;
