"use client";

/* Customer enquiries: the list, the record drawer and the short enquiry form. */
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { ArrowRight, FileText, MessagesSquare, Pencil, Plus, RotateCcw, XCircle } from "lucide-react";
import { DataTable, ErpGate, Field, FormGrid, Grid, NotFound, num, StatusPill, statusOptions, TextField, type Erp } from "@/components/ops/kit";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/input";
import { formatDate } from "@/lib/format";
import { enquiryStatus } from "@/operations/fulfilment";
import { saveEnquiry, setEnquiryStage } from "@/operations/sales";
import { run } from "@/operations/store";
import type { Enquiry } from "@/types/sales";
import { BASE, PartyFields, paths, SalesHeader, specText, todayDate, type PartyValue } from "./common";
import { blankLine, draftFrom, LineEditor, lineInput } from "./lines";

const products = (e: Enquiry) => e.lines.map((l) => l.productName).join(", ");
const units = (e: Enquiry) => e.lines.reduce((total, l) => total + l.quantity, 0);

/** Details kept out of the way until they are wanted. */
export function More({ label, open, children }: { label: string; open?: boolean; children: React.ReactNode }) {
  return (
    <details open={open} className="group rounded-xl border border-line">
      <summary className="cursor-pointer select-none px-3 py-2.5 text-[13px] font-semibold text-steel hover:text-ink">{label}</summary>
      <div className="space-y-3 border-t border-line p-3">{children}</div>
    </details>
  );
}

