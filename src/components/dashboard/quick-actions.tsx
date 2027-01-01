"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  ArrowUpRight,
  ClipboardPlus,
  Factory,
  PackagePlus,
  ShoppingCart,
  Truck,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

interface QuickAction {
  label: string;
  module: string;
  icon: LucideIcon;
  primary?: boolean;
  /** Set once the module is live. */
  href?: string;
}

// The sales order leads: it starts the order-to-dispatch cycle.
const ACTIONS: QuickAction[] = [
  { label: "Create Sales Order", module: "Sales & Enquiries", icon: ClipboardPlus, primary: true },
  { label: "Create Purchase Order", module: "Purchase", icon: ShoppingCart, href: "/purchase/orders/new" },
  { label: "Receive Material", module: "Inventory", icon: PackagePlus, href: "/purchase/receipts/new" },
  { label: "Create Production Order", module: "Production", icon: Factory },
  { label: "Create Dispatch", module: "Dispatch", icon: Truck },
];

export function QuickActions() {
  const [selected, setSelected] = useState<QuickAction>(ACTIONS[0]);
  const [open, setOpen] = useState(false);
  const router = useRouter();

  return (
    <section aria-label="Quick actions" className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5">
      {ACTIONS.map(({ primary, ...action }) => (
        <button
          key={action.label}
          type="button"
          aria-haspopup={action.href ? undefined : "dialog"}
          onClick={() => {
            if (action.href) return router.push(action.href);
            setSelected(action);
            setOpen(true);
          }}
          className={cn(
            "group relative flex h-17 items-center gap-3 overflow-hidden rounded-2xl border px-3 text-left transition-all duration-200 hover:-translate-y-1",
            primary
              ? "border-graphite/80 bg-linear-to-br from-[#233240] via-graphite to-charcoal text-white shadow-[0_10px_24px_-10px_rgb(19_29_38_/_0.65)] hover:shadow-[0_14px_30px_-10px_rgb(196_116_63_/_0.45)]"
              : "border-line/90 bg-white/95 shadow-card ring-1 ring-inset ring-white hover:border-copper-light/70 hover:bg-linear-to-br hover:from-copper/[0.04] hover:to-white hover:shadow-lift",
          )}
        >
          {primary && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -right-6 -top-6 size-20 rounded-full bg-radial from-copper/35 to-transparent"
            />
          )}
          <span
            className={cn(
              "relative grid size-9.5 shrink-0 place-items-center rounded-xl transition-all duration-200 group-hover:scale-105",
              primary
                ? "bg-linear-to-br from-copper to-copper-dark text-white shadow-copper"
                : "border border-line bg-linear-to-br from-canvas to-white text-steel group-hover:border-copper-light/60 group-hover:from-copper/15 group-hover:to-copper/5 group-hover:text-copper-dark group-hover:shadow-[0_4px_12px_-4px_rgb(196_116_63_/_0.4)]",
            )}
          >
            <action.icon className="size-4.5" />
          </span>
          <span className="relative min-w-0 flex-1">
            <span className="block text-[12.5px] font-semibold leading-tight">{action.label}</span>
            <span className={cn("block truncate text-[11px]", primary ? "text-white/65" : "text-muted")}>
              {action.module}
            </span>
          </span>
          <ArrowUpRight
            className={cn(
              "relative mr-0.5 size-3.5 shrink-0 translate-y-0.5 opacity-0 transition-all duration-200 group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:opacity-100",
              primary ? "text-copper-light" : "text-copper-dark",
            )}
          />
        </button>
      ))}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <span className="grid size-10 place-items-center rounded-lg bg-graphite text-copper-light">
            <selected.icon className="size-5" />
          </span>
          <DialogTitle className="mt-4 text-base font-semibold">{selected.label}: coming soon</DialogTitle>
          <DialogDescription className="mt-1.5 text-sm text-muted">
            This action belongs to the {selected.module} module, which is planned for a later stage. No record has
            been created.
          </DialogDescription>
          <div className="mt-5 flex justify-end">
            <DialogClose asChild>
              <Button>Got it</Button>
            </DialogClose>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}
