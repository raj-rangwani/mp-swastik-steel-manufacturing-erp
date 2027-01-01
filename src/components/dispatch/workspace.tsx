"use client";

/* Upgraded Dispatch workspace: Dispatch Records and Ready for Dispatch. */
import { Allowed } from "@/components/access/allowed";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileText,
  PackageCheck,
  Plus,
  Printer,
  Truck,
} from "lucide-react";
import { DataTable, ErpGate, num, options, StatusPill, statusOptions, type Erp } from "@/components/ops/kit";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Tooltip } from "@/components/ui/tooltip";
import { daysBetween } from "@/lib/date";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { awaitingInvoice } from "@/operations/billing";
import { dispatchQuantity, dispatchSummary } from "@/operations/dispatch";
import { orderPositions, salesSummary, type OrderPosition } from "@/operations/fulfilment";
import type { Dispatch } from "@/types/dispatch";
import { DispatchHeader, paths, productSummary, todayDate } from "./common";

const orderPath = (id: string) => `/sales/orders/view?id=${id}`;

/* ---------- Shared KPI Card ---------- */

type Tone = "copper" | "steel" | "success" | "amber" | "critical";

const TONE_MAP: Record<Tone, { bar: string; wash: string; icon: string; hover: string; value: string; dot: string }> = {
  copper: {
    bar: "from-copper to-copper-light",
    wash: "from-copper/[0.06]",
    icon: "bg-copper/15 text-copper-dark ring-1 ring-copper/20",
    hover: "hover:border-copper-light/70 hover:shadow-[0_14px_26px_-14px_rgb(196_116_63_/_0.42)]",
    value: "text-charcoal",
    dot: "bg-copper",
  },
  steel: {
    bar: "from-blue-700 to-sky-400",
    wash: "from-blue-600/[0.07]",
    icon: "bg-blue-600/12 text-blue-700 ring-1 ring-blue-600/25",
    hover: "hover:border-blue-400/70 hover:shadow-[0_14px_26px_-14px_rgb(37_99_235_/_0.45)]",
    value: "text-charcoal",
    dot: "bg-blue-600",
  },
  success: {
    bar: "from-success to-[#34d399]",
    wash: "from-success/[0.07]",
    icon: "bg-success/16 text-[#047857] ring-1 ring-success/25",
    hover: "hover:border-success/55 hover:shadow-success",
    value: "text-[#047857]",
    dot: "bg-success",
  },
  amber: {
    bar: "from-amber to-[#fbbf24]",
    wash: "from-amber/[0.08]",
    icon: "bg-amber/18 text-[#a35a00] ring-1 ring-amber/25",
    hover: "hover:border-amber/60 hover:shadow-amber",
    value: "text-[#a35a00]",
    dot: "bg-amber",
  },
  critical: {
    bar: "from-critical to-[#f87171]",
    wash: "from-critical/[0.08]",
    icon: "bg-critical/18 text-critical-dark ring-1 ring-critical/25",
    hover: "hover:border-critical/55 hover:shadow-critical",
    value: "text-critical-dark",
    dot: "bg-critical",
  },
};

function DispatchKpi({
  label,
  value,
  hint,
  icon: Icon,
  tone,
  pulse = false,
  href,
}: {
  label: string;
  value: React.ReactNode;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
  tone: Tone;
  pulse?: boolean;
  href?: string;
}) {
  const s = TONE_MAP[tone];
  const card = (
    <Card
      className={cn(
        "group relative h-full animate-rise overflow-hidden bg-linear-to-br to-white px-4 py-3.5 transition-all duration-200 hover:-translate-y-0.5",
        s.wash,
        s.hover,
        href && "cursor-pointer",
      )}
    >
      <span className={cn("absolute inset-x-0 top-0 h-[3px] bg-linear-to-r opacity-90", s.bar)} />
      <div className="flex items-start justify-between gap-2.5">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-xs font-medium text-muted">
            <span className="truncate">{label}</span>
            {pulse && <span className={cn("size-1.5 shrink-0 animate-pulse-soft rounded-full", s.dot)} />}
          </p>
          <p className={cn("mt-1.5 text-[1.5rem] font-bold leading-tight tabular-nums tracking-tight", s.value)}>
            {value}
          </p>
        </div>
        <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl transition-transform group-hover:scale-105", s.icon)}>
          <Icon className="size-4" />
        </span>
      </div>
      <p className="mt-1.5 truncate text-[11.5px] text-muted">{hint}</p>
    </Card>
  );
  return href ? (
    <Link href={href} className="block h-full focus-visible:outline-none">
      {card}
    </Link>
  ) : (
    card
  );
}

