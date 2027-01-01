import { addDays, daysBetween, isIsoDate } from "@/lib/date";
import { RANGE_PRESETS, type DateRange, type RangePreset } from "@/types/dashboard";
import { ValidationError } from "./errors";

const MAX_RANGE_DAYS = 366;

export function resolveDateRange(
  params: { range: string | null; from: string | null; to: string | null },
  today: string,
): DateRange {
  const preset = (params.range ?? "last30") as RangePreset;
  if (!RANGE_PRESETS.some((item) => item.id === preset)) {
    throw new ValidationError(`Unknown range "${params.range}".`);
  }

  const [year, month] = today.split("-").map(Number);
  const firstOf = (y: number, m: number) => `${y}-${String(m).padStart(2, "0")}-01`;

  switch (preset) {
    case "last30":
      return { preset, from: addDays(today, -29), to: today };
    case "month":
      return { preset, from: firstOf(year, month), to: today };
    case "quarter":
      return { preset, from: firstOf(year, month - ((month - 1) % 3)), to: today };
    case "fy":
      // Indian financial year starts on 1 April.
      return { preset, from: firstOf(month >= 4 ? year : year - 1, 4), to: today };
    case "custom": {
      const { from, to } = params;
      if (!from || !to || !isIsoDate(from) || !isIsoDate(to)) {
        throw new ValidationError("A custom range needs valid 'from' and 'to' dates (YYYY-MM-DD).");
      }
      if (from > to) throw new ValidationError("'from' must be on or before 'to'.");
      if (daysBetween(from, to) >= MAX_RANGE_DAYS) {
        throw new ValidationError("A custom range can span at most one year.");
      }
      return { preset, from, to };
    }
  }
}

/** The window of equal length immediately before `range`. */
export function previousPeriod({ from, to }: DateRange): { from: string; to: string } {
  const length = daysBetween(from, to) + 1;
  return { from: addDays(from, -length), to: addDays(from, -1) };
}
