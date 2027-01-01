"use client";

/* The Billing & Accounts workspace: overview, sales invoices, payments and outstanding. */
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  Clock,
  CreditCard,
  Eye,
  FileText,
  HandCoins,
  IndianRupee,
  Landmark,
  Plus,
  Printer,
  ReceiptText,
  RotateCcw,
  Truck,
  Users,
  Wallet,
} from "lucide-react";
import { Drawer } from "@/components/manufacturing/common";
import { DataTable, ErpGate, Grid, NotFound, num, options, rupees, StatusPill, statusOptions, TextField, type Erp } from "@/components/ops/kit";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  AGE_BUCKETS,
  billingSummary,
  customerAccounts,
  invoiceRows,
  modeLabel,
  reversePayment,
  supplierPayables,
  type InvoiceRow,
} from "@/operations/billing";
import { run } from "@/operations/store";
import type { Payment } from "@/types/billing";
import { BillingHeader, PaymentDialog, paths, todayDate, type PaymentTarget } from "./common";

const NewInvoice = () => (
  <Button asChild className="shadow-copper">
    <Link href={paths.create()}>
      <Plus /> Create Invoice
    </Link>
  </Button>
);

/** The one word that says where an invoice stands. */
export const invoiceStatus = (r: InvoiceRow) =>
  r.invoice.status !== "confirmed" ? r.invoice.status : r.overdue ? "overdue" : r.state === "paid" ? "invoice_paid" : r.state;

/* ====================== Sales invoices ====================== */

type MetricItem = {
  label: string;
  value: React.ReactNode;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
  tone: "copper" | "amber" | "steel" | "critical" | "success";
  onClick?: () => void;
  active?: boolean;
};

const METRIC_TONE = {
  copper: { icon: "bg-copper/12 text-copper-dark", text: "text-charcoal" },
  amber: { icon: "bg-amber/15 text-[#a35a00]", text: "text-[#a35a00]" },
  steel: { icon: "bg-blue-600/12 text-blue-700", text: "text-charcoal" },
  critical: { icon: "bg-critical/12 text-critical-dark", text: "text-critical-dark" },
  success: { icon: "bg-success/12 text-[#047857]", text: "text-[#047857]" },
} as const;

/** Single unified horizontal metric strip (replaces 4 separate floating card boxes). */
function BillingMetrics({ items }: { items: MetricItem[] }) {
  return (
    <Card className="relative animate-rise overflow-hidden p-0">
      <span className="absolute inset-x-0 top-0 h-[2px] bg-linear-to-r from-charcoal via-copper to-copper-light" />
      <div className="grid divide-y divide-line/70 sm:grid-cols-2 sm:divide-y-0 xl:grid-cols-4 xl:divide-x">
        {items.map((item, idx) => {
          const Icon = item.icon;
          const s = METRIC_TONE[item.tone];
          const inner = (
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11.5px] font-medium text-muted">{item.label}</p>
                <p className={cn("mt-0.5 truncate text-[1.35rem] font-bold leading-tight tabular-nums tracking-tight", s.text)}>
                  {item.value}
                </p>
                <p className="mt-0.5 truncate text-[11px] text-muted">{item.hint}</p>
              </div>
              <span className={cn("grid size-8 shrink-0 place-items-center rounded-lg", s.icon)}>
                <Icon className="size-4" />
              </span>
            </div>
          );
          const cellClass = cn(
            "px-4 py-3.5 text-left transition-colors sm:border-line/70",
            idx % 2 === 1 && "sm:border-l xl:border-l-0",
            idx >= 2 && "sm:border-t xl:border-t-0",
            item.onClick && "cursor-pointer hover:bg-canvas/70",
            item.active && "bg-copper/[0.06]",
          );
          return item.onClick ? (
            <button key={item.label} type="button" onClick={item.onClick} className={cellClass}>
              {inner}
            </button>
          ) : (
            <div key={item.label} className={cellClass}>
              {inner}
            </div>
          );
        })}
      </div>
    </Card>
  );
}

type InvoiceTab = "invoices" | "ready";

