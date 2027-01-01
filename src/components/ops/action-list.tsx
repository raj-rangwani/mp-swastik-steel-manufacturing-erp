"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { usePermissions } from "@/auth/use-permissions";
import { cn } from "@/lib/utils";
import type { PendingWork } from "@/operations/selectors";

// The chip says which area the work belongs to; solid red means it cannot wait.
const TONES = {
  blue: "bg-blue-100 text-blue-800",
  sky: "bg-sky-100 text-sky-800",
  teal: "bg-teal-100 text-teal-800",
  emerald: "bg-emerald-100 text-emerald-800",
  indigo: "bg-indigo-100 text-indigo-800",
  violet: "bg-violet-100 text-violet-800",
  amber: "bg-amber-100 text-amber-800",
  orange: "bg-orange-100 text-orange-800",
  rose: "bg-rose-100 text-rose-800",
};

/** Only items with something to do are listed. */
export function ActionList({ work, purchaseOnly, onNavigate }: { work: PendingWork; purchaseOnly?: boolean; onNavigate?: () => void }) {
  const { can, canAccessPath } = usePermissions();
  const out = work.lowStock.filter((r) => r.status === "out").length;
  const items = [
    { show: !purchaseOnly, tone: "teal" as const, count: work.readyToDispatch.length, label: "sales orders with goods to dispatch", note: "", href: "/dispatch/ready", urgent: false },
    { show: !purchaseOnly, tone: "sky" as const, count: work.dispatchDrafts.length, label: "dispatch drafts to confirm", note: "Stock not yet reduced", href: "/dispatch/records", urgent: false },
    { show: !purchaseOnly, tone: "indigo" as const, count: work.dispatchesToInvoice.length, label: "dispatches to invoice", note: "", href: "/billing", urgent: false },
    { show: !purchaseOnly, tone: "emerald" as const, count: work.customerPending.length, label: "customer invoices awaiting payment", note: work.customerOverdue.length ? `${work.customerOverdue.length} overdue` : "", href: "/billing/payments", urgent: work.customerOverdue.length > 0 },
    { show: !purchaseOnly, tone: "sky" as const, count: work.deliveriesDue.length, label: "sales orders due for delivery", note: work.lateDeliveries.length ? `${work.lateDeliveries.length} past the date` : "", href: "/sales", urgent: work.lateDeliveries.length > 0 },
    { show: !purchaseOnly, tone: "violet" as const, count: work.ordersToPlan.length, label: "sales orders awaiting production", note: "", href: "/sales", urgent: false },
    { show: !purchaseOnly, tone: "indigo" as const, count: work.quotationsWaiting.length, label: "quotations awaiting a response", note: "", href: "/sales/quotations", urgent: false },
    { show: !purchaseOnly, tone: "teal" as const, count: work.inspections.length, label: "work orders waiting for quality inspection", note: "", href: "/manufacturing", urgent: false },
    { show: !purchaseOnly, tone: "orange" as const, count: work.rework.length, label: "rework jobs to finish", note: "", href: "/manufacturing", urgent: false },
    { show: !purchaseOnly, tone: "orange" as const, count: work.shortOrders.length, label: "work orders short of material", note: "", href: "/manufacturing", urgent: true },
    { show: !purchaseOnly, tone: "amber" as const, count: work.lowStock.length, label: "materials low or out of stock", note: out ? `${out} out of stock` : "", href: "/inventory/stock?tab=low-stock", urgent: out > 0 },
    { show: true, tone: "blue" as const, count: work.pendingRequests.length, label: "material requests waiting for review", note: "From departments & work orders", href: "/purchase?tab=requests", urgent: work.pendingRequests.length > 0, guard: () => can("purchase.requisition", "approve") },
    { show: true, tone: "amber" as const, count: work.approvals.length, label: "orders waiting for approval", note: "", href: "/purchase/orders", urgent: false },
    { show: true, tone: "teal" as const, count: work.receipts.length, label: "goods receipts to confirm", note: "Not yet in stock", href: "/purchase/receipts", urgent: false },
    { show: true, tone: "orange" as const, count: work.awaiting.length, label: "orders awaiting material", note: "", href: "/purchase/orders", urgent: false },
    { show: true, tone: "indigo" as const, count: work.uninvoiced.length, label: "receipts without a supplier invoice", note: "", href: "/purchase/invoices", urgent: false },
    { show: true, tone: "rose" as const, count: work.unpaid.length, label: "supplier invoices unpaid", note: "", href: "/purchase/invoices", urgent: false },
    { show: !purchaseOnly, tone: "teal" as const, count: work.transfers.length, label: "stock transfers to complete", note: "", href: "/inventory/transfers", urgent: false },
  ]
    // A role without the sales overview goes to the orders themselves.
    .map((item) => (item.href === "/sales" && !canAccessPath("/sales") ? { ...item, href: "/sales/orders" } : item))
    .filter((item) => item.show && item.count > 0 && (item.guard ? item.guard() : canAccessPath(item.href.split("?")[0])));

  if (items.length === 0) return <p className="py-6 text-center text-[13px] text-muted">Nothing needs attention.</p>;
  return (
    <ul className="divide-y divide-line/70">
      {items.map((item) => (
        <li key={item.label}>
          <Link href={item.href} onClick={onNavigate} className="group flex items-center gap-3 py-2.5">
            <span className={cn("grid h-8 min-w-8 place-items-center rounded-lg px-1.5 text-sm font-semibold tabular-nums", item.urgent ? "bg-red-600 text-white" : TONES[item.tone])}>
              {item.count}
            </span>
            <span className="min-w-0 flex-1 text-[13px]">
              <span className="block font-medium group-hover:text-copper-dark">{item.label}</span>
              {item.note && <span className="block text-xs text-muted">{item.note}</span>}
            </span>
            <ChevronRight className="size-4 shrink-0 text-muted" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
