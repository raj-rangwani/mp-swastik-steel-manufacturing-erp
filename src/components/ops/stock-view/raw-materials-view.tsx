"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeftRight,
  Boxes,
  ChevronLeft,
  ChevronRight,
  Eye,
  IndianRupee,
  PackageCheck,
  PackageX,
  RotateCcw,
  ScrollText,
  Search,
  ShoppingCart,
  SlidersHorizontal,
  Warehouse,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Tooltip } from "@/components/ui/tooltip";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { qty, round, sum } from "@/operations/core";
import { receivableOrders } from "@/operations/purchase";
import { balances, lastPurchaseCost, ledger, stockRows, type StockRow } from "@/operations/stock";
import type { MasterData } from "@/types/masters";
import type { MovementType, OperationsData } from "@/types/operations";
import {
  nameIn,
  num,
  options,
  placeName,
  rupees,
  rupees0,
  StatusPill,
  statusOptions,
  type Erp,
} from "@/components/ops/kit";
import { RowActionsMenu, StockEmptyState, StockKpiCard, StockSortHeader } from "./shared";

const ALL = "__all";

const unitSymbol = (masters: MasterData, id: string) => masters.units.find((u) => u.id === id)?.symbol ?? "";

const warehousesHolding = (data: OperationsData, masters: MasterData, materialId: string) => {
  const ids = [
    ...new Set(
      [...balances(data.movements).values()]
        .filter((b) => b.materialId === materialId && b.quantity > 0)
        .map((b) => b.warehouseId),
    ),
  ];
  return ids.map((id) => ({ id, name: nameIn(masters.warehouses, id) }));
};

type SortKey = "code" | "name" | "category" | "available" | "minimum" | "warehouse" | "status";

interface RawMaterialsViewProps {
  erp: Erp;
  typeLabels: Record<MovementType, string>;
  renderSourceLink: (movement: OperationsData["movements"][number]) => React.ReactNode;
}

