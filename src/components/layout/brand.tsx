import Link from "next/link";
import { cn } from "@/lib/utils";

/** Placeholder monogram (a steel door leaf); replace with the official logo file when supplied. */
export function BrandMark() {
  return (
    <svg
      viewBox="0 0 32 32"
      className="size-9 shrink-0 rounded-lg shadow-[0_6px_16px_-4px_rgb(196_116_63_/_0.65)] transition-transform duration-200 group-hover:scale-105"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="swastik-mark" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#d98952" />
          <stop offset="100%" stopColor="#9a5226" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="8" fill="url(#swastik-mark)" />
      <path d="M9 26V7a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v19" fill="none" stroke="white" strokeWidth="2" />
      <path d="M13 10h6v6h-6z" fill="none" stroke="white" strokeWidth="1.5" />
      <circle cx="19.5" cy="19.5" r="1.4" fill="white" />
      <path d="M6 26h20" stroke="white" strokeWidth="2" />
    </svg>
  );
}

export function Brand({ collapsed = false }: { collapsed?: boolean }) {
  return (
    <Link
      href="/"
      className={cn(
        "group flex h-16 shrink-0 items-center gap-3 border-b border-white/10 px-4 transition-colors hover:bg-white/[0.03]",
        collapsed && "justify-center px-0",
      )}
      aria-label="MP Swastik Doors, dashboard"
    >
      <BrandMark />
      {!collapsed && (
        <span className="leading-tight">
          <span className="block text-[13.5px] font-bold tracking-[0.06em] text-white">MP SWASTIK DOORS</span>
          <span className="block text-[10.5px] font-medium tracking-[0.08em] text-copper-light/85">
            Manufacturing ERP
          </span>
        </span>
      )}
    </Link>
  );
}
