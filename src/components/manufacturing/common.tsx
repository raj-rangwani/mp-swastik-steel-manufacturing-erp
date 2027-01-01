"use client";

/* Pieces shared by the manufacturing screens. */
import { BarChart3, ClipboardList, Factory, LayoutDashboard, Layers, Columns3, Package } from "lucide-react";
import { PageHeader } from "@/components/masters/page-header";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { toBusinessDate } from "@/lib/date";
import type { ProductSpecs } from "@/types/manufacturing";

export const BASE = "/manufacturing";
export const workOrderPath = (id: string, tab?: string) => `${BASE}/work-orders/view?id=${id}${tab ? `&tab=${tab}` : ""}`;

export const specSummary = (specs: ProductSpecs) =>
  [
    specs.width && specs.height ? `${specs.width} × ${specs.height} mm` : null,
    specs.thickness ? `${specs.thickness} mm thick` : null,
    specs.grade,
    specs.fireRating && `Fire ${specs.fireRating}`,
    specs.leafType,
    specs.other,
  ]
    .filter(Boolean)
    .join(" · ");

/** Business date for rules that compare against today. */
export const todayDate = () => toBusinessDate(new Date());

const TABS = [
  { id: "overview", label: "Overview", href: BASE, icon: LayoutDashboard },
  { id: "bom", label: "BOM & Routing", href: `${BASE}/bom`, icon: Layers },
  { id: "work-orders", label: "Work Orders", href: `${BASE}/work-orders`, icon: ClipboardList },
  { id: "board", label: "Production Board", href: `${BASE}/board`, icon: Columns3 },
  { id: "finished-goods", label: "Finished Goods", href: `${BASE}/finished-goods`, icon: Package },
  { id: "reports", label: "Reports", href: `${BASE}/reports`, icon: BarChart3 },
] as const;

export type ManufacturingTab = (typeof TABS)[number]["id"];

/** Workspace header (tabs now live inside the Manufacturing sidebar dropdown). */
export function ManufacturingHeader({ tab, description, actions }: { tab: ManufacturingTab; description: string; actions?: React.ReactNode }) {
  return (
    <PageHeader
      icon={Factory}
      eyebrow="Manufacturing"
      title={TABS.find((t) => t.id === tab)!.label}
      description={description}
      actions={actions}
    />
  );
}

/** Responsive floating modal on desktop that adapts cleanly to mobile viewports with zero horizontal overflow. */
export function Drawer({
  title,
  description,
  onClose,
  children,
  footer,
  size = "lg",
}: {
  title: string;
  description?: React.ReactNode;
  onClose: () => void;
  children: React.ReactNode;
  footer: React.ReactNode;
  size?: "md" | "lg" | "xl";
}) {
  const maxWidth = size === "md" ? "max-w-xl" : size === "xl" ? "max-w-4xl" : "max-w-3xl";
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className={cn(
          "flex max-h-[92dvh] w-[calc(100%-0.75rem)] flex-col overflow-hidden rounded-2xl border border-line/90 bg-white p-0 shadow-2xl sm:w-[calc(100%-2rem)]",
          maxWidth,
        )}
      >
        <div className="relative shrink-0 border-b border-line bg-canvas/60 px-4 py-3.5 pr-12 sm:px-5 sm:py-4">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-linear-to-r from-charcoal via-steel to-copper"
          />
          <DialogTitle className="text-[15.5px] font-bold tracking-tight text-charcoal sm:text-base">{title}</DialogTitle>
          {description && <DialogDescription className="mt-0.5 text-xs text-muted sm:text-[13px]">{description}</DialogDescription>}
        </div>
        <div className="min-h-0 flex-1 space-y-4 overflow-x-hidden overflow-y-auto px-4 py-4 sm:p-5">{children}</div>
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-line bg-canvas/60 px-4 py-3 sm:px-5">
          {footer}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function ProgressBar({ percent, label, className }: { percent: number; label: string; className?: string }) {
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={percent}
      aria-valuemin={0}
      aria-valuemax={100}
      className={cn("h-1.5 overflow-hidden rounded-full bg-line", className)}
    >
      <div
        className="h-full origin-left animate-grow rounded-full bg-linear-to-r from-copper to-copper-light transition-[width] duration-500"
        style={{ width: `${percent}%` }}
      />
    </div>
  );
}

export const SectionEmpty = ({ children }: { children: React.ReactNode }) => <p className="py-6 text-center text-[13px] text-muted">{children}</p>;