function Invoices({ data }: Erp) {
  const today = todayDate();
  const rows = invoiceRows(data, today);
  const summary = billingSummary(data, today);
  const [payment, setPayment] = useState<PaymentTarget | null>(null);
  const [tab, setTab] = useState<InvoiceTab>("invoices");
  const customers = [...new Map(rows.map((r) => [r.invoice.customerId, { id: r.invoice.customerId, name: r.invoice.customerName }])).values()];
  const readyCount = summary.toInvoice.length;

  return (
    <div className="space-y-3.5">
      <BillingHeader tab="invoices" description="Tax invoices raised from confirmed dispatches." actions={<NewInvoice />} />

      {/* One unified metric strip — no separate floating KPI boxes */}
      <BillingMetrics
        items={[
          {
            label: "Invoiced This Month",
            value: rupees(summary.invoicedThisMonth),
            hint: "Confirmed incl. GST",
            icon: IndianRupee,
            tone: "copper",
          },
          {
            label: "Total Outstanding",
            value: rupees(summary.outstanding),
            hint: `${num(summary.pending.length)} awaiting payment`,
            icon: Wallet,
            tone: summary.outstanding > 0 ? "amber" : "success",
          },
          {
            label: "Ready to Invoice",
            value: num(readyCount),
            hint: readyCount > 0 ? "Click to view challans" : "All dispatches billed",
            icon: Truck,
            tone: readyCount > 0 ? "steel" : "success",
            onClick: readyCount > 0 ? () => setTab("ready") : undefined,
            active: tab === "ready",
          },
          {
            label: "Overdue Invoices",
            value: num(summary.overdue.length),
            hint: summary.overdue.length > 0 ? rupees(summary.overdueAmount) : "Nothing overdue",
            icon: summary.overdue.length > 0 ? AlertTriangle : CheckCircle2,
            tone: summary.overdue.length > 0 ? "critical" : "success",
          },
        ]}
      />

      {/* Clean inline view switcher — replaces the confusing banner box */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="tablist" aria-label="Invoice view" className="inline-flex items-center gap-1 rounded-xl border border-line/85 bg-white p-1">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "invoices"}
            onClick={() => setTab("invoices")}
            className={cn(
              "inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all",
              tab === "invoices" ? "bg-charcoal text-white shadow-xs" : "text-steel hover:bg-canvas hover:text-charcoal",
            )}
          >
            <ReceiptText className="size-3.5" />
            All Invoices
            <span className={cn("rounded-full px-1.5 py-px text-[10px] font-bold tabular-nums", tab === "invoices" ? "bg-white/20 text-white" : "bg-canvas text-muted")}>
              {num(rows.length)}
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "ready"}
            onClick={() => setTab("ready")}
            className={cn(
              "inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all",
              tab === "ready" ? "bg-charcoal text-white shadow-xs" : "text-steel hover:bg-canvas hover:text-charcoal",
            )}
          >
            <Truck className="size-3.5" />
            Ready to Invoice
            <span
              className={cn(
                "rounded-full px-1.5 py-px text-[10px] font-bold tabular-nums",
                tab === "ready"
                  ? "bg-copper text-white"
                  : readyCount > 0
                    ? "bg-copper/15 text-copper-dark"
                    : "bg-canvas text-muted",
              )}
            >
              {num(readyCount)}
            </span>
          </button>
        </div>

        {tab === "invoices" && readyCount > 0 && (
          <button
            type="button"
            onClick={() => setTab("ready")}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-copper-dark transition-colors hover:text-copper"
          >
            <span className="size-1.5 rounded-full bg-copper" />
            {num(readyCount)} dispatch{readyCount === 1 ? "" : "es"} awaiting bill
            <ArrowRight className="size-3" />
          </button>
        )}
      </div>

      {tab === "ready" ? (
        <DataTable
          rows={summary.toInvoice}
          rowKey={(r) => r.dispatch.id}
          href={(r) => paths.create(r.dispatch.id)}
          dateOf={(r) => r.dispatch.date}
          searchLabel="Search ready dispatches"
          initialSort={{ key: "date", descending: true }}
          empty="All confirmed dispatches have been invoiced."
          columns={[
            {
              key: "challan",
              label: "Challan & Date",
              value: (r) => `${r.dispatch.challanNumber || r.dispatch.number} ${r.dispatch.date}`,
              render: (r) => (
                <div className="whitespace-nowrap">
                  <span className="inline-flex rounded-md bg-canvas px-2 py-0.5 font-mono text-[11.5px] font-bold text-charcoal ring-1 ring-line/80 group-hover:text-copper-dark">
                    {r.dispatch.challanNumber || r.dispatch.number}
                  </span>
                  <p className="mt-0.5 text-[11px] font-normal text-muted">{formatDate(r.dispatch.date)}</p>
                </div>
              ),
            },
            {
              key: "customer",
              label: "Customer",
              value: (r) => r.dispatch.customerName,
              render: (r) => <span className="font-semibold text-charcoal">{r.dispatch.customerName}</span>,
            },
            {
              key: "order",
              label: "Sales Order",
              value: (r) => r.dispatch.salesOrderNumber,
              render: (r) => (
                <span className="inline-flex rounded bg-steel/10 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-steel">
                  {r.dispatch.salesOrderNumber}
                </span>
              ),
            },
            {
              key: "qty",
              label: "Unbilled Qty",
              value: (r) => r.open,
              align: "right",
              render: (r) => (
                <span className="font-bold tabular-nums text-charcoal">
                  {num(r.open)} <span className="text-[11px] font-normal text-muted">{r.dispatch.lines[0]?.unit ?? "units"}</span>
                </span>
              ),
            },
            {
              key: "date",
              label: "Dispatch Ref",
              value: (r) => r.dispatch.number,
              render: (r) => <span className="font-mono text-[11px] text-muted">{r.dispatch.number}</span>,
            },
          ]}
          actions={(r) => (
            <Button asChild size="sm" className="h-7 gap-1 px-2.5 text-xs font-semibold shadow-copper">
              <Link href={paths.create(r.dispatch.id)}>
                Bill Now <ArrowRight className="size-3.5" />
              </Link>
            </Button>
          )}
        />
      ) : (
        <DataTable
          rows={rows}
          rowKey={(r) => r.invoice.id}
          href={(r) => paths.view(r.invoice.id)}
          dateOf={(r) => r.invoice.date}
          searchLabel="Search invoices"
          initialSort={{ key: "date", descending: true }}
          empty="No invoices yet. Switch to Ready to Invoice to bill a confirmed dispatch."
          filters={[
            { label: "Customer", value: (r) => r.invoice.customerId, options: options(customers) },
            { label: "Status", value: (r) => invoiceStatus(r), options: statusOptions("draft", "unpaid", "partially_paid", "overdue", "invoice_paid", "cancelled") },
          ]}
          columns={[
            {
              key: "number",
              label: "Invoice & Date",
              value: (r) => `${r.invoice.invoiceNumber || r.invoice.number} ${r.invoice.date}`,
              render: (r) => (
                <div className="whitespace-nowrap">
                  <span className="inline-flex rounded-md bg-canvas px-2 py-0.5 font-mono text-[11.5px] font-bold text-charcoal ring-1 ring-line/80 group-hover:text-copper-dark">
                    {r.invoice.invoiceNumber || r.invoice.number}
                  </span>
                  <p className="mt-0.5 text-[11px] font-normal text-muted">{formatDate(r.invoice.date)}</p>
                </div>
              ),
            },
            {
              key: "customer",
              label: "Customer",
              value: (r) => r.invoice.customerName,
              render: (r) => <span className="font-semibold text-charcoal">{r.invoice.customerName}</span>,
            },
            {
              key: "refs",
              label: "Order & Challan",
              value: (r) => `${r.invoice.refs.map((x) => `${x.salesOrderNumber} ${x.challanNumber}`).join(" ")}`,
              render: (r) => {
                const orders = [...new Set(r.invoice.refs.map((x) => x.salesOrderNumber))];
                const challans = [...new Set(r.invoice.refs.map((x) => x.challanNumber))];
                return (
                  <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
                    {orders.map((o) => (
                      <span key={o} className="rounded bg-steel/10 px-1.5 py-0.5 font-semibold text-steel">
                        {o}
                      </span>
                    ))}
                    {challans.map((c) => (
                      <span key={c} className="rounded bg-canvas px-1.5 py-0.5 text-muted ring-1 ring-line/80">
                        {c}
                      </span>
                    ))}
                  </div>
                );
              },
            },
            {
              key: "amount",
              label: "Amount",
              value: (r) => r.total,
              align: "right",
              render: (r) => <span className="font-bold tabular-nums text-charcoal">{rupees(r.total)}</span>,
            },
            {
              key: "outstanding",
              label: "Balance & Paid",
              value: (r) => r.outstanding,
              align: "right",
              render: (r) => {
                if (r.invoice.status !== "confirmed") return <span className="text-muted">—</span>;
                const paid = Math.max(0, r.total - r.outstanding);
                const pct = r.total > 0 ? Math.min(100, Math.round((paid / r.total) * 100)) : 0;
                return (
                  <div className="ml-auto min-w-28 text-right">
                    <p className={cn("font-bold tabular-nums", r.outstanding === 0 ? "text-[#047857]" : r.overdue ? "text-critical-dark" : "text-[#a35a00]")}>
                      {r.outstanding === 0 ? "Paid" : rupees(r.outstanding)}
                    </p>
                    <div className="mt-1 flex items-center justify-end gap-1.5">
                      <div className="h-1.5 w-14 overflow-hidden rounded-full bg-line">
                        <div
                          className={cn("h-full rounded-full", pct >= 100 ? "bg-success" : "bg-linear-to-r from-copper to-amber")}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="text-[10px] font-semibold tabular-nums text-muted">{pct}%</span>
                    </div>
                  </div>
                );
              },
            },
            { key: "status", label: "Status", value: (r) => invoiceStatus(r), render: (r) => <StatusPill status={invoiceStatus(r)} /> },
          ]}
          actions={(r) => (
            <div className="inline-flex items-center gap-1.5">
              {r.outstanding > 0 && (
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 gap-1 border-emerald-300 bg-emerald-50 px-2.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                  onClick={() => setPayment({ invoiceId: r.invoice.id })}
                >
                  <HandCoins className="size-3.5" /> Record Payment
                </Button>
              )}
              <Button asChild variant="ghost" size="icon" className="size-7 text-steel hover:text-charcoal" title="View invoice">
                <Link href={paths.view(r.invoice.id)} aria-label={`View ${r.invoice.invoiceNumber || r.invoice.number}`}>
                  <Eye className="size-3.5" />
                </Link>
              </Button>
              {r.invoice.status !== "cancelled" && (
                <Button asChild variant="ghost" size="icon" className="size-7 text-steel hover:text-copper-dark" title="Print invoice">
                  <Link href={paths.print(r.invoice.id)} aria-label={`Print ${r.invoice.invoiceNumber || r.invoice.number}`}>
                    <Printer className="size-3.5" />
                  </Link>
                </Button>
              )}
            </div>
          )}
        />
      )}
      <PaymentDialog data={data} target={payment} onClose={() => setPayment(null)} />
    </div>
  );
}

