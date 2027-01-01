"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import { MastersGate } from "@/components/masters/masters-gate";
import { ErrorState, LoadingRows } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { formatDate, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { approvers } from "@/operations/core";
import { loadOperations, useOperations } from "@/operations/store";
import type { MasterData } from "@/types/masters";
import type { DocBase, OperationsData } from "@/types/operations";

/* ---------- Data gate ---------- */

export interface Erp {
  masters: MasterData;
  data: OperationsData;
}

function OperationsGate({ masters, children }: { masters: MasterData; children: (erp: Erp) => React.ReactNode }) {
  const state = useOperations();
  if (state.status === "loading") return <LoadingRows rows={10} />;
  if (state.status === "error") {
    return (
      <Card className="p-6">
        <ErrorState message={state.message} onRetry={() => void loadOperations()} />
      </Card>
    );
  }
  return (
    <>
      {state.notice && (
        <p role="alert" className="mb-4 rounded-xl border border-amber/45 bg-amber/10 px-4 py-2.5 text-[13px] print:hidden">
          {state.notice}
        </p>
      )}
      {children({ masters, data: state.data })}
    </>
  );
}

export const ErpGate = ({ children }: { children: (erp: Erp) => React.ReactNode }) => (
  <MastersGate>{(masters) => <OperationsGate masters={masters}>{children}</OperationsGate>}</MastersGate>
);

/* ---------- Formatting ---------- */

const decimals = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 3 });
const money = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const num = (value: number) => decimals.format(value);
export const rupees = (value: number) => `₹${money.format(value)}`;
export const rupees0 = (value: number) => `₹${formatNumber(Math.round(value))}`;

export const nameIn = (records: { id: string; name: string }[], id: string) => records.find((r) => r.id === id)?.name ?? "—";

export function placeName(masters: MasterData, warehouseId: string, locationId: string) {
  const warehouse = masters.warehouses.find((w) => w.id === warehouseId);
  const location = warehouse?.locations?.find((p) => p.id === locationId);
  return [warehouse?.name ?? "—", location?.name].filter(Boolean).join(" · ");
}

export const options = <T extends { id: string; name: string }>(records: T[]) => records.map((r) => ({ value: r.id, label: r.name }));

/* ---------- Status ---------- */

// One colour per meaning, so a status reads the same on every page.
const NEUTRAL = "border-slate-300 bg-slate-100 text-slate-600";
const WAITING = "border-amber-300 bg-amber-50 text-amber-800";
const GOOD = "border-emerald-300 bg-emerald-50 text-emerald-700";
const BAD = "border-red-300 bg-red-50 text-red-700";
const PROGRESS = "border-blue-300 bg-blue-50 text-blue-700";
const PARTIAL = "border-orange-300 bg-orange-50 text-orange-700";
const MAKING = "border-violet-300 bg-violet-50 text-violet-700";
const READY = "border-teal-300 bg-teal-50 text-teal-700";
const SENT = "border-indigo-300 bg-indigo-50 text-indigo-700";
const OWED = "border-rose-300 bg-rose-50 text-rose-700";