function MaterialDetailsDrawer({
  erp: { data, masters },
  row,
  onClose,
  typeLabels,
  renderSourceLink,
}: {
  erp: Erp;
  row: StockRow;
  onClose: () => void;
  typeLabels: Record<MovementType, string>;
  renderSourceLink: (movement: OperationsData["movements"][number]) => React.ReactNode;
}) {
  const [detailTab, setDetailTab] = useState<"overview" | "history">("overview");
  const material = row.material;
  const unit = unitSymbol(masters, material.stockUnitId);
  const categoryName = nameIn(masters.categories, material.categoryId);
  const minStock = Number(material.minimumStock) || 0;
  const reorderLevel = Number(material.reorderLevel) || 0;
  const held = [...balances(data.movements).values()].filter((b) => b.materialId === material.id && b.quantity > 0);
  const byWarehouse = warehousesHolding(data, masters, material.id).map((w) => ({
    ...w,
    quantity: qty(sum(held.filter((b) => b.warehouseId === w.id), (b) => b.quantity)),
    locations: [
      ...new Set(
        held
          .filter((b) => b.warehouseId === w.id)
          .map((b) => placeName(masters, b.warehouseId, b.locationId).split(" · ")[1])
          .filter(Boolean),
      ),
    ],
  }));
  const allMovements = ledger(data.movements)
    .filter((m) => m.materialId === material.id)
    .toReversed();
  const recentMovements = allMovements.slice(0, 12);

  const lastRate = lastPurchaseCost(data.movements, material.id);
  const latestGrn = data.receipts
    .filter((g) => g.status === "confirmed" && g.lines.some((l) => l.materialId === material.id))
    .toSorted((a, b) => b.date.localeCompare(a.date))[0];
  const latestOrder = latestGrn
    ? data.orders.find((o) => o.id === latestGrn.orderId)
    : data.orders
        .filter((o) => o.status !== "cancelled" && o.status !== "rejected" && o.lines.some((l) => l.materialId === material.id))
        .toSorted((a, b) => b.date.localeCompare(a.date))[0];
  const latestOrderLine = latestOrder?.lines.find((l) => l.materialId === material.id);
  const expectedPo = receivableOrders(data).find((o) => o.lines.some((l) => l.materialId === material.id));
  const preferredSupplier = nameIn(masters.suppliers, material.preferredSupplierId ?? "");
  const stockBarPct = minStock > 0 ? Math.min(100, Math.round((row.available / (minStock * 1.6)) * 100)) : row.available > 0 ? 100 : 0;
  const barTone =
    row.status === "out" || row.status === "critical"
      ? "from-critical to-[#dc8a83]"
      : row.status === "low"
        ? "from-amber to-[#e3b165]"
        : "from-success to-[#6eb090]";

  const specChips = [
    material.grade && { label: "Grade", value: material.grade },
    material.thickness ? { label: "Thickness", value: `${material.thickness} mm` } : null,
    preferredSupplier !== "—" && preferredSupplier !== latestOrder?.supplierName
      ? { label: "Supplier", value: preferredSupplier }
      : null,
  ].filter(Boolean) as { label: string; value: string }[];

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[86vh] w-[calc(100%-2rem)] max-w-xl flex-col overflow-hidden rounded-2xl border border-line/85 bg-white p-0 shadow-[0_24px_60px_-16px_rgb(19_29_38_/_0.35)]">
        {/* Compact header (no duplicate code/category below) */}
        <div className="relative shrink-0 overflow-hidden border-b border-line bg-linear-to-br from-canvas/80 via-white to-white px-5 py-4 pr-12">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-linear-to-r from-copper via-copper-light to-steel"
          />
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md bg-canvas px-2 py-0.5 font-mono text-[11px] font-bold text-charcoal ring-1 ring-line/80">
              {material.code}
            </span>
            <StatusPill status={row.status} />
          </div>
          <DialogTitle className="mt-1.5 text-lg font-bold tracking-tight text-charcoal">
            {material.name}
          </DialogTitle>
          <DialogDescription className="text-[13px] text-muted">{categoryName}</DialogDescription>

          {/* Lightweight tab switch */}
          <div className="mt-3 inline-flex rounded-lg border border-line bg-canvas/75 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setDetailTab("overview")}
              className={cn(
                "rounded-md px-3 py-1 font-semibold transition-colors",
                detailTab === "overview" ? "bg-white text-charcoal shadow-xs" : "text-muted hover:text-charcoal",
              )}
            >
              Overview
            </button>
            <button
              type="button"
              onClick={() => setDetailTab("history")}
              className={cn(
                "rounded-md px-3 py-1 font-semibold transition-colors",
                detailTab === "history" ? "bg-white text-charcoal shadow-xs" : "text-muted hover:text-charcoal",
              )}
            >
              History ({allMovements.length})
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {detailTab === "overview" ? (
            <div className="space-y-4">
              {/* Hero unified stock summary */}
              <div className="rounded-xl border border-line/80 bg-linear-to-br from-canvas/70 via-canvas/35 to-white p-4">
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <p className="text-[10.5px] font-semibold uppercase tracking-wider text-muted">Available Stock</p>
                    <p className="mt-0.5 text-2xl font-bold leading-none tabular-nums text-charcoal">
                      {num(row.available)}{" "}
                      <span className="text-sm font-semibold text-muted">{unit}</span>
                    </p>
                    <p className="mt-1.5 text-xs text-muted">
                      Min {num(minStock)} {unit}
                      {reorderLevel > 0 ? ` · Reorder ${num(reorderLevel)} ${unit}` : ""}
                      {row.reserved > 0 ? ` · ${num(row.reserved)} ${unit} reserved` : ""}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[10.5px] font-semibold uppercase tracking-wider text-muted">Stock Value</p>
                    <p className="mt-0.5 text-xl font-bold leading-none tabular-nums text-charcoal">
                      {rupees0(row.value)}
                    </p>
                    {row.averageCost > 0 && (
                      <p className="mt-1.5 text-xs tabular-nums text-muted">
                        Avg {rupees(row.averageCost)} / {unit}
                      </p>
                    )}
                  </div>
                </div>
                {minStock > 0 && (
                  <div className="mt-3 h-2 overflow-hidden rounded-full bg-line/80">
                    <div
                      className={cn("h-full rounded-full bg-linear-to-r transition-[width] duration-300", barTone)}
                      style={{ width: `${stockBarPct}%` }}
                    />
                  </div>
                )}
              </div>

              {/* Clean compact info rows (no redundant boxes) */}
              <div className="divide-y divide-line/70 rounded-xl border border-line/80 bg-white">
                {/* Where stored */}
                <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-[13px]">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted">
                    <Warehouse className="size-3.5" /> Stored at
                  </span>
                  {byWarehouse.length === 0 ? (
                    <span className="text-xs text-muted">No stock held</span>
                  ) : (
                    <div className="flex flex-wrap justify-end gap-1.5">
                      {byWarehouse.map((w) => (
                        <span
                          key={w.id}
                          className="rounded-md bg-canvas px-2 py-0.5 text-xs font-semibold text-charcoal ring-1 ring-line/70"
                        >
                          {w.name}
                          {w.locations.length > 0 ? ` · ${w.locations[0]}` : ""}{" "}
                          <span className="tabular-nums text-muted">({num(w.quantity)} {unit})</span>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Last purchase summary in ONE clean line */}
                {(latestOrder || lastRate) && (
                  <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-[13px]">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted">
                      <ShoppingCart className="size-3.5" /> Last purchase
                    </span>
                    <p className="text-right text-xs text-charcoal">
                      {latestOrder && (
                        <>
                          <Link
                            href={`/purchase/orders/view?id=${latestOrder.id}`}
                            className="font-mono font-bold text-copper-dark hover:underline"
                          >
                            {latestOrder.number}
                          </Link>
                          <span className="mx-1.5 text-line">•</span>
                          <span className="font-medium">{latestOrder.supplierName}</span>
                        </>
                      )}
                      {(latestGrn?.date || latestOrder?.date) && (
                        <>
                          <span className="mx-1.5 text-line">•</span>
                          <span className="text-muted">{formatDate(latestGrn?.date ?? latestOrder!.date)}</span>
                        </>
                      )}
                      {(lastRate || latestOrderLine) && (
                        <>
                          <span className="mx-1.5 text-line">•</span>
                          <span className="font-bold tabular-nums">
                            {rupees(lastRate ?? latestOrderLine!.unitPrice)}/{lastRate ? unit : latestOrderLine!.unit}
                          </span>
                        </>
                      )}
                    </p>
                  </div>
                )}

                {/* Extra specs inline only when present */}
                {specChips.length > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs">
                    <span className="font-semibold text-muted">Details</span>
                    <div className="flex flex-wrap justify-end gap-2">
                      {specChips.map((chip) => (
                        <span key={chip.label} className="text-charcoal">
                          <span className="text-muted">{chip.label}:</span>{" "}
                          <strong className="font-semibold">{chip.value}</strong>
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Latest 3 movements preview */}
              {allMovements.length > 0 && (
                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-muted">Latest Activity</p>
                    {allMovements.length > 3 && (
                      <button
                        type="button"
                        onClick={() => setDetailTab("history")}
                        className="text-xs font-semibold text-copper-dark hover:underline"
                      >
                        View all {allMovements.length}
                      </button>
                    )}
                  </div>
                  <ul className="divide-y divide-line/65 rounded-xl border border-line/80 bg-white">
                    {allMovements.slice(0, 3).map((m) => (
                      <li key={m.id} className="flex items-center justify-between gap-3 px-3.5 py-2 text-xs">
                        <div className="min-w-0">
                          <span className="font-semibold text-charcoal">{typeLabels[m.type]}</span>
                          <span className="mx-1.5 text-line">•</span>
                          <span className="text-muted">{formatDate(m.date)}</span>
                        </div>
                        <div className="flex shrink-0 items-center gap-3">
                          <span className={cn("font-bold tabular-nums", m.quantity > 0 ? "text-[#2b684d]" : "text-critical-dark")}>
                            {m.quantity > 0 ? "+" : ""}
                            {num(m.quantity)} {unit}
                          </span>
                          <span className="text-muted">{renderSourceLink(m)}</span>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ) : (
            <div>
              <div className="mb-2 flex items-center justify-between">
                <p className="text-xs font-semibold text-muted">Recent stock movements</p>
                <Link
                  href={`/inventory/stock/view?id=${material.id}`}
                  className="text-xs font-semibold text-copper-dark hover:underline"
                >
                  Open full ledger
                </Link>
              </div>
              {recentMovements.length === 0 ? (
                <p className="rounded-xl border border-dashed border-line bg-canvas/40 px-4 py-6 text-center text-[13px] text-muted">
                  No stock movements recorded yet.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-line/80 bg-white">
                  <table className="w-full text-[12.5px]">
                    <thead className="border-b border-line bg-canvas/70 text-[10px] font-semibold uppercase tracking-wider text-muted">
                      <tr>
                        <th className="px-3 py-2 text-left">Date</th>
                        <th className="px-3 py-2 text-left">Type</th>
                        <th className="px-3 py-2 text-left">Warehouse</th>
                        <th className="px-3 py-2 text-right">Qty</th>
                        <th className="px-3 py-2 text-left">Reference</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line/60">
                      {recentMovements.map((m) => (
                        <tr key={m.id}>
                          <td className="whitespace-nowrap px-3 py-2 text-muted">{formatDate(m.date)}</td>
                          <td className="px-3 py-2 font-medium text-charcoal">{typeLabels[m.type]}</td>
                          <td className="px-3 py-2 text-muted">{nameIn(masters.warehouses, m.warehouseId)}</td>
                          <td
                            className={cn(
                              "whitespace-nowrap px-3 py-2 text-right font-semibold tabular-nums",
                              m.quantity > 0 ? "text-[#2b684d]" : "text-critical-dark",
                            )}
                          >
                            {m.quantity > 0 ? "+" : ""}
                            {num(m.quantity)}
                          </td>
                          <td className="px-3 py-2">{renderSourceLink(m)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Clean action footer */}
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-line bg-canvas/60 px-5 py-3">
          <Button asChild variant="outline" size="sm">
            <Link href={`/inventory/transfers/new?material=${material.id}`}>
              <ArrowLeftRight /> Transfer
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href={`/inventory/adjustments/new?material=${material.id}`}>
              <SlidersHorizontal /> Adjust
            </Link>
          </Button>
          {expectedPo ? (
            <Button asChild size="sm">
              <Link href={`/purchase/receipts/new?order=${expectedPo.id}`}>
                <PackageCheck /> Receive {expectedPo.number}
              </Link>
            </Button>
          ) : (
            <Button asChild size="sm">
              <Link href={`/purchase/orders/new?material=${material.id}`}>
                <ShoppingCart /> Create PO
              </Link>
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function RawMaterialsView({ erp, typeLabels, renderSourceLink }: RawMaterialsViewProps) {
  const { masters, data } = erp;
  const router = useRouter();

  const [query, setQuery] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [warehouseId, setWarehouseId] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [sort, setSort] = useState<{ key: SortKey; descending: boolean }>({ key: "code", descending: false });
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  const [selectedId, setSelectedId] = useState("");

  // Unscoped totals for KPI cards (always company-wide, real data).
  const allRows = useMemo(() => stockRows(data, masters), [data, masters]);
  const totalValue = round(sum(allRows, (r) => r.value));
  const lowCount = allRows.filter((r) => r.status === "low").length;
  const criticalCount = allRows.filter((r) => r.status === "critical").length;
  const outCount = allRows.filter((r) => r.status === "out").length;
  const activeCategories = new Set(allRows.map((r) => r.material.categoryId)).size;

  // Warehouse-scoped rows for the table.
  const scopedRows = useMemo(() => {
    const base = warehouseId ? stockRows(data, masters, warehouseId) : allRows;
    return warehouseId ? base.filter((r) => r.total > 0) : base;
  }, [data, masters, warehouseId, allRows]);

  const receivableByMaterial = useMemo(() => {
    const map = new Map<string, string>();
    for (const order of receivableOrders(data)) {
      for (const line of order.lines) {
        if (!map.has(line.materialId)) map.set(line.materialId, order.id);
      }
    }
    return map;
  }, [data]);

  const whMap = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const r of allRows) {
      map.set(
        r.material.id,
        warehousesHolding(data, masters, r.material.id).map((w) => w.name),
      );
    }
    return map;
  }, [allRows, data, masters]);

  const activeWhName = warehouseId ? nameIn(masters.warehouses, warehouseId) : "";

  const term = query.trim().toLowerCase();
  const filtered = scopedRows.filter((r) => {
    if (categoryId && r.material.categoryId !== categoryId) return false;
    if (statusFilter === "low_or_critical") {
      if (r.status !== "low" && r.status !== "critical") return false;
    } else if (statusFilter && r.status !== statusFilter) {
      return false;
    }
    if (!term) return true;
    const cat = nameIn(masters.categories, r.material.categoryId);
    const locs = warehouseId ? activeWhName : (whMap.get(r.material.id) ?? []).join(" ");
    return `${r.material.code} ${r.material.name} ${r.material.grade ?? ""} ${cat} ${locs}`
      .toLowerCase()
      .includes(term);
  });

  const sorted = useMemo(() => {
    const getVal = (r: StockRow): string | number => {
      switch (sort.key) {
        case "code":
          return r.material.code;
        case "name":
          return r.material.name;
        case "category":
          return nameIn(masters.categories, r.material.categoryId);
        case "available":
          return r.available;
        case "minimum":
          return Number(r.material.minimumStock) || 0;
        case "warehouse":
          return warehouseId ? activeWhName : (whMap.get(r.material.id) ?? []).join(", ");
        case "status":
          return { out: 0, critical: 1, low: 2, in: 3 }[r.status];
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
  }, [filtered, sort, masters.categories, warehouseId, activeWhName, whMap]);

  const pages = Math.max(Math.ceil(sorted.length / size), 1);
  const current = Math.min(page, pages);
  const visible = sorted.slice((current - 1) * size, current * size);
  const hasFilters = Boolean(query.trim() || categoryId || warehouseId || statusFilter);

  const resetFilters = () => {
    setQuery("");
    setCategoryId("");
    setWarehouseId("");
    setStatusFilter("");
    setPage(1);
  };

  const toggleSort = (key: SortKey) =>
    setSort((prev) => ({ key, descending: prev.key === key ? !prev.descending : false }));

  const selectedRow = allRows.find((r) => r.material.id === selectedId);
  const rowEdgeClass = (status: StockRow["status"]) =>
    status === "out" || status === "critical"
      ? "border-l-[3px] border-l-critical"
      : status === "low"
        ? "border-l-[3px] border-l-amber"
        : "border-l-[3px] border-l-transparent";

  return (
    <div className="space-y-4">
      {/* 4 KPI cards */}
      <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StockKpiCard
          label="Total Material Types"
          value={num(allRows.length)}
          hint={`Across ${activeCategories} active categor${activeCategories === 1 ? "y" : "ies"}`}
          icon={Boxes}
          tone="steel"
          active={!statusFilter}
          onClick={() => {
            setStatusFilter("");
            setPage(1);
          }}
          delayMs={0}
        />
        <StockKpiCard
          label="Total Stock Value"
          value={rupees0(totalValue)}
          hint="Weighted average valuation"
          icon={IndianRupee}
          tone="copper"
          delayMs={45}
        />
        <StockKpiCard
          label="Low Stock Items"
          value={num(lowCount + criticalCount)}
          hint={
            criticalCount > 0
              ? `${criticalCount} critical · ${lowCount} low`
              : lowCount > 0
                ? "Below reorder threshold"
                : "All stocked above reorder level"
          }
          icon={AlertTriangle}
          tone={lowCount + criticalCount > 0 ? "amber" : "success"}
          pulse={criticalCount > 0}
          active={statusFilter === "low_or_critical"}
          onClick={() => {
            setStatusFilter((prev) => (prev === "low_or_critical" ? "" : "low_or_critical"));
            setPage(1);
          }}
          delayMs={90}
        />
        <StockKpiCard
          label="Out of Stock Items"
          value={num(outCount)}
          hint={outCount > 0 ? "Immediate replenishment needed" : "No material at zero balance"}
          icon={PackageX}
          tone={outCount > 0 ? "critical" : "success"}
          pulse={outCount > 0}
          active={statusFilter === "out"}
          onClick={() => {
            setStatusFilter((prev) => (prev === "out" ? "" : "out"));
            setPage(1);
          }}
          delayMs={135}
        />
      </dl>

      {/* Main table card */}
      <Card className="min-w-0 overflow-hidden">
        {/* Compact search & filter toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-line bg-white px-3.5 py-3">
          <div className="relative w-full min-w-52 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
            <Input
              type="search"
              aria-label="Search raw materials"
              placeholder="Search material code, name or grade…"
              className="pl-9"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
            <Select
              label="Filter by category"
              className="min-w-36"
              value={categoryId || ALL}
              options={[
                { value: ALL, label: "Category: All" },
                ...options(masters.categories.filter((c) => c.categoryType === "material")),
              ]}
              onValueChange={(v) => {
                setCategoryId(v === ALL ? "" : v);
                setPage(1);
              }}
            />
            <Select
              label="Filter by warehouse"
              className="min-w-40"
              value={warehouseId || ALL}
              options={[{ value: ALL, label: "Warehouse: All" }, ...options(masters.warehouses)]}
              onValueChange={(v) => {
                setWarehouseId(v === ALL ? "" : v);
                setPage(1);
              }}
            />
            <Select
              label="Filter by stock status"
              className="min-w-36"
              value={statusFilter || ALL}
              options={[
                { value: ALL, label: "Status: All" },
                ...statusOptions("in", "low", "critical", "out"),
              ]}
              onValueChange={(v) => {
                setStatusFilter(v === ALL ? "" : v);
                setPage(1);
              }}
            />
            {hasFilters && (
              <Button variant="ghost" size="sm" onClick={resetFilters}>
                <RotateCcw className="size-3.5" /> Reset
              </Button>
            )}
          </div>
        </div>

        {/* Warehouse scope indicator */}
        {warehouseId && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/80 bg-copper/[0.04] px-3.5 py-2 text-xs text-steel">
            <span>
              Showing quantities and value held in <strong className="text-charcoal">{activeWhName}</strong>. Status reflects company-wide availability.
            </span>
          </div>
        )}

        {visible.length === 0 ? (
          <StockEmptyState
            icon={Boxes}
            title={scopedRows.length === 0 ? "No raw material stock found" : "No matching materials"}
            description={
              scopedRows.length === 0
                ? warehouseId
                  ? `No materials currently hold stock in ${activeWhName}.`
                  : "Raw materials added to your master catalog will appear here."
                : "Try adjusting your search or clearing the active filters."
            }
            action={
              hasFilters ? (
                <Button variant="outline" size="sm" onClick={resetFilters}>
                  <RotateCcw className="size-3.5" /> Reset filters
                </Button>
              ) : undefined
            }
          />
        ) : (
          <>
            {/* Desktop / tablet table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-[13px]">
                <thead className="border-b border-line bg-canvas/80 text-[10.5px] font-semibold text-muted">
                  <tr>
                    <StockSortHeader label="Material Code" sortKey="code" currentKey={sort.key} descending={sort.descending} onSort={toggleSort} />
                    <StockSortHeader label="Material Name" sortKey="name" currentKey={sort.key} descending={sort.descending} onSort={toggleSort} />
                    <StockSortHeader label="Category" sortKey="category" currentKey={sort.key} descending={sort.descending} onSort={toggleSort} />
                    <StockSortHeader label="Available Stock" sortKey="available" currentKey={sort.key} descending={sort.descending} onSort={toggleSort} right />
                    <StockSortHeader label="Min Stock" sortKey="minimum" currentKey={sort.key} descending={sort.descending} onSort={toggleSort} right />
                    <StockSortHeader label="Warehouse" sortKey="warehouse" currentKey={sort.key} descending={sort.descending} onSort={toggleSort} />
                    <StockSortHeader label="Status" sortKey="status" currentKey={sort.key} descending={sort.descending} onSort={toggleSort} />
                    <th className="sticky right-0 bg-canvas/80 px-3.5 py-2.5 text-right align-bottom uppercase tracking-wider">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/65">
                  {visible.map((row) => {
                    const unit = unitSymbol(masters, row.material.stockUnitId);
                    const locations = warehouseId ? [activeWhName] : whMap.get(row.material.id) ?? [];
                    const poId = receivableByMaterial.get(row.material.id);
                    return (
                      <tr
                        key={row.material.id}
                        onClick={(e) => {
                          if (!(e.target as HTMLElement).closest("a, button")) setSelectedId(row.material.id);
                        }}
                        className={cn(
                          "group cursor-pointer bg-white transition-colors hover:bg-linear-to-r hover:from-copper/[0.045] hover:via-canvas/70 hover:to-transparent",
                          rowEdgeClass(row.status),
                        )}
                      >
                        <td className="whitespace-nowrap px-3.5 py-3 font-mono text-[11.5px] font-semibold text-charcoal">
                          {row.material.code}
                        </td>
                        <td className="px-3.5 py-3">
                          <p className="font-semibold text-charcoal transition-colors group-hover:text-copper-dark">
                            {row.material.name}
                          </p>
                          {(row.material.grade || row.material.thickness) && (
                            <p className="text-[11.5px] text-muted">
                              {[row.material.grade, row.material.thickness ? `${row.material.thickness} mm` : null]
                                .filter(Boolean)
                                .join(" · ")}
                            </p>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-3 text-muted">
                          {nameIn(masters.categories, row.material.categoryId)}
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-3 text-right tabular-nums">
                          <span className="font-bold text-charcoal">{num(row.available)}</span>{" "}
                          <span className="text-xs font-semibold uppercase text-muted">{unit}</span>
                          {row.reserved > 0 && (
                            <span className="block text-[10.5px] text-muted">{num(row.reserved)} reserved</span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-3 text-right tabular-nums text-muted">
                          {num(Number(row.material.minimumStock) || 0)}{" "}
                          <span className="text-[11px] uppercase">{unit}</span>
                          {Number(row.material.reorderLevel) > (Number(row.material.minimumStock) || 0) && (
                            <span className="block text-[10.5px]">Reorder at {num(Number(row.material.reorderLevel))}</span>
                          )}
                        </td>
                        <td className="px-3.5 py-3 text-steel">
                          {locations.length === 0 ? (
                            <span className="text-muted">—</span>
                          ) : locations.length === 1 ? (
                            <span>{locations[0]}</span>
                          ) : (
                            <Tooltip label={locations.join(", ")} side="top">
                              <span className="inline-flex cursor-default items-center gap-1">
                                <span className="max-w-36 truncate">{locations[0]}</span>
                                <span className="rounded bg-canvas px-1.5 py-0.5 text-[10.5px] font-semibold text-muted ring-1 ring-line">
                                  +{locations.length - 1}
                                </span>
                              </span>
                            </Tooltip>
                          )}
                        </td>
                        <td className="px-3.5 py-3">
                          <StatusPill status={row.status} />
                        </td>
                        <td className="sticky right-0 whitespace-nowrap bg-white px-3.5 py-2 text-right group-hover:bg-canvas/85">
                          <div className="inline-flex items-center justify-end gap-1">
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-8 px-2.5 text-xs"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedId(row.material.id);
                              }}
                            >
                              <Eye className="size-3.5" /> View
                            </Button>
                            <RowActionsMenu
                              label={`Actions for ${row.material.name}`}
                              items={[
                                {
                                  label: "View Details",
                                  icon: Eye,
                                  onSelect: () => setSelectedId(row.material.id),
                                },
                                {
                                  label: "Stock History",
                                  icon: ScrollText,
                                  onSelect: () => router.push(`/inventory/stock/view?id=${row.material.id}`),
                                },
                                {
                                  label: "Adjust Stock",
                                  icon: SlidersHorizontal,
                                  onSelect: () => router.push(`/inventory/adjustments/new?material=${row.material.id}`),
                                },
                                {
                                  label: "Transfer Stock",
                                  icon: ArrowLeftRight,
                                  onSelect: () => router.push(`/inventory/transfers/new?material=${row.material.id}`),
                                },
                                ...(poId
                                  ? [
                                      {
                                        label: "Receive Material",
                                        icon: PackageCheck,
                                        tone: "accent" as const,
                                        onSelect: () => router.push(`/purchase/receipts/new?order=${poId}`),
                                      },
                                    ]
                                  : [
                                      {
                                        label: "Create Purchase Order",
                                        icon: ShoppingCart,
                                        onSelect: () => router.push(`/purchase/orders/new?material=${row.material.id}`),
                                      },
                                    ]),
                              ]}
                            />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile compact cards */}
            <div className="divide-y divide-line/70 md:hidden">
              {visible.map((row) => {
                const unit = unitSymbol(masters, row.material.stockUnitId);
                const locations = warehouseId ? [activeWhName] : whMap.get(row.material.id) ?? [];
                return (
                  <button
                    key={row.material.id}
                    type="button"
                    onClick={() => setSelectedId(row.material.id)}
                    className={cn(
                      "block w-full bg-white px-4 py-3.5 text-left transition-colors hover:bg-canvas/50",
                      rowEdgeClass(row.status),
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-mono text-[11px] font-semibold text-muted">{row.material.code}</p>
                        <p className="truncate text-sm font-semibold text-charcoal">{row.material.name}</p>
                      </div>
                      <StatusPill status={row.status} />
                    </div>
                    <div className="mt-2.5 grid grid-cols-3 gap-2 text-xs">
                      <div>
                        <p className="text-[10.5px] uppercase text-muted">Available</p>
                        <p className="font-bold tabular-nums text-charcoal">
                          {num(row.available)} {unit.toUpperCase()}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10.5px] uppercase text-muted">Minimum</p>
                        <p className="font-medium tabular-nums text-steel">
                          {num(Number(row.material.minimumStock) || 0)} {unit.toUpperCase()}
                          {Number(row.material.reorderLevel) > (Number(row.material.minimumStock) || 0) && (
                            <span className="block text-[10.5px]">Reorder at {num(Number(row.material.reorderLevel))}</span>
                          )}
                        </p>
                      </div>
                      <div className="min-w-0">
                        <p className="text-[10.5px] uppercase text-muted">Warehouse</p>
                        <p className="truncate font-medium text-steel">{locations[0] ?? "—"}</p>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </>
        )}

        {/* Footer summary */}
        {sorted.length > 0 && (
          <div className="flex flex-wrap items-center justify-end gap-x-6 gap-y-1 border-t border-line bg-canvas/70 px-3.5 py-2.5 text-[12.5px] tabular-nums">
            <span className="text-muted">{sorted.length} materials shown</span>
            <span className="font-bold text-charcoal">
              Stock value{warehouseId ? ` in ${activeWhName}` : ""}: {rupees(round(sum(sorted, (r) => r.value)))}
            </span>
          </div>
        )}

        {/* Pagination */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-3.5 py-2.5 text-xs text-muted">
          <p aria-live="polite">
            {sorted.length === 0
              ? "0 records"
              : `${(current - 1) * size + 1}–${(current - 1) * size + visible.length} of ${sorted.length} materials`}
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
      </Card>

      {selectedRow && (
        <MaterialDetailsDrawer
          erp={erp}
          row={selectedRow}
          onClose={() => setSelectedId("")}
          typeLabels={typeLabels}
          renderSourceLink={renderSourceLink}
        />
      )}
    </div>
  );
}