/* ====================== Payments and outstanding ====================== */

type View = "customers" | "receipts" | "payables";

function ReverseReceipt({ payment, onClose }: { payment: Payment; onClose: () => void }) {
  const [reason, setReason] = useState("");
  return (
    <Drawer
      title={`Reverse ${payment.number}`}
      description={`${payment.customerName} · ${rupees(payment.amount)} becomes outstanding again`}
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Keep it
          </Button>
          <Button
            onClick={async () => {
              if (await run((d, ctx) => reversePayment(d, payment.id, reason, ctx), "Receipt reversed")) onClose();
            }}
          >
            Reverse receipt
          </Button>
        </>
      }
    >
      <TextField label="Reason" required value={reason} onChange={setReason} placeholder="e.g. Cheque returned" />
    </Drawer>
  );
}

const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("") || "??";

const AGE_COLORS = ["#059669", "#eab308", "#f97316", "#ea580c", "#dc2626", "#647480"];

const modeStyle = (mode: string) => {
  const m = mode.toLowerCase();
  if (m.includes("upi")) return { icon: CreditCard, cls: "bg-[#6366f1]/10 text-[#4338ca] ring-1 ring-[#6366f1]/20" };
  if (m.includes("cash")) return { icon: Wallet, cls: "bg-success/12 text-[#047857] ring-1 ring-success/25" };
  if (m.includes("cheque") || m.includes("check")) return { icon: FileText, cls: "bg-amber/15 text-[#a35a00] ring-1 ring-amber/25" };
  return { icon: Landmark, cls: "bg-steel/12 text-steel ring-1 ring-steel/20" };
};

