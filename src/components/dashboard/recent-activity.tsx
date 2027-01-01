import {
  ArrowLeftRight,
  CircleCheckBig,
  SlidersHorizontal,
  Undo2,
  ClipboardCheck,
  ClipboardList,
  FileText,
  MessageSquare,
  Factory,
  IndianRupee,
  Package,
  PackageOpen,
  ReceiptText,
  ShoppingCart,
  Truck,
  type LucideIcon,
} from "lucide-react";
import { EmptyState } from "@/components/shared/states";
import { addDays, BUSINESS_TIME_ZONE, toBusinessDate } from "@/lib/date";
import { formatDate, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Activity, ActivityStatus, ActivityType } from "@/types/domain";

const ICONS: Record<ActivityType, LucideIcon> = {
  purchase_order: ShoppingCart,
  goods_receipt: PackageOpen,
  material_issue: Factory,
  production_stage: CircleCheckBig,
  quality_inspection: ClipboardCheck,
  finished_goods: Package,
  dispatch: Truck,
  payment: IndianRupee,
  supplier_invoice: IndianRupee,
  purchase_return: Undo2,
  stock_adjustment: SlidersHorizontal,
  stock_transfer: ArrowLeftRight,
  enquiry: MessageSquare,
  quotation: FileText,
  sales_order: ClipboardList,
  sales_invoice: ReceiptText,
};

const DONE = "border-success/30 bg-success/10 text-[#3d6652]";
const STATUS_STYLES: Record<ActivityStatus, string> = {
  Created: "border-copper/30 bg-copper/10 text-copper-dark",
  Issued: "border-steel/30 bg-steel/10 text-steel",
  Received: DONE,
  Completed: DONE,
  Passed: DONE,
  Updated: "border-line bg-canvas text-steel",
  Sent: "border-steel/30 bg-steel/10 text-steel",
  Accepted: DONE,
  Confirmed: DONE,
  Dispatched: DONE,
};

const timeFormat = new Intl.DateTimeFormat("en-IN", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: BUSINESS_TIME_ZONE,
});

/** Groups a newest-first list by business day. */
function groupByDay(activities: Activity[], now: Date) {
  const today = toBusinessDate(now);
  const groups: { day: string; label: string; items: Activity[] }[] = [];
  for (const activity of activities) {
    const day = toBusinessDate(new Date(activity.occurredAt));
    let group = groups.at(-1);
    if (group?.day !== day) {
      const label = day === today ? "Today" : day === addDays(today, -1) ? "Yesterday" : formatDate(day);
      group = { day, label, items: [] };
      groups.push(group);
    }
    group.items.push(activity);
  }
  return groups;
}

export function RecentActivity({ activities, asOf }: { activities: Activity[]; asOf: Date }) {
  if (activities.length === 0) return <EmptyState message="No recent activity." />;

  return (
    <div className="space-y-4">
      {groupByDay(activities, asOf).map((group) => (
        <div key={group.day}>
          <h3 className="eyebrow mb-2 text-muted">{group.label}</h3>
          <ol>
            {group.items.map((activity) => {
              const Icon = ICONS[activity.type];
              return (
                <li key={activity.id} className="group relative flex gap-3 pb-3 last:pb-0">
                  <span aria-hidden className="absolute bottom-0 left-4 top-8 w-px bg-line group-last:hidden" />
                  <span className="relative grid size-8 shrink-0 place-items-center rounded-full border border-line bg-white text-steel transition-colors group-hover:border-copper-light group-hover:text-copper-dark">
                    <Icon className="size-3.5" />
                  </span>
                  <div className="min-w-0 flex-1 pt-0.5">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-[13px] font-medium leading-snug">{activity.description}</p>
                      <span
                        className={cn(
                          "shrink-0 rounded-md border px-1.5 py-0.5 text-[10.5px] font-semibold",
                          STATUS_STYLES[activity.status],
                        )}
                      >
                        {activity.status}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-muted">
                      <span className="font-mono text-[11px] text-steel">{activity.reference}</span>
                      {" · "}
                      <time dateTime={activity.occurredAt} title={formatDateTime(activity.occurredAt)}>
                        {timeFormat.format(new Date(activity.occurredAt))}
                      </time>
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      ))}
    </div>
  );
}