/* ====================== Dispatch Records ====================== */

function Records({ data, masters }: Erp) {
  const today = todayDate();
  const summary = dispatchSummary(data, today);
  const sales = salesSummary(data, today);
  const totalDispatched = data.dispatches.filter((d) => d.status === "dispatched").length;
  const totalDrafts = summary.drafts.length;
  const toInvoice = new Set(awaitingInvoice(data).map((a) => a.dispatch.id));

  return (
    <div className="space-y-4">
      <DispatchHeader
        tab="records"
        description="Track every delivery challan, shipment status, and vehicle detail."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline">
              <Link href={paths.ready}>
                <PackageCheck /> Ready Orders ({num(sales.readyForDispatch)})
              </Link>
            </Button>
            <Button asChild>
              <Link href={paths.create()}>
                <Plus /> Create Dispatch
              </Link>
            </Button>
          </div>
        }
      />

      {/* 4 Compact Live KPI Cards */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <DispatchKpi
          label="Total Dispatches"
          value={num(totalDispatched)}
          hint={`${num(data.dispatches.length)} total records incl. drafts`}
          icon={ClipboardList}
          tone="steel"
        />
        <DispatchKpi
          label="Dispatched This Month"
          value={num(summary.completedThisMonth)}
          hint="Confirmed delivery challans"
          icon={CheckCircle2}
          tone="success"
        />
        <DispatchKpi
          label="Units Delivered (Month)"
          value={num(summary.unitsThisMonth)}
          hint={`${num(sales.pendingQuantity)} units pending across orders`}
          icon={Truck}
          tone="copper"
        />
        <DispatchKpi
          label="Drafts Waiting"
          value={num(totalDrafts)}
          hint={totalDrafts > 0 ? "Confirm to deduct finished stock" : "All dispatches confirmed"}
          icon={FileText}
          tone={totalDrafts > 0 ? "amber" : "steel"}
          pulse={totalDrafts > 0}
        />
      </div>

      {/* Upgraded Records Table */}
      <DataTable<Dispatch>
        rows={data.dispatches}
        rowKey={(d) => d.id}
        searchLabel="Search dispatch, challan, customer or vehicle"
        empty="No dispatches recorded yet. Create a dispatch from any order ready for delivery."
        dateOf={(d) => d.date}
        initialSort={{ key: "number", descending: true }}
        filters={[
          {
            label: "Customer",
            value: (d) => d.customerId,
            options: options(masters.customers.filter((c) => data.dispatches.some((d) => d.customerId === c.id))),
          },
          { label: "Status", value: (d) => d.status, options: statusOptions("draft", "dispatched", "cancelled", "reversed") },
        ]}
        columns={[
          {
            key: "number",
            label: "Dispatch / Challan",
            value: (d) => `${d.number} ${d.challanNumber}`,
            render: (d) => (
              <Link href={paths.view(d.id)} className="block whitespace-nowrap group">
                <span className="font-mono text-[12px] font-bold text-charcoal group-hover:text-copper-dark">
                  {d.number}
                </span>
                <span className="block font-mono text-[10.5px] text-muted">
                  {d.challanNumber || "Draft · No challan"}
                </span>
              </Link>
            ),
          },
          {
            key: "date",
            label: "Date",
            value: (d) => d.date,
            render: (d) => <span className="whitespace-nowrap font-medium text-charcoal">{formatDate(d.date)}</span>,
          },
          {
            key: "customer",
            label: "Customer & Site",
            value: (d) => `${d.customerName} ${d.siteName}`,
            render: (d) => (
              <div className="min-w-36">
                <p className="font-semibold text-charcoal">{d.customerName}</p>
                {d.siteName && <p className="truncate text-[11px] text-muted">{d.siteName}</p>}
              </div>
            ),
          },
          {
            key: "order",
            label: "Sales Order",
            value: (d) => d.salesOrderNumber,
            render: (d) => (
              <Link
                href={orderPath(d.salesOrderId)}
                className="whitespace-nowrap rounded-md bg-canvas px-2 py-0.5 font-mono text-[11px] font-bold text-copper-dark ring-1 ring-line/80 hover:bg-copper/10"
              >
                {d.salesOrderNumber}
              </Link>
            ),
          },
          {
            key: "products",
            label: "Products",
            value: productSummary,
            render: (d) => <span className="block min-w-40 text-xs text-steel">{productSummary(d)}</span>,
          },
          {
            key: "qty",
            label: "Qty",
            value: dispatchQuantity,
            align: "right",
            render: (d) => <span className="font-bold tabular-nums text-charcoal">{num(dispatchQuantity(d))}</span>,
          },
          {
            key: "vehicle",
            label: "Vehicle / Transport",
            value: (d) => `${d.transport.vehicleNumber || ""} ${d.transport.transporter || ""}`,
            render: (d) => (
              <div className="whitespace-nowrap text-xs">
                <p className="font-mono font-semibold text-charcoal">{d.transport.vehicleNumber || "—"}</p>
                {d.transport.transporter && <p className="text-[11px] text-muted">{d.transport.transporter}</p>}
              </div>
            ),
          },
          {
            key: "status",
            label: "Status",
            value: (d) => d.status,
            render: (d) => <StatusPill status={d.status} />,
          },
        ]}
        actions={(d) => (
          <div className="flex justify-end gap-1">
            {toInvoice.has(d.id) && (
              <Allowed to="/billing/invoices/new"><Button asChild size="sm" className="h-8 px-2.5 text-xs">
                <Link href={`/billing/invoices/new?dispatch=${d.id}`}>Invoice</Link>
              </Button></Allowed>
            )}
            <Button asChild variant="outline" size="sm" className="h-8 px-2.5 text-xs">
              <Link href={paths.view(d.id)}>View</Link>
            </Button>
            <Button asChild variant="outline" size="icon" className="size-8">
              <Link href={paths.challan(d.id)} aria-label={`Print challan for ${d.number}`} title="Print Delivery Challan">
                <Printer className="size-3.5" />
              </Link>
            </Button>
          </div>
        )}
      />
    </div>
  );
}

