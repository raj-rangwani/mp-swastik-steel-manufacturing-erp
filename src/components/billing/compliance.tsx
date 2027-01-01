"use client";

/*
 * E-invoice and e-way bill panels. They check and prepare the data. A status of
 * "generated" and any official number appear only when the connected GST
 * service returns them.
 */
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { Download, FileCheck2, Send, Truck } from "lucide-react";
import { PageHeader } from "@/components/masters/page-header";
import { ErpGate, Facts, Field, FormGrid, NotFound, rupees, SelectField, TextField, toNumber, type Erp } from "@/components/ops/kit";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatDate } from "@/lib/format";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { totalsOf, withBlanksFilled } from "@/operations/billing";
import {
  consignmentValue,
  einvoiceApplicability,
  einvoiceIssues,
  einvoicePayload,
  einvoiceRecord,
  ewayApplicability,
  ewayDefaults,
  ewayIssues,
  ewayPayload,
  ewayRecord,
  prepareEinvoice,
  prepareEway,
  recordComplianceResponse,
} from "@/operations/compliance";
import { run } from "@/operations/store";
import type { ApiResponse } from "@/types/api";
import type { ComplianceResponse, EwayDetails, EwayTransportMode, SalesInvoice } from "@/types/billing";
import type { Dispatch } from "@/types/dispatch";

const Status = ({ label, tone }: { label: string; tone: "neutral" | "waiting" | "good" }) => (
  <span
    className={cn(
      "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
      tone === "good" ? "border-success/35 bg-success/10 text-[#047857]" : tone === "waiting" ? "border-amber/45 bg-amber/10 text-[#945200]" : "border-line bg-canvas text-steel",
    )}
  >
    <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
    {label}
  </span>
);

const Issues = ({ items }: { items: string[] }) =>
  items.length === 0 ? null : (
    <div className="rounded-xl border border-amber/45 bg-amber/10 px-3 py-2.5 text-[13px]">
      <p className="font-semibold">Needed before the data can be prepared</p>
      <ul className="mt-1 list-disc pl-5">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );

function download(name: string, content: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(content, null, 2)], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `${name.replaceAll("/", "-")}.json`;
  link.click();
  URL.revokeObjectURL(url);
}

