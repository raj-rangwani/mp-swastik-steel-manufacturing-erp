"use client";

/* Printable documents. "Save as PDF" is the browser's own print destination. */
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/format";
import { lineAmounts, orderTotals } from "@/operations/purchase";
import { Totals } from "./orders";
import { ErpGate, Grid, nameIn, NotFound, num, placeName, rupees, type Erp } from "./kit";

export type PrintKind = "requisitions" | "orders" | "receipts" | "returns";

const Missing = ({ label }: { label: string }) => <span className="rounded border border-dashed border-amber px-1 text-[#7d5620]">[{label} to be provided]</span>;

function content({ masters, data }: Erp, kind: PrintKind, id: string | null) {
  const supplier = (supplierId: string): [string, React.ReactNode][] => {
    const s = masters.suppliers.find((x) => x.id === supplierId);
    return [
      ["Supplier", s?.name ?? "—"],
      ["Supplier address", [s?.address1, s?.city, s?.state, s?.pin].filter(Boolean).join(", ") || "—"],
      ["Supplier GSTIN", s?.gstin || "—"],
      ["Supplier contact", [s?.contactPerson, s?.mobile].filter(Boolean).join(" · ") || "—"],
    ];
  };

  if (kind === "requisitions") {
    const doc = data.requisitions.find((x) => x.id === id);
    if (!doc) return null;
    return {
      doc,
      title: "Purchase Requisition",
      facts: [
        ["Department", nameIn(masters.categories, doc.departmentId)],
        ["Requested by", nameIn(masters.employees, doc.requestedById)],
        ["Required by", formatDate(doc.requiredDate)],
        ["Status", doc.status],
      ] as [string, React.ReactNode][],
      table: (
        <Grid
          head={["#", "Code", "Material", "Quantity", "Warehouse", "Reason"]}
          numeric={[3]}
          rows={doc.lines.map((l, i) => [i + 1, l.materialCode, l.materialName, `${num(l.quantity)} ${l.unit}`, nameIn(masters.warehouses, l.warehouseId), l.reason || "—"])}
        />
      ),
      notes: doc.remarks,
      terms: "Internal request. It is not an order on any supplier.",
    };
  }
  if (kind === "orders") {
    const doc = data.orders.find((x) => x.id === id);
    if (!doc) return null;
    return {
      doc,
      title: "Purchase Order",
      facts: [
        ...supplier(doc.supplierId),
        ["Deliver to", nameIn(masters.warehouses, doc.warehouseId)],
        ["Billing address", doc.billingAddress || <Missing key="b" label="Billing address" />],
        ["Expected delivery", formatDate(doc.expectedDate)],
        ["Status", doc.status.replaceAll("_", " ")],
      ] as [string, React.ReactNode][],
      table: (
        <>
          <Grid
            head={["#", "Material", "Quantity", "Rate", "Disc.", "Taxable", "GST", "Total"]}
            numeric={[2, 3, 4, 5, 6, 7]}
            rows={doc.lines.map((l, i) => {
              const a = lineAmounts(l);
              return [i + 1, `${l.materialName} (${l.materialCode})${l.grade ? `, ${l.grade}` : ""}`, `${num(l.quantity)} ${l.unit}`, rupees(l.unitPrice), `${l.discountPercent}%`, rupees(a.taxable), `${l.gstRate}% · ${rupees(a.gst)}`, rupees(a.total)];
            })}
          />
          <div className="mt-4">
            <Totals totals={orderTotals(doc)} />
          </div>
        </>
      ),
      notes: doc.notes,
      terms: `Payment: ${doc.paymentTerms || "to be agreed"}. Delivery: ${doc.deliveryTerms || "to be agreed"}. Quote this order number on the delivery challan and invoice. Material is subject to inspection on receipt.`,
    };
  }
  if (kind === "receipts") {
    const doc = data.receipts.find((x) => x.id === id);
    if (!doc) return null;
    return {
      doc,
      title: "Goods Receipt Note",
      facts: [
        ...supplier(doc.supplierId),
        ["Purchase order", data.orders.find((o) => o.id === doc.orderId)?.number ?? "—"],
        ["Received by", nameIn(masters.employees, doc.receivedById)],
        ["Status", doc.status.replaceAll("_", " ")],
      ] as [string, React.ReactNode][],
      table: (
        <Grid
          head={["#", "Material", "Received", "Accepted", "Rejected", "Warehouse and location", "Batch"]}
          numeric={[2, 3, 4]}
          rows={doc.lines.map((l, i) => [i + 1, `${l.materialName} (${l.materialCode})`, `${num(l.received)} ${l.unit}`, num(l.accepted), num(l.rejected), placeName(masters, l.warehouseId, l.locationId), l.batchNumber || "—"])}
        />
      ),
      notes: doc.notes,
      terms: "Only accepted quantity is taken into stock. Rejected material is held for the supplier.",
    };
  }
  const doc = data.returns.find((x) => x.id === id);
  if (!doc) return null;
  return {
    doc,
    title: "Purchase Return",
    facts: [
      ...supplier(doc.supplierId),
      ["Original GRN", data.receipts.find((g) => g.id === doc.grnId)?.number ?? "—"],
      ["Returned from", placeName(masters, doc.warehouseId, doc.locationId)],
      ["Reason", doc.reason],
      ["Status", doc.status],
    ] as [string, React.ReactNode][],
    table: <Grid head={["#", "Code", "Material", "Return quantity"]} numeric={[3]} rows={[[1, doc.materialCode, doc.materialName, `${num(doc.quantity)} ${doc.unit}`]]} />,
    notes: doc.remarks,
    terms: "Please acknowledge receipt of the returned material and issue the corresponding credit note.",
  };
}

