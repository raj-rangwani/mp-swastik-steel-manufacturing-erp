"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useState, useSyncExternalStore } from "react";
import { ArrowLeft, Bell, CalendarDays, ChevronRight, Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ProfileMenu } from "@/components/access/profile-menu";
import { usePermissions } from "@/auth/use-permissions";
import { toBusinessDate } from "@/lib/date";
import { formatDate } from "@/lib/format";
import { ActionList } from "@/components/ops/action-list";
import { allNavItems, pageLabels } from "@/lib/navigation";
import { useMasters } from "@/masters/store";
import { requestFulfilment } from "@/operations/purchase";
import { pendingWork } from "@/operations/selectors";
import { useOperations } from "@/operations/store";
import { GlobalSearch } from "./global-search";

const subscribeNever = () => () => {};

/** Rendered on the client only, so a prerendered page never shows a stale date. */
function CurrentDate() {
  const today = useSyncExternalStore(
    subscribeNever,
    () => formatDate(toBusinessDate(new Date())),
    () => "",
  );
  return (
    <div className="hidden items-center gap-2 text-[13px] text-steel xl:flex">
      <CalendarDays className="size-4" />
      <span className="min-w-24 tabular-nums">{today}</span>
    </div>
  );
}

/** Resolves the exact logical parent ("super class") route for any ERP page. */
function parentRouteOf(pathname: string, typeParam: string | null): { href: string; label: string } | null {
  const clean = pathname.split("?")[0].replace(/\/+$/, "") || "/";
  if (clean === "/") return null;

  const seg = clean.split("/").filter(Boolean);
  const labelFor = (href: string, fallback: string) =>
    allNavItems.find((item) => item.href === href)?.label ?? pageLabels[href] ?? fallback;

  // Special semantic parent mappings so Back never lands on a redirect or dead end.
  if (clean === "/sales/print") {
    return typeParam === "order"
      ? { href: "/sales/orders", label: "Sales Orders" }
      : { href: "/sales/quotations", label: "Quotations" };
  }
  if (clean === "/dispatch/new") return { href: "/dispatch/ready", label: "Ready for Dispatch" };
  if (clean === "/dispatch/view" || clean === "/dispatch/print") return { href: "/dispatch/records", label: "Dispatch Records" };
  if (clean === "/billing/customers/view" || clean === "/billing/receipts/print" || clean === "/billing/statement") {
    return { href: "/billing/payments", label: "Payments" };
  }
  if (clean === "/billing/eway") return { href: "/billing/invoices", label: "Sales Invoices" };
  if (clean === "/manufacturing/print") return { href: "/manufacturing/work-orders", label: "Work Orders" };
  if (clean.startsWith("/purchase/requisitions")) return { href: "/purchase?tab=requests", label: "Material Requests" };
  if (seg[0] === "reports" && seg.length > 1) return { href: "/reports", label: "Purchase Report" };

  // Two-level top pages with no separate overview go straight back to Dashboard.
  if (
    clean === "/dispatch/records" ||
    clean === "/dispatch/ready" ||
    clean === "/billing/invoices" ||
    clean === "/billing/payments" ||
    seg.length === 1
  ) {
    return { href: "/", label: "Dashboard" };
  }

  // Generic hierarchy step-up: /area/section/view|new|edit|print|record -> /area/section -> /area
  const parentHref = `/${seg.slice(0, -1).join("/")}`;
  const fallback = seg[seg.length - 2].replaceAll("-", " ").replace(/\b\w/g, (c) => c.toUpperCase());
  return { href: parentHref, label: labelFor(parentHref, fallback) };
}

function SmartBackButtonInner() {
  const pathname = usePathname();
  const params = useSearchParams();
  const parent = parentRouteOf(pathname, params.get("type"));
  if (!parent) return null;

  return (
    <Link
      href={parent.href}
      aria-label={`Back to ${parent.label}`}
      title={`Back to ${parent.label}`}
      className="group inline-flex h-8 shrink-0 items-center gap-1.5 rounded-xl border border-line/90 bg-white px-2.5 text-[12.5px] font-semibold tracking-tight text-charcoal shadow-[0_1px_3px_rgb(19_29_38_/_0.06)] transition-all duration-200 hover:-translate-x-0.5 hover:border-charcoal hover:bg-charcoal hover:text-white hover:shadow-[0_6px_14px_-6px_rgb(19_29_38_/_0.45)] active:scale-[0.97] sm:px-3"
    >
      <ArrowLeft className="size-3.5 shrink-0 transition-transform duration-200 group-hover:-translate-x-0.5" />
      <span className="hidden max-w-36 truncate md:inline">{parent.label}</span>
      <span className="inline sm:hidden">Back</span>
      <span className="hidden sm:inline md:hidden">Back</span>
    </Link>
  );
}

function SmartBackButton() {
  return (
    <Suspense fallback={null}>
      <SmartBackButtonInner />
    </Suspense>
  );
}