const STATUSES: Record<string, [string, string]> = {
  dispatched: ["Dispatched", GOOD],
  reversed: ["Reversed", BAD],
  partially_dispatched: ["Partially Dispatched", PARTIAL],
  fully_dispatched: ["Fully Dispatched", GOOD],
  ready_to_bill: ["Ready to Bill", READY],
  billed: ["Billed", GOOD],
  invoice_paid: ["Paid", GOOD],
  partially_paid: ["Partially Paid", PARTIAL],
  overdue: ["Overdue", BAD],
  received: ["Received", GOOD],
  not_invoiced: ["Not Invoiced", NEUTRAL],
  partially_invoiced: ["Partially Invoiced", PARTIAL],
  fully_invoiced: ["Fully Invoiced", GOOD],
  not_ready: ["Not for Billing", NEUTRAL],
  draft: ["Draft", NEUTRAL],
  submitted: ["Submitted", SENT],
  pending_approval: ["Pending Approval", WAITING],
  pending_inspection: ["Pending Inspection", WAITING],
  approved: ["Approved", PROGRESS],
  rejected: ["Rejected", BAD],
  partially_ordered: ["Partially Ordered", PARTIAL],
  ordered: ["Ordered", SENT],
  partially_fulfilled: ["Partially Fulfilled", PARTIAL],
  fulfilled: ["Fulfilled", GOOD],
  partially_received: ["Partially Received", PARTIAL],
  fully_received: ["Fully Received", GOOD],
  accepted: ["Accepted", GOOD],
  partially_accepted: ["Partially Accepted", PARTIAL],
  confirmed: ["Confirmed", GOOD],
  cancelled: ["Cancelled", NEUTRAL],
  closed: ["Closed", NEUTRAL],
  recorded: ["Recorded", WAITING],
  matched: ["Matched", GOOD],
  partial: ["Partially Matched", PARTIAL],
  mismatch: ["Mismatch", BAD],
  paid: ["Marked Paid", GOOD],
  unpaid: ["Unpaid", OWED],
  in: ["In Stock", GOOD],
  low: ["Low Stock", WAITING],
  critical: ["Critical", BAD],
  out: ["Out of Stock", BAD],
  available: ["Available", READY],
  depleted: ["Depleted", NEUTRAL],
  normal: ["Normal", NEUTRAL],
  high: ["High", PARTIAL],
  urgent: ["Urgent", BAD],
  planned: ["Planned", PROGRESS],
  pending: ["Pending", WAITING],
  in_progress: ["In Progress", MAKING],
  on_hold: ["On Hold", WAITING],
  completed: ["Completed", GOOD],
  ready_for_qc: ["Ready for Inspection", READY],
  rework: ["Rework Required", PARTIAL],
  pass: ["Pass", GOOD],
  fail: ["Fail", BAD],
  active: ["Active", GOOD],
  inactive: ["Inactive", NEUTRAL],
  issued: ["Issued", GOOD],
  partly_available: ["Partially Available", PARTIAL],
  shortage: ["Shortage", BAD],
  new: ["New", PROGRESS],
  under_discussion: ["Under Discussion", WAITING],
  quotation_prepared: ["Quotation Prepared", PROGRESS],
  converted: ["Converted to Order", GOOD],
  sent: ["Sent", SENT],
  expired: ["Expired", WAITING],
  revised: ["Revised", NEUTRAL],
  awaiting_production: ["Awaiting Production", WAITING],
  in_production: ["In Production", MAKING],
  partially_ready: ["Partially Ready", PARTIAL],
  ready_for_dispatch: ["Ready for Dispatch", READY],
};

export const statusLabel = (status: string) => STATUSES[status]?.[0] ?? status;
export const statusOptions = (...statuses: string[]) => statuses.map((value) => ({ value, label: statusLabel(value) }));

export function StatusPill({ status }: { status: string }) {
  const [label, tone] = STATUSES[status] ?? [status, NEUTRAL];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold shadow-[0_1px_4px_-1px_rgb(19_29_38_/_0.08)]",
        tone,
      )}
    >
      <span className="size-1.5 shrink-0 rounded-full bg-current" aria-hidden="true" />
      {label}
    </span>
  );
}

/** Kept for API compatibility; badges are not shown in client-facing views. */
export const SampleTag = ({ record }: { record: { isSample: boolean } }) => (record.isSample ? null : null);

/**
 * Next keeps visited pages mounted, so a saved form would return with its old
 * values and could be posted twice. Put `round` in the form's key and call
 * `next` after a successful save.
 */
export function useFormRound() {
  const [round, setRound] = useState(0);
  return { round, next: () => setRound((value) => value + 1) };
}

/* ---------- Data table ---------- */

export interface Column<T> {
  key: string;
  label: string;
  /** Used for sorting and search, and shown when there is no `render`. */
  value: (row: T) => string | number;
  render?: (row: T) => React.ReactNode;
  align?: "right";
  mono?: boolean;
}