/* ====================== Ready for Dispatch ====================== */

function Ready({ data }: Erp) {
  const today = todayDate();
  const rows = orderPositions(data).filter((p) => p.order.status === "confirmed" && p.available > 0);
  const readyInFull = rows.filter((p) => p.available >= p.remaining).length;
  const totalAvailableUnits = rows.reduce((total, p) => total + p.available, 0);
  const overdueCount = rows.filter((p) => p.order.requiredDate < today).length;
  const draftCount = dispatchSummary(data, today).drafts.length;

  return (
    <div className="space-y-4">
      <DispatchHeader
        tab="ready"
        description="Confirmed sales orders with inspected finished goods ready to load now."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline">
              <Link href={paths.records}>
                <ClipboardList /> Records {draftCount > 0 ? `(${draftCount} drafts)` : ""}
              </Link>
            </Button>
            <Button asChild>
              <Link href={paths.create()}>
                <Plus /> Create Dispatch
              </Link>
            </Button>
          </div>
        }
      />

      {/* 4 Actionable KPI Cards */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <DispatchKpi
          label="Orders Ready"
          value={num(rows.length)}
          hint="Have stock available right now"
          icon={PackageCheck}
          tone="steel"
        />
        <DispatchKpi
          label="Ready in Full"
          value={num(readyInFull)}
          hint={`${num(Math.max(0, rows.length - readyInFull))} ready for partial lot`}
          icon={CheckCircle2}
          tone="success"
        />
        <DispatchKpi
          label="Units Ready to Load"
          value={num(totalAvailableUnits)}
          hint="Cleared by quality inspection"
          icon={Truck}
          tone="copper"
        />
        <DispatchKpi
          label="Overdue Deliveries"
          value={num(overdueCount)}
          hint={overdueCount > 0 ? "Prioritise immediate dispatch" : "All ready orders on schedule"}
          icon={overdueCount > 0 ? AlertTriangle : CalendarClock}
          tone={overdueCount > 0 ? "critical" : "success"}
          pulse={overdueCount > 0}
        />
      </div>

      {/* Upgraded Ready Orders Table */}
      <DataTable<OrderPosition>
        rows={rows}
        rowKey={(p) => p.order.id}
        searchLabel="Search ready sales orders or customers"
        empty="No confirmed order has finished goods ready yet. Goods appear automatically after quality inspection."
        initialSort={{ key: "due", descending: false }}
        columns={[
          {
            key: "number",
            label: "Sales Order",
            value: (p) => p.order.number,
            render: (p) => (
              <Link
                href={orderPath(p.order.id)}
                className="inline-flex items-center gap-1 whitespace-nowrap rounded-md bg-canvas px-2 py-0.5 font-mono text-[11.5px] font-bold text-copper-dark ring-1 ring-line/80 hover:bg-copper/10"
              >
                {p.order.number}
              </Link>
            ),
          },
          {
            key: "customer",
            label: "Customer & Project",
            value: (p) => `${p.order.customerName} ${p.order.projectName || p.order.siteName}`,
            render: (p) => (
              <div className="min-w-40">
                <p className="font-semibold text-charcoal">{p.order.customerName}</p>
                {(p.order.projectName || p.order.siteName) && (
                  <p className="truncate text-[11.5px] text-muted">{p.order.projectName || p.order.siteName}</p>
                )}
              </div>
            ),
          },
          {
            key: "progress",
            label: "Fulfilment Progress",
            value: (p) => (p.ordered > 0 ? Math.round((p.dispatched / p.ordered) * 100) : 0),
            render: (p) => {
              const sentPct = p.ordered > 0 ? Math.min(100, Math.round((p.dispatched / p.ordered) * 100)) : 0;
              const availPct = p.ordered > 0 ? Math.min(100 - sentPct, Math.round((p.available / p.ordered) * 100)) : 0;
              return (
                <Tooltip
                  side="top"
                  label={
                    <div className="space-y-0.5 text-[11px]">
                      <p>Ordered: <strong>{num(p.ordered)}</strong></p>
                      <p>Dispatched: <strong>{num(p.dispatched)}</strong></p>
                      <p>Ready now: <strong>{num(p.available)}</strong></p>
                      <p>Remaining: <strong>{num(p.remaining)}</strong></p>
                    </div>
                  }
                >
                  <div className="w-36 cursor-default">
                    <div className="flex justify-between text-[11px] tabular-nums text-muted">
                      <span>
                        <strong className="text-charcoal">{num(p.dispatched)}</strong> / {num(p.ordered)} sent
                      </span>
                      <span className="font-semibold text-charcoal">{sentPct}%</span>
                    </div>
                    <div className="mt-1 flex h-2 overflow-hidden rounded-full bg-line/85">
                      <div className="h-full bg-success" style={{ width: `${sentPct}%` }} />
                      <div className="h-full bg-copper-light" style={{ width: `${availPct}%` }} />
                    </div>
                  </div>
                </Tooltip>
              );
            },
          },
          {
            key: "available",
            label: "Ready Now",
            value: (p) => p.available,
            align: "right",
            render: (p) => {
              const full = p.available >= p.remaining;
              return (
                <span
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold tabular-nums",
                    full
                      ? "border-success/35 bg-success/10 text-[#047857]"
                      : "border-amber/40 bg-amber/12 text-[#a35a00]",
                  )}
                >
                  {num(p.available)}
                  <span className="text-[10.5px] font-medium opacity-80">{full ? "full" : "part"}</span>
                </span>
              );
            },
          },
          {
            key: "due",
            label: "Delivery By",
            value: (p) => p.order.requiredDate,
            render: (p) => {
              const diff = daysBetween(today, p.order.requiredDate);
              const overdue = diff < 0;
              const soon = diff >= 0 && diff <= 3;
              return (
                <div className="whitespace-nowrap">
                  <p
                    className={cn(
                      "text-xs font-bold",
                      overdue ? "text-critical-dark" : soon ? "text-[#a35a00]" : "text-charcoal",
                    )}
                  >
                    {formatDate(p.order.requiredDate)}
                  </p>
                  <p className={cn("inline-flex items-center gap-1 text-[10.5px]", overdue ? "font-semibold text-critical-dark" : "text-muted")}>
                    {overdue ? (
                      <>
                        <AlertTriangle className="size-3" /> {Math.abs(diff)}d overdue
                      </>
                    ) : diff === 0 ? (
                      <>
                        <Clock className="size-3" /> Due today
                      </>
                    ) : (
                      `In ${diff}d`
                    )}
                  </p>
                </div>
              );
            },
          },
          {
            key: "status",
            label: "Status",
            value: (p) => p.status,
            render: (p) => <StatusPill status={p.status} />,
          },
        ]}
        actions={(p) => (
          <Button asChild size="sm" className="group h-8 gap-1.5 text-xs">
            <Link href={paths.create(p.order.id)}>
              <Truck className="size-3.5" />
              Dispatch
              <ArrowRight className="size-3 transition-transform group-hover:translate-x-0.5" />
            </Link>
          </Button>
        )}
      />
    </div>
  );
}

export const DispatchRecords = () => <ErpGate>{(erp) => <Records {...erp} />}</ErpGate>;
export const ReadyForDispatch = () => <ErpGate>{(erp) => <Ready {...erp} />}</ErpGate>;
export const DispatchOverview = DispatchRecords;
