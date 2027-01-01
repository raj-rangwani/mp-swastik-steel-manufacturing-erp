"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Eye,
  PackagePlus,
  Pencil,
  Plus,
  Printer,
  ShoppingCart,
  Trash2,
} from "lucide-react";
import { ConfirmDialog, type Confirmation } from "@/components/masters/confirm-dialog";
import { PageHeader } from "@/components/masters/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { addDays, toBusinessDate } from "@/lib/date";
import { formatDate, formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { newId, qty, round, sum } from "@/operations/core";
import {
  grnState,
  isInterState,
  lineAmounts,
  orderAction,
  orderedByRequisitionLine,
  orderState,
  orderTotals,
  receivedByOrderLine,
  saveOrder,
  type OrderAction,
} from "@/operations/purchase";
import { lastPurchaseCost, stockRows } from "@/operations/stock";
import { run } from "@/operations/store";
import type { MaterialMaster } from "@/types/masters";
import type { OperationsData, PurchaseOrder } from "@/types/operations";
import {
  ApproveDialog,
  Cell,
  DataTable,
  ErpGate,
  Facts,
  FormGrid,
  Grid,
  History,
  nameIn,
  NotFound,
  num,
  options,
  rupees,
  SampleTag,
  SelectField,
  StatusPill,
  statusLabel,
  statusOptions,
  TextField,
  toNumber,
  type Erp,
  useFormRound,
} from "./kit";
import { QuickMaterial, QuickSupplier } from "./quick-records";

const BASE = "/purchase/orders";

export function Totals({ totals }: { totals: ReturnType<typeof orderTotals> }) {
  const rows: [string, number][] = [
    ["Subtotal", totals.subtotal],
    ["Discount", -totals.discount],
    ["Taxable value", totals.taxable],
    ...(totals.igst ? ([["IGST", totals.igst]] as [string, number][]) : ([["CGST", totals.cgst], ["SGST", totals.sgst]] as [string, number][])),
    ["Other charges", totals.otherCharges],
  ];
  return (
    <dl className="ml-auto w-full max-w-xs space-y-1 text-[13px] tabular-nums">
      {rows.map(([label, value]) => (
        <div key={label} className="flex justify-between">
          <dt className="text-muted">{label}</dt>
          <dd>{rupees(value)}</dd>
        </div>
      ))}
      <div className="flex justify-between border-t border-line pt-1.5 text-base font-semibold">
        <dt>Grand total</dt>
        <dd>{rupees(totals.grandTotal)}</dd>
      </div>
    </dl>
  );
}

const quantityText = (order: PurchaseOrder) => {
  const units = new Map<string, number>();
  for (const l of order.lines) units.set(l.unit, qty((units.get(l.unit) ?? 0) + l.quantity));
  return [...units].map(([unit, total]) => `${num(total)} ${unit}`).join(", ");
};

type QuickFilter = "all" | "needs_action" | "awaiting" | "overdue" | "completed" | "draft" | "pending_approval" | "approved" | "partially_received" | "fully_received";

const MS_PER_DAY = 86_400_000;
function daysBetween(fromIso: string, toIso: string): number {
  const from = new Date(`${fromIso}T00:00:00Z`).getTime();
  const to = new Date(`${toIso}T00:00:00Z`).getTime();
  return Math.round((to - from) / MS_PER_DAY);
}

const AMOUNT_TONE: Record<string, string> = {
  fully_received: "text-[#2b684d]",
  partially_received: "text-[#8a5b1d]",
  approved: "text-charcoal",
  pending_approval: "text-[#8a5b1d]",
  draft: "text-steel",
  cancelled: "text-muted line-through",
  rejected: "text-critical-dark line-through",
  closed: "text-steel",
};

const PO_NO_TONE: Record<string, string> = {
  fully_received: "text-[#2b684d]",
  partially_received: "text-[#9a5226]",
  approved: "text-copper-dark",
  pending_approval: "text-[#8a5b1d]",
  draft: "text-steel",
  cancelled: "text-muted",
  rejected: "text-critical-dark",
  closed: "text-steel",
};

function List({ data }: Erp) {
  const today = toBusinessDate(new Date());
  const [quick, setQuick] = useState<QuickFilter>("all");
  const receivedMap = receivedByOrderLine(data);

  const enriched = data.orders.map((order) => {
    const state = orderState(data, order);
    const total = orderTotals(order).grandTotal;
    const orderedVal = sum(order.lines, (l) => l.quantity * l.unitPrice);
    const arrivedVal = sum(order.lines, (l) => Math.min(receivedMap.get(l.id)?.received ?? 0, l.quantity) * l.unitPrice);
    const share = orderedVal ? Math.round((arrivedVal / orderedVal) * 100) : 0;
    const awaiting = state === "approved" || state === "partially_received";
    const diffDays = daysBetween(today, order.expectedDate);
    const overdueDays = awaiting && diffDays < 0 ? Math.abs(diffDays) : 0;
    const dueSoon = awaiting && diffDays >= 0 && diffDays <= 3;
    return { order, state, total, share, awaiting, overdueDays, dueSoon, diffDays };
  });

  const countOf = (predicate: (row: (typeof enriched)[number]) => boolean) => enriched.filter(predicate).length;
  const approvedValue = sum(
    enriched.filter((r) => ["approved", "partially_received", "fully_received", "closed"].includes(r.state)),
    (r) => r.total,
  );
  const completedValue = sum(
    enriched.filter((r) => r.state === "fully_received"),
    (r) => r.total,
  );
  const needsActionCount = countOf((r) => r.state === "draft" || r.state === "pending_approval");
  const pendingApprovalCount = countOf((r) => r.state === "pending_approval");
  const awaitingCount = countOf((r) => r.awaiting);
  const overdueCount = countOf((r) => r.overdueDays > 0);
  const completedCount = countOf((r) => r.state === "fully_received");

  const filteredRows = enriched.filter((r) => {
    if (quick === "all") return true;
    if (quick === "needs_action") return r.state === "draft" || r.state === "pending_approval";
    if (quick === "awaiting") return r.awaiting;
    if (quick === "overdue") return r.overdueDays > 0;
    if (quick === "completed") return r.state === "fully_received";
    return r.state === quick;
  });

  const suppliers = [...new Map(data.orders.map((o) => [o.supplierId, o.supplierName]))].map(([value, label]) => ({
    value,
    label,
  }));

  const cards: {
    id: QuickFilter;
    label: string;
    value: React.ReactNode;
    hint: string;
    icon: typeof ShoppingCart;
    bar: string;
    wash: string;
    iconClass: string;
    ring: string;
    pulse?: boolean;
  }[] = [
    {
      id: "all",
      label: "All Orders",
      value: enriched.length,
      hint: `${formatMoney(approvedValue)} placed`,
      icon: ShoppingCart,
      bar: "from-graphite to-steel",
      wash: "from-steel/[0.06]",
      iconClass: "bg-graphite/8 text-charcoal ring-1 ring-graphite/12",
      ring: "border-graphite/45 ring-2 ring-graphite/15",
    },
    {
      id: "needs_action",
      label: "Needs Action",
      value: needsActionCount,
      hint: `${pendingApprovalCount} pending approval · ${countOf((r) => r.state === "draft")} draft`,
      icon: Clock,
      bar: "from-amber to-[#e3b165]",
      wash: "from-amber/[0.08]",
      iconClass: "bg-amber/15 text-[#8a5b1d] ring-1 ring-amber/25",
      ring: "border-amber/60 ring-2 ring-amber/20",
      pulse: pendingApprovalCount > 0,
    },
    {
      id: "awaiting",
      label: "Awaiting Delivery",
      value: awaitingCount,
      hint: overdueCount > 0 ? `${overdueCount} overdue past expected date` : "All deliveries on schedule",
      icon: overdueCount > 0 ? AlertCircle : PackagePlus,
      bar: overdueCount > 0 ? "from-critical to-copper" : "from-copper to-copper-light",
      wash: overdueCount > 0 ? "from-critical/[0.07]" : "from-copper/[0.06]",
      iconClass:
        overdueCount > 0
          ? "bg-critical/15 text-critical-dark ring-1 ring-critical/25"
          : "bg-copper/15 text-copper-dark ring-1 ring-copper/25",
      ring: overdueCount > 0 ? "border-critical/60 ring-2 ring-critical/20" : "border-copper/60 ring-2 ring-copper/20",
    },
    {
      id: "completed",
      label: "Fully Received",
      value: completedCount,
      hint: `${formatMoney(completedValue)} received`,
      icon: CheckCircle2,
      bar: "from-success to-[#6eb090]",
      wash: "from-success/[0.07]",
      iconClass: "bg-success/15 text-[#2b684d] ring-1 ring-success/25",
      ring: "border-success/55 ring-2 ring-success/20",
    },
  ];

  const chips: { id: QuickFilter; label: string; count: number; danger?: boolean }[] = [
    { id: "all", label: "All", count: enriched.length },
    ...(overdueCount > 0 ? [{ id: "overdue" as const, label: "Overdue", count: overdueCount, danger: true }] : []),
    { id: "draft", label: "Draft", count: countOf((r) => r.state === "draft") },
    { id: "pending_approval", label: "Pending Approval", count: pendingApprovalCount },
    { id: "approved", label: "Approved", count: countOf((r) => r.state === "approved") },
    { id: "partially_received", label: "Partially Received", count: countOf((r) => r.state === "partially_received") },
    { id: "fully_received", label: "Fully Received", count: completedCount },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        icon={ShoppingCart}
        eyebrow="Purchase Management"
        title="Purchase Orders"
        description="Track supplier orders, delivery schedules, and jump straight to receiving or printing."
        actions={
          <Button asChild>
            <Link href={`${BASE}/new`}>
              <Plus /> New Purchase Order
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
              onClick={() => setQuick((current) => (current === card.id ? "all" : card.id))}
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
                      {card.pulse && <span className="size-1.5 animate-pulse-soft rounded-full bg-amber" />}
                    </p>
                    <p className="mt-1 text-2xl font-semibold tabular-nums tracking-tight text-charcoal">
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
                    card.id === "awaiting" && overdueCount > 0 ? "font-medium text-critical-dark" : "text-muted",
                  )}
                >
                  {card.hint}
                </p>
              </Card>
            </button>
          );
        })}
      </div>

      {/* Quick one-click status filter chips */}
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Quick status filters">
        {chips.map((chip) => {
          const active = quick === chip.id;
          return (
            <button
              key={chip.id}
              type="button"
              aria-pressed={active}
              onClick={() => setQuick(chip.id)}
              className={cn(
                "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-all duration-150",
                active
                  ? chip.danger
                    ? "border-critical-dark bg-critical-dark text-white shadow-critical"
                    : "border-graphite bg-linear-to-b from-graphite to-charcoal text-white shadow-[0_4px_12px_-4px_rgb(19_29_38_/_0.45)]"
                  : chip.danger
                    ? "border-critical/40 bg-critical/10 text-critical-dark hover:border-critical/70 hover:bg-critical/15"
                    : "border-line bg-white/90 text-steel hover:border-copper-light/70 hover:text-charcoal",
              )}
            >
              <span>{chip.label}</span>
              <span
                className={cn(
                  "rounded-full px-1.5 py-px text-[10.5px] tabular-nums",
                  active ? "bg-white/20 text-white" : chip.danger ? "bg-critical/15 text-critical-dark" : "bg-canvas text-muted",
                )}
              >
                {chip.count}
              </span>
            </button>
          );
        })}
      </div>

      <DataTable
        rows={filteredRows}
        rowKey={(r) => r.order.id}
        href={(r) => `${BASE}/view?id=${r.order.id}`}
        searchLabel="Search purchase orders"
        initialSort={{ key: "number", descending: true }}
        dateOf={(r) => r.order.date}
        empty={quick === "all" ? "No purchase orders created yet." : "No orders match this quick filter."}
        filters={[
          {
            label: "Status",
            value: (r) => r.state,
            options: statusOptions("draft", "pending_approval", "approved", "partially_received", "fully_received", "rejected", "cancelled", "closed"),
          },
          { label: "Supplier", value: (r) => r.order.supplierId, options: suppliers },
        ]}
        columns={[
          {
            key: "number",
            label: "Order",
            value: (r) => r.order.number,
            render: (r) => (
              <div className="min-w-32">
                <span className={cn("block font-mono text-[12px] font-semibold", r.overdueDays > 0 ? "text-critical-dark" : PO_NO_TONE[r.state])}>
                  {r.order.number}
                </span>
                <span className="mt-0.5 block text-[11px] font-normal text-muted">
                  {formatDate(r.order.date)}
                </span>
              </div>
            ),
          },
          {
            key: "supplier",
            label: "Supplier & Items",
            value: (r) => r.order.supplierName,
            render: (r) => (
              <div className="min-w-44">
                <span className="block font-semibold text-charcoal">{r.order.supplierName}</span>
                <span className="mt-0.5 block text-[11px] text-muted">
                  {r.order.lines.length} {r.order.lines.length === 1 ? "item" : "items"} · {quantityText(r.order)}
                </span>
              </div>
            ),
          },
          {
            key: "expected",
            label: "Expected Delivery",
            value: (r) => r.order.expectedDate,
            render: (r) => {
              if (r.state === "fully_received") {
                return (
                  <div>
                    <span className="block text-muted">{formatDate(r.order.expectedDate)}</span>
                    <span className="mt-0.5 inline-flex items-center gap-1 text-[10.5px] font-semibold text-[#2b684d]">
                      <CheckCircle2 className="size-3" /> Delivered
                    </span>
                  </div>
                );
              }
              if (r.overdueDays > 0) {
                return (
                  <div>
                    <span className="block font-semibold text-critical-dark">{formatDate(r.order.expectedDate)}</span>
                    <span className="mt-0.5 inline-flex items-center gap-1 rounded bg-critical/10 px-1.5 py-px text-[10.5px] font-semibold text-critical-dark">
                      <AlertCircle className="size-3" /> {r.overdueDays}d overdue
                    </span>
                  </div>
                );
              }
              if (r.dueSoon) {
                return (
                  <div>
                    <span className="block font-semibold text-[#8a5b1d]">{formatDate(r.order.expectedDate)}</span>
                    <span className="mt-0.5 inline-flex items-center gap-1 rounded bg-amber/15 px-1.5 py-px text-[10.5px] font-semibold text-[#8a5b1d]">
                      <Clock className="size-3" /> {r.diffDays === 0 ? "Due today" : `Due in ${r.diffDays}d`}
                    </span>
                  </div>
                );
              }
              return <span className="text-ink">{formatDate(r.order.expectedDate)}</span>;
            },
          },
          {
            key: "amount",
            label: "Amount",
            value: (r) => r.total,
            align: "right",
            render: (r) => (
              <span className={cn("font-semibold tabular-nums", AMOUNT_TONE[r.state])}>
                {rupees(r.total)}
              </span>
            ),
          },
          {
            key: "received",
            label: "Received",
            value: (r) => r.share,
            align: "right",
            render: (r) => (
              <div className="ml-auto flex w-24 items-center justify-end gap-2">
                <div
                  role="progressbar"
                  aria-valuenow={r.share}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label={`Received ${r.share}%`}
                  className="h-1.5 flex-1 overflow-hidden rounded-full bg-line"
                >
                  <div
                    className={cn(
                      "h-full origin-left animate-grow rounded-full",
                      r.share >= 100
                        ? "bg-linear-to-r from-success to-[#6eb090]"
                        : r.share > 0
                          ? "bg-linear-to-r from-amber to-[#e3b165]"
                          : "bg-steel-light/40",
                    )}
                    style={{ width: `${Math.min(r.share, 100)}%` }}
                  />
                </div>
                <span
                  className={cn(
                    "w-9 text-right text-[11.5px] font-semibold tabular-nums",
                    r.share >= 100 ? "text-[#2b684d]" : r.share > 0 ? "text-[#8a5b1d]" : "text-muted",
                  )}
                >
                  {r.share}%
                </span>
              </div>
            ),
          },
          {
            key: "status",
            label: "Status",
            value: (r) => statusLabel(r.state),
            render: (r) => <StatusPill status={r.state} />,
          },
        ]}
        actions={(r) => (
          <div className="inline-flex items-center gap-1.5">
            {r.state === "draft" && (
              <Button asChild variant="outline" size="sm" className="h-7 px-2.5 text-xs">
                <Link href={`${BASE}/new?id=${r.order.id}`}>
                  <Pencil className="size-3.5" /> Edit
                </Link>
              </Button>
            )}
            {r.state === "pending_approval" && (
              <Button
                asChild
                variant="outline"
                size="sm"
                className="h-7 border-amber/45 bg-amber/10 px-2.5 text-xs text-[#7d5620] hover:bg-amber/20"
              >
                <Link href={`${BASE}/view?id=${r.order.id}`}>
                  <Eye className="size-3.5" /> Review
                </Link>
              </Button>
            )}
            {r.awaiting && (
              <Button asChild size="sm" className="h-7 px-2.5 text-xs">
                <Link href={`/purchase/receipts/new?order=${r.order.id}`}>
                  <PackagePlus className="size-3.5" /> Receive
                </Link>
              </Button>
            )}
            <Button
              asChild
              variant="ghost"
              size="icon"
              className="size-7 text-steel hover:text-copper-dark"
              aria-label={`Print ${r.order.number}`}
              title={`Print ${r.order.number}`}
            >
              <Link href={`${BASE}/print?id=${r.order.id}`}>
                <Printer className="size-3.5" />
              </Link>
            </Button>
          </div>
        )}
      />
    </div>
  );
}