/** Sends the data to the server, which passes it to the connected service. Only a real response is stored. */
async function submit(path: "einvoice" | "eway", payload: unknown, recordId: string) {
  try {
    const response = await fetch(`/api/compliance/${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    const body = (await response.json()) as ApiResponse<ComplianceResponse>;
    if (!body.success) return toast.error("Not submitted", body.error.message);
    await run((d, ctx) => recordComplianceResponse(d, recordId, body.data, ctx), "Response received from the GST service");
  } catch {
    toast.error("Not submitted", "The server could not be reached.");
  }
}

export function EinvoiceSection({ erp: { data, masters }, invoice }: { erp: Erp; invoice: SalesInvoice }) {
  const applicability = einvoiceApplicability(data.settings, invoice);
  const record = einvoiceRecord(data, invoice.id);
  const applies = applicability.state !== "not_required";
  const issues = applies ? einvoiceIssues(masters, invoice) : [];
  const totals = totalsOf(invoice);
  const response = record?.response;
  const generated = record?.status === "generated";

  return (
    <div id="einvoice" className="scroll-mt-20">
      <SectionCard
        title="E-Invoice"
        description={applicability.reason}
        action={<Status label={generated ? "IRN generated" : !applies ? "Not applicable" : record ? "Prepared, not submitted" : "Not prepared"} tone={generated ? "good" : applies ? "waiting" : "neutral"} />}
      >
        {applicability.state === "unknown" && (
          <p className="mb-3 text-[13px]">
            <Link href="/settings?tab=advanced" className="font-semibold text-copper-dark hover:underline">
              Set e-invoice applicability in Settings
            </Link>
          </p>
        )}
        {applies && (
          <div className="space-y-4">
            <Facts
              items={[
                ["Invoice", `${invoice.invoiceNumber} · ${formatDate(invoice.date)}`],
                ["Supplier GSTIN", invoice.seller.gstin],
                ["Customer GSTIN", invoice.gstin],
                ["HSN codes", [...new Set(invoice.lines.map((l) => l.hsnCode).filter(Boolean))].join(", ")],
                ["Taxable amount", rupees(totals.taxable)],
                ["Tax", `${rupees(totals.gst)} (${invoice.interState ? "IGST" : "CGST + SGST"})`],
                ["IRN", response?.irn],
                ["Acknowledgement number", response?.ackNumber],
                ["Acknowledgement date", response?.ackDate],
                ["Signed QR code", response?.signedQr && "Received"],
              ]}
            />
            {!generated && <Issues items={issues} />}
            <div className="flex flex-wrap gap-2">
              {!generated && (
                <Button variant="outline" onClick={() => void run((d, ctx) => prepareEinvoice(d, masters, invoice.id, ctx), "E-invoice data checked and prepared")} disabled={issues.length > 0}>
                  <FileCheck2 /> Validate and prepare
                </Button>
              )}
              <Button variant="outline" onClick={() => download(`einvoice-${invoice.invoiceNumber}`, einvoicePayload(masters, invoice))} disabled={!record || issues.length > 0}>
                <Download /> Download prepared data
              </Button>
              {!generated && (
                <Button onClick={() => record && void submit("einvoice", einvoicePayload(masters, invoice), record.id)} disabled={!record || issues.length > 0}>
                  <Send /> Submit to GST service
                </Button>
              )}
            </div>
            <p className="text-xs text-muted">The printed invoice is not an e-invoice until an IRN has been received.</p>
          </div>
        )}
      </SectionCard>
    </div>
  );
}

const MODES: { value: EwayTransportMode; label: string }[] = [
  { value: "road", label: "Road" },
  { value: "rail", label: "Rail" },
  { value: "air", label: "Air" },
  { value: "ship", label: "Ship" },
];

export function EwaySection({ erp: { data, masters }, invoice, dispatch }: { erp: Erp; invoice?: SalesInvoice; dispatch: Dispatch }) {
  const invoiceId = invoice?.id ?? "";
  const record = ewayRecord(data, invoiceId, dispatch.id);
  const value = consignmentValue(invoice, dispatch);
  const applicability = ewayApplicability(data.settings, (invoice ?? dispatch).interState, value);
  const [form, setForm] = useState(() => {
    const d = ewayDefaults(data, invoiceId, dispatch);
    return { ...d, distanceKm: d.distanceKm ? String(d.distanceKm) : "" };
  });
  // Shown even below the limit: a bill may still be wanted or required for special goods.
  const [open, setOpen] = useState(applicability.required || Boolean(record));
  const set = (key: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [key]: v }));
  const details: EwayDetails = { ...form, distanceKm: toNumber(form.distanceKm) };
  const issues = ewayIssues(masters, data.settings, invoice, dispatch, details);
  const generated = record?.status === "generated";
  const response = record?.response;
  const lines = (invoice ?? dispatch).lines;
  const ready = Boolean(invoice && record && issues.length === 0);
  const km = details.distanceKm;

  return (
    <div id="eway" className="scroll-mt-20">
      <SectionCard
        title="E-Way Bill"
        description={`Consignment value ${rupees(value)} · ${(invoice ?? dispatch).interState ? "between states" : "within the state"} the limit set is ${rupees(applicability.limit)}.`}
        action={
          <Status
            label={generated ? "E-way bill generated" : record && invoice ? "Prepared, not submitted" : applicability.required ? "Action needed" : "Below the limit"}
            tone={generated ? "good" : applicability.required ? "waiting" : "neutral"}
          />
        }
      >
        {!open ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[13px] text-muted">The value does not cross the limit set in Settings. Check for goods or routes where a bill is required anyway.</p>
            <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
              <Truck /> Prepare anyway
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            <Facts
              items={[
                ["Invoice", invoice?.invoiceNumber || "Not raised yet"],
                ["Delivery challan", dispatch.challanNumber],
                ["Customer GSTIN", (invoice ?? dispatch).gstin || "Unregistered"],
                ["Dispatch from", [data.settings.companyAddress, data.settings.companyCity, data.settings.companyPincode].filter(Boolean).join(", ")],
                ["Deliver to", (invoice ?? dispatch).siteAddress],
                ["Goods", lines.map((l) => `${l.productName} × ${l.quantity}${l.hsnCode ? ` (HSN ${l.hsnCode})` : ""}`).join(", ")],
                ["E-way bill number", response?.ewayBillNumber],
                ["Generated on", response?.ewayBillDate],
                ["Valid until", response?.validUntil],
              ]}
            />
            {!generated && (
              <>
                <FormGrid>
                  <SelectField label="Mode of transport" value={form.transportMode} onChange={set("transportMode")} options={MODES} />
                  <TextField label="Vehicle number" value={form.vehicleNumber} onChange={set("vehicleNumber")} />
                  <Field label="Distance (km)" required hint={km >= 1 && km <= 4000 ? `Normal cargo: valid about ${Math.ceil(km / 200)} day${km > 200 ? "s" : ""} from generation.` : undefined}>
                    {(id) => <Input id={id} inputMode="numeric" value={form.distanceKm} onChange={(e) => set("distanceKm")(e.target.value)} />}
                  </Field>
                  <TextField label="Transporter name" value={form.transporterName} onChange={set("transporterName")} />
                  <TextField label="Transporter ID" value={form.transporterId} onChange={set("transporterId")} placeholder="15 characters, optional by road" />
                  <TextField label="Transport document number" value={form.lrNumber} onChange={set("lrNumber")} placeholder="LR, RR, AWB" />
                  <TextField label="Dispatch date" type="date" value={form.dispatchDate} onChange={set("dispatchDate")} />
                </FormGrid>
                <Issues items={issues} />
              </>
            )}
            <div className="flex flex-wrap gap-2">
              {!generated && (
                <Button
                  variant="outline"
                  onClick={() => void run((d, ctx) => prepareEway(d, masters, { invoiceId, dispatchId: dispatch.id, details }, ctx), invoice ? "E-way bill data checked and prepared" : "Transport details saved")}
                >
                  <FileCheck2 /> {invoice ? "Validate and prepare" : "Save transport details"}
                </Button>
              )}
              {invoice ? (
                <>
                  <Button variant="outline" onClick={() => download(`eway-${invoice.invoiceNumber}`, ewayPayload(masters, invoice, record?.details ?? details))} disabled={!ready}>
                    <Download /> Download prepared data
                  </Button>
                  {!generated && (
                    <Button onClick={() => record && void submit("eway", ewayPayload(masters, invoice, record.details ?? details), record.id)} disabled={!ready}>
                      <Send /> Submit to GST service
                    </Button>
                  )}
                </>
              ) : (
                <Button asChild>
                  <Link href={`/billing/invoices/new?dispatch=${dispatch.id}`}>Create Sales Invoice</Link>
                </Button>
              )}
            </div>
          </div>
        )}
      </SectionCard>
    </div>
  );
}

/** The e-way bill for one dispatch, reached before or after it is invoiced. */
function Consignment(erp: Erp) {
  const id = useSearchParams().get("dispatch");
  const dispatch = erp.data.dispatches.find((d) => d.id === id);
  if (dispatch?.status !== "dispatched") return <NotFound back="/dispatch/records" label="Back to dispatch records" title="No confirmed dispatch here" />;
  const invoice = erp.data.salesInvoices.find((i) => i.status === "confirmed" && i.refs.some((r) => r.dispatchId === dispatch.id));
  return (
    <div className="space-y-4">
      <PageHeader
        icon={Truck}
        eyebrow="Billing & Accounts"
        title="E-Way Bill"
        description={`${dispatch.challanNumber} · ${dispatch.customerName}`}
        actions={
          <Button asChild variant="outline">
            <Link href={`/dispatch/view?id=${dispatch.id}`}>Back to dispatch</Link>
          </Button>
        }
      />
      <EwaySection key={`${dispatch.id}-${invoice?.id ?? ""}`} erp={erp} dispatch={dispatch} invoice={invoice && withBlanksFilled(erp.data, erp.masters, invoice)} />
    </div>
  );
}

export const EwayView = () => <ErpGate>{(erp) => <Consignment {...erp} />}</ErpGate>;
