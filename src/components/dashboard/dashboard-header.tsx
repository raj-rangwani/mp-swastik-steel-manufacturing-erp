import { RefreshCw } from "lucide-react";
import { BUSINESS_TIME_ZONE } from "@/lib/date";
import { cn } from "@/lib/utils";

const timeFormat = new Intl.DateTimeFormat("en-IN", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: BUSINESS_TIME_ZONE,
});

export function DashboardHeader({
  updatedAt,
  isRefreshing,
  children,
}: {
  updatedAt: Date | undefined;
  isRefreshing: boolean;
  children: React.ReactNode;
}) {
  return (
    <header className="relative flex flex-wrap items-center justify-between gap-4 overflow-hidden rounded-2xl border border-line/80 bg-white/90 px-5 py-5 shadow-card ring-1 ring-inset ring-white animate-rise">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-linear-to-r from-copper via-copper-light to-steel"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-16 -top-16 size-56 rounded-full bg-radial from-copper/12 to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-20 left-1/3 size-52 rounded-full bg-radial from-steel/10 to-transparent"
      />
      <div className="relative min-w-0 border-l-[3px] border-copper pl-4">
        <p className="eyebrow text-copper-dark">MP Swastik Doors / Operations</p>
        <h1 className="mt-1 text-[1.75rem] font-semibold leading-tight tracking-tight text-charcoal">
          Good Morning, Administrator
        </h1>
        <p className="mt-0.5 text-sm text-muted">
          Here&apos;s what&apos;s happening across your manufacturing operations.
        </p>
        <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber/40 bg-amber/10 px-2.5 py-0.5 font-semibold text-[#8a5b1d] shadow-[0_2px_8px_-3px_rgb(201_138_50_/_0.35)]">
            <span className="size-1.5 animate-pulse-soft rounded-full bg-amber" />
            Sample data
          </span>
          <span className="inline-flex items-center gap-1.5 text-muted" aria-live="polite">
            <RefreshCw className={cn("size-3", isRefreshing && "animate-spin text-copper-dark")} />
            {updatedAt ? `Last updated ${timeFormat.format(updatedAt)} IST` : "Loading…"}
          </span>
        </div>
      </div>
      <div className="relative">{children}</div>
    </header>
  );
}
