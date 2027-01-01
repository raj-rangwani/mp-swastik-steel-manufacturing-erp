"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { Bell, CalendarDays, ChevronRight, Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { toBusinessDate } from "@/lib/date";
import { formatDate } from "@/lib/format";
import { ActionList } from "@/components/ops/action-list";
import { allNavItems, pageLabels } from "@/lib/navigation";
import { useMasters } from "@/masters/store";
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

function Breadcrumbs() {
  const pathname = usePathname();
  const find = (href: string) => {
    const label = allNavItems.find((item) => item.href === href)?.label ?? pageLabels[href];
    return label ? { href, label } : undefined;
  };
  // Ancestors of nested pages, e.g. Masters / Product Master / Details.
  const segments = pathname.split("/").filter(Boolean);
  const trail = segments.map((_, index) => `/${segments.slice(0, index + 1).join("/")}`);
  const parents = trail.slice(0, -1).map(find).filter((item) => item !== undefined);
  const LEAVES: Record<string, string> = { record: "Details", view: "Details", new: "New", print: "Print" };
  const current = find(pathname)?.label ?? LEAVES[segments.at(-1) ?? ""] ?? "Page not found";
  return (
    <nav aria-label="Breadcrumb" className="flex min-w-0 max-w-[60%] shrink-0 items-center gap-1.5 text-[13px]">
      <Link href="/" className="hidden text-steel hover:text-ink sm:block">
        ERP
      </Link>
      <ChevronRight className="hidden size-3.5 text-steel/60 sm:block" />
      {parents.map((parent) => (
        <span key={parent.href} className="hidden items-center gap-1.5 sm:flex">
          <Link href={parent.href} className="whitespace-nowrap text-steel transition-colors hover:text-copper-dark">
            {parent.label}
          </Link>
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

/** Pending work, the same list the dashboard shows. */
function Notifications() {
  const masters = useMasters();
  const operations = useOperations();
  const [open, setOpen] = useState(false);
  const work = masters.status === "ready" && operations.status === "ready" ? pendingWork(operations.data, masters.data) : null;
  const urgent = work ? work.lowStock.some((r) => r.status === "out") || work.approvals.length > 0 : false;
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
      </PopoverContent>
    </Popover>
  );
}

export function Topbar({ onOpenMenu }: { onOpenMenu: () => void }) {
  return (
    <header className="glass-header sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-line/80 px-4 shadow-[0_4px_20px_-10px_rgb(19_29_38_/_0.12)] print:hidden lg:px-6">
      <Button variant="ghost" size="icon" className="lg:hidden" onClick={onOpenMenu} aria-label="Open navigation">
        <Menu />
      </Button>
      <Breadcrumbs />
      <div className="ml-auto flex flex-1 items-center justify-end gap-3 lg:gap-5">
        <GlobalSearch />
        <CurrentDate />
        <Notifications />
        <Popover>
          <PopoverTrigger className="flex items-center gap-2.5 border-l border-line pl-3 text-left transition-opacity hover:opacity-85 lg:pl-5">
            <span className="grid size-8.5 place-items-center rounded-full bg-linear-to-br from-graphite to-steel text-xs font-semibold text-white ring-2 ring-copper/35 shadow-[0_4px_12px_-4px_rgb(19_29_38_/_0.45)]">
              AD
            </span>
            <span className="hidden whitespace-nowrap leading-tight sm:block">
              <span className="block text-[13px] font-medium">Admin User</span>
              <span className="block text-[11px] text-steel">Administrator</span>
            </span>
          </PopoverTrigger>
          <PopoverContent className="w-56">
            <p className="text-sm font-semibold">Admin User</p>
            <p className="text-[13px] text-steel">Role: Administrator</p>
            <PopoverClose asChild>
              <Button asChild variant="outline" size="sm" className="mt-3 w-full">
                <Link href="/settings">Settings</Link>
              </Button>
            </PopoverClose>
          </PopoverContent>
        </Popover>
      </div>
    </header>
  );
}
