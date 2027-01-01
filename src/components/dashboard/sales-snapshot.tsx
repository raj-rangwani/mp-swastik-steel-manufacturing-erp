import Link from "next/link";
import { formatDate, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { SalesSummary } from "@/operations/fulfilment";

/** Sales at a glance: where records stand now, and what is due soon. */
export function SalesSnapshot({ summary, dispatches }: { summary: SalesSummary; dispatches: { id: string; challan: string; customer: string; quantity: number }[] }) {
  const figures: [string, number, string, string][] = [
    ["New Enquiries", summary.newEnquiries, "/sales/enquiries", "bg-sky-100 text-sky-800"],
    ["Pending Quotations", summary.pendingQuotations, "/sales/quotations", "bg-amber-100 text-amber-800"],
    ["Confirmed Orders", summary.confirmedOrders, "/sales/orders", "bg-emerald-100 text-emerald-800"],
    ["Orders in Production", summary.inProduction, "/sales/orders", "bg-violet-100 text-violet-800"],
    ["Ready for Dispatch Orders", summary.readyForDispatch, "/dispatch/ready", "bg-teal-100 text-teal-800"],
    ["Pending Dispatch Quantity", summary.pendingQuantity, "/dispatch", "bg-orange-100 text-orange-800"],
    ["Fully Dispatched Orders", summary.fullyDispatched, "/sales/orders", "bg-blue-100 text-blue-800"],
  ];
  return (
    <div className="flex h-full flex-col gap-4">
      <ul className="divide-y divide-line/70">
        {figures.map(([label, value, href, chip]) => (
          <li key={label}>
            <Link href={href} className="flex items-center justify-between gap-3 py-1.5 text-[13px] transition-colors hover:text-copper-dark">
              <span>{label}</span>
              <span className={cn("min-w-9 rounded-lg px-2 text-center text-[15px] font-bold leading-6 tabular-nums", chip)}>{formatNumber(value)}</span>
            </Link>
          </li>
        ))}
      </ul>
      {dispatches.length > 0 && (
        <div>
          <p className="eyebrow mb-1 text-muted">Recent dispatches</p>
          <ul className="space-y-1">
            {dispatches.map((d) => (
              <li key={d.id}>
                <Link href={`/dispatch/view?id=${d.id}`} className="flex items-baseline justify-between gap-2 text-[13px] hover:text-copper-dark">
                  <span className="min-w-0 truncate">
                    <span className="font-semibold">{d.challan}</span> · {d.customer}
                  </span>
                  <span className="shrink-0 text-xs text-muted">{formatNumber(d.quantity)} units</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div>
        <p className="eyebrow mb-1 text-muted">Delivery deadlines</p>
        {summary.upcoming.length === 0 ? (
          <p className="text-[13px] text-muted">None due in the coming week.</p>
        ) : (
          <ul className="space-y-1">
            {summary.upcoming.slice(0, 4).map((p) => (
              <li key={p.order.id}>
                <Link href={`/sales/orders/view?id=${p.order.id}`} className="flex items-baseline justify-between gap-2 text-[13px] hover:text-copper-dark">
                  <span className="min-w-0 truncate">
                    <span className="font-semibold">{p.order.number}</span> · {p.order.customerName}
                  </span>
                  <span className={cn("shrink-0 text-xs", p.days < 0 ? "font-semibold text-critical-dark" : "text-muted")}>
                    {formatDate(p.order.requiredDate)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
