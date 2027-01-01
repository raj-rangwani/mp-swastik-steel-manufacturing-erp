"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { usePermissions } from "@/auth/use-permissions";
import { cn } from "@/lib/utils";
import type { PendingWork } from "@/operations/selectors";

/** Only items with something to do are listed. */
export function ActionList({ work, purchaseOnly, onNavigate }: { work: PendingWork; purchaseOnly?: boolean; onNavigate?: () => void }) {
  const { can, canAccessPath } = usePermissions();
  const out = work.lowStock.filter((r) => r.status === "out").length;
  const items = [
    { show: !purchaseOnly, count: work.readyToDispatch.length, label: "sales orders with goods to dispatch", note: "", href: "/dispatch/ready", urgent: false },
    { show: !purchaseOnly, count: work.dispatchDrafts.length, label: "dispatch drafts to confirm", note: "Stock not yet reduced", href: "/dispatch/records", urgent: false },
    { show: !purchaseOnly, count: work.dispatchesToInvoice.length, label: "dispatches to invoice", note: "", href: "/billing", urgent: false },
    { show: !purchaseOnly, count: work.customerPending.length, label: "customer invoices awaiting payment", note: work.customerOverdue.length ? `${work.customerOverdue.length} overdue` : "", href: "/billing/payments", urgent: work.customerOverdue.length > 0 },
    { show: !purchaseOnly, count: work.deliveriesDue.length, label: "sales orders due for delivery", note: work.lateDeliveries.length ? `${work.lateDeliveries.length} past the date` : "", href: "/sales", urgent: work.lateDeliveries.length > 0 },
    { show: !purchaseOnly, count: work.ordersToPlan.length, label: "sales orders awaiting production", note: "", href: "/sales", urgent: false },
    { show: !purchaseOnly, count: work.quotationsWaiting.length, label: "quotations awaiting a response", note: "", href: "/sales/quotations", urgent: false },
    { show: !purchaseOnly, count: work.inspections.length, label: "work orders waiting for quality inspection", note: "", href: "/manufacturing", urgent: false },
    { show: !purchaseOnly, count: work.rework.length, label: "rework jobs to finish", note: "", href: "/manufacturing", urgent: false },
    { show: !purchaseOnly, count: work.shortOrders.length, label: "work orders short of material", note: "", href: "/manufacturing", urgent: true },
    { show: !purchaseOnly, count: work.lowStock.length, label: "materials low or out of stock", note: out ? `${out} out of stock` : "", href: "/inventory/stock?tab=low-stock", urgent: out > 0 },
    { show: true, count: work.pendingRequests.length, label: "material requests waiting for review", note: "From departments & work orders", href: "/purchase?tab=requests", urgent: work.pendingRequests.length > 0, guard: () => can("purchase.requisition", "approve") },
    { show: true, count: work.approvals.length, label: "orders waiting for approval", note: "", href: "/purchase/orders", urgent: false },
    { show: true, count: work.receipts.length, label: "goods receipts to confirm", note: "Not yet in stock", href: "/purchase/receipts", urgent: false },
    { show: true, count: work.awaiting.length, label: "orders awaiting material", note: "", href: "/purchase/orders", urgent: false },
    { show: true, count: work.uninvoiced.length, label: "receipts without a supplier invoice", note: "", href: "/purchase/invoices", urgent: false },
    { show: true, count: work.unpaid.length, label: "supplier invoices unpaid", note: "", href: "/purchase/invoices", urgent: false },
    { show: !purchaseOnly, count: work.transfers.length, label: "stock transfers to complete", note: "", href: "/inventory/transfers", urgent: false },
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
            <span className={cn("grid h-8 min-w-8 place-items-center rounded-lg px-1.5 text-sm font-semibold tabular-nums", item.urgent ? "bg-critical/10 text-critical-dark" : "bg-amber/10 text-[#7d5620]")}>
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
