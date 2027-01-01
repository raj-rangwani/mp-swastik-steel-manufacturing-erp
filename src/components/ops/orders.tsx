"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { usePermissions } from "@/auth/use-permissions";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  ChevronDown,
  Clock,
  AlertCircle,
  Eye,
  FileText,
  MapPin,
  PackageCheck,
  PackagePlus,
  Pencil,
  Plus,
  Printer,
  ShoppingCart,
  Trash2,
  Warehouse,
} from "lucide-react";
import { ConfirmDialog, type Confirmation } from "@/components/masters/confirm-dialog";
import { PageHeader } from "@/components/masters/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { addDays, toBusinessDate } from "@/lib/date";
import { formatDate, formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { amountInWords } from "@/operations/billing-tax";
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
import { requestShortage } from "@/operations/manufacturing";
import { lastPurchaseCost, stockRows } from "@/operations/stock";
import { run } from "@/operations/store";
import type { MaterialMaster } from "@/types/masters";
import type { PurchaseOrder } from "@/types/operations";
import {
  ApproveDialog,
  Cell,
  DataTable,
  ErpGate,
  FormGrid,
  Grid,
  nameIn,
  NotFound,
  num,
  options,
  rupees,
  SelectField,
  StatusPill,
  statusLabel,
  statusOptions,
  TextField,
  toNumber,
  type Erp,
  useFormRound,
} from "./kit";
import { QuickSupplier } from "./quick-records";
import { ReceiveGrnModal } from "./receipts";

const BASE = "/purchase/orders";

export function Totals({ totals }: { totals: ReturnType<typeof orderTotals> }) {
  const rows: [string, number][] = [
    ["Subtotal", totals.subtotal],
    ...(totals.discount > 0 ? ([["Discount", -totals.discount]] as [string, number][]) : []),
    ...(totals.discount > 0 ? ([["Taxable Value", totals.taxable]] as [string, number][]) : []),
    ...(totals.igst
      ? ([["IGST", totals.igst]] as [string, number][])
      : ([
          ["CGST", totals.cgst],
          ["SGST", totals.sgst],
        ] as [string, number][])),
    ...(totals.otherCharges > 0 ? ([["Other Charges", totals.otherCharges]] as [string, number][]) : []),
  ];
  return (
    <div className="ml-auto w-full max-w-72 border border-line bg-white">
      <dl className="divide-y divide-line/70 text-[12.5px] tabular-nums">
        {rows.map(([label, value]) => (
          <div key={label} className="flex items-center justify-between px-3.5 py-2">
            <dt className="text-steel">{label}</dt>
            <dd className={cn("font-semibold text-charcoal", value < 0 && "text-[#047857]")}>
              {value < 0 ? `−${rupees(Math.abs(value))}` : rupees(value)}
            </dd>
          </div>
        ))}
      </dl>
      <div className="flex items-center justify-between border-t-2 border-graphite bg-canvas px-3.5 py-2.5 text-charcoal tabular-nums">
        <span className="text-[11px] font-bold uppercase tracking-[0.08em]">Grand Total</span>
        <span className="text-[16px] font-bold tracking-tight">{rupees(totals.grandTotal)}</span>
      </div>
    </div>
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
  fully_received: "text-[#047857]",
  partially_received: "text-[#a35a00]",
  approved: "text-charcoal",
  pending_approval: "text-[#a35a00]",
  draft: "text-steel",
  cancelled: "text-muted line-through",
  rejected: "text-critical-dark line-through",
  closed: "text-steel",
};

const PO_NO_TONE: Record<string, string> = {
  fully_received: "text-[#047857]",
  partially_received: "text-[#9a5226]",
  approved: "text-copper-dark",
  pending_approval: "text-[#a35a00]",
  draft: "text-steel",
  cancelled: "text-muted",
  rejected: "text-critical-dark",
  closed: "text-steel",
};

function resolveDefaultGstRate(settingsGstRates: number[], materialGst?: string): string {
  const fromMaterial = Number(materialGst);
  if (
    materialGst !== undefined &&
    materialGst !== "" &&
    Number.isFinite(fromMaterial) &&
    settingsGstRates.includes(fromMaterial)
  ) {
    return String(fromMaterial);
  }
  if (settingsGstRates.includes(18)) return "18";
  return String(settingsGstRates.at(-1) ?? 0);
}

function List({ masters, data }: Erp) {
  const today = toBusinessDate(new Date());
  const [quick, setQuick] = useState<QuickFilter>("all");
  const [createOpen, setCreateOpen] = useState(false);
  const [createRound, setCreateRound] = useState(0);
  const [receiveOrderId, setReceiveOrderId] = useState<string | null>(null);
  const [receiveRound, setReceiveRound] = useState(0);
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
      bar: "from-blue-800 to-sky-500",
      wash: "from-blue-600/[0.07]",
      iconClass: "bg-graphite/8 text-charcoal ring-1 ring-graphite/12",
      ring: "border-graphite/45 ring-2 ring-graphite/15",
    },
    {
      id: "needs_action",
      label: "Needs Action",
      value: needsActionCount,
      hint: `${pendingApprovalCount} pending approval · ${countOf((r) => r.state === "draft")} draft`,
      icon: Clock,
      bar: "from-amber to-[#fbbf24]",
      wash: "from-amber/[0.08]",
      iconClass: "bg-amber/15 text-[#a35a00] ring-1 ring-amber/25",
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
      bar: "from-success to-[#34d399]",
      wash: "from-success/[0.07]",
      iconClass: "bg-success/15 text-[#047857] ring-1 ring-success/25",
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
          <Button
            onClick={() => {
              setCreateRound((r) => r + 1);
              setCreateOpen(true);
            }}
          >
            <Plus /> New Purchase Order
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
                    <span className="mt-0.5 inline-flex items-center gap-1 text-[10.5px] font-semibold text-[#047857]">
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
                    <span className="block font-semibold text-[#a35a00]">{formatDate(r.order.expectedDate)}</span>
                    <span className="mt-0.5 inline-flex items-center gap-1 rounded bg-amber/15 px-1.5 py-px text-[10.5px] font-semibold text-[#a35a00]">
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
                        ? "bg-linear-to-r from-success to-[#34d399]"
                        : r.share > 0
                          ? "bg-linear-to-r from-amber to-[#fbbf24]"
                          : "bg-steel-light/40",
                    )}
                    style={{ width: `${Math.min(r.share, 100)}%` }}
                  />
                </div>
                <span
                  className={cn(
                    "w-9 text-right text-[11.5px] font-semibold tabular-nums",
                    r.share >= 100 ? "text-[#047857]" : r.share > 0 ? "text-[#a35a00]" : "text-muted",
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
                className="h-7 border-amber/45 bg-amber/10 px-2.5 text-xs text-[#945200] hover:bg-amber/20"
              >
                <Link href={`${BASE}/view?id=${r.order.id}`}>
                  <Eye className="size-3.5" /> Review
                </Link>
              </Button>
            )}
            {r.awaiting && (
              <Button
                size="sm"
                className="h-7 px-2.5 text-xs"
                onClick={() => {
                  setReceiveRound((n) => n + 1);
                  setReceiveOrderId(r.order.id);
                }}
              >
                <PackagePlus className="size-3.5" /> Receive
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

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        {createOpen && (
          <DialogContent
            className="flex max-h-[calc(100vh-2rem)] w-[calc(100%-2rem)] max-w-4xl flex-col overflow-hidden p-0"
            onInteractOutside={(event) => event.preventDefault()}
          >
            <header className="relative flex items-start gap-3.5 border-b border-line bg-white px-6 py-4 pr-12">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-linear-to-r from-copper via-copper-light to-steel"
              />
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-linear-to-br from-graphite to-charcoal text-copper-light shadow-[0_6px_16px_-6px_rgb(19_29_38_/_0.55)]">
                <ShoppingCart className="size-5" />
              </span>
              <div className="min-w-0">
                <p className="eyebrow text-copper-dark">Purchase Order</p>
                <DialogTitle className="text-lg font-semibold tracking-tight text-charcoal">
                  New Purchase Order
                </DialogTitle>
                <DialogDescription className="text-xs text-muted">
                  Pick supplier, dates, and materials. GST is applied automatically from Settings.
                </DialogDescription>
              </div>
            </header>
            <Editor
              key={`modal-${createRound}`}
              masters={masters}
              data={data}
              modal
              onCancel={() => setCreateOpen(false)}
              onSaved={() => {
                setCreateOpen(false);
                setCreateRound((r) => r + 1);
              }}
            />
          </DialogContent>
        )}
      </Dialog>
      <ReceiveGrnModal
        key={`receive-${receiveRound}`}
        masters={masters}
        data={data}
        open={receiveOrderId !== null}
        orderId={receiveOrderId ?? undefined}
        onClose={() => setReceiveOrderId(null)}
      />
    </div>
  );
}

function View({ masters, data }: Erp) {
  const id = useSearchParams().get("id");
  const [decision, setDecision] = useState<"approve" | "reject" | null>(null);
  const { can } = usePermissions();
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [receiveOpen, setReceiveOpen] = useState(false);
  const [receiveRound, setReceiveRound] = useState(0);
  const doc = data.orders.find((o) => o.id === id);
  if (!doc) return <NotFound back={BASE} label="Back to purchase orders" />;

  const state = orderState(data, doc);
  const today = toBusinessDate(new Date());
  const received = receivedByOrderLine(data);
  const receipts = data.receipts.filter((g) => g.orderId === doc.id);
  const confirmedReceipts = receipts.filter((g) => g.status === "confirmed");
  const invoices = data.invoices.filter((i) => i.orderId === doc.id && i.status !== "cancelled");
  const anyReceived = confirmedReceipts.length > 0;
  const act = (action: OrderAction, done: string, approverId?: string) =>
    void run((d, ctx) => orderAction(d, masters, ctx, doc.id, action, approverId), `${doc.number} ${done}`);
  const ask = (action: OrderAction, title: string, message: string, done: string) =>
    setConfirmation({ title, message, confirmLabel: title.replace("?", ""), onConfirm: () => act(action, done) });
  const requisition = data.requisitions.find((r) => r.id === doc.requisitionId);

  const totals = orderTotals(doc);
  const orderedVal = sum(doc.lines, (l) => l.quantity * l.unitPrice);
  const arrivedVal = sum(doc.lines, (l) => Math.min(received.get(l.id)?.received ?? 0, l.quantity) * l.unitPrice);
  const pct = orderedVal ? Math.min(Math.round((arrivedVal / orderedVal) * 100), 100) : 0;
  const hasAnyDiscount = doc.lines.some((l) => l.discountPercent > 0);
  const diffDays = daysBetween(today, doc.expectedDate);
  const awaiting = state === "approved" || state === "partially_received";
  const overdueDays = awaiting && diffDays < 0 ? Math.abs(diffDays) : 0;
  const unbilledGrn = confirmedReceipts.find(
    (g) => !invoices.some((i) => i.grnIds.includes(g.id)),
  );

  const optionalFacts: [string, React.ReactNode][] = [
    ...(doc.paymentTerms ? ([["Payment Terms", doc.paymentTerms]] as [string, React.ReactNode][]) : []),
    ...(doc.deliveryTerms ? ([["Delivery Terms", doc.deliveryTerms]] as [string, React.ReactNode][]) : []),
    ...(doc.billingAddress ? ([["Billing Address", doc.billingAddress]] as [string, React.ReactNode][]) : []),
    ...(doc.notes ? ([["Notes", doc.notes]] as [string, React.ReactNode][]) : []),
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        icon={ShoppingCart}
        eyebrow={`Purchase Order · ${formatDate(doc.date)}`}
        title={doc.number}
        badge={<StatusPill status={state} />}
        description=""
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
                <Button onClick={() => act("submit", "placed and ready to receive")}>Place Order</Button>
              </>
            )}
            {["draft", "pending_approval", "approved"].includes(doc.status) && !anyReceived && (
              <Button variant="danger" onClick={() => ask("cancel", "Cancel order?", "A cancelled order cannot be reopened.", "cancelled")}>
                Cancel order
              </Button>
            )}
            {doc.status === "pending_approval" && can("purchase.order", "approve") && (
              <>
                <Button variant="danger" onClick={() => setDecision("reject")}>
                  Reject
                </Button>
                <Button variant="success" onClick={() => setDecision("approve")}>Approve</Button>
              </>
            )}
            {doc.status === "approved" && anyReceived && (
              <Button variant="outline" onClick={() => ask("close", "Close order?", "No further receipts will be accepted against this order.", "closed")}>
                Close order
              </Button>
            )}
            {unbilledGrn && (
              <Button asChild variant="outline">
                <Link href={`/purchase/invoices/new?grn=${unbilledGrn.id}`}>
                  <FileText /> Record Invoice
                </Link>
              </Button>
            )}
            {awaiting && (
              <Button
                onClick={() => {
                  setReceiveRound((n) => n + 1);
                  setReceiveOpen(true);
                }}
              >
                <PackagePlus /> Receive material
              </Button>
            )}
          </div>
        }
      />

      {/* 1. Order Details first — single source of truth, zero repeated KPI cards */}
      <SectionCard
        title="Order Details"
        icon={FileText}
        action={
          <div className="flex flex-wrap items-center gap-1.5 text-[11.5px]">
            {requisition && (
              <>
                <Link
                  href={`/purchase/requisitions/view?id=${requisition.id}`}
                  className="rounded-full border border-line bg-canvas px-2.5 py-0.5 font-mono font-semibold text-steel hover:border-copper-light hover:text-copper-dark"
                >
                  {requisition.number}
                </Link>
                <ArrowRight className="size-3 text-steel-light" />
              </>
            )}
            <span className="rounded-full bg-graphite px-2.5 py-0.5 font-mono font-semibold text-white">
              {doc.number}
            </span>
            <ArrowRight className="size-3 text-steel-light" />
            {confirmedReceipts.length > 0 ? (
              <Link
                href={`/purchase/receipts/view?id=${confirmedReceipts[0].id}`}
                className="rounded-full border border-success/40 bg-success/10 px-2.5 py-0.5 font-semibold text-[#047857] hover:bg-success/20"
              >
                {confirmedReceipts.length} GRN{confirmedReceipts.length === 1 ? "" : "s"}
              </Link>
            ) : (
              <span className="rounded-full border border-dashed border-line px-2.5 py-0.5 text-muted">
                No GRN
              </span>
            )}
            {invoices.length > 0 && (
              <>
                <ArrowRight className="size-3 text-steel-light" />
                <Link
                  href={`/purchase/invoices/view?id=${invoices[0].id}`}
                  className="rounded-full border border-copper/40 bg-copper/10 px-2.5 py-0.5 font-semibold text-copper-dark hover:bg-copper/20"
                >
                  {invoices.length} Invoice{invoices.length === 1 ? "" : "s"}
                </Link>
              </>
            )}
          </div>
        }
      >
        <div className="grid gap-5 md:grid-cols-3">
          {/* Supplier block */}
          <div className="space-y-1">
            <p className="text-[10.5px] font-semibold uppercase tracking-wider text-muted">Supplier</p>
            <p className="flex items-center gap-1.5 text-[15px] font-bold text-charcoal">
              <Building2 className="size-4 shrink-0 text-steel" />
              {doc.supplierName}
            </p>
            {doc.contact && <p className="text-[12.5px] text-steel">{doc.contact}</p>}
            <p className="flex items-center gap-1.5 pt-1 text-[12.5px] font-medium text-ink">
              <Warehouse className="size-3.5 shrink-0 text-muted" />
              {nameIn(masters.warehouses, doc.warehouseId)}
            </p>
          </div>

          {/* Schedule block */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <p className="text-[10.5px] font-semibold uppercase tracking-wider text-muted">Order Date</p>
              <p className="mt-1 text-[14px] font-semibold tabular-nums text-charcoal">
                {formatDate(doc.date)}
              </p>
            </div>
            <div>
              <p className="text-[10.5px] font-semibold uppercase tracking-wider text-muted">Expected Delivery</p>
              <p
                className={cn(
                  "mt-1 text-[14px] font-semibold tabular-nums",
                  overdueDays > 0 ? "text-critical-dark" : state === "fully_received" ? "text-[#047857]" : "text-charcoal",
                )}
              >
                {formatDate(doc.expectedDate)}
              </p>
              <p
                className={cn(
                  "mt-0.5 text-[11px] font-medium",
                  overdueDays > 0 ? "text-critical-dark" : state === "fully_received" ? "text-[#047857]" : "text-muted",
                )}
              >
                {state === "fully_received"
                  ? "Delivered"
                  : overdueDays > 0
                    ? `${overdueDays}d overdue`
                    : diffDays === 0
                      ? "Due today"
                      : `In ${diffDays}d`}
              </p>
            </div>
            <div className="col-span-2">
              <p className="text-[10.5px] font-semibold uppercase tracking-wider text-muted">Tax Type</p>
              <p className="mt-0.5 text-[12.5px] font-medium text-ink">
                {doc.interState ? "Inter-state (IGST)" : "Intra-state (CGST + SGST)"}
              </p>
            </div>
          </div>

          {/* Delivery progress block */}
          <div className="flex flex-col justify-center rounded-xl border border-line/80 bg-canvas/60 px-4 py-3">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-[10.5px] font-semibold uppercase tracking-wider text-muted">
                Received Progress
              </span>
              <span
                className={cn(
                  "text-lg font-bold tabular-nums",
                  pct >= 100 ? "text-[#047857]" : pct > 0 ? "text-[#a35a00]" : "text-steel",
                )}
              >
                {pct}%
              </span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-line">
              <div
                className={cn(
                  "h-full origin-left animate-grow rounded-full",
                  pct >= 100 ? "bg-linear-to-r from-success to-[#34d399]" : "bg-linear-to-r from-amber to-[#fbbf24]",
                )}
                style={{ width: `${pct}%` }}
              />
            </div>
            <p className="mt-2 text-xs text-muted">
              {doc.lines.length} {doc.lines.length === 1 ? "item" : "items"} · Total{" "}
              <strong className="font-bold text-charcoal tabular-nums">{rupees(totals.grandTotal)}</strong>
            </p>
          </div>
        </div>

        {optionalFacts.length > 0 && (
          <dl className="mt-5 grid gap-4 border-t border-line pt-4 sm:grid-cols-2 lg:grid-cols-4">
            {optionalFacts.map(([label, value]) => (
              <div key={label} className="min-w-0">
                <dt className="text-[10.5px] font-semibold uppercase tracking-wider text-muted">{label}</dt>
                <dd className="mt-0.5 text-[13px] font-medium text-charcoal">{value}</dd>
              </div>
            ))}
          </dl>
        )}
      </SectionCard>

      {/* 2. Items Ordered & Receipt Status */}
      <SectionCard title="Items Ordered" icon={PackageCheck}>
        <Grid
          head={[
            "Material",
            "Ordered",
            "Received",
            "Accepted",
            "Rejected",
            "Remaining",
            "Rate",
            ...(hasAnyDiscount ? ["Disc."] : []),
            "GST",
            "Total",
          ]}
          numeric={hasAnyDiscount ? [1, 2, 3, 4, 5, 6, 7, 8, 9] : [1, 2, 3, 4, 5, 6, 7, 8]}
          rows={doc.lines.map((l) => {
            const got = received.get(l.id) ?? { received: 0, accepted: 0, rejected: 0 };
            const rem = Math.max(qty(l.quantity - got.received), 0);
            return [
              <span key="m">
                <span className="font-bold text-charcoal">{l.materialName}</span>
                <span className="block font-mono text-[11px] text-muted">
                  {[l.materialCode, l.grade, l.thickness && `${l.thickness} mm`].filter(Boolean).join(" · ")}
                </span>
              </span>,
              <span key="o" className="font-bold text-charcoal">
                {num(l.quantity)} <span className="font-normal text-muted">{l.unit}</span>
              </span>,
              <span key="r" className="font-semibold text-charcoal">{num(got.received)}</span>,
              <span key="a" className={cn("font-bold", got.accepted > 0 ? "text-[#047857]" : "text-muted")}>
                {num(got.accepted)}
              </span>,
              <span key="rj" className={cn("font-bold", got.rejected > 0 ? "text-critical-dark" : "text-muted")}>
                {num(got.rejected)}
              </span>,
              <span key="rm" className={cn("font-bold", rem > 0 ? "text-[#a35a00]" : "text-muted")}>
                {num(rem)}
              </span>,
              <span key="up" className="font-medium text-ink">{rupees(l.unitPrice)}</span>,
              ...(hasAnyDiscount ? [<span key="d" className="text-muted">{l.discountPercent}%</span>] : []),
              <span key="g" className="text-muted">{l.gstRate}%</span>,
              <span key="t" className="font-bold text-charcoal">{rupees(lineAmounts(l).total)}</span>,
            ];
          })}
        />
        <div className="mt-5 border-t border-line pt-4">
          <Totals totals={totals} />
        </div>
      </SectionCard>

      {/* 3. Related Goods Receipts (Activity history removed) */}
      {receipts.length > 0 && (
        <SectionCard title="Goods Receipts" icon={PackageCheck}>
          <Grid
            head={["GRN No.", "Date", "Status"]}
            rows={receipts.map((g) => [
              <Link key="l" href={`/purchase/receipts/view?id=${g.id}`} className="font-mono font-semibold text-copper-dark hover:underline">
                {g.number}
              </Link>,
              formatDate(g.date),
              <StatusPill key="s" status={grnState(g)} />,
            ])}
          />
        </SectionCard>
      )}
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
      <ReceiveGrnModal
        key={`view-receive-${receiveRound}`}
        masters={masters}
        data={data}
        open={receiveOpen}
        orderId={doc.id}
        onClose={() => setReceiveOpen(false)}
      />
    </div>
  );
}

