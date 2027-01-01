/** Calendar helpers on `YYYY-MM-DD` strings. Business days follow Indian Standard Time. */

export const BUSINESS_TIME_ZONE = "Asia/Kolkata";

export function toBusinessDate(instant: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: BUSINESS_TIME_ZONE }).format(instant);
}

export function addDays(date: string, days: number): string {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
}

export function isIsoDate(value: string): boolean {
  // An impossible date such as month 13 must be refused, not throw.
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) && addDays(value, 0) === value;
}

export function isWithin(date: string, from: string, to: string): boolean {
  return date >= from && date <= to;
}

/** The last `count` months ending with the month of `date`, as `YYYY-MM`. */
export function recentMonths(date: string, count: number): string[] {
  const [year, month] = date.split("-").map(Number);
  return Array.from({ length: count }, (_, index) =>
    new Date(Date.UTC(year, month - count + index, 1)).toISOString().slice(0, 7),
  );
}
