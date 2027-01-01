import { AlertTriangle, OctagonAlert } from "lucide-react";
import { EmptyState } from "@/components/shared/states";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { InventoryAlert, StockStatus } from "@/types/dashboard";

const STATUS = {
  out: {
    label: "Out of Stock",
    icon: OctagonAlert,
    badge: "border-critical/50 bg-critical/15 text-critical-dark",
    bar: "bg-critical",
    edge: "shadow-[inset_3px_0_0_var(--color-critical)]",
    row: "bg-critical/[0.06]",
  },
  critical: {
    label: "Critical",
    icon: OctagonAlert,
    badge: "border-critical/35 bg-critical/10 text-critical-dark",
    bar: "bg-critical",
    edge: "shadow-[inset_3px_0_0_var(--color-critical)]",
    row: "bg-critical/[0.035]",
  },
  low: {
    label: "Low Stock",
    icon: AlertTriangle,
    badge: "border-amber/45 bg-amber/10 text-[#945200]",
    bar: "bg-amber",
    edge: "",
    row: "",
  },
} satisfies Record<StockStatus, unknown>;

export function InventoryAlerts({ alerts }: { alerts: InventoryAlert[] }) {
  if (alerts.length === 0) return <EmptyState message="All materials are above minimum stock." />;

  return (
    <div className="overflow-x-auto rounded-lg border border-line">
      <table className="w-full min-w-[500px] text-[13px]">
        <thead className="bg-canvas text-muted">
          <tr className="text-[10.5px] font-semibold uppercase tracking-wide">
            <th className="py-2.5 pl-2.5 pr-1 text-left">Material Code</th>
            <th className="px-1.5 py-2.5 text-left">Material Name</th>
            <th className="px-1.5 py-2.5 text-right">Available Stock</th>
            <th className="px-1.5 py-2.5 text-right">Minimum Stock</th>
            <th className="px-1.5 py-2.5 text-left">Unit</th>
            <th className="py-2.5 pl-1 pr-2.5 text-left">Status</th>
          </tr>
        </thead>
        <tbody>
          {alerts.map((alert) => {
            const status = STATUS[alert.status];
            const level = alert.minimumStock > 0 ? Math.min(Math.round((alert.availableStock / alert.minimumStock) * 100), 100) : 0;
            const Icon = status.icon;
            return (
              <tr
                key={alert.materialCode}
                className={cn("border-t border-line transition-colors hover:bg-canvas", status.row)}
              >
                <td className={cn("whitespace-nowrap py-3 pl-2.5 pr-1 font-mono text-[11.5px] text-muted", status.edge)}>
                  {alert.materialCode}
                </td>
                <td className="px-1.5 py-3 font-medium leading-snug">{alert.materialName}</td>
                <td className="px-1.5 py-3 text-right">
                  <span className="font-semibold tabular-nums">{formatNumber(alert.availableStock)}</span>
                  <span
                    role="img"
                    aria-label={`${level}% of minimum stock`}
                    title={`${level}% of minimum stock`}
                    className="ml-auto mt-1 block h-1 w-16 overflow-hidden rounded-full bg-line"
                  >
                    <span
                      className={cn("block h-full origin-left animate-grow rounded-full", status.bar)}
                      style={{ width: `${level}%` }}
                    />
                  </span>
                </td>
                <td className="px-1.5 py-3 text-right tabular-nums text-muted">
                  {formatNumber(alert.minimumStock)}
                  {alert.reorderLevel !== undefined && (
                    <span className="block whitespace-nowrap text-[10.5px]">Reorder at {formatNumber(alert.reorderLevel)}</span>
                  )}
                </td>
                <td className="px-1.5 py-3 text-muted">{alert.unit}</td>
                <td className="py-3 pl-1 pr-2.5">
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 whitespace-nowrap rounded-md border px-1.5 py-0.5 text-[11px] font-semibold",
                      status.badge,
                    )}
                  >
                    <Icon className="size-3" />
                    {status.label}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
