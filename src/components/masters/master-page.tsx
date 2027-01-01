"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { usePermissions } from "@/auth/use-permissions";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Plus, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { moduleBySlug, recordPath } from "@/masters/config";
import type { ColumnDef, ModuleDef } from "@/masters/config/types";
import { recordsOf } from "@/masters/relations";
import { cn } from "@/lib/utils";
import type { AnyRecord, MasterData } from "@/types/masters";
import { MastersGate } from "./masters-gate";
import { PageHeader } from "./page-header";
import { RecordActions } from "./record-actions";
import { RecordForm, type FormMode } from "./record-form";
import { StatusBadge } from "./status-badge";

const ALL = "__all";
const PAGE_SIZES = ["10", "25", "50"];

function cellText(column: ColumnDef, record: AnyRecord, data: MasterData) {
  const value = column.value(record, data);
  return column.format ? column.format(value) : String(value);
}

function ModuleView({ module, data }: { module: ModuleDef; data: MasterData }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [sort, setSort] = useState<{ key: string; descending: boolean }>({ key: "code", descending: false });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [form, setForm] = useState<FormMode | null>(null);
  const { can } = usePermissions();

  const records = recordsOf(data, module.key);
  const term = query.trim().toLowerCase();
  const matching = records.filter(
    (record) =>
      module.filters.every((filter) => !filters[filter.key] || filter.value(record) === filters[filter.key]) &&
      (!term ||
        [...module.columns.map((column) => cellText(column, record, data)), module.searchText?.(record) ?? ""]
          .join(" ")
          .toLowerCase()
          .includes(term)),
  );

  const sortColumn = module.columns.find((column) => column.key === sort.key);
  const sortValue = (record: AnyRecord) => (sortColumn ? sortColumn.value(record, data) : record.status);
  const sorted = matching.toSorted((a, b) => {
    const left = sortValue(a);
    const right = sortValue(b);
    const order =
      typeof left === "number" && typeof right === "number"
        ? left - right
        : String(left).localeCompare(String(right), "en", { numeric: true });
    return sort.descending ? -order : order;
  });

  const pageCount = Math.max(Math.ceil(sorted.length / pageSize), 1);
  const current = Math.min(page, pageCount);
  const rows = sorted.slice((current - 1) * pageSize, current * pageSize);
  const filtered = Boolean(term) || Object.values(filters).some(Boolean);

  const clear = () => {
    setQuery("");
    setFilters({});
    setPage(1);
  };

  const sortButton = (key: string, label: string, align?: "right") => {
    const active = sort.key === key;
    const Icon = !active ? ArrowUpDown : sort.descending ? ArrowDown : ArrowUp;
    return (
      <th
        key={key}
        aria-sort={active ? (sort.descending ? "descending" : "ascending") : undefined}
        className={cn("px-3 py-2.5", align === "right" ? "text-right" : "text-left")}
      >
        <button
          type="button"
          onClick={() => setSort({ key, descending: active && !sort.descending })}
          className={cn("inline-flex items-center gap-1 uppercase tracking-wide hover:text-ink", active && "text-ink")}
        >
          {label}
          <Icon className={cn("size-3", !active && "opacity-40")} />
        </button>
      </th>
    );
  };

  const addButton = can(`master.${module.key}`, "create") ? (
    <Button onClick={() => setForm({ type: "create" })}>
      <Plus /> Add {module.singular}
    </Button>
  ) : null;

  return (
    <div className="space-y-4">
      <PageHeader icon={module.icon} eyebrow="Master Management" title={module.title} description={module.description} actions={addButton} />

      <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {module.summary(data).map((item) => (
          <Card key={item.label} className="px-4 py-3">
            <dt className="text-xs font-medium text-muted">{item.label}</dt>
            <dd className="text-2xl font-semibold tabular-nums tracking-tight text-charcoal">{item.value}</dd>
          </Card>
        ))}
      </dl>

      <Card className="min-w-0 overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-3">
          <div className="relative min-w-56 flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
            <Input
              type="search"
              aria-label={`Search ${module.title}`}
              placeholder="Search by name or code…"
              className="pl-9"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setPage(1);
              }}
            />
          </div>
          {module.filters.map((filter) => (
            <Select
              key={filter.key}
              label={`Filter by ${filter.label}`}
              className="min-w-36 max-w-60"
              value={filters[filter.key] ?? ALL}
              options={[{ value: ALL, label: `${filter.label}: All` }, ...filter.options(data)]}
              onValueChange={(value) => {
                setFilters((existing) => ({ ...existing, [filter.key]: value === ALL ? "" : value }));
                setPage(1);
              }}
            />
          ))}
          {filtered && (
            <Button variant="ghost" size="sm" onClick={clear}>
              <X /> Clear
            </Button>
          )}
        </div>

        {rows.length === 0 ? (
          <div className="flex flex-col items-center gap-3 px-4 py-14 text-center">
            <p className="text-sm text-muted">
              {records.length === 0 ? `No ${module.singular.toLowerCase()} records have been added yet.` : "No records match your search and filters."}
            </p>
            {records.length === 0 ? (
              addButton
            ) : (
              <Button variant="outline" size="sm" onClick={clear}>
                Clear search and filters
              </Button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead className="border-b border-line bg-canvas text-muted">
                <tr className="whitespace-nowrap text-[10.5px] font-semibold uppercase tracking-wide">
                  {module.columns.map((column) => sortButton(column.key, column.label, column.align))}
                  {sortButton("status", "Status")}
                  <th className="sticky right-0 bg-canvas px-3 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((record) => (
                  <tr
                    key={record.id}
                    onClick={(event) => {
                      // Clicks on the menu and its dialogs bubble here through React's tree; ignore them.
                      const target = event.target as HTMLElement;
                      if (event.currentTarget.contains(target) && !target.closest("a, button")) router.push(recordPath(module, record.id));
                    }}
                    className="group cursor-pointer border-b border-line/70 transition-colors last:border-0 hover:bg-canvas/70"
                  >
                    {module.columns.map((column) => (
                      <td
                        key={column.key}
                        className={cn(
                          "px-3 py-2.5",
                          column.align === "right" && "text-right tabular-nums",
                          column.mono && "whitespace-nowrap font-mono text-[11.5px] text-muted",
                        )}
                      >
                        {column.key === "name" ? (
                          <Link href={recordPath(module, record.id)} className="font-semibold hover:text-copper-dark">
                            {record.name}
                          </Link>
                        ) : (
                          cellText(column, record, data)
                        )}
                      </td>
                    ))}
                    <td className="px-3 py-2.5">
                      <StatusBadge status={record.status} />
                    </td>
                    <td className="sticky right-0 bg-white px-3 py-1.5 text-right group-hover:bg-canvas">
                      <RecordActions
                        module={module}
                        data={data}
                        record={record}
                        onEdit={() => setForm({ type: "edit", record })}
                        onDuplicate={() => setForm({ type: "duplicate", record })}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-3 py-2 text-xs text-muted">
          <p aria-live="polite">
            {sorted.length === 0 ? "0 records" : `${(current - 1) * pageSize + 1}–${(current - 1) * pageSize + rows.length} of ${sorted.length} records`}
          </p>
          <div className="flex items-center gap-2">
            <Select
              label="Rows per page"
              className="h-8 text-xs"
              value={String(pageSize)}
              options={PAGE_SIZES.map((size) => ({ value: size, label: `${size} rows` }))}
              onValueChange={(value) => {
                setPageSize(Number(value));
                setPage(1);
              }}
            />
            <Button variant="outline" size="icon" className="size-8" aria-label="Previous page" disabled={current === 1} onClick={() => setPage(current - 1)}>
              <ChevronLeft />
            </Button>
            <span className="tabular-nums">
              Page {current} of {pageCount}
            </span>
            <Button variant="outline" size="icon" className="size-8" aria-label="Next page" disabled={current === pageCount} onClick={() => setPage(current + 1)}>
              <ChevronRight />
            </Button>
          </div>
        </div>
      </Card>

      <RecordForm module={module} data={data} mode={form} onClose={() => setForm(null)} />
    </div>
  );
}

export function MasterPage({ slug }: { slug: string }) {
  const moduleDef = moduleBySlug(slug)!;
  // Keyed so search, filters and paging reset when moving between masters.
  return <MastersGate>{(data) => <ModuleView key={slug} module={moduleDef} data={data} />}</MastersGate>;
}
