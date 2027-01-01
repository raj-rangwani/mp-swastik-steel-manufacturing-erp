"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  ArrowRight,
  CalendarCheck2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  Columns3,
  Download,
  Eye,
  Factory,
  LayoutGrid,
  Package,
  PackageCheck,
  Plus,
  Printer,
  RotateCcw,
  ScrollText,
  Search,
  Table2,
  Truck,
  Warehouse,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { downloadCsv } from "@/lib/csv";
import { addDays, toBusinessDate } from "@/lib/date";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { finishedKey, finishedStock, finishedSummary, RECENT_DAYS, type FinishedRow } from "@/operations/finished-goods";
import { isOpen, qcPosition, workOrderStatus } from "@/operations/manufacturing";
import { failedChecks } from "@/operations/quality";
import type { FinishedMovement } from "@/types/quality";
import { nameIn, num, options, placeName, StatusPill, type Erp } from "@/components/ops/kit";
import { printPath, qualityPath } from "@/components/manufacturing/quality";
import { workOrderPath } from "@/components/manufacturing/common";
import {
  buildSpecTags,
  RowActionsMenu,
  StockEmptyState,
  StockKpiCard,
  StockSortHeader,
  UnitTotals,
} from "./shared";

const ALL = "__all";

const FINISHED_TYPE_LABELS: Record<FinishedMovement["type"], string> = {
  qc_receipt: "Received from QC",
  dispatch: "Dispatch",
};

type QcState = "passed" | "rework" | "issues" | "pending";

const QC_META: Record<QcState, { label: string; status: string }> = {
  passed: { label: "Passed", status: "pass" },
  rework: { label: "Rework Logged", status: "rework" },
  issues: { label: "Checks Noted", status: "partially_accepted" },
  pending: { label: "Inspected", status: "approved" },
};

type EnrichedFinished = FinishedRow & {
  categoryId: string;
  categoryName: string;
  specTags: string[];
  specSearch: string;
  producedOn: string;
  warehouseLabel: string;
  availability: "available" | "depleted";
  qcState: QcState;
  latestInspectionId: string;
  failedCount: number;
};

type SortKey = "code" | "name" | "wo" | "qty" | "unit" | "warehouse" | "date" | "qc";

/* ====================== Centered Floating Product Details Modal ====================== */

