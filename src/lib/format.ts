import { BUSINESS_TIME_ZONE } from "./date";

const number = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });

export const formatNumber = (value: number) => number.format(value);

export const formatRupees = (value: number) => `₹${number.format(value)}`;

/** Indian short form: ₹85,000 · ₹28.5 Lakhs · ₹1.25 Cr */
export function formatMoney(value: number): string {
  if (Math.abs(value) >= 10_000_000) return `₹${(value / 10_000_000).toFixed(2)} Cr`;
  if (Math.abs(value) >= 100_000) return `₹${(value / 100_000).toFixed(1)} Lakhs`;
  return formatRupees(value);
}

/** Formats a `YYYY-MM-DD` business date, e.g. 29 Dec 2026. */
export function formatDate(date: string): string {
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}

export function formatDateTime(instant: string): string {
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: BUSINESS_TIME_ZONE,
  }).format(new Date(instant));
}

/** `2026-12` → `Dec 26` */
export function formatMonth(month: string): string {
  const date = new Date(`${month}-01T00:00:00Z`);
  const name = new Intl.DateTimeFormat("en-IN", { month: "short", timeZone: "UTC" }).format(date);
  return `${name} ${month.slice(2, 4)}`;
}
