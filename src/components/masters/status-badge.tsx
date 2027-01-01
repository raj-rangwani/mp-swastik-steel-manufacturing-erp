import { STATUS_LABELS } from "@/masters/config/shared";
import { cn } from "@/lib/utils";
import type { RecordStatus } from "@/types/masters";

const STYLES: Record<RecordStatus, string> = {
  active: "border-success/30 bg-success/10 text-[#3d6652]",
  inactive: "border-line bg-canvas text-muted",
  maintenance: "border-amber/45 bg-amber/10 text-[#7d5620]",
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