function FinishedDetailsModal({
  erp: { data, masters },
  row,
  onClose,
  onShowHistory,
}: {
  erp: Erp;
  row: EnrichedFinished;
  onClose: () => void;
  onShowHistory: (productId: string) => void;
}) {
  const [tab, setTab] = useState<"overview" | "inspections" | "history">("overview");
  const order = data.workOrders.find((o) => o.id === row.workOrderId);
  const product = masters.products.find((p) => p.id === row.productId);
  const inspections = data.inspections
    .filter((i) => i.workOrderId === row.workOrderId)
    .toSorted((a, b) => b.round - a.round);
  const movements = data.finishedMovements
    .filter((m) => finishedKey(m) === row.key)
    .toSorted((a, b) => b.seq - a.seq);

  const specs = order?.specs;
  const specFacts: { label: string; value: string }[] = [
    {
      label: "Size",
      value:
        specs?.width && specs?.height
          ? `${specs.width} × ${specs.height} mm`
          : product?.width && product?.height
            ? `${product.width} × ${product.height} mm`
            : "",
    },
    { label: "Thickness", value: specs?.thickness ? `${specs.thickness} mm` : product?.thickness ? `${product.thickness} mm` : "" },
    { label: "Fire Rating", value: specs?.fireRating || product?.fireRating || "" },
    { label: "Finish", value: specs?.finish || product?.finish || "" },
    { label: "Grade", value: specs?.grade || product?.sheetGauge || "" },
    { label: "Type", value: specs?.leafType || product?.doorType || "" },
  ].filter((item) => Boolean(item.value));

  const latestInspection = inspections[0];

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[86vh] w-[calc(100%-2rem)] max-w-xl flex-col overflow-hidden rounded-2xl border border-line/85 bg-white p-0 shadow-[0_24px_60px_-16px_rgb(19_29_38_/_0.35)]">
        {/* Header */}
        <div className="relative shrink-0 overflow-hidden border-b border-line bg-linear-to-br from-canvas/80 via-white to-white px-5 py-4 pr-12">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-linear-to-r from-copper via-copper-light to-steel"
          />
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md bg-canvas px-2 py-0.5 font-mono text-[11px] font-bold text-charcoal ring-1 ring-line/80">
              {row.productCode}
            </span>
            <StatusPill status={row.availability} />
            <StatusPill status={QC_META[row.qcState].status} />
          </div>
          <DialogTitle className="mt-1.5 text-lg font-bold tracking-tight text-charcoal">
            {row.productName}
          </DialogTitle>
          <DialogDescription className="text-[13px] text-muted">
            {row.categoryName} · {row.warehouseLabel}
          </DialogDescription>

          {/* Compact tabs */}
          <div className="mt-3 inline-flex rounded-lg border border-line bg-canvas/75 p-0.5 text-xs">
            {(
              [
                ["overview", "Overview"],
                ["inspections", `Inspections (${inspections.length})`],
                ["history", `History (${movements.length})`],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={cn(
                  "rounded-md px-3 py-1 font-semibold transition-colors",
                  tab === id ? "bg-white text-charcoal shadow-xs" : "text-muted hover:text-charcoal",
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {tab === "overview" && (
            <div className="space-y-4">
              {/* Hero quantity strip */}
              <div className="flex flex-wrap items-end justify-between gap-4 rounded-xl border border-line/80 bg-linear-to-br from-canvas/70 via-canvas/35 to-white p-4">
                <div>
                  <p className="text-[10.5px] font-semibold uppercase tracking-wider text-muted">Available Quantity</p>
                  <p className="mt-0.5 text-2xl font-bold leading-none tabular-nums text-charcoal">
                    {num(row.quantity)}{" "}
                    <span className="text-sm font-semibold uppercase text-muted">{row.unit}</span>
                  </p>
                  <p className="mt-1.5 text-xs text-muted">
                    Produced {formatDate(row.producedOn)} · Received {formatDate(row.receivedDate)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[10.5px] font-semibold uppercase tracking-wider text-muted">Work Order</p>
                  <Link
                    href={workOrderPath(row.workOrderId)}
                    className="mt-1 inline-block rounded-md bg-white px-2.5 py-1 font-mono text-xs font-bold text-copper-dark ring-1 ring-line transition-colors hover:border-copper/40 hover:bg-copper/10"
                  >
                    {row.workOrderNumber}
                  </Link>
                </div>
              </div>

              {/* Compact info rows */}
              <div className="divide-y divide-line/70 rounded-xl border border-line/80 bg-white">
                {specFacts.length > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs">
                    <span className="font-semibold text-muted">Specifications</span>
                    <div className="flex flex-wrap justify-end gap-1.5">
                      {specFacts.map((fact) => (
                        <span
                          key={fact.label}
                          className="rounded-md bg-canvas px-2 py-0.5 text-[11.5px] font-medium text-charcoal ring-1 ring-line/70"
                        >
                          <span className="text-muted">{fact.label}:</span> {fact.value}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {latestInspection && (
                  <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-muted">
                      <ClipboardCheck className="size-3.5" /> Latest QC
                    </span>
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <span className="font-mono font-bold text-charcoal">{latestInspection.number}</span>
                      <span className="text-muted">({formatDate(latestInspection.date)})</span>
                      <Button asChild variant="outline" size="sm" className="h-7 px-2 text-[11px]">
                        <Link href={printPath("inspection", latestInspection.id)}>
                          <Printer className="size-3" /> Report
                        </Link>
                      </Button>
                      {latestInspection.receiptNumber && (
                        <Button asChild variant="outline" size="sm" className="h-7 px-2 font-mono text-[11px]">
                          <Link href={printPath("receipt", latestInspection.id)}>{latestInspection.receiptNumber}</Link>
                        </Button>
                      )}
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-muted">
                    <Warehouse className="size-3.5" /> Storage
                  </span>
                  <span className="font-semibold text-charcoal">{row.warehouseLabel}</span>
                </div>
              </div>
            </div>
          )}

          {tab === "inspections" &&
            (inspections.length === 0 ? (
              <p className="rounded-xl border border-dashed border-line bg-canvas/40 px-4 py-6 text-center text-[13px] text-muted">
                No inspection entries linked to this work order.
              </p>
            ) : (
              <div className="divide-y divide-line/70 overflow-hidden rounded-xl border border-line/80 bg-white">
                {inspections.map((ins) => {
                  const failed = failedChecks(ins.checks).length;
                  return (
                    <div key={ins.id} className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-3 text-[12.5px]">
                      <div className="min-w-0">
                        <p className="flex flex-wrap items-center gap-2 font-semibold text-charcoal">
                          <span className="font-mono text-xs">{ins.number}</span>
                          <span className="text-xs font-normal text-muted">{formatDate(ins.date)}</span>
                          <span
                            className={cn(
                              "rounded-full px-2 py-0.5 text-[10.5px] font-semibold",
                              failed > 0 ? "bg-amber/15 text-[#945200]" : "bg-success/12 text-[#047857]",
                            )}
                          >
                            {failed > 0 ? `${failed} failed check${failed === 1 ? "" : "s"}` : "All passed"}
                          </span>
                        </p>
                        <p className="mt-0.5 text-xs text-muted">
                          Accepted <strong className="text-[#047857]">{ins.accepted}</strong>
                          {ins.rework > 0 && (
                            <>
                              {" "}
                              · Rework <strong className="text-[#a35a00]">{ins.rework}</strong>
                            </>
                          )}
                          {ins.rejected > 0 && (
                            <>
                              {" "}
                              · Rejected <strong className="text-critical-dark">{ins.rejected}</strong>
                            </>
                          )}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Button asChild variant="outline" size="sm" className="h-7 px-2 text-xs">
                          <Link href={printPath("inspection", ins.id)}>
                            <Printer className="size-3" /> Report
                          </Link>
                        </Button>
                        {ins.receiptNumber && (
                          <Button asChild variant="outline" size="sm" className="h-7 px-2 font-mono text-[11px]">
                            <Link href={printPath("receipt", ins.id)}>{ins.receiptNumber}</Link>
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ))}

          {tab === "history" &&
            (movements.length === 0 ? (
              <p className="rounded-xl border border-dashed border-line bg-canvas/40 px-4 py-6 text-center text-[13px] text-muted">
                No stock movements recorded yet.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-line/80 bg-white">
                <table className="w-full text-[12.5px]">
                  <thead className="border-b border-line bg-canvas/70 text-[10px] font-semibold uppercase tracking-wider text-muted">
                    <tr>
                      <th className="px-3 py-2 text-left">Date</th>
                      <th className="px-3 py-2 text-left">Entry</th>
                      <th className="px-3 py-2 text-left">Movement</th>
                      <th className="px-3 py-2 text-right">Qty</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line/60">
                    {movements.map((m) => (
                      <tr key={m.id}>
                        <td className="whitespace-nowrap px-3 py-2 text-muted">{formatDate(m.date)}</td>
                        <td className="whitespace-nowrap px-3 py-2 font-mono text-[11.5px] font-semibold text-charcoal">
                          {m.number}
                        </td>
                        <td className="px-3 py-2 text-charcoal">{FINISHED_TYPE_LABELS[m.type]}</td>
                        <td
                          className={cn(
                            "whitespace-nowrap px-3 py-2 text-right font-semibold tabular-nums",
                            m.quantity > 0 ? "text-[#047857]" : "text-critical-dark",
                          )}
                        >
                          {m.quantity > 0 ? "+" : ""}
                          {num(m.quantity)} {m.unit}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
        </div>

        {/* Footer */}
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-line bg-canvas/60 px-5 py-3">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              onClose();
              onShowHistory(row.productId);
            }}
          >
            <ScrollText /> Full history
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href={qualityPath(row.workOrderId)}>
              <ClipboardCheck /> Quality inspection
            </Link>
          </Button>
          <Button asChild size="sm">
            <Link href={workOrderPath(row.workOrderId)}>
              <ClipboardList /> View work order
            </Link>
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/* ====================== Main View ====================== */

export function FinishedProductsView({ erp }: { erp: Erp }) {
  const { data, masters } = erp;
  const router = useRouter();
  const today = toBusinessDate(new Date());

  const [subView, setSubView] = useState<"stock" | "history">("stock");
  const [layout, setLayout] = useState<"table" | "cards">("table");
  const [query, setQuery] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [warehouseId, setWarehouseId] = useState("");
  const [availabilityFilter, setAvailabilityFilter] = useState("");
  const [qcFilter, setQcFilter] = useState("");
  const [historyProductId, setHistoryProductId] = useState("");
  const [sort, setSort] = useState<{ key: SortKey; descending: boolean }>({ key: "date", descending: true });
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  const [selectedKey, setSelectedKey] = useState("");

  const rows: EnrichedFinished[] = useMemo(() => {
    return finishedStock(data).map((row) => {
      const order = data.workOrders.find((o) => o.id === row.workOrderId);
      const product = masters.products.find((p) => p.id === row.productId);
      const catId = product?.categoryId ?? "";
      const inspections = data.inspections
        .filter((i) => i.workOrderId === row.workOrderId)
        .toSorted((a, b) => b.round - a.round);
      const latest = inspections[0];
      const failedCount = latest ? failedChecks(latest.checks).length : 0;
      const qcState: QcState = !latest
        ? "pending"
        : latest.rework > 0
          ? "rework"
          : failedCount > 0
            ? "issues"
            : "passed";
      const tags = buildSpecTags(order?.specs, product);
      return {
        ...row,
        categoryId: catId,
        categoryName: nameIn(masters.categories, catId),
        specTags: tags,
        specSearch: tags.join(" "),
        producedOn: order?.entries.at(-1)?.date ?? row.receivedDate,
        warehouseLabel: placeName(masters, row.warehouseId, row.locationId),
        availability: row.quantity > 0 ? "available" : "depleted",
        qcState,
        latestInspectionId: latest?.id ?? "",
        failedCount,
      };
    });
  }, [data, masters]);

  // Real incoming pipeline from Manufacturing
  const incoming = useMemo(() => {
    const activeOrders = data.workOrders.filter((o) => isOpen(workOrderStatus(data, o)));
    const readyForQcOrders = data.workOrders.filter((o) => !o.cancelled && qcPosition(data, o).awaiting > 0);
    const awaitingUnits = readyForQcOrders.reduce((total, o) => total + qcPosition(data, o).awaiting, 0);
    return {
      activeCount: activeOrders.length,
      readyForQcCount: readyForQcOrders.length,
      awaitingUnits,
    };
  }, [data]);

  const heldRows = useMemo(() => rows.filter((r) => r.quantity > 0), [rows]);
  const summary = useMemo(() => finishedSummary(data, today), [data, today]);
  const since = useMemo(() => addDays(today, -(RECENT_DAYS - 1)), [today]);
  const recentMovements = useMemo(
    () => data.finishedMovements.filter((m) => m.type === "qc_receipt" && m.date >= since),
    [data.finishedMovements, since],
  );

  const productCategories = useMemo(
    () => masters.categories.filter((c) => c.categoryType === "product" && rows.some((r) => r.categoryId === c.id)),
    [masters.categories, rows],
  );
  const usedWarehouses = useMemo(
    () => masters.warehouses.filter((w) => data.finishedMovements.some((m) => m.warehouseId === w.id)),
    [masters.warehouses, data.finishedMovements],
  );

  const term = query.trim().toLowerCase();
  const filtered = rows.filter((r) => {
    if (categoryId && r.categoryId !== categoryId) return false;
    if (warehouseId && r.warehouseId !== warehouseId) return false;
    if (availabilityFilter && r.availability !== availabilityFilter) return false;
    if (qcFilter && r.qcState !== qcFilter) return false;
    if (!term) return true;
    return `${r.productCode} ${r.productName} ${r.categoryName} ${r.specSearch} ${r.workOrderNumber} ${r.warehouseLabel}`
      .toLowerCase()
      .includes(term);
  });

  const sorted = useMemo(() => {
    const getVal = (r: EnrichedFinished): string | number => {
      switch (sort.key) {
        case "code":
          return r.productCode;
        case "name":
          return r.productName;
        case "wo":
          return r.workOrderNumber;
        case "qty":
          return r.quantity;
        case "unit":
          return r.unit;
        case "warehouse":
          return r.warehouseLabel;
        case "date":
          return r.producedOn;
        case "qc":
          return QC_META[r.qcState].label;
      }
    };
    return filtered.toSorted((a, b) => {
      const l = getVal(a);
      const r = getVal(b);
      const cmp =
        typeof l === "number" && typeof r === "number"
          ? l - r
          : String(l).localeCompare(String(r), "en", { numeric: true });
      return sort.descending ? -cmp : cmp;
    });
  }, [filtered, sort]);

  const pages = Math.max(Math.ceil(sorted.length / size), 1);
  const current = Math.min(page, pages);
  const visible = sorted.slice((current - 1) * size, current * size);
  const hasFilters = Boolean(query.trim() || categoryId || warehouseId || availabilityFilter || qcFilter);

  const resetFilters = () => {
    setQuery("");
    setCategoryId("");
    setWarehouseId("");
    setAvailabilityFilter("");
    setQcFilter("");
    setPage(1);
  };

  const toggleSort = (key: SortKey) =>
    setSort((prev) => ({ key, descending: prev.key === key ? !prev.descending : false }));

  const exportCsv = () => {
    downloadCsv(
      `finished-goods-${today}.csv`,
      ["Product Code", "Product Name", "Category", "Specifications", "Work Order", "Available Qty", "Unit", "Warehouse", "Production Date", "QC Status"],
      sorted.map((r) => [
        r.productCode,
        r.productName,
        r.categoryName,
        r.specTags.join(" | "),
        r.workOrderNumber,
        r.quantity,
        r.unit,
        r.warehouseLabel,
        r.producedOn,
        QC_META[r.qcState].label,
      ]),
    );
  };

  const historyRows = useMemo(() => {
    return data.finishedMovements
      .filter((m) => (!historyProductId || m.productId === historyProductId) && (!warehouseId || m.warehouseId === warehouseId))
      .filter((m) => {
        if (!term) return true;
        return `${m.number} ${m.productCode} ${m.productName} ${m.workOrderNumber} ${m.sourceNumber}`
          .toLowerCase()
          .includes(term);
      })
      .toSorted((a, b) => b.seq - a.seq);
  }, [data.finishedMovements, historyProductId, warehouseId, term]);

  const selectedRow = rows.find((r) => r.key === selectedKey);
  const hasData = rows.length > 0 || data.finishedMovements.length > 0;

  return (
    <div className="space-y-4">
      {/* 4 Unit-safe KPI cards */}
      <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StockKpiCard
          label="Total Product Types"
          value={num(summary.productTypes)}
          hint={summary.productTypes > 0 ? "Unique products in stock" : "Awaiting QC-approved production"}
          icon={Package}
          tone="steel"
          active={!availabilityFilter}
          onClick={() => {
            setAvailabilityFilter("");
            setPage(1);
          }}
          delayMs={0}
        />
        <StockKpiCard
          label="Total Finished Units"
          value={<UnitTotals items={heldRows} emptyLabel="0" />}
          hint="Accepted & stored in warehouse"
          icon={PackageCheck}
          tone="copper"
          delayMs={45}
        />
        <StockKpiCard
          label="Available for Dispatch"
          value={<UnitTotals items={heldRows} emptyLabel="0" />}
          hint="Ready & unreserved"
          icon={Truck}
          tone="success"
          active={availabilityFilter === "available"}
          onClick={() => {
            setAvailabilityFilter((prev) => (prev === "available" ? "" : "available"));
            setPage(1);
          }}
          delayMs={90}
        />
        <StockKpiCard
          label="Recently Manufactured"
          value={<UnitTotals items={recentMovements} emptyLabel="0" />}
          hint={`Accepted in last ${RECENT_DAYS} days`}
          icon={CalendarCheck2}
          tone="amber"
          delayMs={135}
        />
      </dl>

      {/* Live incoming production strip (always shows real upstream status!) */}
      {(incoming.activeCount > 0 || incoming.readyForQcCount > 0) && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line/85 bg-linear-to-r from-white via-canvas/55 to-white px-4 py-3 shadow-card">
          <div className="flex flex-wrap items-center gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-copper/12 text-copper-dark ring-1 ring-copper/20">
              <Factory className="size-4" />
            </span>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px]">
              <span className="font-semibold text-charcoal">Coming from Production</span>
              <Link
                href="/manufacturing/board"
                className="inline-flex items-center gap-1.5 rounded-full bg-steel/10 px-2.5 py-0.5 text-xs font-semibold text-steel ring-1 ring-steel/20 transition-colors hover:bg-steel/15"
              >
                <span className="tabular-nums">{num(incoming.activeCount)}</span> In Production
              </Link>
              {incoming.readyForQcCount > 0 && (
                <Link
                  href="/manufacturing"
                  className="inline-flex items-center gap-1.5 rounded-full bg-amber/12 px-2.5 py-0.5 text-xs font-semibold text-[#a35a00] ring-1 ring-amber/30 transition-colors hover:bg-amber/20"
                >
                  <span className="size-1.5 animate-pulse-soft rounded-full bg-amber" />
                  <span className="tabular-nums">{num(incoming.awaitingUnits)}</span> unit
                  {incoming.awaitingUnits === 1 ? "" : "s"} awaiting QC
                </Link>
              )}
            </div>
          </div>
          <Link
            href={incoming.readyForQcCount > 0 ? "/manufacturing" : "/manufacturing/board"}
            className="inline-flex items-center gap-1 text-xs font-semibold text-copper-dark hover:underline"
          >
            {incoming.readyForQcCount > 0 ? "Open QC queue" : "Open Production Board"}
            <ArrowRight className="size-3.5" />
          </Link>
        </div>
      )}

      {/* Main content card */}
      <Card className="min-w-0 overflow-hidden">
        {/* Top bar: sub-view tabs + layout toggle + CSV export */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-line bg-white px-4 py-3">
          <div className="inline-flex rounded-xl border border-line bg-canvas/70 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => {
                setSubView("stock");
                setHistoryProductId("");
              }}
              className={cn(
                "rounded-lg px-3 py-1.5 font-semibold transition-all",
                subView === "stock" ? "bg-white text-charcoal shadow-xs" : "text-muted hover:text-charcoal",
              )}
            >
              Products ({num(rows.length)})
            </button>
            <button
              type="button"
              onClick={() => setSubView("history")}
              className={cn(
                "rounded-lg px-3 py-1.5 font-semibold transition-all",
                subView === "history" ? "bg-white text-charcoal shadow-xs" : "text-muted hover:text-charcoal",
              )}
            >
              Movement History ({num(data.finishedMovements.length)})
            </button>
          </div>

          {hasData && (
            <div className="flex items-center gap-2">
              {subView === "stock" && rows.length > 0 && (
                <div className="hidden rounded-lg border border-line bg-canvas/70 p-0.5 sm:inline-flex">
                  <button
                    type="button"
                    aria-label="Table view"
                    onClick={() => setLayout("table")}
                    className={cn(
                      "grid size-7 place-items-center rounded-md transition-colors",
                      layout === "table" ? "bg-white text-charcoal shadow-xs" : "text-muted hover:text-charcoal",
                    )}
                  >
                    <Table2 className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Card view"
                    onClick={() => setLayout("cards")}
                    className={cn(
                      "grid size-7 place-items-center rounded-md transition-colors",
                      layout === "cards" ? "bg-white text-charcoal shadow-xs" : "text-muted hover:text-charcoal",
                    )}
                  >
                    <LayoutGrid className="size-3.5" />
                  </button>
                </div>
              )}
              {subView === "stock" && sorted.length > 0 && (
                <Button variant="outline" size="sm" className="h-8 text-xs" onClick={exportCsv}>
                  <Download className="size-3.5" /> Export CSV
                </Button>
              )}
            </div>
          )}
        </div>

        {/* Search & filters row (only shown when records exist so empty state stays super clean!) */}
        {hasData && (
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-line bg-canvas/35 px-4 py-2.5">
            <div className="relative w-full min-w-56 sm:max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
              <Input
                type="search"
                aria-label="Search finished products"
                placeholder={
                  subView === "stock"
                    ? "Search product code, name, spec or work order…"
                    : "Search entry, product or work order…"
                }
                className="bg-white pl-9"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
              />
            </div>

            <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
              {subView === "stock" ? (
                <>
                  {productCategories.length > 1 && (
                    <Select
                      label="Filter by product category"
                      className="min-w-36 bg-white"
                      value={categoryId || ALL}
                      options={[{ value: ALL, label: "Category: All" }, ...options(productCategories)]}
                      onValueChange={(v) => {
                        setCategoryId(v === ALL ? "" : v);
                        setPage(1);
                      }}
                    />
                  )}
                  {usedWarehouses.length > 1 && (
                    <Select
                      label="Filter by warehouse"
                      className="min-w-36 bg-white"
                      value={warehouseId || ALL}
                      options={[{ value: ALL, label: "Warehouse: All" }, ...options(usedWarehouses)]}
                      onValueChange={(v) => {
                        setWarehouseId(v === ALL ? "" : v);
                        setPage(1);
                      }}
                    />
                  )}
                  <Select
                    label="Filter by availability"
                    className="min-w-36 bg-white"
                    value={availabilityFilter || ALL}
                    options={[
                      { value: ALL, label: "Availability: All" },
                      { value: "available", label: "Available" },
                      { value: "depleted", label: "Depleted" },
                    ]}
                    onValueChange={(v) => {
                      setAvailabilityFilter(v === ALL ? "" : v);
                      setPage(1);
                    }}
                  />
                  <Select
                    label="Filter by QC status"
                    className="min-w-32 bg-white"
                    value={qcFilter || ALL}
                    options={[
                      { value: ALL, label: "QC: All" },
                      { value: "passed", label: "Passed" },
                      { value: "rework", label: "Rework Logged" },
                      { value: "issues", label: "Checks Noted" },
                    ]}
                    onValueChange={(v) => {
                      setQcFilter(v === ALL ? "" : v);
                      setPage(1);
                    }}
                  />
                  {hasFilters && (
                    <Button variant="ghost" size="sm" onClick={resetFilters}>
                      <RotateCcw className="size-3.5" /> Reset
                    </Button>
                  )}
                </>
              ) : (
                <>
                  {usedWarehouses.length > 1 && (
                    <Select
                      label="Filter history by warehouse"
                      className="min-w-36 bg-white"
                      value={warehouseId || ALL}
                      options={[{ value: ALL, label: "Warehouse: All" }, ...options(usedWarehouses)]}
                      onValueChange={(v) => setWarehouseId(v === ALL ? "" : v)}
                    />
                  )}
                  {(historyProductId || warehouseId || query.trim()) && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setHistoryProductId("");
                        setWarehouseId("");
                        setQuery("");
                      }}
                    >
                      <RotateCcw className="size-3.5" /> Reset
                    </Button>
                  )}
                </>
              )}
            </div>
          </div>
        )}

        {/* Body */}
        {subView === "stock" ? (
          rows.length === 0 ? (
            /* Rich visual guided empty state */
            <div className="px-6 py-12 text-center">
              <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-linear-to-br from-copper/15 to-copper/5 text-copper-dark ring-1 ring-copper/25 shadow-[0_8px_20px_-10px_rgb(196_116_63_/_0.45)]">
                <PackageCheck className="size-6" />
              </span>
              <h3 className="mt-4 text-base font-bold tracking-tight text-charcoal">
                No finished products in stock yet
              </h3>
              <p className="mx-auto mt-1 max-w-md text-[13px] text-muted">
                Completed doors and shutters appear here automatically after quality inspection approves them.
              </p>

              {/* 3-step visual workflow */}
              <ol className="mx-auto mt-6 grid max-w-2xl gap-2.5 sm:grid-cols-3">
                {[
                  { icon: ClipboardList, title: "1. Work Order", desc: "Plan & run door production" },
                  { icon: ClipboardCheck, title: "2. Quality Check", desc: "Inspect & accept finished units" },
                  { icon: Truck, title: "3. Ready Stock", desc: "Stored here for dispatch" },
                ].map((step) => {
                  const Icon = step.icon;
                  return (
                    <li
                      key={step.title}
                      className="flex flex-col items-center rounded-xl border border-line/80 bg-canvas/45 px-3 py-3 text-center"
                    >
                      <span className="grid size-8 place-items-center rounded-lg bg-white text-steel ring-1 ring-line/80">
                        <Icon className="size-4" />
                      </span>
                      <p className="mt-2 text-xs font-bold text-charcoal">{step.title}</p>
                      <p className="mt-0.5 text-[11px] text-muted">{step.desc}</p>
                    </li>
                  );
                })}
              </ol>

              {/* Actionable buttons */}
              <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
                <Button asChild size="sm">
                  <Link href="/manufacturing/work-orders?new=">
                    <Plus className="size-4" /> Create Work Order
                  </Link>
                </Button>
                <Button asChild variant="outline" size="sm">
                  <Link href="/manufacturing/board">
                    <Columns3 className="size-4" /> Production Board
                  </Link>
                </Button>
                <Button asChild variant="ghost" size="sm">
                  <Link href="/manufacturing/work-orders">
                    <ClipboardList className="size-4" /> View Work Orders
                  </Link>
                </Button>
              </div>
            </div>
          ) : visible.length === 0 ? (
            <StockEmptyState
              icon={Search}
              title="No matching products"
              description="Try adjusting your search query or clearing the active filters."
              action={
                <Button variant="outline" size="sm" onClick={resetFilters}>
                  <RotateCcw className="size-3.5" /> Reset filters
                </Button>
              }
            />
          ) : (
            <>
              {layout === "cards" ? (
                /* Cards Grid View */
                <div className="grid gap-3.5 p-4 sm:grid-cols-2 lg:grid-cols-3">
                  {visible.map((row) => (
                    <Card
                      key={row.key}
                      onClick={() => setSelectedKey(row.key)}
                      className="group relative cursor-pointer overflow-hidden border border-line/85 bg-white p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-copper-light/70 hover:shadow-lift"
                    >
                      <span className="absolute inset-x-0 top-0 h-[3px] bg-linear-to-r from-copper to-copper-light opacity-85" />
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-md bg-canvas px-2 py-0.5 font-mono text-[11px] font-bold text-charcoal ring-1 ring-line/80">
                          {row.productCode}
                        </span>
                        <StatusPill status={QC_META[row.qcState].status} />
                      </div>
                      <h4 className="mt-2.5 text-[15px] font-bold leading-snug text-charcoal group-hover:text-copper-dark">
                        {row.productName}
                      </h4>
                      <p className="text-xs text-muted">{row.categoryName}</p>
                      {row.specTags.length > 0 && (
                        <div className="mt-2.5 flex flex-wrap gap-1">
                          {row.specTags.slice(0, 3).map((tag) => (
                            <span
                              key={tag}
                              className="rounded-md bg-canvas px-1.5 py-0.5 text-[11px] font-medium text-steel ring-1 ring-line/70"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      )}
                      <div className="mt-3.5 flex items-end justify-between gap-2 border-t border-line/70 pt-3">
                        <div>
                          <p className="text-[10.5px] font-semibold uppercase text-muted">Available</p>
                          <p className="text-lg font-bold leading-none tabular-nums text-charcoal">
                            {num(row.quantity)}{" "}
                            <span className="text-xs font-semibold uppercase text-muted">{row.unit}</span>
                          </p>
                        </div>
                        <div className="text-right text-xs">
                          <Link
                            href={workOrderPath(row.workOrderId)}
                            onClick={(e) => e.stopPropagation()}
                            className="font-mono font-bold text-copper-dark hover:underline"
                          >
                            {row.workOrderNumber}
                          </Link>
                          <p className="text-[11px] text-muted">{formatDate(row.producedOn)}</p>
                        </div>
                      </div>
                    </Card>
                  ))}
                </div>
              ) : (
                /* Desktop / tablet table */
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full text-[13px]">
                    <thead className="border-b border-line bg-canvas/80 text-[10.5px] font-semibold text-muted">
                      <tr>
                        <StockSortHeader label="Product Code" sortKey="code" currentKey={sort.key} descending={sort.descending} onSort={toggleSort} compact />
                        <StockSortHeader label="Product Name" sortKey="name" currentKey={sort.key} descending={sort.descending} onSort={toggleSort} compact />
                        <th className="px-3 py-2.5 text-left align-bottom uppercase tracking-wider">Specifications</th>
                        <StockSortHeader label="Work Order" sortKey="wo" currentKey={sort.key} descending={sort.descending} onSort={toggleSort} compact />
                        <StockSortHeader label="Available Qty" sortKey="qty" currentKey={sort.key} descending={sort.descending} onSort={toggleSort} right compact />
                        <StockSortHeader label="Unit" sortKey="unit" currentKey={sort.key} descending={sort.descending} onSort={toggleSort} compact />
                        <StockSortHeader label="Warehouse" sortKey="warehouse" currentKey={sort.key} descending={sort.descending} onSort={toggleSort} compact />
                        <StockSortHeader label="Production Date" sortKey="date" currentKey={sort.key} descending={sort.descending} onSort={toggleSort} compact />
                        <StockSortHeader label="QC Status" sortKey="qc" currentKey={sort.key} descending={sort.descending} onSort={toggleSort} compact />
                        <th className="sticky right-0 bg-canvas/80 px-3 py-2.5 text-right align-bottom uppercase tracking-wider">
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line/65">
                      {visible.map((row) => (
                        <tr
                          key={row.key}
                          onClick={(e) => {
                            if (!(e.target as HTMLElement).closest("a, button")) setSelectedKey(row.key);
                          }}
                          className="group cursor-pointer bg-white transition-colors hover:bg-linear-to-r hover:from-copper/[0.045] hover:via-canvas/70 hover:to-transparent"
                        >
                          <td className="whitespace-nowrap px-3 py-3 font-mono text-[11.5px] font-semibold text-charcoal">
                            {row.productCode}
                          </td>
                          <td className="px-3 py-3">
                            <p className="font-semibold text-charcoal transition-colors group-hover:text-copper-dark">
                              {row.productName}
                            </p>
                            <p className="text-[11.5px] text-muted">{row.categoryName}</p>
                          </td>
                          <td className="px-3 py-3">
                            {row.specTags.length > 0 ? (
                              <div className="flex max-w-56 flex-wrap gap-1">
                                {row.specTags.slice(0, 3).map((tag) => (
                                  <span
                                    key={tag}
                                    className="rounded-md bg-canvas px-1.5 py-0.5 text-[11px] font-medium text-steel ring-1 ring-line/80"
                                  >
                                    {tag}
                                  </span>
                                ))}
                                {row.specTags.length > 3 && (
                                  <span className="rounded-md bg-canvas px-1.5 py-0.5 text-[11px] font-medium text-muted">
                                    +{row.specTags.length - 3}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="text-muted">—</span>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-3 py-3">
                            <Link
                              href={workOrderPath(row.workOrderId)}
                              className="font-mono text-[11.5px] font-semibold text-copper-dark hover:underline"
                            >
                              {row.workOrderNumber}
                            </Link>
                          </td>
                          <td className="whitespace-nowrap px-3 py-3 text-right font-bold tabular-nums text-charcoal">
                            {num(row.quantity)}
                          </td>
                          <td className="whitespace-nowrap px-3 py-3 text-xs font-semibold uppercase text-muted">
                            {row.unit}
                          </td>
                          <td className="px-3 py-3 text-steel">{row.warehouseLabel}</td>
                          <td className="whitespace-nowrap px-3 py-3 text-muted">{formatDate(row.producedOn)}</td>
                          <td className="px-3 py-3">
                            <StatusPill status={QC_META[row.qcState].status} />
                          </td>
                          <td className="sticky right-0 whitespace-nowrap bg-white px-3 py-2 text-right group-hover:bg-canvas/85">
                            <div className="inline-flex items-center justify-end gap-1">
                              <Button
                                variant="outline"
                                size="sm"
                                className="h-8 px-2.5 text-xs"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedKey(row.key);
                                }}
                              >
                                <Eye className="size-3.5" /> View
                              </Button>
                              <RowActionsMenu
                                label={`Actions for ${row.productName}`}
                                items={[
                                  {
                                    label: "View Details",
                                    icon: Eye,
                                    onSelect: () => setSelectedKey(row.key),
                                  },
                                  {
                                    label: "View Work Order",
                                    icon: ClipboardList,
                                    onSelect: () => router.push(workOrderPath(row.workOrderId)),
                                  },
                                  {
                                    label: "View Quality Inspection",
                                    icon: ClipboardCheck,
                                    onSelect: () => router.push(qualityPath(row.workOrderId)),
                                  },
                                  {
                                    label: "Stock History",
                                    icon: ScrollText,
                                    onSelect: () => {
                                      setHistoryProductId(row.productId);
                                      setSubView("history");
                                    },
                                  },
                                ]}
                              />
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Mobile compact cards (shown when layout is table on small screens) */}
              {layout === "table" && (
                <div className="divide-y divide-line/70 md:hidden">
                  {visible.map((row) => (
                    <button
                      key={row.key}
                      type="button"
                      onClick={() => setSelectedKey(row.key)}
                      className="block w-full bg-white px-4 py-3.5 text-left transition-colors hover:bg-canvas/50"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-mono text-[11px] font-semibold text-muted">{row.productCode}</p>
                          <p className="truncate text-sm font-semibold text-charcoal">{row.productName}</p>
                        </div>
                        <StatusPill status={QC_META[row.qcState].status} />
                      </div>
                      {row.specTags.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1">
                          {row.specTags.slice(0, 3).map((tag) => (
                            <span key={tag} className="rounded bg-canvas px-1.5 py-0.5 text-[10.5px] font-medium text-steel">
                              {tag}
                            </span>
                          ))}
                        </div>
                      )}
                      <div className="mt-2.5 grid grid-cols-3 gap-2 text-xs">
                        <div>
                          <p className="text-[10.5px] uppercase text-muted">Available</p>
                          <p className="font-bold tabular-nums text-charcoal">
                            {num(row.quantity)} {row.unit.toUpperCase()}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10.5px] uppercase text-muted">Work Order</p>
                          <p className="truncate font-mono font-semibold text-copper-dark">{row.workOrderNumber}</p>
                        </div>
                        <div className="min-w-0">
                          <p className="text-[10.5px] uppercase text-muted">Produced</p>
                          <p className="truncate font-medium text-steel">{formatDate(row.producedOn)}</p>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {/* Unit-safe footer */}
              <div className="flex flex-wrap items-center justify-end gap-x-6 gap-y-1 border-t border-line bg-canvas/70 px-4 py-2.5 text-[12.5px] tabular-nums">
                <span className="text-muted">{sorted.length} product lots shown</span>
                <span className="inline-flex items-center gap-1.5 font-bold text-charcoal">
                  Total available: <UnitTotals items={sorted} emptyLabel="0" compact />
                </span>
              </div>

              {/* Pagination */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-2.5 text-xs text-muted">
                <p aria-live="polite">
                  {sorted.length === 0
                    ? "0 records"
                    : `${(current - 1) * size + 1}–${(current - 1) * size + visible.length} of ${sorted.length} product lots`}
                </p>
                <div className="flex items-center gap-2">
                  <Select
                    label="Rows per page"
                    className="h-8 text-xs"
                    value={String(size)}
                    options={["10", "25", "50"].map((v) => ({ value: v, label: `${v} rows` }))}
                    onValueChange={(v) => {
                      setSize(Number(v));
                      setPage(1);
                    }}
                  />
                  <Button
                    variant="outline"
                    size="icon"
                    className="size-8"
                    aria-label="Previous page"
                    disabled={current === 1}
                    onClick={() => setPage(current - 1)}
                  >
                    <ChevronLeft />
                  </Button>
                  <span className="tabular-nums">
                    Page {current} of {pages}
                  </span>
                  <Button
                    variant="outline"
                    size="icon"
                    className="size-8"
                    aria-label="Next page"
                    disabled={current === pages}
                    onClick={() => setPage(current + 1)}
                  >
                    <ChevronRight />
                  </Button>
                </div>
              </div>
            </>
          )
        ) : historyRows.length === 0 ? (
          <StockEmptyState
            icon={ScrollText}
            title="No finished goods movements yet"
            description="Every quality inspection receipt and dispatch movement is recorded here."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead className="border-b border-line bg-canvas/80 text-[10.5px] font-semibold uppercase tracking-wider text-muted">
                <tr>
                  <th className="px-4 py-2.5 text-left">Date</th>
                  <th className="px-4 py-2.5 text-left">Entry No.</th>
                  <th className="px-4 py-2.5 text-left">Product</th>
                  <th className="px-4 py-2.5 text-left">Movement</th>
                  <th className="px-4 py-2.5 text-left">Work Order</th>
                  <th className="px-4 py-2.5 text-left">Warehouse</th>
                  <th className="px-4 py-2.5 text-right">Qty</th>
                  <th className="px-4 py-2.5 text-left">Reference</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/65">
                {historyRows.map((m) => (
                  <tr key={m.id} className="bg-white hover:bg-canvas/50">
                    <td className="whitespace-nowrap px-4 py-2.5 text-muted">{formatDate(m.date)}</td>
                    <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[11.5px] font-semibold text-charcoal">
                      {m.number}
                    </td>
                    <td className="px-4 py-2.5 font-medium text-charcoal">{m.productName}</td>
                    <td className="px-4 py-2.5 text-muted">{FINISHED_TYPE_LABELS[m.type]}</td>
                    <td className="whitespace-nowrap px-4 py-2.5">
                      <Link
                        href={workOrderPath(m.workOrderId)}
                        className="font-mono text-[11.5px] font-semibold text-copper-dark hover:underline"
                      >
                        {m.workOrderNumber}
                      </Link>
                    </td>
                    <td className="px-4 py-2.5 text-steel">{placeName(masters, m.warehouseId, m.locationId)}</td>
                    <td
                      className={cn(
                        "whitespace-nowrap px-4 py-2.5 text-right font-bold tabular-nums",
                        m.quantity > 0 ? "text-[#047857]" : "text-critical-dark",
                      )}
                    >
                      {m.quantity > 0 ? "+" : ""}
                      {num(m.quantity)} <span className="text-xs font-semibold uppercase text-muted">{m.unit}</span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5">
                      {m.sourceType === "inspection" ? (
                        <Link
                          href={printPath("inspection", m.sourceId)}
                          className="font-medium text-copper-dark hover:underline"
                        >
                          {m.sourceNumber}
                        </Link>
                      ) : (
                        m.sourceNumber
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {selectedRow && (
        <FinishedDetailsModal
          erp={erp}
          row={selectedRow}
          onClose={() => setSelectedKey("")}
          onShowHistory={(productId) => {
            setHistoryProductId(productId);
            setSubView("history");
          }}
        />
      )}
    </div>
  );
}
