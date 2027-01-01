import { useId } from "react";

/* Small card visuals. Each one draws figures the dashboard APIs already return. */

export function Sparkline({ values, color, label }: { values: number[]; color: string; label: string }) {
  const gradientId = useId();
  if (values.length < 2) return null;

  const min = Math.min(...values);
  const spread = Math.max(...values) - min || 1;
  const points = values.map((value, index) => [
    (index / (values.length - 1)) * 100,
    26 - ((value - min) / spread) * 22,
  ]);
  const line = points.map(([x, y], index) => `${index ? "L" : "M"}${x} ${y}`).join(" ");

  return (
    <svg viewBox="0 0 100 28" preserveAspectRatio="none" className="h-7 w-full" role="img" aria-label={label}>
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.22" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${line} L100 28 L0 28 Z`} fill={`url(#${gradientId})`} />
      <path d={line} fill="none" stroke={color} strokeWidth="1.75" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** A single bar split into parts of a whole. */
export function SplitBar({ segments, label }: { segments: { value: number; color: string }[]; label: string }) {
  return (
    <div role="img" aria-label={label} className="flex h-7 items-center">
      <div className="flex h-1.5 w-full origin-left animate-grow gap-0.5 overflow-hidden rounded-full bg-line">
        {segments.map((segment, index) => (
          <span key={index} style={{ flexGrow: segment.value, background: segment.color }} />
        ))}
      </div>
    </div>
  );
}

/** One column per value, each as a percentage of full height. */
export function ColumnStrip({ percents, color, label }: { percents: number[]; color: string; label: string }) {
  return (
    <div role="img" aria-label={label} className="flex h-7 items-end gap-1">
      {percents.map((percent, index) => (
        <span key={index} className="flex h-full flex-1 items-end rounded-sm bg-canvas">
          <span className="w-full rounded-sm" style={{ height: `${percent}%`, background: color }} />
        </span>
      ))}
    </div>
  );
}
