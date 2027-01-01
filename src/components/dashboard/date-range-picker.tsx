"use client";

import { useState } from "react";
import { CalendarRange } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { formatDate } from "@/lib/format";
import { RANGE_PRESETS, type DateRange, type RangePreset } from "@/types/dashboard";

export interface RangeSelection {
  preset: RangePreset;
  from?: string;
  to?: string;
}

const fieldClass =
  "h-9 rounded-lg border border-line bg-white px-2.5 text-sm shadow-card transition-colors hover:border-steel/40";

export function DateRangePicker({
  value,
  appliedRange,
  onChange,
}: {
  value: RangeSelection;
  appliedRange: DateRange | undefined;
  onChange: (selection: RangeSelection) => void;
}) {
  const [preset, setPreset] = useState<RangePreset>(value.preset);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const selectPreset = (next: RangePreset) => {
    setPreset(next);
    if (next === "custom") {
      // Start from the range on screen; nothing is requested until Apply.
      setFrom(appliedRange?.from ?? "");
      setTo(appliedRange?.to ?? "");
    } else {
      onChange({ preset: next });
    }
  };

  const canApply = from !== "" && to !== "" && from <= to;

  return (
    <div className="flex flex-col items-start gap-1.5 md:items-end">
      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (canApply) onChange({ preset: "custom", from, to });
        }}
      >
        <Select
          label="Date range"
          className="min-w-52"
          icon={<CalendarRange className="size-4 text-copper" />}
          value={preset}
          options={RANGE_PRESETS.map((item) => ({ value: item.id, label: item.label }))}
          onValueChange={(next) => selectPreset(next as RangePreset)}
        />
        {preset === "custom" && (
          <>
            <input
              type="date"
              aria-label="From date"
              className={fieldClass}
              value={from}
              max={to || undefined}
              onChange={(event) => setFrom(event.target.value)}
            />
            <input
              type="date"
              aria-label="To date"
              className={fieldClass}
              value={to}
              min={from || undefined}
              onChange={(event) => setTo(event.target.value)}
            />
            <Button type="submit" disabled={!canApply}>
              Apply
            </Button>
          </>
        )}
      </form>
      <p className="h-4 text-xs text-muted tabular-nums">
        {appliedRange && `${formatDate(appliedRange.from)} to ${formatDate(appliedRange.to)}`}
      </p>
    </div>
  );
}