/** Circular SVG progress ring for live collection rate inside the hero band. */
function CollectionRing({ pct }: { pct: number }) {
  const clamped = Math.max(0, Math.min(100, pct));
  const r = 42;
  const c = 2 * Math.PI * r;
  const offset = c - (clamped / 100) * c;
  return (
    <div className="relative grid size-[104px] shrink-0 place-items-center">
      <svg viewBox="0 0 100 100" className="-rotate-90 size-full" aria-hidden="true">
        <defs>
          <linearGradient id="colRingGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#e2a77c" />
            <stop offset="55%" stopColor="#c4743f" />
            <stop offset="100%" stopColor="#52b788" />
          </linearGradient>
        </defs>
        <circle cx="50" cy="50" r={r} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="8" />
        <circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          stroke="url(#colRingGrad)"
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
          className="transition-all duration-700 ease-out"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-xl font-bold leading-none tabular-nums text-white">{clamped}%</span>
        <span className="mt-1 text-[9.5px] font-semibold uppercase tracking-wider text-white/60">Collected</span>
      </div>
    </div>
  );
}

function Payments({ data }: Erp) {
  const today = todayDate();
  const wanted = useSearchParams().get("view");
  const [view, setView] = useState<View>(wanted === "receipts" || wanted === "payables" ? wanted : "customers");
  const [payment, setPayment] = useState<PaymentTarget | null>(null);
  const [reversing, setReversing] = useState<Payment | null>(null);
  const summary = billingSummary(data, today);
  const accounts = customerAccounts(data, today);
  const payables = supplierPayables(data, today);

  const totalInvoiced = accounts.reduce((t, a) => t + a.invoiced, 0);
  const totalReceived = accounts.reduce((t, a) => t + a.received, 0);
  const outstanding = accounts.reduce((t, a) => t + a.outstanding, 0);
  const owed = payables.reduce((t, p) => t + p.outstanding, 0);
  const collectedPct = totalInvoiced > 0 ? Math.round((totalReceived / totalInvoiced) * 100) : 0;
  const netPosition = outstanding - owed;
  const flowTotal = Math.max(outstanding + owed, 1);
  const recShare = Math.round((outstanding / flowTotal) * 100);
  const payShare = 100 - recShare;

  // Aggregate ageing buckets across all customers for the visual heatmap bar.
  const ageingTotal = AGE_BUCKETS.map((b, i) => ({
    key: b.key,
    label: b.label,
    amount: accounts.reduce((t, a) => t + (a.ages[b.key] ?? 0), 0),
    color: AGE_COLORS[i % AGE_COLORS.length],
  })).filter((b) => b.amount > 0);
  const pendingCustomersCount = accounts.filter((a) => a.outstanding > 0).length;
  const owedSuppliersCount = payables.filter((p) => p.outstanding > 0).length;

  const tabs: { id: View; label: string; count: number; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: "customers", label: "Customer Outstanding", count: accounts.length, icon: Users },
    { id: "receipts", label: "Payments Received", count: data.payments.length, icon: ArrowDownLeft },
    { id: "payables", label: "Supplier Payables", count: payables.length, icon: Building2 },
  ];

  return (
    <div className="space-y-4">
      <BillingHeader
        tab="payments"
        description="Live cash-flow pulse — receivables, collections and supplier payables at a glance."
        actions={
          outstanding > 0 ? (
            <Button variant="success" className="gap-1.5" onClick={() => setPayment({})}>
              <Plus className="size-4" /> Record Payment
            </Button>
          ) : undefined
        }
      />

      {/* Executive Cash-Flow Hero Band */}
      <div
        className="relative animate-rise overflow-hidden rounded-2xl border border-charcoal/20 p-5 text-white shadow-[0_18px_42px_-20px_rgb(19_29_38_/_0.55)]"
        style={{
          backgroundImage:
            "radial-gradient(ellipse 65% 80% at 95% 0%, rgb(196 116 63 / 0.24), transparent 60%), radial-gradient(ellipse 55% 70% at 0% 100%, rgb(62 135 102 / 0.16), transparent 65%), linear-gradient(135deg, #1d2934 0%, #16222c 60%, #101820 100%)",
        }}
      >
        <div className="grid gap-5 xl:grid-cols-12 xl:items-center">
          {/* Left: Collection Pulse Ring + Cash-Flow Balance */}
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center xl:col-span-7">
            <CollectionRing pct={collectedPct} />

            <div className="min-w-0 flex-1 space-y-3">
              <div>
                <p className="text-[10.5px] font-bold uppercase tracking-[0.16em] text-copper-light">
                  Cash-Flow Position
                </p>
                <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <p className="text-2xl font-bold tabular-nums tracking-tight text-white sm:text-[1.7rem]">
                    {netPosition >= 0 ? `+${rupees(netPosition)}` : `−${rupees(Math.abs(netPosition))}`}
                  </p>
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold",
                      netPosition >= 0 ? "bg-success/20 text-[#9ce0be]" : "bg-critical/25 text-[#f6b8b3]",
                    )}
                  >
                    {netPosition >= 0 ? <ArrowDownLeft className="size-3" /> : <ArrowUpRight className="size-3" />}
                    {netPosition >= 0 ? "Net Receivable" : "Net Payable"}
                  </span>
                </div>
                <p className="mt-1 text-xs text-white/60">
                  {rupees(totalReceived)} collected out of {rupees(totalInvoiced)} total confirmed invoices
                </p>
              </div>

              {/* Receivable vs Payable Visual Split Bar */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-medium">
                  <span className="inline-flex items-center gap-1.5 text-[#f2c8a2]">
                    <span className="size-2 rounded-full bg-copper-light" />
                    Receivables · {recShare}%
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[#b7cbd8]">
                    Payables · {payShare}%
                    <span className="size-2 rounded-full bg-[#6d92a8]" />
                  </span>
                </div>
                <div className="flex h-2 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full bg-linear-to-r from-copper to-copper-light transition-all duration-700"
                    style={{ width: `${outstanding > 0 ? Math.max(recShare, 4) : 0}%` }}
                  />
                  <div
                    className="h-full bg-linear-to-r from-[#4e6878] to-[#87a8bc] transition-all duration-700"
                    style={{ width: `${owed > 0 ? Math.max(payShare, 4) : 0}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Right: 2×2 Interactive Glass Stat Tiles */}
          <div className="grid gap-2.5 sm:grid-cols-2 xl:col-span-5">
            <button
              type="button"
              onClick={() => setView("customers")}
              className={cn(
                "group rounded-xl border p-3 text-left transition-all",
                view === "customers"
                  ? "border-copper-light/60 bg-white/14 shadow-[0_6px_20px_-8px_rgb(226_167_124_/_0.45)]"
                  : "border-white/10 bg-white/[0.06] hover:border-white/25 hover:bg-white/[0.1]",
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-white/65">Customer Due</span>
                <Wallet className="size-3.5 text-copper-light" />
              </div>
              <p className="mt-1 truncate text-base font-bold tabular-nums text-[#ffd5ab]">{rupees(outstanding)}</p>
              <p className="mt-0.5 text-[10.5px] text-white/55">
                {num(pendingCustomersCount)} customer{pendingCustomersCount === 1 ? "" : "s"} pending
              </p>
            </button>

            <button
              type="button"
              onClick={() => setView("receipts")}
              className={cn(
                "group rounded-xl border p-3 text-left transition-all",
                view === "receipts"
                  ? "border-success/60 bg-white/14 shadow-[0_6px_20px_-8px_rgb(62_135_102_/_0.45)]"
                  : "border-white/10 bg-white/[0.06] hover:border-white/25 hover:bg-white/[0.1]",
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-white/65">Received This Month</span>
                <HandCoins className="size-3.5 text-[#86d3ac]" />
              </div>
              <p className="mt-1 truncate text-base font-bold tabular-nums text-[#a8ebd0]">{rupees(summary.receivedThisMonth)}</p>
              <p className="mt-0.5 text-[10.5px] text-white/55">
                {num(data.payments.length)} payment record{data.payments.length === 1 ? "" : "s"}
              </p>
            </button>

            <div
              className={cn(
                "rounded-xl border p-3",
                summary.overdueAmount > 0 ? "border-critical/45 bg-critical/15" : "border-white/10 bg-white/[0.06]",
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-white/65">Overdue Amount</span>
                {summary.overdueAmount > 0 ? (
                  <AlertTriangle className="size-3.5 text-[#f6b8b3]" />
                ) : (
                  <CheckCircle2 className="size-3.5 text-[#86d3ac]" />
                )}
              </div>
              <p className={cn("mt-1 truncate text-base font-bold tabular-nums", summary.overdueAmount > 0 ? "text-[#ffd0cc]" : "text-white")}>
                {rupees(summary.overdueAmount)}
              </p>
              <p className="mt-0.5 text-[10.5px] text-white/55">
                {summary.overdue.length > 0 ? `${num(summary.overdue.length)} past due` : "All caught up"}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setView("payables")}
              className={cn(
                "group rounded-xl border p-3 text-left transition-all",
                view === "payables"
                  ? "border-[#87a8bc]/70 bg-white/14 shadow-[0_6px_20px_-8px_rgb(135_168_188_/_0.45)]"
                  : "border-white/10 bg-white/[0.06] hover:border-white/25 hover:bg-white/[0.1]",
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-white/65">Supplier Payables</span>
                <IndianRupee className="size-3.5 text-[#a7c2d2]" />
              </div>
              <p className="mt-1 truncate text-base font-bold tabular-nums text-white">{rupees(owed)}</p>
              <p className="mt-0.5 text-[10.5px] text-white/55">
                {num(owedSuppliersCount)} supplier{owedSuppliersCount === 1 ? "" : "s"} owed
              </p>
            </button>
          </div>
        </div>
      </div>

      {/* Visual Receivable Ageing Heatmap Strip */}
      {ageingTotal.length > 0 && outstanding > 0 && (
        <div className="rounded-2xl border border-line/85 bg-white px-4 py-3 shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-charcoal">
              <Clock className="size-3.5 text-copper-dark" /> Receivables Ageing Mix
            </span>
            <span className="text-[11px] text-muted">Across {num(pendingCustomersCount)} pending customer{pendingCustomersCount === 1 ? "" : "s"}</span>
          </div>
          <div className="mt-2.5 flex h-2.5 w-full overflow-hidden rounded-full bg-canvas">
            {ageingTotal.map((b) => (
              <div
                key={b.key}
                title={`${b.label}: ${rupees(b.amount)}`}
                style={{ width: `${Math.max((b.amount / outstanding) * 100, 3)}%`, backgroundColor: b.color }}
                className="h-full transition-all duration-500 first:rounded-l-full last:rounded-r-full"
              />
            ))}
          </div>
          <div className="mt-2.5 flex flex-wrap gap-x-5 gap-y-1.5 text-[11.5px]">
            {ageingTotal.map((b) => (
              <span key={b.key} className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full" style={{ backgroundColor: b.color }} />
                <span className="text-muted">{b.label}:</span>
                <strong className="tabular-nums text-charcoal">{rupees(b.amount)}</strong>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Rich Tab Bar with Icons & Live Counts */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="tablist" aria-label="Payments view" className="flex gap-1 overflow-x-auto rounded-xl border border-line/85 bg-white p-1 shadow-card">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = view === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setView(t.id)}
                className={cn(
                  "inline-flex items-center gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-semibold transition-all",
                  active ? "bg-charcoal text-white shadow-xs" : "text-steel hover:bg-canvas hover:text-charcoal",
                )}
              >
                <Icon className="size-3.5" />
                {t.label}
                <span
                  className={cn(
                    "rounded-full px-1.5 py-px text-[10px] font-bold tabular-nums",
                    active ? "bg-copper text-white" : "bg-canvas text-muted",
                  )}
                >
                  {num(t.count)}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {view === "customers" && (
        <DataTable
          rows={accounts}
          rowKey={(a) => a.customerId}
          href={(a) => paths.customer(a.customerId)}
          searchLabel="Search customers"
          initialSort={{ key: "outstanding", descending: true }}
          empty="No confirmed invoices yet."
          columns={[
            {
              key: "customer",
              label: "Customer & Oldest Pending",
              value: (a) => `${a.customerName} ${a.oldest?.invoice.invoiceNumber ?? ""}`,
              render: (a) => (
                <div className="flex items-center gap-2.5">
                  <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-linear-to-br from-charcoal to-steel text-[11px] font-bold text-white shadow-xs">
                    {initialsOf(a.customerName)}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-charcoal group-hover:text-copper-dark">{a.customerName}</p>
                    <p className="mt-0.5 text-[11px] text-muted">
                      {a.oldest ? (
                        <>
                          Oldest: <span className="font-mono font-medium text-steel">{a.oldest.invoice.invoiceNumber}</span> · {formatDate(a.oldest.invoice.date)}
                        </>
                      ) : (
                        <span className="text-[#047857]">All invoices settled</span>
                      )}
                    </p>
                  </div>
                </div>
              ),
            },
            {
              key: "progress",
              label: "Collection Progress",
              value: (a) => (a.invoiced > 0 ? Math.round((a.received / a.invoiced) * 100) : 0),
              render: (a) => {
                const pct = a.invoiced > 0 ? Math.min(100, Math.round((a.received / a.invoiced) * 100)) : 0;
                return (
                  <div className="min-w-36">
                    <div className="flex items-center justify-between text-[11px] tabular-nums">
                      <span className="text-muted">
                        <strong className="text-[#047857]">{rupees(a.received)}</strong> / {rupees(a.invoiced)}
                      </span>
                      <span className="font-bold text-charcoal">{pct}%</span>
                    </div>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-line">
                      <div
                        className={cn(
                          "h-full rounded-full transition-all duration-500",
                          pct >= 100 ? "bg-success" : "bg-linear-to-r from-copper to-amber",
                        )}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              },
            },
            {
              key: "outstanding",
              label: "Outstanding",
              value: (a) => a.outstanding,
              align: "right",
              render: (a) =>
                a.outstanding === 0 ? (
                  <span className="inline-flex rounded-full bg-success/12 px-2.5 py-0.5 text-[11px] font-bold text-[#047857]">
                    Settled
                  </span>
                ) : (
                  <span className={cn("font-bold tabular-nums", a.overdue > 0 ? "text-critical-dark" : "text-[#a35a00]")}>
                    {rupees(a.outstanding)}
                  </span>
                ),
            },
            {
              key: "overdue",
              label: "Overdue",
              value: (a) => a.overdue,
              align: "right",
              render: (a) =>
                a.overdue > 0 ? (
                  <span className="inline-flex rounded-full bg-critical/10 px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-critical-dark ring-1 ring-critical/25">
                    {rupees(a.overdue)}
                  </span>
                ) : (
                  <span className="text-muted">—</span>
                ),
            },
          ]}
          actions={(a) => (
            <div className="inline-flex items-center gap-1.5">
              {a.outstanding > 0 && (
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 gap-1 border-emerald-300 bg-emerald-50 px-2.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                  onClick={() => setPayment({ customerId: a.customerId })}
                >
                  <HandCoins className="size-3.5" /> Record Payment
                </Button>
              )}
              <Button asChild variant="ghost" size="icon" className="size-7 text-steel hover:text-charcoal" title="View customer ledger">
                <Link href={paths.customer(a.customerId)} aria-label={`View ${a.customerName}`}>
                  <Eye className="size-3.5" />
                </Link>
              </Button>
              <Button asChild variant="ghost" size="icon" className="size-7 text-steel hover:text-copper-dark" title="Print statement">
                <Link href={paths.statement(a.customerId)} aria-label={`Statement for ${a.customerName}`}>
                  <FileText className="size-3.5" />
                </Link>
              </Button>
            </div>
          )}
          footer={() => (
            <p className="flex flex-wrap justify-end gap-x-6 gap-y-1 text-xs tabular-nums sm:text-[13px]">
              <span className="text-muted">Collected: <strong className="text-[#047857]">{rupees(totalReceived)}</strong></span>
              <span className="font-bold text-charcoal">Total Outstanding: <span className="text-copper-dark">{rupees(outstanding)}</span></span>
            </p>
          )}
        />
      )}

      {view === "receipts" && (
        <DataTable
          rows={data.payments}
          rowKey={(p) => p.id}
          href={(p) => paths.view(p.invoiceId)}
          dateOf={(p) => p.date}
          searchLabel="Search receipts"
          initialSort={{ key: "date", descending: true }}
          empty="No payment has been recorded yet."
          columns={[
            {
              key: "number",
              label: "Receipt & Date",
              value: (p) => `${p.number} ${p.date}`,
              render: (p) => (
                <div className="whitespace-nowrap">
                  <span className="inline-flex rounded-md bg-canvas px-2 py-0.5 font-mono text-[11px] font-bold text-charcoal ring-1 ring-line/80">
                    {p.number}
                  </span>
                  <p className="mt-0.5 text-[11px] text-muted">{formatDate(p.date)}</p>
                </div>
              ),
            },
            {
              key: "customer",
              label: "Customer & Invoice",
              value: (p) => `${p.customerName} ${p.invoiceNumber}`,
              render: (p) => (
                <div>
                  <p className="font-semibold text-charcoal">{p.customerName}</p>
                  <span className="mt-0.5 inline-flex rounded bg-steel/10 px-1.5 py-0.5 font-mono text-[10.5px] font-semibold text-steel">
                    {p.invoiceNumber}
                  </span>
                </div>
              ),
            },
            {
              key: "mode",
              label: "Mode",
              value: (p) => modeLabel(p.mode),
              render: (p) => {
                const { icon: Icon, cls } = modeStyle(modeLabel(p.mode));
                return (
                  <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold", cls)}>
                    <Icon className="size-3" /> {modeLabel(p.mode)}
                  </span>
                );
              },
            },
            {
              key: "reference",
              label: "Reference",
              value: (p) => p.reference || "—",
              render: (p) =>
                p.reference ? (
                  <span className="font-mono text-[11px] text-steel">{p.reference}</span>
                ) : (
                  <span className="text-muted">—</span>
                ),
            },
            {
              key: "amount",
              label: "Amount",
              value: (p) => p.amount,
              align: "right",
              render: (p) => (
                <span
                  className={cn(
                    "inline-flex whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-bold tabular-nums",
                    p.status === "recorded"
                      ? "bg-success/12 text-[#047857] ring-1 ring-success/25"
                      : "bg-canvas text-muted line-through",
                  )}
                >
                  +{rupees(p.amount)}
                </span>
              ),
            },
            { key: "status", label: "Status", value: (p) => p.status, render: (p) => <StatusPill status={p.status === "recorded" ? "received" : "reversed"} /> },
          ]}
          actions={(p) => (
            <div className="inline-flex items-center gap-1">
              <Button asChild variant="ghost" size="icon" className="size-7 text-steel hover:text-copper-dark" title="Print receipt">
                <Link href={paths.receipt(p.id)} aria-label={`Print ${p.number}`}>
                  <Printer className="size-3.5" />
                </Link>
              </Button>
              {p.status === "recorded" && (
                <Button variant="ghost" size="sm" className="h-7 gap-1 px-2 text-xs text-red-700 hover:bg-red-50" onClick={() => setReversing(p)}>
                  <RotateCcw className="size-3" /> Reverse
                </Button>
              )}
            </div>
          )}
        />
      )}

      {view === "payables" && (
        <DataTable
          rows={payables}
          rowKey={(p) => p.invoice.id}
          href={(p) => `/purchase/invoices/view?id=${p.invoice.id}`}
          searchLabel="Search supplier invoices"
          initialSort={{ key: "due", descending: false }}
          empty="No supplier invoices are recorded."
          toolbar={() => (
            <span className="text-[11.5px] text-muted">
              Synced from Purchase → Supplier Invoices
            </span>
          )}
          columns={[
            {
              key: "supplier",
              label: "Supplier & Invoice",
              value: (p) => `${p.invoice.supplierName} ${p.invoice.supplierInvoiceNumber}`,
              render: (p) => (
                <div className="flex items-center gap-2.5">
                  <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-steel/12 text-[10.5px] font-bold text-steel">
                    {initialsOf(p.invoice.supplierName)}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-charcoal group-hover:text-copper-dark">{p.invoice.supplierName}</p>
                    <p className="font-mono text-[10.5px] text-muted">{p.invoice.supplierInvoiceNumber}</p>
                  </div>
                </div>
              ),
            },
            {
              key: "due",
              label: "Due Date",
              value: (p) => p.invoice.dueDate || "9999",
              render: (p) => {
                if (!p.invoice.dueDate) return <span className="text-muted">—</span>;
                return (
                  <span
                    className={cn(
                      "inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                      p.overdue
                        ? "bg-critical/10 text-critical-dark ring-1 ring-critical/25"
                        : "bg-canvas text-steel",
                    )}
                  >
                    {formatDate(p.invoice.dueDate)}
                  </span>
                );
              },
            },
            {
              key: "amount",
              label: "Invoice Amt",
              value: (p) => p.invoice.total,
              align: "right",
              render: (p) => <span className="font-semibold tabular-nums text-charcoal">{rupees(p.invoice.total)}</span>,
            },
            {
              key: "paid",
              label: "Paid",
              value: (p) => p.paid,
              align: "right",
              render: (p) => <span className="tabular-nums text-[#047857]">{rupees(p.paid)}</span>,
            },
            {
              key: "outstanding",
              label: "Outstanding",
              value: (p) => p.outstanding,
              align: "right",
              render: (p) =>
                p.outstanding === 0 ? (
                  <span className="text-muted">—</span>
                ) : (
                  <span className={cn("font-bold tabular-nums", p.overdue ? "text-critical-dark" : "text-charcoal")}>
                    {rupees(p.outstanding)}
                  </span>
                ),
            },
            {
              key: "status",
              label: "Status",
              value: (p) => (p.outstanding === 0 ? "invoice_paid" : p.overdue ? "overdue" : "unpaid"),
              render: (p) => <StatusPill status={p.outstanding === 0 ? "invoice_paid" : p.overdue ? "overdue" : "unpaid"} />,
            },
          ]}
          actions={(p) => (
            <Button asChild variant="outline" size="sm" className="h-7 gap-1 px-2.5 text-xs font-semibold text-steel hover:border-copper/40 hover:text-copper-dark">
              <Link href={`/purchase/invoices/view?id=${p.invoice.id}`}>
                Open <ArrowRight className="size-3" />
              </Link>
            </Button>
          )}
          footer={() => <p className="text-right text-xs font-bold tabular-nums sm:text-[13px]">Total Payable: <span className="text-copper-dark">{rupees(owed)}</span></p>}
        />
      )}

      <PaymentDialog data={data} target={payment} onClose={() => setPayment(null)} />
      {reversing && <ReverseReceipt payment={reversing} onClose={() => setReversing(null)} />}
    </div>
  );
}

/* ====================== One customer ====================== */

function Customer({ data, masters }: Erp) {
  const id = useSearchParams().get("id") ?? "";
  const today = todayDate();
  const [payment, setPayment] = useState<PaymentTarget | null>(null);
  const account = customerAccounts(data, today).find((a) => a.customerId === id);
  const name = account?.customerName ?? masters.customers.find((c) => c.id === id)?.name;
  if (!account) return <NotFound back={paths.payments} label="Back to payments" title={name ? `No invoices for ${name}` : "Customer not found"} note="Confirmed invoices appear here." />;

  return (
    <div className="space-y-4">
      <BillingHeader
        tab="payments"
        description={`${account.customerName} · invoice-wise outstanding`}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline">
              <Link href={paths.statement(account.customerId)}>
                <Printer /> Print Statement
              </Link>
            </Button>
            {account.outstanding > 0 && (
              <Button variant="success" onClick={() => setPayment({ customerId: account.customerId })}>
                <HandCoins /> Record Payment
              </Button>
            )}
          </div>
        }
      />
      <BillingMetrics
        items={[
          { label: "Total Invoiced", value: rupees(account.invoiced), hint: `${num(account.rows.length)} confirmed invoice${account.rows.length === 1 ? "" : "s"}`, icon: ReceiptText, tone: "copper" },
          { label: "Total Received", value: rupees(account.received), hint: "Payments collected", icon: HandCoins, tone: "success" },
          { label: "Outstanding Amount", value: rupees(account.outstanding), hint: account.outstanding > 0 ? "Balance pending" : "Fully settled", icon: Wallet, tone: account.outstanding > 0 ? "amber" : "success" },
          {
            label: "Overdue",
            value: rupees(account.overdue),
            hint: account.oldest ? `Oldest pending: ${formatDate(account.oldest.invoice.date)}` : "Nothing pending",
            icon: account.overdue > 0 ? AlertTriangle : CheckCircle2,
            tone: account.overdue > 0 ? "critical" : "success",
          },
        ]}
      />
      <SectionCard title="Ageing" description="By how far each unpaid amount is past its due date">
        <dl className="grid gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {AGE_BUCKETS.filter((b) => b.key !== "undated" || account.ages.undated > 0).map((b) => (
            <div key={b.key} className="rounded-lg border border-line px-3 py-2">
              <dt className="text-xs text-muted">{b.label}</dt>
              <dd className="text-[15px] font-semibold tabular-nums">{rupees(account.ages[b.key])}</dd>
            </div>
          ))}
        </dl>
      </SectionCard>
      <SectionCard title="Invoices">
        <Grid
          head={["Invoice", "Date", "Due date", "Amount", "Received", "Outstanding", "Status", ""]}
          numeric={[3, 4, 5]}
          rows={account.rows.toReversed().map((r) => [
            <Link key="n" href={paths.view(r.invoice.id)} className="font-mono text-xs font-semibold text-copper-dark hover:underline">
              {r.invoice.invoiceNumber}
            </Link>,
            formatDate(r.invoice.date),
            r.invoice.dueDate ? formatDate(r.invoice.dueDate) : "—",
            rupees(r.total),
            rupees(r.received),
            rupees(r.outstanding),
            <StatusPill key="s" status={invoiceStatus(r)} />,
            r.outstanding > 0 ? (
              <Button key="p" size="sm" variant="success" onClick={() => setPayment({ invoiceId: r.invoice.id })}>
                Record Payment
              </Button>
            ) : (
              ""
            ),
          ])}
        />
      </SectionCard>
      <PaymentDialog data={data} target={payment} onClose={() => setPayment(null)} />
    </div>
  );
}

export const InvoiceList = () => <ErpGate>{(erp) => <Invoices {...erp} />}</ErpGate>;
export const BillingOverview = InvoiceList;
export const PaymentsView = () => <ErpGate>{(erp) => <Payments {...erp} />}</ErpGate>;
export const CustomerView = () => <ErpGate>{(erp) => <Customer {...erp} />}</ErpGate>;
