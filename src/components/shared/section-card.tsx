import { useId } from "react";
import type { LucideIcon } from "lucide-react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export function SectionCard({
  title,
  description,
  icon: Icon,
  action,
  className,
  area,
  children,
}: {
  title: string;
  description?: string;
  icon?: LucideIcon;
  action?: React.ReactNode;
  className?: string;
  /** Colours the icon for a business area, on pages that mix several. */
  area?: string;
  children: React.ReactNode;
}) {
  const headingId = useId();
  return (
    <Card data-module={area} className={cn("flex min-w-0 animate-rise flex-col overflow-hidden hover:border-steel/25 hover:shadow-lift", className)}>
      <section aria-labelledby={headingId} className="flex h-full flex-col">
        <header className="flex flex-wrap items-center gap-3 border-b border-line/80 bg-linear-to-r from-canvas/85 via-white to-white px-5 py-3.5">
          {Icon && (
            <span className="grid size-8.5 shrink-0 place-items-center rounded-lg bg-linear-to-br from-(--accent) to-(--accent-deep) text-white shadow-[0_6px_14px_-6px_var(--accent)]">
              <Icon className="size-4" />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <h2 id={headingId} className="text-[15px] font-semibold tracking-tight text-charcoal">
              {title}
            </h2>
            {description && <p className="text-xs text-muted">{description}</p>}
          </div>
          {action}
        </header>
        <div className="flex-1 p-5">{children}</div>
      </section>
    </Card>
  );
}
