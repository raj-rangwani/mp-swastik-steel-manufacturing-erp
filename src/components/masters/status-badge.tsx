import { STATUS_LABELS } from "@/masters/config/shared";
import { cn } from "@/lib/utils";
import type { RecordStatus } from "@/types/masters";

const STYLES: Record<RecordStatus, string> = {
  active: "border-emerald-300 bg-emerald-50 text-emerald-700",
  inactive: "border-slate-300 bg-slate-100 text-slate-600",
  maintenance: "border-amber-300 bg-amber-50 text-amber-800",
};

export function StatusBadge({ status }: { status: RecordStatus }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold shadow-[0_1px_4px_-1px_rgb(19_29_38_/_0.08)]",
        STYLES[status],
      )}
    >
      <span className="size-1.5 rounded-full bg-current" />
      {STATUS_LABELS[status]}
    </span>
  );
}