function View({ masters, data }: Erp) {
  const id = useSearchParams().get("id");
  const [decision, setDecision] = useState<"approve" | "reject" | null>(null);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const doc = data.orders.find((o) => o.id === id);
  if (!doc) return <NotFound back={BASE} label="Back to purchase orders" />;

  const state = orderState(data, doc);
  const received = receivedByOrderLine(data);
  const receipts = data.receipts.filter((g) => g.orderId === doc.id);
  const anyReceived = receipts.some((g) => g.status === "confirmed");
  const act = (action: OrderAction, done: string, approverId?: string) =>
    void run((d, ctx) => orderAction(d, masters, ctx, doc.id, action, approverId), `${doc.number} ${done}`);
  const ask = (action: OrderAction, title: string, message: string, done: string) =>
    setConfirmation({ title, message, confirmLabel: title.replace("?", ""), onConfirm: () => act(action, done) });
  const requisition = data.requisitions.find((r) => r.id === doc.requisitionId);

  return (
    <div className="space-y-4">
      <PageHeader
        icon={ShoppingCart}
        eyebrow={`Purchase Order · ${formatDate(doc.date)}`}
        title={doc.number}
        badge={
          <>
            <StatusPill status={state} />
            <SampleTag record={doc} />
          </>
        }
        description={doc.supplierName}
        actions={
          <div className="flex flex-wrap justify-end gap-2">
            <Button asChild variant="outline">
              <Link href={`${BASE}/print?id=${doc.id}`}>
                <Printer /> Print / PDF
              </Link>
            </Button>
            {doc.status === "draft" && (
              <>
                <Button asChild variant="outline">
                  <Link href={`${BASE}/new?id=${doc.id}`}>
                    <Pencil /> Edit
                  </Link>
                </Button>
                <Button onClick={() => act("submit", "submitted for approval")}>Submit</Button>
              </>
            )}
            {["draft", "pending_approval", "approved"].includes(doc.status) && !anyReceived && (
              <Button variant="outline" onClick={() => ask("cancel", "Cancel order?", "A cancelled order cannot be reopened.", "cancelled")}>
                Cancel order
              </Button>
            )}
            {doc.status === "pending_approval" && (
              <>
                <Button variant="outline" onClick={() => setDecision("reject")}>
                  Reject
                </Button>
                <Button onClick={() => setDecision("approve")}>Approve</Button>
              </>
            )}
            {doc.status === "approved" && anyReceived && (
              <Button variant="outline" onClick={() => ask("close", "Close order?", "No further receipts will be accepted against this order.", "closed")}>
                Close order
              </Button>
            )}
            {(state === "approved" || state === "partially_received") && (
              <Button asChild>
                <Link href={`/purchase/receipts/new?order=${doc.id}`}>
                  <PackagePlus /> Receive material
                </Link>
              </Button>
            )}
          </div>
        }
      />
      <SectionCard title="Order details">
        <Facts
          items={[
            ["Supplier", doc.supplierName],
            ["Contact", doc.contact],
            ["Delivery warehouse", nameIn(masters.warehouses, doc.warehouseId)],
            ["Expected delivery", formatDate(doc.expectedDate)],
            ["Payment terms", doc.paymentTerms],
            ["Delivery terms", doc.deliveryTerms],
            ["Billing address", doc.billingAddress],
            ["Tax type", doc.interState ? "Inter-state (IGST)" : "Intra-state (CGST + SGST)"],
            [
              "Requisition",
              requisition && (
                <Link href={`/purchase/requisitions/view?id=${requisition.id}`} className="font-medium text-copper-dark">
                  {requisition.number}
                </Link>
              ),
            ],
            ["Notes", doc.notes],
          ]}
        />
      </SectionCard>
      <SectionCard title="Materials and receipt position">
        <Grid
          head={["Material", "Ordered", "Received", "Accepted", "Rejected", "Outstanding", "Unit price", "Disc.", "GST", "Total"]}
          numeric={[1, 2, 3, 4, 5, 6, 7, 8, 9]}
          rows={doc.lines.map((l) => {
            const got = received.get(l.id) ?? { received: 0, accepted: 0, rejected: 0 };
            return [
              <span key="m">
                <span className="font-medium">{l.materialName}</span>
                <span className="block text-xs text-muted">
                  {[l.materialCode, l.grade, l.thickness && `${l.thickness} mm`].filter(Boolean).join(" · ")}
                </span>
              </span>,
              `${num(l.quantity)} ${l.unit}`,
              num(got.received),
              num(got.accepted),
              num(got.rejected),
              num(Math.max(qty(l.quantity - got.received), 0)),
              rupees(l.unitPrice),
              `${l.discountPercent}%`,
              `${l.gstRate}%`,
              rupees(lineAmounts(l).total),
            ];
          })}
        />
        <div className="mt-4">
          <Totals totals={orderTotals(doc)} />
        </div>
      </SectionCard>
      <div className="grid gap-4 lg:grid-cols-2">
        <SectionCard title="Goods receipts">
          <Grid
            head={["GRN", "Date", "Status"]}
            empty="Nothing has been received yet."
            rows={receipts.map((g) => [
              <Link key="l" href={`/purchase/receipts/view?id=${g.id}`} className="font-medium hover:text-copper-dark">
                {g.number}
              </Link>,
              formatDate(g.date),
              <StatusPill key="s" status={grnState(g)} />,
            ])}
          />
        </SectionCard>
        <SectionCard title="History">
          <History record={doc} />
        </SectionCard>
      </div>
      <ApproveDialog
        masters={masters}
        onClose={() => setDecision(null)}
        request={
          decision && {
            title: `${decision === "approve" ? "Approve" : "Reject"} ${doc.number}?`,
            message: decision === "approve" ? "Approval allows material to be received. It does not change stock." : "A rejected order cannot be received against.",
            confirmLabel: decision === "approve" ? "Approve" : "Reject",
            onConfirm: (approverId) => act(decision, decision === "approve" ? "approved" : "rejected", approverId),
          }
        }
      />
      <ConfirmDialog confirmation={confirmation} onClose={() => setConfirmation(null)} />
    </div>
  );
}