type Line = { key: string; id?: string; requisitionLineId?: string; materialId: string; unitId: string; description: string; quantity: string; unitPrice: string; discountPercent: string; gstRate: string };

function Editor({
  masters,
  data,
  existing,
  requisitionId,
  preferShortage = false,
  materialId,
  modal = false,
  onCancel,
  onSaved,
}: Erp & {
  existing?: PurchaseOrder;
  requisitionId?: string;
  preferShortage?: boolean;
  materialId?: string;
  modal?: boolean;
  onCancel?: () => void;
  onSaved: () => void;
}) {
  const router = useRouter();
  const today = toBusinessDate(new Date());
  const requisition = data.requisitions.find((r) => r.id === (existing?.requisitionId ?? requisitionId));
  const materialOf = (id?: string) => masters.materials.find((m) => m.id === id);
  const activeUnits = masters.units.filter((u) => u.status === "active");
  const defaultUnitId =
    activeUnits.find((u) => u.symbol.toLowerCase() === "pcs" || u.code.toLowerCase() === "pcs")?.id ??
    activeUnits[0]?.id ??
    "";
  const unitOptions = activeUnits.map((u) => ({ value: u.id, label: u.symbol }));
  const unitSymbolOf = (id?: string) => masters.units.find((u) => u.id === id)?.symbol ?? "pcs";
  const defaultGstLabel = resolveDefaultGstRate(data.settings.gstRates);

  /** Rate and GST come automatically from the last purchase, material master, and Settings. */
  const lineFor = (item?: MaterialMaster, quantity = "", requisitionLineId?: string): Line => {
    const factor = Number(item?.purchaseFactor) || 1;
    const last = item ? lastPurchaseCost(data.movements, item.id) : undefined;
    const rate = last ? round(last * factor) : (item?.purchaseRate ?? "");
    return {
      key: newId(),
      requisitionLineId,
      materialId: item?.id ?? "",
      unitId: item?.purchaseUnitId || defaultUnitId,
      description: item?.name ?? "",
      quantity,
      unitPrice: String(rate),
      discountPercent: "0",
      gstRate: resolveDefaultGstRate(data.settings.gstRates, item?.gstRate),
    };
  };
  const fromRequisition = () => {
    const ordered = orderedByRequisitionLine(data);
    const stockMap = new Map(stockRows(data, masters).map((r) => [r.material.id, r]));
    return (requisition?.lines ?? [])
      .map((l) => {
        const allocated = requisition?.stockFulfilledQty?.[l.id] ?? 0;
        const open = qty(l.quantity - allocated - (ordered.get(l.id) ?? 0));
        if (!preferShortage || allocated > 0) return { line: l, open };
        const short = requestShortage(data, requisition!, l, stockMap.get(l.materialId)?.available ?? 0);
        const shortage = Math.max(0, qty(short - (ordered.get(l.id) ?? 0)));
        return { line: l, open: shortage > 0 ? Math.min(open, shortage) : open };
      })
      .filter((x) => x.open > 0)
      .map((x) => lineFor(materialOf(x.line.materialId), String(x.open), x.line.id));
  };
  const supplierFor = (material?: string) => materialOf(material)?.preferredSupplierId ?? "";
  const warehouses = masters.warehouses.filter((w) => w.status === "active");

  const [head, setHead] = useState(() => {
    const first = requisition?.lines[0]?.materialId ?? materialId;
    const reqContextNote = requisition
      ? [
          `Ref: ${requisition.number}`,
          nameIn(masters.categories, requisition.departmentId) !== "—"
            ? `Dept: ${nameIn(masters.categories, requisition.departmentId)}`
            : null,
          requisition.workOrderNumber ? `WO: ${requisition.workOrderNumber}` : null,
        ]
          .filter(Boolean)
          .join(" · ")
      : "";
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
      notes: existing?.notes ?? reqContextNote,
      otherCharges: String(existing?.otherCharges ?? 0),
    };
  });
  const [lines, setLines] = useState<Line[]>(
    () =>
      existing?.lines.map((l) => {
        const matchedUnit = masters.units.find((u) => u.symbol.toLowerCase() === l.unit.toLowerCase());
        return {
          key: l.id,
          id: l.id,
          requisitionLineId: l.requisitionLineId,
          materialId: l.materialId,
          unitId: matchedUnit?.id || materialOf(l.materialId)?.purchaseUnitId || defaultUnitId,
          description: l.description,
          quantity: String(l.quantity),
          unitPrice: String(l.unitPrice),
          discountPercent: String(l.discountPercent),
          gstRate: String(l.gstRate),
        };
      }) ?? (requisition ? fromRequisition() : [lineFor(materialOf(materialId))]),
  );
  const [addingSupplier, setAddingSupplier] = useState(false);
  const [showMore, setShowMore] = useState(() =>
    Boolean(existing && (existing.otherCharges || existing.notes || existing.deliveryTerms || existing.lines.some((l) => l.discountPercent))),
  );
  const [busy, setBusy] = useState<"" | "draft" | "place">("");

  const set = (key: keyof typeof head) => (value: string) => setHead((h) => ({ ...h, [key]: value }));
  const change = (key: string, patch: Partial<Line>) => setLines((all) => all.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const chooseSupplier = (id: string, terms?: string) =>
    setHead((h) => ({ ...h, supplierId: id, paymentTerms: terms ?? masters.suppliers.find((s) => s.id === id)?.paymentTerms ?? "" }));

  const supplier = masters.suppliers.find((s) => s.id === head.supplierId);
  const stock = new Map(stockRows(data, masters).map((r) => [r.material.id, r]));

  const hint = (item?: MaterialMaster) => {
    if (!item) return null;
    const unit = masters.units.find((u) => u.id === item.stockUnitId)?.symbol ?? "";
    const last = lastPurchaseCost(data.movements, item.id);
    const factor = Number(item.purchaseFactor) || 1;
    const bought = unitSymbolOf(item.purchaseUnitId);
    return `In stock ${num(stock.get(item.id)?.available ?? 0)} ${unit} · ${last ? `Last rate ${rupees(round(last * factor))} / ${bought}` : "Not bought before"}`;
  };

  const parsed = lines.map((l) => ({
    quantity: Number(l.quantity) || 0,
    unitPrice: Number(l.unitPrice) || 0,
    discountPercent: Number(l.discountPercent) || 0,
    gstRate: Number(l.gstRate) || 0,
  }));
  const interState = isInterState(data, masters, head.supplierId);
  const totals = orderTotals({ lines: parsed, otherCharges: Number(head.otherCharges) || 0, interState });
  const activeMaterials = masters.materials.filter((m) => m.status === "active");

  const save = async (submit: boolean) => {
    setBusy(submit ? "place" : "draft");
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
              gstRate: Number(l.gstRate) || Number(resolveDefaultGstRate(data.settings.gstRates, materialOf(l.materialId)?.gstRate)),
            })),
          },
          ctx,
          existing?.id,
        );
        return submit ? orderAction(saved.data, masters, ctx, saved.id, "submit") : saved;
      },
      submit ? "Purchase order placed — ready to receive" : "Draft saved",
    );
    setBusy("");
    if (id) {
      onSaved();
      if (!modal) router.push(`${BASE}/view?id=${id}`);
    }
  };

  const handleCancel = () => (onCancel ? onCancel() : router.back());
  const selectedWarehouse = warehouses.find((w) => w.id === head.warehouseId);
  const totalQty = sum(lines, (l) => Number(l.quantity) || 0);
  const filledLines = lines.filter((l) => l.materialId).length;
  const summaryRows: [string, number][] = [
    ["Subtotal", totals.subtotal],
    ...(totals.discount > 0 ? ([["Discount", -totals.discount], ["Taxable Value", totals.taxable]] as [string, number][]) : []),
    ...(totals.igst
      ? ([["IGST", totals.igst]] as [string, number][])
      : ([
          ["CGST", totals.cgst],
          ["SGST", totals.sgst],
        ] as [string, number][])),
    ...(totals.otherCharges > 0 ? ([["Other Charges", totals.otherCharges]] as [string, number][]) : []),
  ];
  const termsSummary = [
    Number(head.otherCharges) > 0 ? `${rupees(Number(head.otherCharges))} charges` : null,
    head.paymentTerms || null,
    head.deliveryTerms ? "Delivery terms set" : null,
    head.notes ? "Notes added" : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const materialsTable = (
    <div className="overflow-x-auto">
      {lines.length === 0 ? (
        <div className="px-5 py-8 text-center">
          <p className="text-[13px] text-muted">No materials added yet.</p>
          <Button type="button" variant="outline" size="sm" className="mt-3" onClick={() => setLines([lineFor()])}>
            <Plus /> Add material
          </Button>
        </div>
      ) : (
        <table className="w-full border-collapse text-[13px]">
          <thead className="border-b border-line bg-canvas/70 text-[10.5px] font-semibold uppercase tracking-wider text-muted">
            <tr>
              <th className="min-w-56 py-2.5 pl-5 pr-3 text-left">Material Name *</th>
              <th className="w-28 px-2 py-2.5 text-right">Quantity *</th>
              <th className="w-24 px-2 py-2.5 text-center">Unit</th>
              <th className="w-32 px-2 py-2.5 text-right">Rate (₹) *</th>
              <th className="w-28 px-3 py-2.5 text-right">Amount</th>
              <th className="w-12 py-2.5 pl-1 pr-4 text-center" aria-label="Delete" />
            </tr>
          </thead>
          <tbody className="divide-y divide-line/65">
            {lines.map((line, i) => {
              const material = materialOf(line.materialId);
              const amount = lineAmounts(parsed[i]);
              const unitMismatch = material && line.unitId && line.unitId !== material.purchaseUnitId;
              return (
                <tr key={line.key} className="transition-colors hover:bg-canvas/35">
                  <td className="py-3 pl-5 pr-3 align-top">
                    <Select
                      label={`Material, row ${i + 1}`}
                      className="w-full min-w-52"
                      value={line.materialId}
                      options={options(activeMaterials)}
                      onValueChange={(value) => {
                        const picked = materialOf(value);
                        change(line.key, {
                          ...lineFor(picked, line.quantity),
                          key: line.key,
                          id: line.id,
                          requisitionLineId: requisition?.lines.find((l) => l.materialId === value)?.id,
                        });
                      }}
                    />
                    {material && (
                      <p className="mt-1 text-[11px] text-muted">
                        {hint(material)} · {line.gstRate || defaultGstLabel}% GST
                      </p>
                    )}
                  </td>
                  <td className="px-2 py-3 align-top">
                    <Cell
                      label={`Quantity, row ${i + 1}`}
                      value={line.quantity}
                      onChange={(v) => change(line.key, { quantity: v })}
                    />
                  </td>
                  <td className="px-2 py-3 align-top">
                    <Select
                      label={`Unit, row ${i + 1}`}
                      className="h-8 w-20 justify-between px-2 font-mono text-xs"
                      value={line.unitId || defaultUnitId}
                      options={unitOptions}
                      onValueChange={(value) => change(line.key, { unitId: value })}
                    />
                    {unitMismatch && (
                      <p className="mt-1 text-center text-[10px] text-[#a35a00]">
                        PO uses {unitSymbolOf(material.purchaseUnitId)}
                      </p>
                    )}
                  </td>
                  <td className="px-2 py-3 align-top">
                    <Cell
                      label={`Rate, row ${i + 1}`}
                      value={line.unitPrice}
                      onChange={(v) => change(line.key, { unitPrice: v })}
                    />
                  </td>
                  <td className="whitespace-nowrap px-3 py-4 text-right align-top font-semibold tabular-nums text-charcoal">
                    {rupees(amount.total)}
                  </td>
                  <td className="py-3 pl-1 pr-4 text-center align-top">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-8 text-muted hover:bg-critical/10 hover:text-critical-dark"
                      aria-label={`Delete ${material?.name ?? `row ${i + 1}`}`}
                      title="Delete row"
                      onClick={() => setLines((all) => all.filter((l) => l.key !== line.key))}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );

  const modalBody = (
    <div className="space-y-4">
      <div className="rounded-xl border border-line/80 bg-canvas/50 p-4">
        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="min-w-0">
            <SelectField
              label="Supplier"
              required
              value={head.supplierId}
              onChange={(value) => chooseSupplier(value)}
              options={options(masters.suppliers.filter((s) => s.status === "active"))}
              hint={supplier && [supplier.contactPerson, supplier.mobile, supplier.city].filter(Boolean).join(" · ")}
            />
            <button
              type="button"
              className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-copper-dark hover:underline"
              onClick={() => setAddingSupplier(true)}
            >
              <Plus className="size-3" /> Add new supplier
            </button>
          </div>
          <TextField label="Purchase date" required type="date" value={head.date} onChange={set("date")} />
          <TextField label="Delivery date" required type="date" value={head.expectedDate} onChange={set("expectedDate")} />
          <SelectField label="Warehouse" required value={head.warehouseId} onChange={set("warehouseId")} options={options(warehouses)} />
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[14px] font-semibold text-charcoal">Materials</h2>
            <p className="text-xs text-muted">
              GST ({defaultGstLabel}%) is applied automatically from Settings. Full tax breakup appears on the bill.
            </p>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={() => setLines((all) => [...all, lineFor()])}>
            <Plus /> Add new
          </Button>
        </div>
        <div className="overflow-hidden rounded-xl border border-line bg-white">{materialsTable}</div>
      </div>
    </div>
  );

  const pageView = (
    <div className="space-y-4 pb-24 xl:pb-8">
      {/* Compact Header — clean breadcrumb, no bulky stacked banner card */}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button variant="outline" size="icon" className="size-9 shrink-0 rounded-xl" aria-label="Back to purchase orders" onClick={handleCancel}>
            <ArrowLeft className="size-4" />
          </Button>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10.5px] font-bold uppercase tracking-[0.14em] text-copper-dark">
                Purchase Order
              </span>
              {requisition && (
                <span className="rounded bg-steel/10 px-1.5 py-0.5 font-mono text-[10px] font-bold text-steel">
                  From {requisition.number}
                </span>
              )}
            </div>
            <h1 className="text-xl font-bold tracking-tight text-charcoal">
              {existing ? `Edit ${existing.number}` : "New Purchase Order"}
            </h1>
          </div>
        </div>
        <div
          className={cn(
            "inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold",
            interState ? "border-amber/40 bg-amber/10 text-[#a35a00]" : "border-steel/25 bg-steel/[0.08] text-steel",
          )}
        >
          <span className={cn("size-1.5 rounded-full", interState ? "bg-amber" : "bg-steel")} />
          {interState ? "IGST (Inter-state)" : "CGST + SGST (Intra-state)"}
        </div>
      </header>

      {/* Main 2-Column Workspace: 1 Unified Form Sheet + 1 Sticky Live Summary */}
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_328px] xl:items-start">
        <Card className="animate-rise overflow-hidden border-line/90 bg-white shadow-card">
          <span className="block h-[3px] w-full bg-linear-to-r from-charcoal via-steel to-copper" />

          {/* Section 1: Order Details (flush inside unified card) */}
          <section className="space-y-3.5 border-b border-line px-5 py-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[12px] font-bold uppercase tracking-wider text-steel">Order Details</h2>
              <button
                type="button"
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-copper-dark transition-colors hover:bg-copper/10"
                onClick={() => setAddingSupplier(true)}
              >
                <Plus className="size-3.5" /> New supplier
              </button>
            </div>

            <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
              <SelectField
                label="Supplier"
                required
                value={head.supplierId}
                onChange={(value) => chooseSupplier(value)}
                options={options(masters.suppliers.filter((s) => s.status === "active"))}
              />
              <TextField label="Purchase date" required type="date" value={head.date} onChange={set("date")} />
              <TextField label="Delivery date" required type="date" value={head.expectedDate} onChange={set("expectedDate")} />
              <SelectField label="Delivery warehouse" required value={head.warehouseId} onChange={set("warehouseId")} options={options(warehouses)} />
            </div>

            {supplier && (
              <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                <span className="font-semibold text-charcoal">{supplier.name}</span>
                {[supplier.contactPerson, supplier.mobile, [supplier.city, supplier.state].filter(Boolean).join(", ")].filter(Boolean).join(" · ")}
                {supplier.gstin && <span className="font-mono text-[11px] font-medium text-steel">GSTIN: {supplier.gstin}</span>}
              </p>
            )}
          </section>

          {/* Section 2: Materials (full-bleed table, zero nested rounded boxes!) */}
          <section className="border-b border-line">
            <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-[12px] font-bold uppercase tracking-wider text-steel">Materials</h2>
                  <span className="rounded-full bg-canvas px-2 py-0.5 font-mono text-[10.5px] font-semibold text-charcoal ring-1 ring-line">
                    {lines.length}
                  </span>
                </div>
                <p className="text-[11.5px] text-muted">
                  GST ({defaultGstLabel}%) applies automatically from Settings.
                </p>
              </div>
              <Button type="button" variant="outline" size="sm" onClick={() => setLines((all) => [...all, lineFor()])}>
                <Plus className="size-3.5" /> Add row
              </Button>
            </div>

            {materialsTable}

            <div className="border-t border-dashed border-line/90 bg-canvas/25 px-5 py-2.5">
              <button
                type="button"
                onClick={() => setLines((all) => [...all, lineFor()])}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-copper-dark transition-colors hover:text-copper"
              >
                <Plus className="size-3.5" /> Add another material
              </button>
            </div>
          </section>

          {/* Section 3: Collapsible Terms, Discounts & Notes (part of same card!) */}
          <section>
            <button
              type="button"
              aria-expanded={showMore}
              onClick={() => setShowMore((v) => !v)}
              className="flex w-full items-center justify-between gap-3 bg-canvas/20 px-5 py-3.5 text-left transition-colors hover:bg-canvas/55"
            >
              <div className="min-w-0">
                <p className="text-[12px] font-bold uppercase tracking-wider text-steel">
                  Terms, Discounts, Charges &amp; Notes{" "}
                  <span className="ml-1 font-normal normal-case tracking-normal text-muted">(optional)</span>
                </p>
                {!showMore && (
                  <p className="mt-0.5 truncate text-xs text-muted">
                    {termsSummary || "Add line discounts, freight charges, payment/delivery terms or remarks."}
                  </p>
                )}
              </div>
              <ChevronDown className={cn("size-4 shrink-0 text-muted transition-transform duration-200", showMore && "rotate-180")} />
            </button>

            {showMore && (
              <div className="animate-rise space-y-4 border-t border-line/70 px-5 py-4">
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
            )}
          </section>
        </Card>

        {/* Right Sticky Live Summary Rail */}
        <aside className="xl:sticky xl:top-4">
          <Card className="animate-rise overflow-hidden border-line/90 bg-white shadow-[0_14px_34px_-18px_rgb(19_29_38_/_0.26)]">
            <div className="relative bg-linear-to-br from-charcoal via-[#1b2733] to-[#223140] px-5 py-4 text-white">
              <span className="absolute inset-x-0 top-0 h-[3px] bg-linear-to-r from-copper via-copper-light to-amber" />
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-copper-light">
                Order Summary
              </p>
              <p className="mt-1 truncate text-[13px] font-semibold text-white/95">
                {supplier ? supplier.name : "Select a supplier"}
              </p>
              {selectedWarehouse && (
                <p className="mt-0.5 flex items-center gap-1 text-[11px] text-white/65">
                  <MapPin className="size-3 shrink-0" /> {selectedWarehouse.name}
                </p>
              )}

              <div className="mt-4 rounded-xl bg-white/[0.07] px-3.5 py-3 ring-1 ring-white/10">
                <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-white/65">
                  <span>Grand Total</span>
                  <span>Incl. GST</span>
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

            <div className="space-y-4 p-5">
              <div className="grid grid-cols-3 divide-x divide-line rounded-lg border border-line/80 bg-canvas/50 text-center">
                <div className="px-2 py-2">
                  <p className="text-[10px] text-muted">Items</p>
                  <p className="font-mono text-sm font-bold tabular-nums text-charcoal">{filledLines}</p>
                </div>
                <div className="px-2 py-2">
                  <p className="text-[10px] text-muted">Qty</p>
                  <p className="font-mono text-sm font-bold tabular-nums text-charcoal">{num(totalQty)}</p>
                </div>
                <div className="px-2 py-2">
                  <p className="text-[10px] text-muted">GST</p>
                  <p className="font-mono text-xs font-bold tabular-nums text-charcoal">{rupees(totals.gst)}</p>
                </div>
              </div>

              <dl className="divide-y divide-line/65 border-y border-line/70 text-[12.5px]">
                {summaryRows.map(([label, value]) => (
                  <div key={label} className="flex items-center justify-between gap-3 py-2">
                    <dt className="text-muted">{label}</dt>
                    <dd className={cn("font-semibold tabular-nums", value < 0 ? "text-[#047857]" : "text-charcoal")}>
                      {value < 0 ? `− ${rupees(-value)}` : rupees(value)}
                    </dd>
                  </div>
                ))}
              </dl>

              <div className="hidden space-y-2 xl:block">
                <Button
                  className="h-10 w-full shadow-copper transition-transform active:scale-[0.99]"
                  disabled={busy !== ""}
                  onClick={() => void save(true)}
                >
                  Place Order
                </Button>
                <Button
                  variant="outline"
                  className="h-9.5 w-full"
                  disabled={busy !== ""}
                  onClick={() => void save(false)}
                >
                  Save as Draft
                </Button>
                <Button variant="ghost" className="h-8.5 w-full text-xs text-muted hover:text-charcoal" onClick={handleCancel}>
                  Cancel
                </Button>
              </div>
            </div>
          </Card>
        </aside>
      </div>

      {/* Mobile / Tablet Sticky Bar */}
      <div className="fixed inset-x-0 bottom-0 z-20 flex flex-wrap items-center justify-between gap-3 border-t border-line bg-white/95 px-4 py-3 shadow-[0_-8px_24px_-12px_rgb(19_29_38_/_0.22)] backdrop-blur-md xl:hidden">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">Order Total</p>
          <p className="text-base font-bold tabular-nums text-charcoal">{rupees(totals.grandTotal)}</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={handleCancel}>
            Cancel
          </Button>
          <Button variant="outline" size="sm" disabled={busy !== ""} onClick={() => void save(false)}>
            Draft
          </Button>
          <Button size="sm" className="shadow-copper" disabled={busy !== ""} onClick={() => void save(true)}>
            Place Order
          </Button>
        </div>
      </div>
    </div>
  );

  const modalFooter = (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-canvas/70 px-6 py-3.5">
      <div className="flex flex-wrap items-baseline gap-2">
        <span className="text-xs font-medium uppercase tracking-wide text-muted">
          Order Total <span className="normal-case">(incl. GST)</span>
        </span>
        <span className="text-xl font-bold tabular-nums tracking-tight text-charcoal">
          {rupees(totals.grandTotal)}
        </span>
      </div>
      <div className="flex items-center gap-2">
        <Button variant="outline" onClick={handleCancel}>
          Cancel
        </Button>
        <Button variant="outline" disabled={busy !== ""} onClick={() => void save(false)}>
          Save draft
        </Button>
        <Button disabled={busy !== ""} onClick={() => void save(true)}>
          Place Order
        </Button>
      </div>
    </div>
  );

  return (
    <>
      {modal ? (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 overflow-y-auto px-6 py-4">{modalBody}</div>
          {modalFooter}
        </div>
      ) : (
        pageView
      )}

      <QuickSupplier
        masters={masters}
        companyState={data.settings.companyState}
        open={addingSupplier}
        onClose={() => setAddingSupplier(false)}
        onCreated={(created) => chooseSupplier(created.id, String(created.paymentTerms ?? ""))}
      />
    </>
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
      preferShortage={params.get("shortage") === "1"}
      materialId={params.get("material") ?? undefined}
    />
  );
}

export const OrderList = () => <ErpGate>{(erp) => <List {...erp} />}</ErpGate>;
export const OrderView = () => <ErpGate>{(erp) => <View {...erp} />}</ErpGate>;
export const OrderForm = () => <ErpGate>{(erp) => <Form {...erp} />}</ErpGate>;
