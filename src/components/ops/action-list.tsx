import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import type { PendingWork } from "@/operations/selectors";

/** Only items with something to do are listed. */
export function ActionList({ work, purchaseOnly, onNavigate }: { work: PendingWork; purchaseOnly?: boolean; onNavigate?: () => void }) {
  const out = work.lowStock.filter((r) => r.status === "out").length;
  const items = [
    { show: !purchaseOnly, count: work.lowStock.length, label: "materials low or out of stock", note: out ? `${out} out of stock` : "", href: "/inventory/stock?tab=low-stock", urgent: out > 0 },
    { show: true, count: work.approvals.length, label: "orders waiting for approval", note: "", href: "/purchase/orders", urgent: false },
    { show: true, count: work.receipts.length, label: "goods receipts to confirm", note: "Not yet in stock", href: "/purchase/receipts", urgent: false },
    { show: true, count: work.awaiting.length, label: "orders awaiting material", note: "", href: "/purchase/orders", urgent: false },
    { show: true, count: work.uninvoiced.length, label: "receipts without a supplier invoice", note: "", href: "/purchase/invoices", urgent: false },
    { show: true, count: work.unpaid.length, label: "supplier invoices unpaid", note: "", href: "/purchase/invoices", urgent: false },
    { show: !purchaseOnly, count: work.transfers.length, label: "stock transfers to complete", note: "", href: "/inventory/transfers", urgent: false },
  ].filter((item) => item.show && item.count > 0);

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