function Breadcrumbs() {
  const pathname = usePathname();
  const { canAccessPath } = usePermissions();
  const find = (href: string) => {
    const label = allNavItems.find((item) => item.href === href)?.label ?? pageLabels[href];
    return label ? { href, label } : undefined;
  };
  // Ancestors of nested pages, e.g. Masters / Product Master / Details.
  const segments = pathname.split("/").filter(Boolean);
  const trail = segments.map((_, index) => `/${segments.slice(0, index + 1).join("/")}`);
  const parents = trail.slice(0, -1).map(find).filter((item) => item !== undefined);
  const LEAVES: Record<string, string> = { record: "Details", view: "Details", new: "New", edit: "Edit", print: "Print" };
  const current = find(pathname)?.label ?? LEAVES[segments.at(-1) ?? ""] ?? "Page not found";
  return (
    <nav aria-label="Breadcrumb" className="flex min-w-0 max-w-[60%] items-center gap-1.5 text-[13px] sm:shrink-0">
      <Link href="/" className="hidden text-steel hover:text-ink sm:block">
        ERP
      </Link>
      <ChevronRight className="hidden size-3.5 text-steel/60 sm:block" />
      {parents.map((parent) => (
        <span key={parent.href} className="hidden items-center gap-1.5 sm:flex">
          {canAccessPath(parent.href) ? (
            <Link href={parent.href} className="whitespace-nowrap text-steel transition-colors hover:text-copper-dark">
              {parent.label}
            </Link>
          ) : (
            <span className="whitespace-nowrap text-steel">{parent.label}</span>
          )}
          <ChevronRight className="size-3.5 text-steel-light" />
        </span>
      ))}
      <span
        aria-current="page"
        className="truncate rounded-md bg-copper/10 px-2 py-0.5 font-semibold text-copper-dark"
      >
        {current}
      </span>
    </nav>
  );
}

/** Pending work, plus personal material request updates for the active user. */
function Notifications() {
  const masters = useMasters();
  const operations = useOperations();
  const [open, setOpen] = useState(false);
  const { can, canAccessPath, user } = usePermissions();
  const work = masters.status === "ready" && operations.status === "ready" ? pendingWork(operations.data, masters.data) : null;
  const myUpdates =
    operations.status === "ready" && user
      ? operations.data.requisitions
          .filter((r) => r.requesterUserId === user.id && r.status !== "draft" && r.status !== "submitted")
          .toSorted((a, b) => b.updatedAt.localeCompare(a.updatedAt))
          .slice(0, 4)
          .map((req) => ({ req, info: requestFulfilment(operations.data, req) }))
      : [];
  const urgent = work
    ? (canAccessPath("/inventory/stock") && work.lowStock.some((r) => r.status === "out")) ||
      (can("purchase.requisition", "approve") && work.pendingRequests.length > 0) ||
      (canAccessPath("/purchase/orders") && work.approvals.length > 0) ||
      (canAccessPath("/manufacturing") && work.shortOrders.length > 0)
    : false;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label="Notifications">
          <Bell />
          {urgent && <span aria-hidden className="absolute right-2 top-2 size-2 rounded-full bg-critical" />}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-80">
        <p className="mb-1 text-sm font-semibold">Needs attention</p>
        {work ? <ActionList work={work} onNavigate={() => setOpen(false)} /> : <p className="py-3 text-[13px] text-steel">Loading…</p>}
        {myUpdates.length > 0 && (
          <div className="mt-2 border-t border-line pt-2">
            <p className="mb-1 text-[11px] font-bold uppercase tracking-wider text-muted">My Request Updates</p>
            <ul className="space-y-1.5 text-xs">
              {myUpdates.map(({ req, info }) => (
                <li key={req.id} className="flex items-center justify-between gap-2 rounded-lg bg-canvas/55 px-2.5 py-1.5">
                  <span className="min-w-0 truncate">
                    <span className="font-mono font-semibold text-charcoal">{req.number}</span>{" "}
                    <span className="text-muted">· {req.lines[0]?.materialName}</span>
                  </span>
                  <span className="shrink-0 font-semibold capitalize text-copper-dark">
                    {info.status.replaceAll("_", " ")}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}

export function Topbar({ onOpenMenu }: { onOpenMenu: () => void }) {
  return (
    <header className="glass-header sticky top-0 z-20 flex h-16 items-center gap-2.5 border-b border-line/80 px-3 shadow-[0_4px_20px_-10px_rgb(19_29_38_/_0.12)] print:hidden sm:gap-3 sm:px-4 lg:px-6">
      <Button variant="ghost" size="icon" className="lg:hidden" onClick={onOpenMenu} aria-label="Open navigation">
        <Menu />
      </Button>
      <SmartBackButton />
      <Breadcrumbs />
      <div className="ml-auto flex flex-1 items-center justify-end gap-3 lg:gap-5">
        <GlobalSearch />
        <CurrentDate />
        <Notifications />
        <ProfileMenu />
      </div>
    </header>
  );
}
