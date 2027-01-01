import type { LucideIcon } from "lucide-react";

export function PageHeader({
  icon: Icon,
  eyebrow,
  title,
  description,
  badge,
  actions,
}: {
  icon: LucideIcon;
  eyebrow: string;
  title: string;
  description: React.ReactNode;
  badge?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <header className="relative flex flex-wrap items-center justify-between gap-4 overflow-hidden rounded-2xl border border-line/80 bg-white/90 px-5 py-4 shadow-card ring-1 ring-inset ring-white animate-rise">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-linear-to-r from-copper via-copper-light to-(--accent)"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-12 -top-12 size-40 rounded-full bg-radial from-(--accent)/14 to-transparent"
      />
      <div className="relative flex min-w-0 items-center gap-3.5">
        <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-linear-to-br from-(--accent) to-(--accent-deep) text-white shadow-[0_8px_20px_-6px_var(--accent)] ring-1 ring-white/20">
          <Icon className="size-5" />
        </span>
        <div className="min-w-0">
          <p className="eyebrow text-(--accent-deep)">{eyebrow}</p>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-charcoal">{title}</h1>
            {badge}
          </div>
          {description && <p className="text-[13px] text-muted">{description}</p>}
        </div>
      </div>
      {actions && <div className="relative flex items-center gap-2">{actions}</div>}
    </header>
  );
}
