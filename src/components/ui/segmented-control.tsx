import { cn } from "@/lib/utils";

export function SegmentedControl<T extends string | number>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly { value: T; label: string; icon?: React.ReactNode }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="inline-flex max-w-full gap-1 overflow-x-auto rounded-xl border border-line/90 bg-white/75 p-1 shadow-[inset_0_1px_2px_rgb(19_29_38_/_0.04)] backdrop-blur-sm"
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={cn(
            "flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 text-xs font-semibold transition-all duration-200 [&_svg]:size-3.5",
            option.value === value
              ? "bg-linear-to-b from-graphite to-charcoal text-white shadow-[0_4px_12px_-4px_rgb(19_29_38_/_0.45)]"
              : "text-muted hover:bg-canvas hover:text-charcoal",
          )}
        >
          {option.icon}
          {option.label}
        </button>
      ))}
    </div>
  );
}