type Line = { key: string; id?: string; requisitionLineId?: string; materialId: string; description: string; quantity: string; unitPrice: string; discountPercent: string; gstRate: string };

function Editor({ masters, data, existing, requisitionId, materialId, onSaved }: Erp & { existing?: PurchaseOrder; requisitionId?: string; materialId?: string; onSaved: () => void }) {
  const router = useRouter();
  const today = toBusinessDate(new Date());
  const requisition = data.requisitions.find((r) => r.id === (existing?.requisitionId ?? requisitionId));
  const materialOf = (id?: string) => masters.materials.find((m) => m.id === id);

  /** Rate and GST come from the last purchase and the Raw Material Master. */
  const lineFor = (item?: MaterialMaster, quantity = "", requisitionLineId?: string): Line => {
    const factor = Number(item?.purchaseFactor) || 1;
    const last = item ? lastPurchaseCost(data.movements, item.id) : undefined;
    const rate = last ? round(last * factor) : (item?.purchaseRate ?? "");
    return {
      key: newId(),
      requisitionLineId,
      materialId: item?.id ?? "",
      description: item?.name ?? "",
      quantity,
      unitPrice: String(rate),
      discountPercent: "0",
      gstRate: String(item?.gstRate ?? ""),
    };
  };
  const fromRequisition = () => {
    const ordered = orderedByRequisitionLine(data);
    return (requisition?.lines ?? [])
      .map((l) => ({ line: l, open: qty(l.quantity - (ordered.get(l.id) ?? 0)) }))
      .filter((x) => x.open > 0)
      .map((x) => lineFor(materialOf(x.line.materialId), String(x.open), x.line.id));
  };
  const supplierFor = (material?: string) => materialOf(material)?.preferredSupplierId ?? "";
  const warehouses = masters.warehouses.filter((w) => w.status === "active");

  const [head, setHead] = useState(() => {
    const first = requisition?.lines[0]?.materialId ?? materialId;
    return {
      date: existing?.date ?? today,
      supplierId: existing?.supplierId ?? supplierFor(first),
      billingAddress: existing?.billingAddress ?? data.settings.companyAddress,
      warehouseId:
        existing?.warehouseId ??
        (requisition?.lines[0]?.warehouseId || materialOf(first)?.warehouseId || (warehouses.length ? warehouses[0].id : "")),
      expectedDate: existing?.expectedDate ?? addDays(today, 10),
      paymentTerms: existing?.paymentTerms ?? masters.suppliers.find((s) => s.id === supplierFor(first))?.paymentTerms ?? "",
      deliveryTerms: existing?.deliveryTerms ?? "",
      notes: existing?.notes ?? "",
      otherCharges: String(existing?.otherCharges ?? 0),
    };
  });
  const [lines, setLines] = useState<Line[]>(
    () =>
      existing?.lines.map((l) => ({
        key: l.id,
        id: l.id,
        requisitionLineId: l.requisitionLineId,
        materialId: l.materialId,
        description: l.description,
        quantity: String(l.quantity),
        unitPrice: String(l.unitPrice),
        discountPercent: String(l.discountPercent),
        gstRate: String(l.gstRate),
      })) ?? (requisition ? fromRequisition() : [lineFor(materialOf(materialId))]),
  );
  const [adding, setAdding] = useState<"supplier" | "material" | null>(null);
  // Open from the start when the order already uses something in there.
  const [showMore] = useState(() => Boolean(existing && (existing.otherCharges || existing.notes || existing.deliveryTerms || existing.lines.some((l) => l.discountPercent))));
  const set = (key: keyof typeof head) => (value: string) => setHead((h) => ({ ...h, [key]: value }));
  const change = (key: string, patch: Partial<Line>) => setLines((all) => all.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const chooseSupplier = (id: string, terms?: string) =>
    setHead((h) => ({ ...h, supplierId: id, paymentTerms: terms ?? masters.suppliers.find((s) => s.id === id)?.paymentTerms ?? "" }));
  const chooseMaterial = (line: Line, item?: MaterialMaster) =>
    change(line.key, { ...lineFor(item, line.quantity), key: line.key, id: line.id, requisitionLineId: requisition?.lines.find((l) => l.materialId === item?.id)?.id });

  const supplier = masters.suppliers.find((s) => s.id === head.supplierId);
  const parsed = lines.map((l) => ({ quantity: Number(l.quantity) || 0, unitPrice: Number(l.unitPrice) || 0, discountPercent: Number(l.discountPercent) || 0, gstRate: Number(l.gstRate) || 0 }));
  const interState = isInterState(data, masters, head.supplierId);
  const totals = orderTotals({ lines: parsed, otherCharges: Number(head.otherCharges) || 0, interState });
  const stock = new Map(stockRows(data, masters).map((r) => [r.material.id, r]));

  const hint = (item?: MaterialMaster) => {
    if (!item) return null;
    const unit = masters.units.find((u) => u.id === item.stockUnitId)?.symbol ?? "";
    const last = lastPurchaseCost(data.movements, item.id);
    const factor = Number(item.purchaseFactor) || 1;
    const bought = masters.units.find((u) => u.id === item.purchaseUnitId)?.symbol ?? "";
    return `In stock ${num(stock.get(item.id)?.available ?? 0)} ${unit} · ${last ? `Last rate ${rupees(round(last * factor))} / ${bought}` : "Not bought before"}`;
  };

  const save = async (submit: boolean) => {
    const id = await run(
      (d, ctx) => {
        const saved = saveOrder(
          d,
          masters,
          {
            ...head,
            requisitionId: requisition?.id,
            otherCharges: toNumber(head.otherCharges),
            lines: lines.map((l) => ({
              ...l,
              quantity: toNumber(l.quantity),
              unitPrice: toNumber(l.unitPrice),
              discountPercent: toNumber(l.discountPercent),
              gstRate: toNumber(l.gstRate),
            })),
          },
          ctx,
          existing?.id,
        );
        return submit ? orderAction(saved.data, masters, ctx, saved.id, "submit") : saved;
      },
      submit ? "Purchase order submitted" : "Draft saved",
    );
    if (id) {
      onSaved();
      router.push(`${BASE}/view?id=${id}`);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        icon={ShoppingCart}
        eyebrow="Purchase Order"
        title={existing ? `Edit ${existing.number}` : "New Purchase Order"}
        description={requisition ? `From requisition ${requisition.number}` : "The number is assigned when first saved."}
      />
      <SectionCard title="Order details">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="min-w-0">
            <SelectField
              label="Supplier"
              required
              value={head.supplierId}
              onChange={(value) => chooseSupplier(value)}
              options={options(masters.suppliers.filter((s) => s.status === "active"))}
              hint={supplier && [supplier.contactPerson, supplier.mobile, supplier.city, supplier.state].filter(Boolean).join(" · ")}
            />
            <button type="button" className="mt-1.5 text-xs font-semibold text-copper-dark hover:underline" onClick={() => setAdding("supplier")}>
              + New supplier
            </button>
          </div>
          <TextField label="Purchase date" required type="date" value={head.date} onChange={set("date")} />
          <SelectField label="Delivery warehouse" required value={head.warehouseId} onChange={set("warehouseId")} options={options(warehouses)} />
          <TextField label="Expected date" required type="date" value={head.expectedDate} onChange={set("expectedDate")} />
        </div>
      </SectionCard>
      <SectionCard
        title="Materials"
        description={supplier ? (interState ? "Inter-state supply: IGST applies." : "Intra-state supply: CGST and SGST apply.") : undefined}
        action={
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" size="sm" onClick={() => setAdding("material")}>
              <Plus /> New material
            </Button>
            <Button variant="outline" size="sm" onClick={() => setLines((all) => [...all, lineFor()])}>
              <Plus /> Add row
            </Button>
          </div>
        }
      >
        <Grid
          head={["Material *", "Quantity *", "Unit", "Rate (₹) *", "GST %", "Amount", ""]}
          numeric={[5]}
          empty="Add a material row."
          rows={lines.map((line, i) => {
            const material = materialOf(line.materialId);
            return [
              <div key="m">
                <Select
                  label={`Material, row ${i + 1}`}
                  className="w-64"
                  value={line.materialId}
                  options={options(masters.materials.filter((m) => m.status === "active"))}
                  onValueChange={(value) => chooseMaterial(line, materialOf(value))}
                />
                {material && <p className="mt-1 text-[11px] text-muted">{hint(material)}</p>}
              </div>,
              <Cell key="q" label={`Quantity, row ${i + 1}`} value={line.quantity} onChange={(v) => change(line.key, { quantity: v })} />,
              masters.units.find((u) => u.id === material?.purchaseUnitId)?.symbol ?? "—",
              <Cell key="p" label={`Unit price, row ${i + 1}`} value={line.unitPrice} onChange={(v) => change(line.key, { unitPrice: v })} />,
              <Select
                key="g"
                label={`GST rate, row ${i + 1}`}
                className="h-8 w-20"
                value={line.gstRate}
                options={data.settings.gstRates.map((r) => ({ value: String(r), label: `${r}%` }))}
                onValueChange={(v) => change(line.key, { gstRate: v })}
              />,
              rupees(lineAmounts(parsed[i]).total),
              <Button key="x" variant="ghost" size="icon" className="size-8" aria-label={`Remove row ${i + 1}`} onClick={() => setLines((all) => all.filter((l) => l.key !== line.key))}>
                <Trash2 />
              </Button>,
            ];
          })}
        />
        <div className="mt-4">
          <Totals totals={totals} />
        </div>
      </SectionCard>
      <details className="group rounded-2xl border border-line/80 bg-white/95 shadow-card" open={showMore}>
        <summary className="cursor-pointer px-5 py-3.5 text-[13px] font-semibold text-charcoal">
          Discount, other charges, billing address, terms and notes
        </summary>
        <div className="space-y-4 border-t border-line p-5">
          {lines.some((l) => l.materialId) && (
            <Grid
              head={["Material", "Description on order", "Discount %"]}
              rows={lines
                .filter((l) => l.materialId)
                .map((line, i) => [
                  materialOf(line.materialId)?.name ?? "—",
                  <Input key="d" aria-label={`Description, row ${i + 1}`} className="h-8 min-w-48" value={line.description} onChange={(e) => change(line.key, { description: e.target.value })} />,
                  <Cell key="ds" label={`Discount percent, row ${i + 1}`} className="w-24" value={line.discountPercent} onChange={(v) => change(line.key, { discountPercent: v })} />,
                ])}
            />
          )}
          <FormGrid>
            <TextField label="Other charges (₹)" value={head.otherCharges} onChange={set("otherCharges")} hint="Freight and similar. No GST is calculated on it." />
            <TextField label="Payment terms" value={head.paymentTerms} onChange={set("paymentTerms")} />
            <TextField label="Delivery terms" value={head.deliveryTerms} onChange={set("deliveryTerms")} />
            <TextField label="Billing address" wide value={head.billingAddress} onChange={set("billingAddress")} />
            <TextField label="Notes" wide value={head.notes} onChange={set("notes")} />
          </FormGrid>
        </div>
      </details>
      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={() => router.back()}>
          Cancel
        </Button>
        <Button variant="outline" onClick={() => void save(false)}>
          Save draft
        </Button>
        <Button onClick={() => void save(true)}>Save and submit</Button>
      </div>

      <QuickSupplier
        masters={masters}
        companyState={data.settings.companyState}
        open={adding === "supplier"}
        onClose={() => setAdding(null)}
        onCreated={(created) => chooseSupplier(created.id, String(created.paymentTerms ?? ""))}
      />
      <QuickMaterial
        masters={masters}
        open={adding === "material"}
        onClose={() => setAdding(null)}
        onCreated={(created) =>
          // Fills an empty row if there is one, so nothing already typed is replaced.
          setLines((all) => {
            const blank = all.find((l) => !l.materialId);
            const line = lineFor(created, blank?.quantity ?? "");
            return blank ? all.map((l) => (l.key === blank.key ? { ...line, key: l.key } : l)) : [...all, line];
          })
        }
      />
    </div>
  );
}

function Form(erp: Erp) {
  const params = useSearchParams();
  const { round: saved, next } = useFormRound();
  const id = params.get("id");
  const existing = id ? erp.data.orders.find((o) => o.id === id) : undefined;
  if (id && !existing) return <NotFound back={BASE} label="Back to purchase orders" />;
  if (existing && existing.status !== "draft") {
    return <NotFound back={`${BASE}/view?id=${existing.id}`} label="View purchase order" title={`${existing.number} can no longer be edited`} note="Only draft orders can be changed." />;
  }
  return (
    <Editor
      key={`${params.toString()}|${saved}`}
      {...erp}
      onSaved={next}
      existing={existing}
      requisitionId={params.get("requisition") ?? undefined}
      materialId={params.get("material") ?? undefined}
    />
  );
}

export const OrderList = () => <ErpGate>{(erp) => <List {...erp} />}</ErpGate>;
export const OrderView = () => <ErpGate>{(erp) => <View {...erp} />}</ErpGate>;
export const OrderForm = () => <ErpGate>{(erp) => <Form {...erp} />}</ErpGate>;
