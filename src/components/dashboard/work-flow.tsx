"use client";

import Link from "next/link";
import { ClipboardList, Factory, FileText, IndianRupee, ShoppingCart, Truck, type LucideIcon } from "lucide-react";
import { usePermissions } from "@/auth/use-permissions";
import { Card } from "@/components/ui/card";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface WorkFlowCounts {
  quotations: number;
  orders: number;
  receiving: number;
  production: number;
  delivery: number;
  payments: number;
}

const STEPS: { key: keyof WorkFlowCounts; label: string; href: string; icon: LucideIcon; tile: string; line: string }[] = [
  { key: "quotations", label: "Quotations open", href: "/sales/quotations", icon: FileText, tile: "bg-blue-100 text-blue-700 ring-blue-200", line: "border-violet-300" },
  { key: "orders", label: "Orders running", href: "/sales/orders", icon: ClipboardList, tile: "bg-violet-100 text-violet-700 ring-violet-200", line: "border-orange-300" },
  { key: "receiving", label: "Material to receive", href: "/purchase/orders", icon: ShoppingCart, tile: "bg-orange-100 text-orange-700 ring-orange-200", line: "border-amber-300" },
  { key: "production", label: "In production", href: "/manufacturing", icon: Factory, tile: "bg-amber-100 text-amber-700 ring-amber-200", line: "border-teal-300" },
  { key: "delivery", label: "Ready to deliver", href: "/dispatch/ready", icon: Truck, tile: "bg-teal-100 text-teal-700 ring-teal-200", line: "border-emerald-300" },
  { key: "payments", label: "Payments to collect", href: "/billing/payments", icon: IndianRupee, tile: "bg-emerald-100 text-emerald-700 ring-emerald-200", line: "" },
];

/** The journey of an order, with what is waiting at each step. */
export function WorkFlow({ counts }: { counts: WorkFlowCounts }) {
  const { canAccessPath } = usePermissions();
  const steps = STEPS.filter((step) => canAccessPath(step.href));
  if (steps.length === 0) return null;

  return (
    <Card className="animate-rise px-5 py-4">
      <h2 className="text-[15px] font-semibold tracking-tight text-charcoal">Where the work stands</h2>
      <ol className="mt-3 grid grid-cols-2 gap-y-4 sm:grid-cols-3 lg:flex">
        {steps.map(({ key, label, href, icon: Icon, tile, line }, index) => (
          <li key={key} className="relative min-w-0 lg:flex-1">
            {/* Dashed link to the next step, from this circle to the next one. */}
            {index < steps.length - 1 && (
              <span aria-hidden="true" className={cn("absolute left-[calc(50%+2.25rem)] top-6 hidden w-[calc(100%-4.5rem)] border-t-2 border-dashed lg:block", line)} />
            )}
            <Link href={href} className="group flex flex-col items-center text-center">
              <span className={cn("grid size-12 place-items-center rounded-full ring-0 transition-all duration-200 group-hover:scale-105 group-hover:ring-4", tile)}>
                <Icon className="size-5" />
              </span>
              <span className="mt-1.5 text-2xl font-bold leading-none tabular-nums text-charcoal">{formatNumber(counts[key])}</span>
              <span className="mt-1 text-xs text-muted group-hover:text-charcoal">{label}</span>
            </Link>
          </li>
        ))}
      </ol>
    </Card>
  );
}