function EnquiryForm({ erp: { data, masters }, existing, onClose, onSaved }: { erp: Erp; existing?: Enquiry; onClose: () => void; onSaved: (id: string, goQuote: boolean) => void }) {
  const [party, setParty] = useState<PartyValue>(() => ({ customerId: existing?.customerId ?? "", addressId: existing?.addressId ?? "" }));
  const [lines, setLines] = useState(() => (existing ? existing.lines.map((l) => draftFrom(masters, l)) : [blankLine()]));
  const [head, setHead] = useState(() => ({
    date: existing?.date ?? todayDate(),
    requirement: existing?.requirement ?? "",
    projectName: existing?.projectName ?? "",
    expectedDate: existing?.expectedDate ?? "",
    customerReference: existing?.customerReference ?? "",
    drawingReference: existing?.drawingReference ?? "",
    remarks: existing?.remarks ?? "",
  }));
  const set = (key: keyof typeof head) => (value: string) => setHead((h) => ({ ...h, [key]: value }));

  const save = async (goQuote: boolean) => {
    const id = await run(
      (d, ctx) => saveEnquiry(d, masters, { ...party, ...head, lines: lines.map(lineInput) }, ctx, existing?.id),
      existing ? "Enquiry updated" : "Enquiry saved",
    );
    if (id) onSaved(id, goQuote);
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[88vh] w-[calc(100%-2rem)] max-w-3xl flex-col overflow-hidden rounded-2xl border border-line/85 bg-white p-0 shadow-[0_24px_60px_-16px_rgb(19_29_38_/_0.35)]">
        {/* Top accent + header */}
        <div className="relative shrink-0 overflow-hidden border-b border-line bg-linear-to-br from-canvas/80 via-white to-white px-5 py-4 pr-12">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-linear-to-r from-copper via-copper-light to-steel"
          />
          <p className="text-[10.5px] font-semibold uppercase tracking-wider text-copper-dark">
            Sales & Orders · {existing ? existing.number : "Enquiry"}
          </p>
          <DialogTitle className="mt-0.5 text-lg font-bold tracking-tight text-charcoal">
            {existing ? `Edit ${existing.number}` : "New Enquiry"}
          </DialogTitle>
          <DialogDescription className="text-[13px] text-muted">
            Record what the customer needs. Prices and GST come on the quotation.
          </DialogDescription>
        </div>

        {/* Clean scrollable body */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {/* Section 1: Customer & Site */}
          <div className="space-y-2 rounded-xl border border-line/80 bg-canvas/35 p-3.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-muted">Customer & Delivery Site</p>
            <PartyFields masters={masters} value={party} onChange={setParty} />
          </div>

          {/* Section 2: Key Dates & Project */}
          <div className="rounded-xl border border-line/80 bg-white p-3.5">
            <p className="mb-2.5 text-[11px] font-bold uppercase tracking-wider text-muted">Enquiry Details</p>
            <FormGrid>
              <TextField label="Enquiry date" required type="date" value={head.date} onChange={set("date")} />
              <TextField label="Project name" value={head.projectName} onChange={set("projectName")} placeholder="e.g. Wing B Fire Doors (optional)" />
              <TextField label="Expected delivery" type="date" value={head.expectedDate} onChange={set("expectedDate")} />
            </FormGrid>
          </div>

          {/* Section 3: Products Required */}
          <div className="rounded-xl border border-line/80 bg-white p-3.5">
            <LineEditor lines={lines} onChange={setLines} data={data} masters={masters} customerId={party.customerId} />
          </div>

          {/* Section 4: Optional Customer Requirement */}
          <div className="rounded-xl border border-line/80 bg-white p-3.5">
            <Field label="Customer requirement (optional)">
              {(id) => (
                <Textarea
                  id={id}
                  rows={2}
                  value={head.requirement}
                  onChange={(e) => set("requirement")(e.target.value)}
                  placeholder="Optional notes on openings, fire rating, finish or site conditions…"
                />
              )}
            </Field>
          </div>

          {/* Section 5: Collapsible extra references */}
          <More label="References and remarks (optional)">
            <FormGrid>
              <TextField label="Customer reference" value={head.customerReference} onChange={set("customerReference")} />
              <TextField label="Drawing reference" value={head.drawingReference} onChange={set("drawingReference")} />
              <TextField label="Remarks" wide value={head.remarks} onChange={set("remarks")} />
            </FormGrid>
          </More>
        </div>

        {/* Sticky footer */}
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-line bg-canvas/60 px-5 py-3">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          {existing ? (
            <Button onClick={() => void save(false)}>
              Save Changes
            </Button>
          ) : (
            <>
              <Button variant="outline" onClick={() => void save(false)}>
                Save Enquiry
              </Button>
              <Button onClick={() => void save(true)} className="gap-1.5">
                <FileText className="size-4" />
                Save & Create Quotation
                <ArrowRight className="size-3.5" />
              </Button>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function EnquiryRecord({ erp: { data }, enquiry, onEdit, onClose }: { erp: Erp; enquiry: Enquiry; onEdit: () => void; onClose: () => void }) {
  const status = enquiryStatus(data, enquiry);
  const quotations = data.quotations.filter((q) => q.enquiryId === enquiry.id);
  const orders = data.salesOrders.filter((o) => o.enquiryId === enquiry.id);
  const stage = (next: Enquiry["stage"], message: string) => void run((d, ctx) => setEnquiryStage(d, enquiry.id, next, ctx), message);

  const infoItems: [string, string][] = (
    [
      ["Customer", enquiry.customerName],
      ["Contact", [enquiry.contactPerson, enquiry.mobile].filter(Boolean).join(" · ")],
      ["GSTIN", enquiry.gstin],
      ["Delivery site", enquiry.siteName ? `${enquiry.siteName}: ${enquiry.siteAddress}` : ""],
      ["Project", enquiry.projectName],
      ["Expected delivery", enquiry.expectedDate ? formatDate(enquiry.expectedDate) : ""],
      ["Customer ref.", enquiry.customerReference],
      ["Drawing ref.", enquiry.drawingReference],
      ["Remarks", enquiry.remarks],
    ] as [string, string][]
  ).filter(([, value]) => Boolean(value.trim()));

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[86vh] w-[calc(100%-2rem)] max-w-xl flex-col overflow-hidden rounded-2xl border border-line/85 bg-white p-0 shadow-[0_24px_60px_-16px_rgb(19_29_38_/_0.35)]">
        <div className="relative shrink-0 overflow-hidden border-b border-line bg-linear-to-br from-canvas/80 via-white to-white px-5 py-4 pr-12">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-linear-to-r from-copper via-copper-light to-steel"
          />
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md bg-canvas px-2 py-0.5 font-mono text-[11px] font-bold text-charcoal ring-1 ring-line/80">
              {enquiry.number}
            </span>
            <StatusPill status={status} />
          </div>
          <DialogTitle className="mt-1.5 text-lg font-bold tracking-tight text-charcoal">
            {enquiry.customerName}
          </DialogTitle>
          <DialogDescription className="text-[13px] text-muted">
            Received {formatDate(enquiry.date)}
            {enquiry.projectName ? ` · ${enquiry.projectName}` : ""}
          </DialogDescription>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
          <dl className="grid grid-cols-1 gap-x-6 gap-y-2.5 rounded-xl border border-line/80 bg-canvas/40 p-3.5 text-[13px] sm:grid-cols-2">
            {infoItems.map(([label, value]) => (
              <div key={label} className={label === "Delivery site" || label === "Remarks" ? "sm:col-span-2" : undefined}>
                <dt className="text-[10.5px] font-semibold uppercase tracking-wide text-muted">{label}</dt>
                <dd className="mt-0.5 font-medium text-charcoal">{value}</dd>
              </div>
            ))}
          </dl>

          {enquiry.requirement.trim() && (
            <div className="rounded-xl border border-line/80 bg-white px-3.5 py-2.5 text-[13px]">
              <p className="text-[10.5px] font-semibold uppercase tracking-wide text-muted">Customer requirement</p>
              <p className="mt-0.5 whitespace-pre-line text-charcoal">{enquiry.requirement}</p>
            </div>
          )}

          <div className="overflow-hidden rounded-xl border border-line/80 bg-white p-3">
            <Grid
              head={["Product", "Specifications", "Quantity"]}
              numeric={[2]}
              rows={enquiry.lines.map((l) => [
                <span key="p" className="font-semibold text-charcoal">{l.productName}</span>,
                <span key="s" className="text-xs text-muted">{specText(l.specs)}</span>,
                <span key="q" className="font-bold tabular-nums text-charcoal">{num(l.quantity)} {l.unit}</span>,
              ])}
            />
          </div>

          {(quotations.length > 0 || orders.length > 0) && (
            <div className="flex flex-wrap gap-2">
              {quotations.map((q) => (
                <Button key={q.id} asChild variant="outline" size="sm">
                  <Link href={paths.quotation(q.id)}>{q.number}</Link>
                </Button>
              ))}
              {orders.map((o) => (
                <Button key={o.id} asChild variant="outline" size="sm">
                  <Link href={paths.order(o.id)}>{o.number}</Link>
                </Button>
              ))}
            </div>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-line bg-canvas/60 px-5 py-3">
          {status !== "converted" && (
            <>
              {enquiry.stage === "closed" ? (
                <Button variant="ghost" size="sm" className="mr-auto" onClick={() => stage("new", "Enquiry reopened")}>
                  <RotateCcw /> Reopen
                </Button>
              ) : (
                <Button variant="ghost" size="sm" className="mr-auto" onClick={() => stage("closed", "Enquiry closed")}>
                  <XCircle /> Close
                </Button>
              )}
              {enquiry.stage === "new" && status === "new" && (
                <Button variant="outline" size="sm" onClick={() => stage("discussing", "Marked under discussion")}>
                  <MessagesSquare /> Discussing
                </Button>
              )}
              <Button variant="outline" size="sm" onClick={onEdit}>
                <Pencil /> Edit
              </Button>
              {enquiry.stage !== "closed" && (
                <Button asChild size="sm">
                  <Link href={paths.newQuotation(enquiry.id)}>
                    <FileText /> Create Quotation
                  </Link>
                </Button>
              )}
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Page(erp: Erp) {
  const { data, masters } = erp;
  const router = useRouter();
  const params = useSearchParams();
  const [editing, setEditing] = useState("");
  const selected = data.enquiries.find((e) => e.id === params.get("id"));
  const creating = params.get("new") === "1";
  // The drawers follow the address, so links from elsewhere open them.
  const show = (query: string) => router.replace(`${BASE}/enquiries${query}`, { scroll: false });
  const close = () => {
    setEditing("");
    show("");
  };

  if (params.get("id") && !selected) return <NotFound back={`${BASE}/enquiries`} label="Back to enquiries" />;

  return (
    <div className="space-y-4">
      <SalesHeader
        tab="enquiries"
        description="Customer requirements, before they are priced."
        actions={
          <Button onClick={() => show("?new=1")}>
            <Plus /> New enquiry
          </Button>
        }
      />
      <DataTable<Enquiry>
        rows={data.enquiries}
        rowKey={(e) => e.id}
        searchLabel="Search enquiries"
        empty="No enquiries yet. Record what a customer asks for, then quote it."
        dateOf={(e) => e.date}
        initialSort={{ key: "number", descending: true }}
        filters={[{ label: "Status", value: (e) => enquiryStatus(data, e), options: statusOptions("new", "under_discussion", "quotation_prepared", "converted", "closed") }]}
        columns={[
          { key: "number", label: "Enquiry No.", value: (e) => e.number, render: (e) => <button type="button" className="whitespace-nowrap font-semibold text-copper-dark" onClick={() => show(`?id=${e.id}`)}>{e.number}</button> },
          { key: "date", label: "Date", value: (e) => e.date, render: (e) => <span className="whitespace-nowrap">{formatDate(e.date)}</span> },
          { key: "customer", label: "Customer", value: (e) => e.customerName, render: (e) => <span className="font-medium">{e.customerName}</span> },
          { key: "product", label: "Product required", value: products, render: (e) => <span className="block min-w-44">{products(e)}</span> },
          { key: "qty", label: "Quantity", value: units, align: "right" },
          { key: "site", label: "Project / site", value: (e) => e.projectName || e.siteName },
          { key: "expected", label: "Expected delivery", value: (e) => e.expectedDate, render: (e) => <span className="whitespace-nowrap">{e.expectedDate ? formatDate(e.expectedDate) : "—"}</span> },
          { key: "status", label: "Status", value: (e) => enquiryStatus(data, e), render: (e) => <StatusPill status={enquiryStatus(data, e)} /> },
        ]}
        actions={(e) => {
          const status = enquiryStatus(data, e);
          return (
            <span className="flex justify-end gap-1.5">
              <Button variant="ghost" size="sm" onClick={() => show(`?id=${e.id}`)}>
                View
              </Button>
              {status !== "converted" && status !== "closed" && (
                <Button asChild variant="outline" size="sm">
                  <Link href={paths.newQuotation(e.id)}>Create Quotation</Link>
                </Button>
              )}
            </span>
          );
        }}
      />
      {creating && !selected && (
        <EnquiryForm
          erp={erp}
          onClose={close}
          onSaved={(id, goQuote) => (goQuote ? router.push(paths.newQuotation(id)) : show(""))}
        />
      )}
      {selected &&
        (editing === selected.id ? (
          <EnquiryForm erp={{ data, masters }} existing={selected} onClose={() => setEditing("")} onSaved={() => setEditing("")} />
        ) : (
          <EnquiryRecord erp={erp} enquiry={selected} onEdit={() => setEditing(selected.id)} onClose={close} />
        ))}
    </div>
  );
}

export const Enquiries = () => <ErpGate>{(erp) => <Page {...erp} />}</ErpGate>;