const LIST_LABEL: Record<PrintKind, string> = { requisitions: "requisitions", orders: "purchase orders", receipts: "goods receipts", returns: "purchase returns" };

function Sheet({ erp, kind }: { erp: Erp; kind: PrintKind }) {
  const id = useSearchParams().get("id");
  const view = content(erp, kind, id);
  const back = `/purchase/${kind}`;
  if (!view) return <NotFound back={back} label={`Back to ${LIST_LABEL[kind]}`} title="Document not found" />;
  const { settings } = erp.data;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Link href={`${back}/view?id=${id}`} className="inline-flex items-center gap-1.5 text-[13px] text-muted hover:text-ink">
          <ArrowLeft className="size-3.5" /> Back to {view.doc.number}
        </Link>
        <div className="flex items-center gap-3">
          <p className="text-xs text-muted">To download a PDF, choose “Save as PDF” as the printer.</p>
          <Button onClick={() => window.print()}>
            <Printer /> Print / Save as PDF
          </Button>
        </div>
      </div>
      <article className="mx-auto max-w-4xl space-y-5 rounded-xl border border-line bg-white p-8 text-[13px] shadow-card print:max-w-none print:rounded-none print:border-0 print:p-0 print:shadow-none">
        <header className="flex flex-wrap justify-between gap-4 border-b-2 border-graphite pb-4">
          <div>
            <p className="text-xl font-semibold tracking-tight text-charcoal">{settings.companyName}</p>
            <p className="max-w-xs">{settings.companyAddress || <Missing label="Registered address" />}</p>
            <p>GSTIN: {settings.companyGstin || <Missing label="Company GSTIN" />}</p>
          </div>
          <div className="text-right">
            <p className="eyebrow text-copper-dark">{view.title}</p>
            <p className="font-mono text-base font-semibold">{view.doc.number}</p>
            <p>Date: {formatDate(view.doc.date)}</p>
            {view.doc.isSample && <p className="mt-1 font-semibold text-critical-dark">ILLUSTRATIVE RECORD · NOT A VALID DOCUMENT</p>}
          </div>
        </header>
        <dl className="grid grid-cols-2 gap-x-8 gap-y-2">
          {view.facts.map(([label, value]) => (
            <div key={label}>
              <dt className="text-[10.5px] font-semibold uppercase tracking-wide text-muted">{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        {view.table}
        {view.notes && <p>Notes: {view.notes}</p>}
        <div>
          <p className="text-[10.5px] font-semibold uppercase tracking-wide text-muted">Terms and conditions</p>
          <p>{view.terms}</p>
        </div>
        <footer className="flex justify-between gap-8 pt-16">
          {["Prepared by", "Authorised signatory"].map((label) => (
            <p key={label} className="w-52 border-t border-ink pt-1 text-center">
              {label}
            </p>
          ))}
        </footer>
      </article>
    </div>
  );
}

export const PrintDocument = ({ kind }: { kind: PrintKind }) => <ErpGate>{(erp) => <Sheet erp={erp} kind={kind} />}</ErpGate>;