export interface Filter<T> {
  label: string;
  value: (row: T) => string | string[];
  options: { value: string; label: string }[];
}

const ALL = "__all";

export function DataTable<T>({
  rows,
  rowKey,
  columns,
  filters = [],
  dateOf,
  href,
  actions,
  initialSort,
  empty = "Nothing has been recorded yet.",
  searchLabel = "Search",
  toolbar,
  footer,
}: {
  /** Extra controls; receives every row that matches the filters. */
  toolbar?: (shown: T[]) => React.ReactNode;
  /** Totals for every row that matches the filters. */
  footer?: (shown: T[]) => React.ReactNode;
  rows: T[];
  rowKey: (row: T) => string;
  columns: Column<T>[];
  filters?: Filter<T>[];
  /** Adds From and To date filters. */
  dateOf?: (row: T) => string;
  href?: (row: T) => string | undefined;
  actions?: (row: T) => React.ReactNode;
  initialSort?: { key: string; descending: boolean };
  empty?: string;
  searchLabel?: string;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [chosen, setChosen] = useState<Record<string, string>>({});
  const [range, setRange] = useState({ from: "", to: "" });
  const [sort, setSort] = useState(initialSort ?? { key: "", descending: false });
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);

  const term = query.trim().toLowerCase();
  const matching = rows.filter((row) => {
    const date = dateOf?.(row) ?? "";
    return (
      filters.every((filter) => !chosen[filter.label] || [filter.value(row)].flat().includes(chosen[filter.label])) &&
      (!range.from || date >= range.from) &&
      (!range.to || date <= range.to) &&
      (!term || columns.map((c) => c.value(row)).join(" ").toLowerCase().includes(term))
    );
  });
  const column = columns.find((c) => c.key === sort.key);
  const sorted = column
    ? matching.toSorted((a, b) => {
        const left = column.value(a);
        const right = column.value(b);
        const order = typeof left === "number" && typeof right === "number" ? left - right : String(left).localeCompare(String(right), "en", { numeric: true });
        return sort.descending ? -order : order;
      })
    : matching;
  const pages = Math.max(Math.ceil(sorted.length / size), 1);
  const current = Math.min(page, pages);
  const visible = sorted.slice((current - 1) * size, current * size);
  const filtered = Boolean(term || range.from || range.to) || Object.values(chosen).some(Boolean);
  const clear = () => {
    setQuery("");
    setChosen({});
    setRange({ from: "", to: "" });
    setPage(1);
  };

  return (
    <Card className="min-w-0 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-line p-3">
        <div className="relative w-full min-w-52 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <Input
            type="search"
            aria-label={searchLabel}
            placeholder="Search…"
            className="pl-9"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setPage(1);
            }}
          />
        </div>
        <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
          {filters.map((filter) => (
            <Select
              key={filter.label}
              label={`Filter by ${filter.label}`}
              className="min-w-36 max-w-60"
              value={chosen[filter.label] || ALL}
              options={[{ value: ALL, label: `${filter.label}: All` }, ...filter.options]}
              onValueChange={(value) => {
                setChosen((existing) => ({ ...existing, [filter.label]: value === ALL ? "" : value }));
                setPage(1);
              }}
            />
          ))}
          {dateOf &&
            (["from", "to"] as const).map((key) => (
              <label key={key} className="flex items-center gap-1.5 text-xs capitalize text-muted">
                {key}
                <Input
                  type="date"
                  className="w-36"
                  value={range[key]}
                  onChange={(event) => {
                    setRange((existing) => ({ ...existing, [key]: event.target.value }));
                    setPage(1);
                  }}
                />
              </label>
            ))}
          {filtered && (
            <Button variant="ghost" size="sm" onClick={clear}>
              <X /> Clear
            </Button>
          )}
          {toolbar && toolbar(sorted)}
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="flex flex-col items-center gap-3 px-4 py-12 text-center">
          <p className="text-sm text-muted">{rows.length === 0 ? empty : "No records match your search and filters."}</p>
          {filtered && (
            <Button variant="outline" size="sm" onClick={clear}>
              Clear search and filters
            </Button>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead className="border-b border-line bg-canvas text-muted">
              <tr className="text-[10.5px] font-semibold uppercase tracking-wide">
                {columns.map((c) => {
                  const active = sort.key === c.key;
                  const Icon = !active ? ArrowUpDown : sort.descending ? ArrowDown : ArrowUp;
                  return (
                    <th
                      key={c.key}
                      aria-sort={active ? (sort.descending ? "descending" : "ascending") : undefined}
                      className={cn("px-3 py-2.5 align-bottom", c.align === "right" ? "text-right" : "text-left")}
                    >
                      <button
                        type="button"
                        onClick={() => setSort({ key: c.key, descending: active && !sort.descending })}
                        className={cn("inline-flex items-center gap-1 uppercase tracking-wide hover:text-ink", active && "text-ink", c.align === "right" && "text-right")}
                      >
                        {c.label}
                        <Icon className={cn("size-3 shrink-0", !active && "opacity-40")} />
                      </button>
                    </th>
                  );
                })}
                {actions && <th className="sticky right-0 bg-canvas px-3 py-2.5 text-right align-bottom">Actions</th>}
              </tr>
            </thead>
            <tbody>
              {visible.map((row) => {
                const target = href?.(row);
                return (
                  <tr
                    key={rowKey(row)}
                    onClick={(event) => {
                      const element = event.target as HTMLElement;
                      if (target && event.currentTarget.contains(element) && !element.closest("a, button")) router.push(target);
                    }}
                    className={cn(
                      "group border-b border-line/70 bg-white transition-colors last:border-0 hover:bg-[#f5f8fb]",
                      target && "cursor-pointer",
                    )}
                  >
                    {columns.map((c, index) => {
                      const content = c.render ? c.render(row) : typeof c.value(row) === "number" ? num(c.value(row) as number) : c.value(row);
                      return (
                        <td
                          key={c.key}
                          className={cn("px-3 py-2.5", c.align === "right" && "whitespace-nowrap text-right tabular-nums", c.mono && "whitespace-nowrap font-mono text-[11.5px]")}
                        >
                          {index === 0 && target ? (
                            <Link href={target} className="font-semibold hover:text-copper-dark">
                              {content}
                            </Link>
                          ) : (
                            content
                          )}
                        </td>
                      );
                    })}
                    {actions && <td className="sticky right-0 whitespace-nowrap bg-white px-3 py-1.5 text-right transition-colors group-hover:bg-[#f5f8fb]">{actions(row)}</td>}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {footer && sorted.length > 0 && <div className="border-t border-line bg-canvas px-3 py-2.5 text-[13px]">{footer(sorted)}</div>}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-3 py-2 text-xs text-muted">
        <p aria-live="polite">
          {sorted.length === 0 ? "0 records" : `${(current - 1) * size + 1}–${(current - 1) * size + visible.length} of ${sorted.length} records`}
        </p>
        <div className="flex items-center gap-2">
          <Select
            label="Rows per page"
            className="h-8 text-xs"
            value={String(size)}
            options={["10", "25", "50"].map((value) => ({ value, label: `${value} rows` }))}
            onValueChange={(value) => {
              setSize(Number(value));
              setPage(1);
            }}
          />
          <Button variant="outline" size="icon" className="size-8" aria-label="Previous page" disabled={current === 1} onClick={() => setPage(current - 1)}>
            <ChevronLeft />
          </Button>
          <span className="tabular-nums">
            Page {current} of {pages}
          </span>
          <Button variant="outline" size="icon" className="size-8" aria-label="Next page" disabled={current === pages} onClick={() => setPage(current + 1)}>
            <ChevronRight />
          </Button>
        </div>
      </div>
    </Card>
  );
}

/* ---------- Layout pieces ---------- */

const KPI_ACCENTS = [
  { bar: "from-copper to-copper-light", wash: "from-copper/[0.06]", hover: "hover:border-copper-light/70 hover:shadow-[0_14px_28px_-14px_rgb(196_116_63_/_0.42)]" },
  { bar: "from-blue-700 to-sky-400", wash: "from-blue-600/[0.07]", hover: "hover:border-steel-light/70 hover:shadow-steel" },
  { bar: "from-amber to-[#fbbf24]", wash: "from-amber/[0.06]", hover: "hover:border-amber/60 hover:shadow-amber" },
  { bar: "from-success to-[#34d399]", wash: "from-success/[0.06]", hover: "hover:border-success/55 hover:shadow-success" },
] as const;

export function Kpis({ items }: { items: { label: string; value: React.ReactNode; hint?: string }[] }) {
  return (
    <dl className={cn("grid gap-3 sm:grid-cols-2 xl:grid-cols-4", items.length === 5 && "xl:grid-cols-5")}>
      {items.map((item, index) => {
        const accent = KPI_ACCENTS[index % KPI_ACCENTS.length];
        return (
          <Card
            key={item.label}
            style={{ animationDelay: `${index * 40}ms` }}
            className={cn(
              "group relative animate-rise overflow-hidden bg-linear-to-br to-white px-4 py-3.5 transition-all duration-200 hover:-translate-y-0.5",
              accent.wash,
              accent.hover,
            )}
          >
            <span className={cn("absolute inset-x-0 top-0 h-[3px] bg-linear-to-r opacity-80 group-hover:opacity-100", accent.bar)} />
            <dt className="text-xs font-medium text-muted">{item.label}</dt>
            <dd className="mt-1 text-2xl font-semibold tabular-nums tracking-tight text-charcoal">{item.value}</dd>
            {item.hint && <dd className="mt-0.5 text-[11px] text-muted">{item.hint}</dd>}
          </Card>
        );
      })}
    </dl>
  );
}

export function Facts({ items }: { items: [string, React.ReactNode][] }) {
  return (
    <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
      {items.map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="text-[10.5px] font-semibold uppercase tracking-wide text-muted">{label}</dt>
          <dd className="mt-0.5 break-words text-[13px]">{value || "—"}</dd>
        </div>
      ))}
    </dl>
  );
}

/** A plain table. Columns listed in `numeric` are right-aligned. */
export function Grid({ head, rows, numeric = [], empty = "No entries." }: { head: string[]; rows: React.ReactNode[][]; numeric?: number[]; empty?: string }) {
  if (rows.length === 0) return <p className="py-4 text-center text-[13px] text-muted">{empty}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-[13px]">
        <thead>
          <tr className="border-b border-line text-[10.5px] uppercase tracking-wide text-muted">
            {head.map((label, i) => (
              <th key={label} className={cn("px-2 py-2 align-bottom font-semibold first:pl-0", numeric.includes(i) ? "text-right" : "text-left")}>
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((cells, index) => (
            <tr key={index} className="border-b border-line/60 last:border-0">
              {cells.map((cell, i) => (
                <td key={i} className={cn("px-2 py-2 align-top first:pl-0", numeric.includes(i) && "whitespace-nowrap text-right tabular-nums")}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function History({ record }: { record: DocBase }) {
  return (
    <ol className="space-y-2 text-[13px]">
      {record.history.map((entry, index) => (
        <li key={index} className="flex justify-between gap-3">
          <span>
            {entry.action}
            {(entry.by ?? entry.actor?.name) && <span className="text-muted"> by {entry.by ?? entry.actor?.name}</span>}
          </span>
          <span className="shrink-0 text-xs text-muted">{formatDate(entry.at.slice(0, 10))}</span>
        </li>
      ))}
    </ol>
  );
}

export function NotFound({
  back,
  label,
  title = "Record not found",
  note = "It may have been removed or reset.",
}: {
  back: string;
  /** What the button does, e.g. "Back to purchase orders". */
  label: string;
  title?: string;
  note?: string;
}) {
  return (
    <Card className="mx-auto mt-8 max-w-lg p-8 text-center">
      <h1 className="text-lg font-semibold">{title}</h1>
      <p className="mt-1 text-sm text-muted">{note}</p>
      <Button asChild variant="outline" className="mt-5">
        <Link href={back}>{label}</Link>
      </Button>
    </Card>
  );
}

/* ---------- Form controls ---------- */

export const RequiredMark = () => (
  <span aria-hidden="true" title="Required" className="ml-0.5 text-critical-dark">
    *
  </span>
);

export function Field({
  label,
  hint,
  wide,
  required,
  children,
}: {
  label: string;
  hint?: React.ReactNode;
  wide?: boolean;
  required?: boolean;
  children: (id: string) => React.ReactNode;
}) {
  const id = useId();
  return (
    <div data-field={label} className={cn("min-w-0", wide && "sm:col-span-2 lg:col-span-3")}>
      <label htmlFor={id} className="mb-1.5 block text-[13px] font-medium">
        {label}
        {required && <RequiredMark />}
      </label>
      {children(id)}
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}

export const FormGrid = ({ children }: { children: React.ReactNode }) => <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{children}</div>;

export function TextField({
  label,
  value,
  onChange,
  type = "text",
  hint,
  wide,
  disabled,
  required,
  placeholder,
}: {
  label: string;
  value: string | number;
  onChange: (value: string) => void;
  type?: string;
  hint?: React.ReactNode;
  wide?: boolean;
  disabled?: boolean;
  required?: boolean;
  placeholder?: string;
}) {
  return (
    <Field label={label} hint={hint} wide={wide} required={required}>
      {(id) => <Input id={id} type={type} value={value} disabled={disabled} placeholder={placeholder} aria-required={required} onChange={(event) => onChange(event.target.value)} />}
    </Field>
  );
}

export function SelectField({
  label,
  value,
  onChange,
  options: list,
  hint,
  disabled,
  required,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  hint?: React.ReactNode;
  disabled?: boolean;
  required?: boolean;
}) {
  return (
    <Field label={label} hint={hint} required={required}>
      {(id) => <Select id={id} label={label} className="w-full" value={value} options={list} disabled={disabled} onValueChange={onChange} />}
    </Field>
  );
}

/** A compact number box for table cells. Holds the typed text so decimals can be entered. */
export function Cell({ label, value, onChange, className }: { label: string; value: string; onChange: (value: string) => void; className?: string }) {
  return <Input aria-label={label} inputMode="decimal" className={cn("h-8 min-w-20 text-right tabular-nums", className)} value={value} onChange={(event) => onChange(event.target.value)} />;
}

/** `""` and junk become NaN, which the rules reject with a message. */
export const toNumber = (text: string) => (text.trim() === "" ? Number.NaN : Number(text));

/** Asks who is approving, and a reason when one is needed. */
export function ApproveDialog({
  request,
  masters,
  onClose,
}: {
  request: { title: string; message: string; confirmLabel: string; askReason?: boolean; onConfirm: (approverId: string, reason: string) => void } | null;
  masters: MasterData;
  onClose: () => void;
}) {
  const [approverId, setApproverId] = useState("");
  const [reason, setReason] = useState("");
  const list = approvers(masters);
  return (
    <Dialog open={request !== null} onOpenChange={(open) => !open && onClose()}>
      {request && (
        <DialogContent>
          <DialogTitle className="pr-6 text-base font-semibold">{request.title}</DialogTitle>
          <DialogDescription className="mt-1.5 text-sm text-muted">{request.message}</DialogDescription>
          <div className="mt-4 space-y-3">
            <SelectField
              label={request.confirmLabel === "Reject" ? "Rejected by" : "Approved by"}
              required
              value={approverId}
              onChange={setApproverId}
              options={list.map((e) => ({ value: e.id, label: `${e.name} (${e.employeeType})` }))}
              hint="Production managers and administrators are listed."
            />
            {request.askReason && <TextField label="Reason for approving" value={reason} onChange={setReason} />}
          </div>
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                request.onConfirm(approverId, reason);
                onClose();
              }}
            >
              {request.confirmLabel}
            </Button>
          </div>
        </DialogContent>
      )}
    </Dialog>
  );
}
