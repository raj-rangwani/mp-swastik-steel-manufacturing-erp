"use client";

import { useRouter } from "next/navigation";
import {
  ArrowLeftRight,
  ArrowUpRight,
  PackagePlus,
  ReceiptText,
  ShoppingCart,
  SlidersHorizontal,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface QuickAction {
  label: string;
  module: string;
  icon: LucideIcon;
  primary?: boolean;
  href: string;
  /** Icon colour of the quiet tiles. */
  tile?: string;
}

const ACTIONS: QuickAction[] = [
  { label: "Create Purchase Order", module: "Purchase", icon: ShoppingCart, href: "/purchase/orders/new", primary: true },
  { label: "Receive Material", module: "Goods receipt", icon: PackagePlus, href: "/purchase/receipts/new", tile: "from-emerald-500 to-emerald-700" },
  { label: "Record Supplier Invoice", module: "Purchase", icon: ReceiptText, href: "/purchase/invoices/new", tile: "from-indigo-500 to-indigo-700" },
  { label: "Transfer Stock", module: "Inventory", icon: ArrowLeftRight, href: "/inventory/transfers/new", tile: "from-teal-500 to-teal-700" },
  { label: "Adjust Stock", module: "Inventory", icon: SlidersHorizontal, href: "/inventory/adjustments/new", tile: "from-violet-500 to-violet-700" },
];

export function QuickActions() {
  const router = useRouter();

  return (
    <section aria-label="Quick actions" className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5">
      {ACTIONS.map(({ primary, ...action }) => (
        <button
          key={action.label}
          type="button"
          onClick={() => router.push(action.href)}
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
                : cn("bg-linear-to-br text-white shadow-card", action.tile),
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
    </section>
  );
}
