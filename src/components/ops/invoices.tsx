"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { usePermissions } from "@/auth/use-permissions";
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Clock,
  Eye,
  FileText,
  IndianRupee,
  Plus,
  Printer,
  ReceiptText,
  Wallet,
} from "lucide-react";
import { ConfirmDialog, type Confirmation } from "@/components/masters/confirm-dialog";
import { PageHeader } from "@/components/masters/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Tooltip } from "@/components/ui/tooltip";
import { addDays, toBusinessDate } from "@/lib/date";
import { formatDate, formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { sum } from "@/operations/core";
import { billable, dueDateFor, invoiceAction, isInterState, lineAmounts, matchInvoice, orderTotals, saveInvoice, uninvoicedReceipts, type InvoiceInput } from "@/operations/purchase";
import { run } from "@/operations/store";
import type { MasterData } from "@/types/masters";
import type { Invoice, OperationsData } from "@/types/operations";
import { PrintableSupplierInvoice, type SupplierInvoicePrintData } from "./print-views";
import {
  ApproveDialog,
  Cell,
  DataTable,
  ErpGate,
  FormGrid,
  Grid,
  NotFound,
  num,
  rupees,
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

const MS_PER_DAY = 86_400_000;
function daysBetween(fromIso: string, toIso: string): number {
  return Math.round((new Date(`${toIso}T00:00:00Z`).getTime() - new Date(`${fromIso}T00:00:00Z`).getTime()) / MS_PER_DAY);
}

function buildInvoicePrintData(doc: Invoice, masters: MasterData, data: OperationsData): SupplierInvoicePrintData {
  const supplier = masters.suppliers.find((s) => s.id === doc.supplierId);
  const { settings } = data;
  return {
    company: {
      name: settings.companyName,
      address: settings.companyAddress || undefined,
      state: settings.companyState || undefined,
      gstin: settings.companyGstin || undefined,
    },
    recordNumber: doc.number,
    supplierInvoiceNumber: doc.supplierInvoiceNumber,
    invoiceDate: doc.invoiceDate,
    recordedDate: doc.date,
    dueDate: doc.dueDate || undefined,
    purchaseOrderNumber: orderNo(data, doc.orderId),
    grnNumbers: doc.grnIds.map((id) => data.receipts.find((g) => g.id === id)?.number ?? "").filter(Boolean),
    recordStatus: statusLabel(doc.status),
    paymentStatus: statusLabel(doc.paymentStatus),
    supplier: {
      name: supplier?.name ?? doc.supplierName,
      contactPerson: supplier?.contactPerson || undefined,
      phone: supplier?.mobile || undefined,
      email: supplier?.email || undefined,
      address: [supplier?.address1, supplier?.city, supplier?.state, supplier?.pin].filter(Boolean).join(", ") || undefined,
      gstin: supplier?.gstin || undefined,
    },
    lines: doc.lines.map((line) => {
      const material = masters.materials.find((m) => m.id === line.materialId);
      return {
        materialCode: material?.code,
        materialName: line.materialName,
        hsnCode: material?.hsnCode || undefined,
        quantity: line.quantity,
        unit: line.unit,
        rate: line.unitPrice,
        gstRate: line.gstRate,
      };
    }),
    totals: {
      subtotal: doc.taxable,
      taxableAmount: doc.taxable,
      cgst: doc.cgst,
      sgst: doc.sgst,
      igst: doc.igst,
      otherCharges: doc.otherCharges,
      grandTotal: doc.total,
    },
    remarks: [doc.notes, doc.approvalNote && `Approval note: ${doc.approvalNote}`].filter(Boolean).join("\n") || undefined,
    recordedBy: doc.history.find((h) => h.action === "Recorded")?.by,
    authorisedBy: doc.history.find((h) => h.action === "Approved")?.by,
  };
}

function Comparison({ match }: { match: ReturnType<typeof matchInvoice> }) {
  return (
    <div className="space-y-3">
      <div className="overflow-x-auto">
        <table className="w-full text-[13px]">
          <thead>
            <tr className="border-b border-line text-[10.5px] font-semibold uppercase tracking-wide text-muted">
              <th className="px-3 py-2.5 text-left">Material</th>
              <th className="px-3 py-2.5 text-right">Qty (Bill / PO)</th>
              <th className="px-3 py-2.5 text-right">Rate (Bill / PO)</th>
              <th className="px-3 py-2.5 text-right">GST</th>
              <th className="px-3 py-2.5 text-right">Line Total</th>
              <th className="px-3 py-2.5 text-left">Check</th>
            </tr>
          </thead>
          <tbody>
            {match.rows.map((r) => {
              const rateDiff = Math.round((r.unitPrice - r.orderRate) * 100) / 100;
              const qtyMismatch = r.quantity > r.billableQuantity;
              const gstMismatch = r.gstRate !== r.orderGst;
              const hasIssue = r.issues.length > 0;
              const lineTotal = Math.round(r.quantity * r.unitPrice * (1 + r.gstRate / 100) * 100) / 100;
              return (
                <tr
                  key={r.materialId}
                  className={cn(
                    "border-b border-line/70 transition-colors last:border-0",
                    hasIssue ? "bg-critical/[0.035] hover:bg-critical/[0.06]" : "hover:bg-canvas/50",
                  )}
                >
                  <td className="px-3 py-3">
                    <span className="font-bold text-charcoal">{r.materialName}</span>
                    <span className="block text-[11px] text-muted">
                      GRN accepted: {num(r.acceptedQuantity)} {r.unit} · Unbilled: {num(r.billableQuantity)} {r.unit}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums">
                    <span className={cn("font-bold", qtyMismatch ? "text-critical-dark" : "text-charcoal")}>
                      {num(r.quantity)} {r.unit}
                    </span>
                    <span className="block text-[11px] text-muted">PO: {num(r.orderedQuantity)}</span>
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums">
                    <span className={cn("font-bold", Math.abs(rateDiff) > 0.009 ? "text-critical-dark" : "text-charcoal")}>
                      {rupees(r.unitPrice)}
                    </span>
                    <span className="block text-[11px] text-muted">
                      PO: {rupees(r.orderRate)}
                      {Math.abs(rateDiff) > 0.009 && (
                        <span className={cn("ml-1 font-semibold", rateDiff > 0 ? "text-critical-dark" : "text-[#047857]")}>
                          ({rateDiff > 0 ? "+" : "−"}₹{Math.abs(rateDiff).toFixed(2)})
                        </span>
                      )}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums">
                    <span className={cn("font-semibold", gstMismatch ? "text-critical-dark" : "text-charcoal")}>
                      {r.gstRate}%
                    </span>
                    {gstMismatch && <span className="block text-[11px] text-muted">PO: {r.orderGst}%</span>}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 text-right font-bold tabular-nums text-charcoal">
                    {rupees(lineTotal)}
                  </td>
                  <td className="px-3 py-3">
                    {hasIssue ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-critical/35 bg-critical/10 px-2.5 py-0.5 text-[11px] font-semibold text-critical-dark">
                        <AlertTriangle className="size-3" /> {r.issues.join("; ")}
                      </span>
                    ) : r.quantity < r.billableQuantity ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-amber/40 bg-amber/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#a35a00]">
                        Billed short
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full border border-success/35 bg-success/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#047857]">
                        <CheckCircle2 className="size-3" /> Match OK
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {match.differences.length > 0 && (
        <div className="rounded-xl border border-critical/35 bg-linear-to-r from-critical/[0.08] to-critical/[0.03] px-4 py-3 text-[12.5px] text-critical-dark shadow-[0_4px_14px_-8px_rgb(192_90_82_/_0.35)]">
          <p className="mb-1.5 flex items-center gap-1.5 font-bold uppercase tracking-wider text-[10.5px]">
            <AlertTriangle className="size-3.5" /> Amount Differences vs Purchase Order
          </p>
          <ul className="grid gap-1 sm:grid-cols-2">
            {match.differences.map((d) => (
              <li key={d} className="font-medium">
                {d}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

type InvoiceQuickFilter = "all" | "needs_review" | "unpaid" | "paid";

function List({ masters, data }: Erp) {
  const today = toBusinessDate(new Date());
  const [quick, setQuick] = useState<InvoiceQuickFilter>("all");
  const [printDoc, setPrintDoc] = useState<Invoice | null>(null);
  const pending = uninvoicedReceipts(data);

  const enriched = data.invoices.map((inv) => {
    const match = matchInvoice(data, inv, inv.id);
    const diffDays = inv.dueDate ? daysBetween(today, inv.dueDate) : 999;
    const overdue = inv.status !== "cancelled" && inv.paymentStatus === "unpaid" && diffDays < 0;
    const needsReview = inv.status === "recorded" || match.status === "mismatch";
    return {
      inv,
      matchStatus: match.status,
      poNumber: orderNo(data, inv.orderId),
      grnText: grnNos(data, inv.grnIds),
      gst: gstOf(inv),
      overdue,
      overdueDays: overdue ? Math.abs(diffDays) : 0,
      needsReview,
    };
  });

  const live = enriched.filter((r) => r.inv.status !== "cancelled");
  const totalValue = sum(live, (r) => r.inv.total);
  const unpaidRows = live.filter((r) => r.inv.paymentStatus === "unpaid");
  const unpaidValue = sum(unpaidRows, (r) => r.inv.total);
  const paidRows = live.filter((r) => r.inv.paymentStatus === "paid");
  const paidValue = sum(paidRows, (r) => r.inv.total);
  const reviewRows = live.filter((r) => r.needsReview);
  const mismatchCount = live.filter((r) => r.matchStatus === "mismatch").length;

  const visibleRows = enriched.filter((r) => {
    if (quick === "needs_review") return r.inv.status !== "cancelled" && r.needsReview;
    if (quick === "unpaid") return r.inv.status !== "cancelled" && r.inv.paymentStatus === "unpaid";
    if (quick === "paid") return r.inv.status !== "cancelled" && r.inv.paymentStatus === "paid";
    return true;
  });

  const cards: {
    id: InvoiceQuickFilter;
    label: string;
    value: string;
    hint: string;
    icon: typeof FileText;
    bar: string;
    wash: string;
    iconClass: string;
    ring: string;
    pulse?: boolean;
  }[] = [
    {
      id: "all",
      label: "Total Billed",
      value: formatMoney(totalValue),
      hint: `${live.length} active invoice${live.length === 1 ? "" : "s"}`,
      icon: IndianRupee,
      bar: "from-blue-800 to-sky-500",
      wash: "from-blue-600/[0.07]",
      iconClass: "bg-graphite/8 text-charcoal ring-1 ring-graphite/12",
      ring: "border-graphite/45 ring-2 ring-graphite/15",
    },
    {
      id: "needs_review",
      label: "Needs Review",
      value: String(reviewRows.length),
      hint: mismatchCount > 0 ? `${mismatchCount} rate/qty mismatch` : "Pending approval",
      icon: AlertTriangle,
      bar: mismatchCount > 0 ? "from-critical to-amber" : "from-amber to-[#fbbf24]",
      wash: mismatchCount > 0 ? "from-critical/[0.07]" : "from-amber/[0.07]",
      iconClass:
        mismatchCount > 0
          ? "bg-critical/15 text-critical-dark ring-1 ring-critical/25"
          : "bg-amber/15 text-[#a35a00] ring-1 ring-amber/25",
      ring: mismatchCount > 0 ? "border-critical/60 ring-2 ring-critical/20" : "border-amber/60 ring-2 ring-amber/20",
      pulse: reviewRows.length > 0,
    },
    {
      id: "unpaid",
      label: "Unpaid Balance",
      value: formatMoney(unpaidValue),
      hint: `${unpaidRows.length} awaiting payment`,
      icon: Clock,
      bar: "from-copper to-copper-light",
      wash: "from-copper/[0.06]",
      iconClass: "bg-copper/15 text-copper-dark ring-1 ring-copper/25",
      ring: "border-copper/60 ring-2 ring-copper/20",
    },
    {
      id: "paid",
      label: "Settled / Paid",
      value: formatMoney(paidValue),
      hint: `${paidRows.length} marked paid`,
      icon: Wallet,
      bar: "from-success to-[#34d399]",
      wash: "from-success/[0.07]",
      iconClass: "bg-success/15 text-[#047857] ring-1 ring-success/25",
      ring: "border-success/55 ring-2 ring-success/20",
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        icon={ReceiptText}
        eyebrow="Purchase Management"
        title="Supplier Invoices"
        description=""
        actions={
          <Button asChild>
            <Link href={`${BASE}/new`}>
              <Plus /> Record Invoice
            </Link>
          </Button>
        }
      />

      {/* Interactive KPI filter cards */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card, index) => {
          const active = quick === card.id && card.id !== "all";
          const Icon = card.icon;
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => setQuick((cur) => (cur === card.id ? "all" : card.id))}
              style={{ animationDelay: `${index * 40}ms` }}
              className="group block text-left animate-rise focus-visible:outline-none"
            >
              <Card
                className={cn(
                  "relative h-full overflow-hidden bg-linear-to-br to-white p-4 transition-all duration-200 group-hover:-translate-y-0.5 group-hover:shadow-lift",
                  card.wash,
                  active && card.ring,
                )}
              >
                <span className={cn("absolute inset-x-0 top-0 h-[3px] bg-linear-to-r", card.bar)} />
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 text-xs font-medium text-muted">
                      {card.label}
                      {card.pulse && <span className="size-1.5 animate-pulse-soft rounded-full bg-critical" />}
                    </p>
                    <p className="mt-1 truncate text-2xl font-bold tabular-nums tracking-tight text-charcoal">
                      {card.value}
                    </p>
                  </div>
                  <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl transition-transform duration-200 group-hover:scale-105", card.iconClass)}>
                    <Icon className="size-4" />
                  </span>
                </div>
                <p
                  className={cn(
                    "mt-1.5 text-[11.5px]",
                    card.id === "needs_review" && mismatchCount > 0 ? "font-semibold text-critical-dark" : "text-muted",
                  )}
                >
                  {card.hint}
                </p>
              </Card>
            </button>
          );
        })}
      </div>

      {/* Actionable Ready-to-Bill GRN ribbon */}
      {pending.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-copper/25 bg-linear-to-r from-copper/[0.07] via-white to-amber/[0.05] px-4 py-3 shadow-[0_6px_18px_-10px_rgb(196_116_63_/_0.32)] animate-rise">
          <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-copper-dark">
            <span className="size-2 animate-pulse-soft rounded-full bg-copper" />
            Ready to bill ({pending.length})
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {pending.map((g) => (
              <Link
                key={g.id}
                href={`${BASE}/new?grn=${g.id}`}
                className="inline-flex items-center gap-1 rounded-full border border-copper/35 bg-white px-2.5 py-1 font-mono text-[11.5px] font-semibold text-copper-dark shadow-[0_1px_4px_-1px_rgb(19_29_38_/_0.08)] transition-all duration-150 hover:-translate-y-px hover:border-copper hover:bg-copper hover:text-white hover:shadow-copper"
              >
                {g.number}
                <ArrowRight className="size-3" />
              </Link>
            ))}
          </div>
        </div>
      )}

      <DataTable
        rows={visibleRows}
        rowKey={(r) => r.inv.id}
        href={(r) => `${BASE}/view?id=${r.inv.id}`}
        searchLabel="Search invoices"
        initialSort={{ key: "number", descending: true }}
        dateOf={(r) => r.inv.invoiceDate}
        filters={[
          { label: "Matching", value: (r) => r.matchStatus, options: statusOptions("matched", "partial", "mismatch") },
          { label: "Payment", value: (r) => r.inv.paymentStatus, options: statusOptions("unpaid", "paid") },
        ]}
        columns={[
          {
            key: "number",
            label: "Invoice",
            value: (r) => `${r.inv.supplierInvoiceNumber} ${r.inv.number}`,
            render: (r) => (
              <div className="min-w-28">
                <span
                  className={cn(
                    "block font-mono text-[12.5px] font-bold",
                    r.matchStatus === "mismatch"
                      ? "text-critical-dark"
                      : r.inv.paymentStatus === "paid"
                        ? "text-[#047857]"
                        : "text-charcoal",
                  )}
                >
                  {r.inv.supplierInvoiceNumber}
                </span>
                <span className="mt-0.5 block font-mono text-[10.5px] text-muted">{r.inv.number}</span>
              </div>
            ),
          },
          {
            key: "supplier",
            label: "Supplier & Ref",
            value: (r) => `${r.inv.supplierName} ${r.poNumber} ${r.grnText}`,
            render: (r) => (
              <div className="min-w-44">
                <span className="block font-semibold text-charcoal">{r.inv.supplierName}</span>
                <span className="mt-0.5 block font-mono text-[10.5px] text-muted">
                  {r.poNumber} · {r.grnText || "—"}
                </span>
              </div>
            ),
          },
          {
            key: "date",
            label: "Invoice Date",
            value: (r) => r.inv.invoiceDate,
            render: (r) => (
              <div className="whitespace-nowrap">
                <span className="block font-medium text-charcoal tabular-nums">{formatDate(r.inv.invoiceDate)}</span>
                {r.overdue ? (
                  <span className="mt-0.5 inline-flex items-center gap-1 rounded bg-critical/10 px-1.5 py-px text-[10.5px] font-semibold text-critical-dark">
                    <AlertTriangle className="size-3" /> {r.overdueDays}d overdue
                  </span>
                ) : (
                  r.inv.dueDate && (
                    <span className="mt-0.5 block text-[10.5px] text-muted tabular-nums">
                      Due {formatDate(r.inv.dueDate)}
                    </span>
                  )
                )}
              </div>
            ),
          },
          {
            key: "amount",
            label: "Amount",
            value: (r) => r.inv.total,
            align: "right",
            render: (r) => (
              <div className="whitespace-nowrap">
                <span
                  className={cn(
                    "block text-[13.5px] font-bold tabular-nums",
                    r.inv.paymentStatus === "paid"
                      ? "text-[#047857]"
                      : r.matchStatus === "mismatch"
                        ? "text-critical-dark"
                        : "text-charcoal",
                  )}
                >
                  {rupees(r.inv.total)}
                </span>
                <span className="mt-0.5 block text-[10.5px] text-muted tabular-nums">
                  GST {rupees(r.gst)}
                </span>
              </div>
            ),
          },
          {
            key: "match",
            label: "Match",
            value: (r) => statusLabel(r.matchStatus),
            render: (r) => <StatusPill status={r.matchStatus} />,
          },
          {
            key: "payment",
            label: "Status",
            value: (r) => (r.inv.status === "recorded" ? "Pending Approval" : statusLabel(r.inv.paymentStatus)),
            render: (r) => (
              <StatusPill status={r.inv.status === "cancelled" ? "cancelled" : r.inv.status === "recorded" ? "recorded" : r.inv.paymentStatus} />
            ),
          },
        ]}
        actions={(r) => (
          <div className="inline-flex items-center gap-1.5">
            {r.inv.status === "recorded" && (
              <Button
                asChild
                variant="outline"
                size="sm"
                className={cn(
                  "h-7 px-2.5 text-xs",
                  r.matchStatus === "mismatch"
                    ? "border-critical/45 bg-critical/10 text-critical-dark hover:bg-critical/15"
                    : "border-amber/45 bg-amber/10 text-[#945200] hover:bg-amber/20",
                )}
              >
                <Link href={`${BASE}/view?id=${r.inv.id}`}>
                  <Eye className="size-3.5" /> Review
                </Link>
              </Button>
            )}
            <Tooltip side="top" label="Print invoice record">
              <Button
                variant="ghost"
                size="icon"
                className="size-7 text-steel hover:text-copper-dark"
                aria-label={`Print ${r.inv.supplierInvoiceNumber}`}
                onClick={() => setPrintDoc(r.inv)}
              >
                <Printer className="size-3.5" />
              </Button>
            </Tooltip>
          </div>
        )}
      />

      <Dialog open={printDoc !== null} onOpenChange={(open) => !open && setPrintDoc(null)}>
        {printDoc && (
          <DialogContent className="flex max-h-[calc(100vh-2rem)] w-[calc(100%-2rem)] max-w-4xl flex-col overflow-hidden p-0">
            <DialogTitle className="sr-only">Print {printDoc.supplierInvoiceNumber}</DialogTitle>
            <div className="flex-1 overflow-y-auto bg-canvas p-4 sm:p-6">
              <PrintableSupplierInvoice
                data={buildInvoicePrintData(printDoc, masters, data)}
                onBack={() => setPrintDoc(null)}
                backLabel="Close"
              />
            </div>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}

function View({ masters, data }: Erp) {
  const id = useSearchParams().get("id");
  const today = toBusinessDate(new Date());
  const [approving, setApproving] = useState(false);
  const { can } = usePermissions();
  const [printOpen, setPrintOpen] = useState(false);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const doc = data.invoices.find((i) => i.id === id);
  if (!doc) return <NotFound back={BASE} label="Back to the invoice register" />;

  const match = matchInvoice(data, doc, doc.id);
  const diffDays = doc.dueDate ? daysBetween(today, doc.dueDate) : 999;
  const overdue = doc.status !== "cancelled" && doc.paymentStatus === "unpaid" && diffDays < 0;
  const act = (action: "cancel" | "paid" | "unpaid", done: string) =>
    void run((d, ctx) => invoiceAction(d, masters, ctx, doc.id, action), `${doc.number} ${done}`);

  const headerBandClass =
    match.status === "mismatch"
      ? "from-critical/[0.08] via-white to-amber/[0.04]"
      : match.status === "partial"
        ? "from-amber/[0.08] via-white to-canvas/40"
        : "from-success/[0.08] via-white to-canvas/40";

  return (
    <div className="space-y-4">
      <PageHeader
        icon={ReceiptText}
        eyebrow={`Supplier Invoice · ${doc.number}`}
        title={doc.supplierInvoiceNumber}
        badge={
          <div className="flex flex-wrap items-center gap-1.5">
            <StatusPill status={match.status} />
            <StatusPill status={doc.status === "cancelled" ? "cancelled" : doc.status === "recorded" ? "recorded" : doc.paymentStatus} />
          </div>
        }
        description=""
        actions={
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" onClick={() => setPrintOpen(true)}>
              <Printer /> Print / PDF
            </Button>
            {doc.status !== "cancelled" && doc.paymentStatus === "unpaid" && can("purchase.invoice", "cancel") && (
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
            {doc.status === "recorded" && can("purchase.invoice", "approve") && <Button variant="success" onClick={() => setApproving(true)}>Approve</Button>}
            {doc.status === "approved" &&
              can("purchase.invoice", "manage") &&
              (doc.paymentStatus === "unpaid" ? (
                <Button variant="success" onClick={() => act("paid", "marked paid")}>Mark as paid</Button>
              ) : (
                <Button variant="outline" onClick={() => act("unpaid", "marked unpaid")}>
                  Mark as unpaid
                </Button>
              ))}
          </div>
        }
      />

      {/* Single unified executive invoice card */}
      <Card className="overflow-hidden p-0 animate-rise">
        {/* Colored status-graded summary band */}
        <div className={cn("grid gap-5 border-b border-line bg-linear-to-r px-6 py-5 sm:grid-cols-2 lg:grid-cols-4", headerBandClass)}>
          <div className="min-w-0">
            <p className="text-[10.5px] font-semibold uppercase tracking-wider text-muted">Supplier</p>
            <p className="mt-1 flex items-center gap-1.5 text-[16px] font-bold text-charcoal">
              <Building2 className="size-4 shrink-0 text-steel" />
              <span className="truncate">{doc.supplierName}</span>
            </p>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <Link
                href={`/purchase/orders/view?id=${doc.orderId}`}
                className="rounded-full border border-line bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-copper-dark hover:border-copper-light"
              >
                {orderNo(data, doc.orderId)}
              </Link>
              {doc.grnIds.map((grnId) => {
                const grn = data.receipts.find((g) => g.id === grnId);
                return (
                  <Link
                    key={grnId}
                    href={`/purchase/receipts/view?id=${grnId}`}
                    className="rounded-full border border-line bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-steel hover:border-copper-light hover:text-copper-dark"
                  >
                    {grn?.number ?? "GRN"}
                  </Link>
                );
              })}
            </div>
          </div>

          <div>
            <p className="text-[10.5px] font-semibold uppercase tracking-wider text-muted">Invoice & Due Date</p>
            <p className="mt-1 text-[15px] font-bold text-charcoal tabular-nums">
              {formatDate(doc.invoiceDate)}
            </p>
            <p
              className={cn(
                "mt-0.5 text-[12px] font-semibold tabular-nums",
                overdue ? "text-critical-dark" : doc.paymentStatus === "paid" ? "text-[#047857]" : "text-muted",
              )}
            >
              {doc.paymentStatus === "paid"
                ? "Paid"
                : overdue
                  ? `Overdue by ${Math.abs(diffDays)}d`
                  : doc.dueDate
                    ? `Due ${formatDate(doc.dueDate)}`
                    : "—"}
            </p>
          </div>

          <div>
            <p className="text-[10.5px] font-semibold uppercase tracking-wider text-muted">Tax Breakdown</p>
            <p className="mt-1 text-[13.5px] font-semibold text-charcoal tabular-nums">
              Taxable: {rupees(doc.taxable)}
            </p>
            <p className="mt-0.5 text-[12px] text-muted tabular-nums">
              {doc.igst > 0
                ? `IGST: ${rupees(doc.igst)}`
                : `CGST: ${rupees(doc.cgst)} · SGST: ${rupees(doc.sgst)}`}
              {doc.otherCharges > 0 && ` · +${rupees(doc.otherCharges)}`}
            </p>
          </div>

          <div className="sm:text-right">
            <p className="text-[10.5px] font-semibold uppercase tracking-wider text-muted">Invoice Total</p>
            <p
              className={cn(
                "mt-1 text-[24px] font-bold leading-tight tracking-tight tabular-nums",
                match.status === "mismatch"
                  ? "text-critical-dark"
                  : doc.paymentStatus === "paid"
                    ? "text-[#047857]"
                    : "text-charcoal",
              )}
            >
              {rupees(doc.total)}
            </p>
            <p className="mt-0.5 text-[11.5px] font-medium text-muted">
              GST total {rupees(gstOf(doc))}
            </p>
          </div>
        </div>

        {/* Embedded 3-way match comparison */}
        <div className="px-6 py-4">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-steel">
              Order, Receipt &amp; Invoice Verification
            </p>
            <p className="text-xs text-muted">Differences under ₹1 are treated as rounding.</p>
          </div>
          <Comparison match={match} />
        </div>

        {/* Conditional notes footer */}
        {(doc.notes || doc.approvalNote) && (
          <div className="flex flex-wrap gap-x-8 gap-y-2 border-t border-line bg-canvas/45 px-6 py-3 text-[12.5px]">
            {doc.notes && (
              <p className="text-ink">
                <strong className="font-semibold text-muted">Note:</strong> {doc.notes}
              </p>
            )}
            {doc.approvalNote && (
              <p className="text-ink">
                <strong className="font-semibold text-muted">Approval Reason:</strong> {doc.approvalNote}
              </p>
            )}
          </div>
        )}
      </Card>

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

      <Dialog open={printOpen} onOpenChange={setPrintOpen}>
        {printOpen && (
          <DialogContent className="flex max-h-[calc(100vh-2rem)] w-[calc(100%-2rem)] max-w-4xl flex-col overflow-hidden p-0">
            <DialogTitle className="sr-only">Print {doc.supplierInvoiceNumber}</DialogTitle>
            <div className="flex-1 overflow-y-auto bg-canvas p-4 sm:p-6">
              <PrintableSupplierInvoice
                data={buildInvoicePrintData(doc, masters, data)}
                onBack={() => setPrintOpen(false)}
                backLabel="Close"
              />
            </div>
          </DialogContent>
        )}
      </Dialog>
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
