"use client";

/* Unified Inventory views: Stock Hub (All / Low Stock / Warehouses / Batches) and Ledger & Valuation Hub. */
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import {
  AlertTriangle,
  ArrowLeftRight,
  Boxes,
  ChevronDown,
  IndianRupee,
  Layers,
  PackageCheck,
  ScrollText,
  ShoppingCart,
  SlidersHorizontal,
  Warehouse,
} from "lucide-react";
import { PageHeader } from "@/components/masters/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Select } from "@/components/ui/select";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { qty, round, sum } from "@/operations/core";
import { receivableOrders, receivedByOrderLine } from "@/operations/purchase";
import { balances, lastPurchaseCost, ledger, stockRows, type StockRow } from "@/operations/stock";
import type { MasterData } from "@/types/masters";
import type { Movement, MovementType, OperationsData } from "@/types/operations";
import {
  DataTable,
  ErpGate,
  Facts,
  Grid,
  Kpis,
  nameIn,
  NotFound,
  num,
  options,
  placeName,
  rupees,
  rupees0,
  StatusPill,
  statusLabel,
  statusOptions,
  type Erp,
} from "./kit";

export const TYPE_LABELS: Record<MovementType, string> = {
  opening: "Opening Stock",
  grn: "GRN Receipt",
  purchase_return: "Purchase Return",
  adjustment_in: "Stock Adjustment In",
  adjustment_out: "Stock Adjustment Out",
  transfer_out: "Warehouse Transfer Out",
  transfer_in: "Warehouse Transfer In",
  material_issue: "Material Issue",
  dispatch: "Sales / Dispatch",
};

const SOURCE_PATH = {
  grn: "/purchase/receipts",
  return: "/purchase/returns",
  adjustment: "/inventory/adjustments",
  transfer: "/inventory/transfers",
} as const;

export function SourceLink({ movement }: { movement: Movement }) {
  if (movement.sourceType === "opening") return <>Opening balance</>;
  return (
    <Link
      href={`${SOURCE_PATH[movement.sourceType]}/view?id=${movement.sourceId}`}
      className="font-medium text-copper-dark hover:underline"
    >
      {movement.sourceNumber}
    </Link>
  );
}

const unitSymbol = (masters: MasterData, id: string) => masters.units.find((u) => u.id === id)?.symbol ?? "";
const categoryOptions = (masters: MasterData) => options(masters.categories.filter((c) => c.categoryType === "material"));
const stockLink = (id: string) => `/inventory/stock/view?id=${id}`;
const warehousesOf = (data: OperationsData, masters: MasterData, materialId: string) => {
  const ids = [
    ...new Set(
      [...balances(data.movements).values()]
        .filter((b) => b.materialId === materialId && b.quantity > 0)
        .map((b) => b.warehouseId),
    ),
  ];
  return ids.map((id) => ({ id, name: nameIn(masters.warehouses, id) }));
};

/** Open purchase-order quantity per material, in stock units. */
function onOrder(data: OperationsData) {
  const received = receivedByOrderLine(data);
  const result = new Map<string, number>();
  for (const order of data.orders) {
    if (order.status !== "approved") continue;
    for (const l of order.lines) {
      const open = Math.max(l.quantity - (received.get(l.id)?.received ?? 0), 0) * l.factor;
      result.set(l.materialId, qty((result.get(l.materialId) ?? 0) + open));
    }
  }
  return result;
}

export const alertRows = (data: OperationsData, masters: MasterData) =>
  stockRows(data, masters).filter((r) => r.material.status === "active" && r.status !== "in");

function batchRows(data: OperationsData) {
  const held = [...balances(data.movements).values()];
  return data.batches.map((batch) => {
    const grnLines = data.receipts
      .filter((g) => g.status === "confirmed")
      .flatMap((g) => g.lines.filter((l) => l.batchId === batch.id));
    const entries = data.movements.filter((m) => m.batchId === batch.id);
    const places = held.filter((b) => b.batchId === batch.id && b.quantity > 0);
    const inward = entries.filter((m) => m.type === "grn" || m.type === "opening" || m.type === "adjustment_in");
    return {
      batch,
      places,
      received: grnLines.length ? qty(sum(grnLines, (l) => l.received * l.factor)) : qty(sum(inward, (m) => m.quantity)),
      accepted: grnLines.length ? qty(sum(grnLines, (l) => l.accepted * l.factor)) : qty(sum(inward, (m) => m.quantity)),
      remaining: qty(sum(places, (p) => p.quantity)),
    };
  });
}

/* ====================== Stock Hub ====================== */

type StockTab = "all" | "low-stock" | "warehouses" | "batches";
const STOCK_TABS: readonly StockTab[] = ["all", "low-stock", "warehouses", "batches"];
const ALL_WH = "__all";

function AllStockPanel({ masters, data }: Erp) {
  const [warehouseId, setWarehouseId] = useState("");
  const scoped = stockRows(data, masters, warehouseId || undefined);
  // Hide zero-quantity materials when viewing one warehouse to keep the list focused.
  const rows = warehouseId ? scoped.filter((r) => r.total > 0) : scoped;
  const activeWarehouseName = warehouseId ? nameIn(masters.warehouses, warehouseId) : "";

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line/80 bg-white/80 px-3.5 py-2.5 shadow-card">
        <p className="text-[13px] text-muted">
          {warehouseId ? (
            <>
              Quantities and value held in <strong className="text-charcoal">{activeWarehouseName}</strong>. Status reflects company-wide stock.
            </>
          ) : (
            <>Showing company-wide stock totals across {masters.warehouses.length} warehouses.</>
          )}
        </p>
        <Select
          label="Warehouse scope"
          className="min-w-48"
          value={warehouseId || ALL_WH}
          options={[{ value: ALL_WH, label: "All warehouses (Total)" }, ...options(masters.warehouses)]}
          onValueChange={(value) => setWarehouseId(value === ALL_WH ? "" : value)}
        />
      </div>

      <DataTable
        rows={rows}
        rowKey={(r) => r.material.id}
        href={(r) => stockLink(r.material.id)}
        searchLabel="Search materials"
        initialSort={{ key: "code", descending: false }}
        empty={warehouseId ? `No stock is currently held in ${activeWarehouseName}.` : "No materials found."}
        footer={(shown) => (
          <p data-stock-total className="flex flex-wrap justify-end gap-x-6 tabular-nums">
            <span className="text-muted">{shown.length} materials</span>
            <strong>
              Stock value{warehouseId ? ` in ${activeWarehouseName}` : ""} {rupees(round(sum(shown, (r) => r.value)))}
            </strong>
          </p>
        )}
        filters={[
          { label: "Category", value: (r) => r.material.categoryId, options: categoryOptions(masters) },
          { label: "Stock status", value: (r) => r.status, options: statusOptions("in", "low", "critical", "out") },
          {
            label: "Grade",
            value: (r) => r.material.grade ?? "",
            options: [...new Set(masters.materials.map((m) => m.grade ?? "").filter(Boolean))].map((v) => ({
              value: v,
              label: v,
            })),
          },
        ]}
        columns={[
          { key: "code", label: "Code", value: (r) => r.material.code, mono: true },
          { key: "name", label: "Material", value: (r) => r.material.name },
          { key: "category", label: "Category", value: (r) => nameIn(masters.categories, r.material.categoryId) },
          {
            key: "available",
            label: warehouseId ? "Available (Store)" : "Available",
            value: (r) => r.available,
            render: (r) => (
              <span>
                <span className="font-semibold text-charcoal">{num(r.available)}</span>{" "}
                <span className="text-xs text-muted">{unitSymbol(masters, r.material.stockUnitId)}</span>
                {r.reserved > 0 && (
                  <span className="block text-[10.5px] text-muted">{num(r.reserved)} reserved</span>
                )}
              </span>
            ),
            align: "right",
          },
          {
            key: "min",
            label: "Min Level",
            value: (r) => Number(r.material.minimumStock) || 0,
            render: (r) => `${num(Number(r.material.minimumStock) || 0)} ${unitSymbol(masters, r.material.stockUnitId)}`,
            align: "right",
          },
          {
            key: "wh",
            label: warehouseId ? "Store" : "Locations",
            value: (r) =>
              warehouseId
                ? activeWarehouseName
                : warehousesOf(data, masters, r.material.id).map((w) => w.name).join(", ") || "—",
          },
          { key: "value", label: "Value", value: (r) => r.value, render: (r) => rupees0(r.value), align: "right" },
          {
            key: "status",
            label: "Status",
            value: (r) => statusLabel(r.status),
            render: (r) => <StatusPill status={r.status} />,
          },
        ]}
      />
    </div>
  );
}

function LowStockPanel({ masters, data }: Erp) {
  const rows = alertRows(data, masters);
  const ordered = onOrder(data);
  const count = (status: string) => rows.filter((r) => r.status === status).length;
  return (
    <div className="space-y-4">
      <Kpis
        items={[
          { label: "Total alerts", value: rows.length, hint: "At or below reorder level" },
          { label: "Out of stock", value: count("out"), hint: "Immediate action required" },
          { label: "Critical", value: count("critical"), hint: `≤ ${data.settings.criticalPercent}% of minimum` },
          { label: "Low stock", value: count("low"), hint: "Below reorder point" },
        ]}
      />
      <DataTable
        rows={rows}
        rowKey={(r) => r.material.id}
        href={(r) => stockLink(r.material.id)}
        searchLabel="Search low stock alerts"
        empty="Every material is above its reorder level."
        filters={[{ label: "Status", value: (r) => r.status, options: statusOptions("out", "critical", "low") }]}
        columns={[
          { key: "name", label: "Material", value: (r) => r.material.name },
          {
            key: "current",
            label: "Available",
            value: (r) => r.available,
            render: (r) => `${num(r.available)} ${unitSymbol(masters, r.material.stockUnitId)}`,
            align: "right",
          },
          {
            key: "min",
            label: "Minimum",
            value: (r) => Number(r.material.minimumStock) || 0,
            render: (r) => `${num(Number(r.material.minimumStock) || 0)} ${unitSymbol(masters, r.material.stockUnitId)}`,
            align: "right",
          },
          {
            key: "short",
            label: "Shortage",
            value: (r) => r.shortage,
            render: (r) => (
              <span className="font-semibold text-critical-dark">
                {num(r.shortage)} {unitSymbol(masters, r.material.stockUnitId)}
              </span>
            ),
            align: "right",
          },
          { key: "order", label: "On Order", value: (r) => ordered.get(r.material.id) ?? 0, align: "right" },
          {
            key: "supplier",
            label: "Preferred Supplier",
            value: (r) => nameIn(masters.suppliers, r.material.preferredSupplierId ?? ""),
          },
          {
            key: "status",
            label: "Status",
            value: (r) => statusLabel(r.status),
            render: (r) => <StatusPill status={r.status} />,
          },
        ]}
        actions={(r) => (
          <div className="inline-flex items-center gap-1.5">
            <Button asChild variant="outline" size="sm">
              <Link href={`/purchase/requisitions/new?material=${r.material.id}`}>Request</Link>
            </Button>
            <Button asChild size="sm">
              <Link href={`/purchase/orders/new?material=${r.material.id}`}>
                <ShoppingCart className="size-3.5" /> Order
              </Link>
            </Button>
          </div>
        )}
      />
    </div>
  );
}

function WarehousesPanel({ masters, data }: Erp) {
  const held = [...balances(data.movements).values()].filter((b) => b.quantity > 0);
  const rows = stockRows(data, masters);
  const [expanded, setExpanded] = useState<Record<string, boolean>>(() =>
    masters.warehouses[0] ? { [masters.warehouses[0].id]: true } : {},
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <p className="text-[13px] text-muted">
          Live stock breakdown per warehouse and bin. Configure warehouses or locations in Masters.
        </p>
        <Button asChild variant="outline" size="sm">
          <Link href="/masters/warehouses">Manage warehouses</Link>
        </Button>
      </div>

      <div className="space-y-3">
        {masters.warehouses.map((w) => {
          const here = held.filter((b) => b.warehouseId === w.id);
          const value = sum(
            here,
            (b) => b.quantity * (rows.find((r) => r.material.id === b.materialId)?.averageCost ?? 0),
          );
          const isOpen = Boolean(expanded[w.id]);
          const materialCount = new Set(here.map((b) => b.materialId)).size;

          return (
            <SectionCard
              key={w.id}
              icon={Warehouse}
              title={w.name}
              description={`${w.code} · ${materialCount} materials · ${rupees0(value)}`}
              action={
                <div className="flex items-center gap-3">
                  <Link
                    href={`/masters/warehouses/record?id=${w.id}`}
                    className="text-xs font-medium text-copper-dark hover:underline"
                  >
                    Master record
                  </Link>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setExpanded((prev) => ({ ...prev, [w.id]: !prev[w.id] }))}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-white px-2.5 text-xs font-semibold text-charcoal shadow-[0_1px_2px_rgb(19_29_38_/_0.05)] transition-colors hover:border-copper-light/70 hover:text-copper-dark"
                  >
                    {isOpen ? "Hide" : `Show ${here.length}`}
                    <ChevronDown className={cn("size-3.5 transition-transform duration-200", isOpen && "rotate-180")} />
                  </button>
                </div>
              }
            >
              <div
                className={cn(
                  "grid transition-[grid-template-rows,opacity] duration-250 ease-out",
                  isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
                )}
              >
                <div className="overflow-hidden">
                  {here.length === 0 ? (
                    <p className="py-2 text-center text-[13px] text-muted">No stock is currently held in this warehouse.</p>
                  ) : (
                    <Grid
                      head={["Location", "Material", "Batch", "Quantity"]}
                      numeric={[3]}
                      rows={here
                        .toSorted((a, b) => a.locationId.localeCompare(b.locationId))
                        .map((b) => [
                          w.locations?.find((p) => p.id === b.locationId)?.name ?? "General",
                          <Link key="m" href={stockLink(b.materialId)} className="font-medium hover:text-copper-dark">
                            {nameIn(masters.materials, b.materialId)}
                          </Link>,
                          <Link
                            key="b"
                            href={`/inventory/batches/view?id=${b.batchId}`}
                            className="font-mono text-[11.5px] text-steel hover:text-copper-dark"
                          >
                            {data.batches.find((x) => x.id === b.batchId)?.number ?? "—"}
                          </Link>,
                          `${num(b.quantity)} ${unitSymbol(
                            masters,
                            masters.materials.find((m) => m.id === b.materialId)?.stockUnitId ?? "",
                          )}`,
                        ])}
                    />
                  )}
                </div>
              </div>
              {!isOpen && here.length > 0 && (
                <p className="text-xs text-muted">
                  {here.length} stock position{here.length === 1 ? "" : "s"} across{" "}
                  {new Set(here.map((b) => b.locationId || "general")).size} location(s). Click &ldquo;Show&rdquo; to expand.
                </p>
              )}
            </SectionCard>
          );
        })}
      </div>
    </div>
  );
}

function BatchesPanel({ masters, data }: Erp) {
  return (
    <DataTable
      rows={batchRows(data)}
      rowKey={(r) => r.batch.id}
      href={(r) => `/inventory/batches/view?id=${r.batch.id}`}
      searchLabel="Search batches"
      initialSort={{ key: "date", descending: true }}
      dateOf={(r) => r.batch.receivedDate}
      filters={[
        { label: "Material", value: (r) => r.batch.materialId, options: options(masters.materials) },
        { label: "Supplier", value: (r) => r.batch.supplierId, options: options(masters.suppliers) },
        { label: "Warehouse", value: (r) => r.places.map((p) => p.warehouseId), options: options(masters.warehouses) },
        {
          label: "Status",
          value: (r) => (r.remaining > 0 ? "available" : "depleted"),
          options: statusOptions("available", "depleted"),
        },
      ]}
      columns={[
        { key: "number", label: "Batch No.", value: (r) => r.batch.number, mono: true },
        { key: "material", label: "Material", value: (r) => nameIn(masters.materials, r.batch.materialId) },
        { key: "supplier", label: "Supplier", value: (r) => r.batch.supplierName || "—" },
        { key: "grn", label: "GRN", value: (r) => r.batch.grnNumber || "—", mono: true },
        { key: "date", label: "Received", value: (r) => r.batch.receivedDate, render: (r) => formatDate(r.batch.receivedDate) },
        {
          key: "wh",
          label: "Stored At",
          value: (r) => r.places.map((p) => placeName(masters, p.warehouseId, p.locationId)).join(", ") || "—",
        },
        { key: "remaining", label: "Remaining", value: (r) => r.remaining, align: "right" },
        { key: "unit", label: "Unit", value: (r) => r.batch.unit },
        {
          key: "status",
          label: "Status",
          value: (r) => (r.remaining > 0 ? "Available" : "Depleted"),
          render: (r) => <StatusPill status={r.remaining > 0 ? "available" : "depleted"} />,
        },
      ]}
    />
  );
}

function StockHub({ masters, data, defaultTab }: Erp & { defaultTab: StockTab }) {
  const param = useSearchParams().get("tab") as StockTab | null;
  const initial = param && STOCK_TABS.includes(param) ? param : defaultTab;
  // A chosen tab holds only for the address it was chosen on, so links with ?tab= still work on a revisit.
  const [choice, setChoice] = useState<{ on: StockTab; tab: StockTab }>({ on: initial, tab: initial });
  const tab = choice.on === initial ? choice.tab : initial;
  const setTab = (next: StockTab) => setChoice({ on: initial, tab: next });
  const alertsCount = alertRows(data, masters).length;

  return (
    <div className="space-y-4">
      <PageHeader
        icon={Boxes}
        eyebrow="Inventory Management"
        title="Stock"
        description="Raw material quantities, low-stock alerts, warehouse locations, and batch traceability."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline">
              <Link href="/inventory/adjustments/new">
                <SlidersHorizontal /> Adjust
              </Link>
            </Button>
            <Button asChild>
              <Link href="/inventory/transfers/new">
                <ArrowLeftRight /> Transfer
              </Link>
            </Button>
          </div>
        }
      />

      <SegmentedControl<StockTab>
        label="Stock views"
        value={tab}
        onChange={setTab}
        options={[
          { value: "all", label: "All Stock", icon: <Boxes /> },
          {
            value: "low-stock",
            label: alertsCount > 0 ? `Low Stock (${alertsCount})` : "Low Stock",
            icon: <AlertTriangle />,
          },
          { value: "warehouses", label: "Warehouse Stock", icon: <Warehouse /> },
          { value: "batches", label: "Batches & Lots", icon: <Layers /> },
        ]}
      />

      {tab === "all" && <AllStockPanel masters={masters} data={data} />}
      {tab === "low-stock" && <LowStockPanel masters={masters} data={data} />}
      {tab === "warehouses" && <WarehousesPanel masters={masters} data={data} />}
      {tab === "batches" && <BatchesPanel masters={masters} data={data} />}
    </div>
  );
}

/* ====================== Material stock detail ====================== */

function StockView({ masters, data }: Erp) {
  const id = useSearchParams().get("id");
  const row = stockRows(data, masters).find((r) => r.material.id === id);
  if (!row) return <NotFound back="/inventory/stock" label="Back to stock" />;
  const material = row.material;
  const unit = unitSymbol(masters, material.stockUnitId);
  const held = [...balances(data.movements).values()].filter((b) => b.materialId === material.id && b.quantity > 0);
  const entries = ledger(data.movements).filter((m) => m.materialId === material.id).toReversed();
  const byWarehouse = warehousesOf(data, masters, material.id).map((w) => ({
    ...w,
    quantity: qty(sum(held.filter((b) => b.warehouseId === w.id), (b) => b.quantity)),
  }));
  const last = lastPurchaseCost(data.movements, material.id);
  const expected = receivableOrders(data).find((o) => o.lines.some((l) => l.materialId === material.id));

  return (
    <div className="space-y-4">
      <PageHeader
        icon={Boxes}
        eyebrow={`Material Stock · ${material.code}`}
        title={material.name}
        badge={<StatusPill status={row.status} />}
        description={nameIn(masters.categories, material.categoryId)}
        actions={
          <div className="flex flex-wrap justify-end gap-2">
            {expected && (
              <Button asChild variant="outline">
                <Link href={`/purchase/receipts/new?order=${expected.id}`}>
                  <PackageCheck /> Receive {expected.number}
                </Link>
              </Button>
            )}
            <Button asChild variant="outline">
              <Link href={`/inventory/transfers/new?material=${material.id}`}>
                <ArrowLeftRight /> Transfer
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href={`/inventory/adjustments/new?material=${material.id}`}>
                <SlidersHorizontal /> Adjust
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href={`/purchase/requisitions/new?material=${material.id}`}>Request</Link>
            </Button>
            <Button asChild>
              <Link href={`/purchase/orders/new?material=${material.id}`}>
                <ShoppingCart /> Create PO
              </Link>
            </Button>
          </div>
        }
      />
      <Kpis
        items={[
          {
            label: "Total stock",
            value: `${num(row.total)} ${unit}`,
            hint: `${num(row.available)} available · ${num(row.reserved)} reserved`,
          },
          { label: "Stock value", value: rupees0(row.value) },
          { label: "Average cost", value: rupees(row.averageCost), hint: `per ${unit || "unit"}` },
          { label: "Last purchase rate", value: last ? rupees(last) : "—", hint: `per ${unit || "unit"}` },
        ]}
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <SectionCard title="Material" icon={Boxes}>
          <Facts
            items={[
              ["Grade", material.grade],
              ["Thickness", material.thickness ? `${material.thickness} mm` : ""],
              ["Minimum stock", `${num(Number(material.minimumStock) || 0)} ${unit}`],
              ["Reorder level", `${num(Number(material.reorderLevel) || 0)} ${unit}`],
              ["Preferred supplier", nameIn(masters.suppliers, material.preferredSupplierId ?? "")],
              [
                "Master record",
                <Link
                  key="m"
                  href={`/masters/raw-materials/record?id=${material.id}`}
                  className="font-medium text-copper-dark hover:underline"
                >
                  Open master
                </Link>,
              ],
            ]}
          />
        </SectionCard>
        <SectionCard title="By warehouse" icon={Warehouse}>
          <Grid
            head={["Warehouse", "Quantity", "Value"]}
            numeric={[1, 2]}
            empty="No stock is held."
            rows={byWarehouse.map((w) => [w.name, `${num(w.quantity)} ${unit}`, rupees0(w.quantity * row.averageCost)])}
          />
        </SectionCard>
      </div>
      <SectionCard title="By batch" icon={Layers}>
        <Grid
          head={["Batch", "Stored at", "Quantity"]}
          numeric={[2]}
          empty="No batches hold stock."
          rows={held.map((b) => [
            <Link
              key="b"
              href={`/inventory/batches/view?id=${b.batchId}`}
              className="font-mono text-[11.5px] text-copper-dark hover:underline"
            >
              {data.batches.find((x) => x.id === b.batchId)?.number}
            </Link>,
            placeName(masters, b.warehouseId, b.locationId),
            `${num(b.quantity)} ${unit}`,
          ])}
        />
      </SectionCard>
      <SectionCard title="Stock ledger" icon={ScrollText} description="Every transaction for this material, newest first.">
        <Grid
          head={["Date", "Entry", "Type", "Warehouse", "In", "Out", "Balance", "Reference"]}
          numeric={[4, 5, 6]}
          rows={entries.map((m) => [
            formatDate(m.date),
            m.number,
            TYPE_LABELS[m.type],
            nameIn(masters.warehouses, m.warehouseId),
            m.quantity > 0 ? num(m.quantity) : "",
            m.quantity < 0 ? num(-m.quantity) : "",
            num(m.totalBalance),
            <SourceLink key="s" movement={m} />,
          ])}
        />
      </SectionCard>
    </div>
  );
}

/* ====================== Batch detail ====================== */

function BatchView({ masters, data }: Erp) {
  const id = useSearchParams().get("id");
  const row = batchRows(data).find((r) => r.batch.id === id);
  if (!row) return <NotFound back="/inventory/stock?tab=batches" label="Back to batches" />;
  const { batch } = row;
  return (
    <div className="space-y-4">
      <PageHeader
        icon={Layers}
        eyebrow="Batch / Lot"
        title={batch.number}
        badge={<StatusPill status={row.remaining > 0 ? "available" : "depleted"} />}
        description={nameIn(masters.materials, batch.materialId)}
      />
      <SectionCard title="Traceability" icon={Layers}>
        <Facts
          items={[
            ["Supplier", batch.supplierName],
            [
              "GRN",
              batch.grnId && (
                <Link key="g" href={`/purchase/receipts/view?id=${batch.grnId}`} className="font-medium text-copper-dark hover:underline">
                  {batch.grnNumber}
                </Link>
              ),
            ],
            ["Received", formatDate(batch.receivedDate)],
            ["Grade", batch.grade],
            ["Thickness", batch.thickness ? `${batch.thickness} mm` : ""],
            ["Received quantity", `${num(row.received)} ${batch.unit}`],
            ["Accepted quantity", `${num(row.accepted)} ${batch.unit}`],
            ["Remaining quantity", `${num(row.remaining)} ${batch.unit}`],
          ]}
        />
      </SectionCard>
      <SectionCard title="Current location" icon={Warehouse}>
        <Grid
          head={["Stored at", "Quantity"]}
          numeric={[1]}
          empty="This batch is used up."
          rows={row.places.map((p) => [placeName(masters, p.warehouseId, p.locationId), `${num(p.quantity)} ${batch.unit}`])}
        />
      </SectionCard>
      <SectionCard title="Movements" icon={ScrollText}>
        <Grid
          head={["Date", "Type", "Warehouse", "Quantity", "Reference"]}
          numeric={[3]}
          rows={data.movements
            .filter((m) => m.batchId === batch.id)
            .map((m) => [
              formatDate(m.date),
              TYPE_LABELS[m.type],
              nameIn(masters.warehouses, m.warehouseId),
              `${m.quantity > 0 ? "+" : ""}${num(m.quantity)}`,
              <SourceLink key="s" movement={m} />,
            ])}
        />
      </SectionCard>
    </div>
  );
}

/* ====================== Ledger & Valuation Hub ====================== */

type LedgerTab = "ledger" | "valuation";
const LEDGER_TABS: readonly LedgerTab[] = ["ledger", "valuation"];

function LedgerPanel({ masters, data }: Erp) {
  const rows = ledger(data.movements).toReversed();
  return (
    <DataTable
      rows={rows}
      rowKey={(m) => m.id}
      searchLabel="Search by reference, material or batch"
      dateOf={(m) => m.date}
      filters={[
        { label: "Material", value: (m) => m.materialId, options: options(masters.materials) },
        { label: "Warehouse", value: (m) => m.warehouseId, options: options(masters.warehouses) },
        {
          label: "Type",
          value: (m) => m.type,
          options: Object.entries(TYPE_LABELS).map(([value, label]) => ({ value, label })),
        },
      ]}
      columns={[
        { key: "date", label: "Date", value: (m) => m.date, render: (m) => formatDate(m.date) },
        { key: "number", label: "Entry No.", value: (m) => m.number, mono: true },
        { key: "material", label: "Material", value: (m) => nameIn(masters.materials, m.materialId) },
        { key: "type", label: "Type", value: (m) => TYPE_LABELS[m.type] },
        { key: "wh", label: "Warehouse", value: (m) => nameIn(masters.warehouses, m.warehouseId) },
        {
          key: "batch",
          label: "Batch",
          value: (m) => data.batches.find((b) => b.id === m.batchId)?.number ?? "—",
          mono: true,
        },
        {
          key: "in",
          label: "In",
          value: (m) => (m.quantity > 0 ? m.quantity : 0),
          render: (m) => (m.quantity > 0 ? <span className="font-semibold text-success">{num(m.quantity)}</span> : ""),
          align: "right",
        },
        {
          key: "out",
          label: "Out",
          value: (m) => (m.quantity < 0 ? -m.quantity : 0),
          render: (m) => (m.quantity < 0 ? <span className="font-semibold text-critical-dark">{num(-m.quantity)}</span> : ""),
          align: "right",
        },
        { key: "whb", label: "Store Balance", value: (m) => m.warehouseBalance, align: "right" },
        { key: "tb", label: "Total Balance", value: (m) => m.totalBalance, align: "right" },
        { key: "unit", label: "Unit", value: (m) => m.unit },
        { key: "ref", label: "Reference", value: (m) => m.sourceNumber, render: (m) => <SourceLink movement={m} /> },
      ]}
    />
  );
}

function ValuationPanel({ masters, data }: Erp) {
  const rows = stockRows(data, masters);
  const total = round(sum(rows, (r) => r.value));
  const categories = categoryOptions(masters)
    .map((c) => ({ ...c, value_: round(sum(rows.filter((r) => r.material.categoryId === c.value), (r) => r.value)) }))
    .filter((c) => c.value_ > 0)
    .sort((a, b) => b.value_ - a.value_);
  const rate = (r: StockRow) => lastPurchaseCost(data.movements, r.material.id) ?? 0;

  return (
    <div className="space-y-4">
      <Kpis
        items={[
          { label: "Total stock value", value: rupees0(total), hint: "Weighted average cost" },
          { label: "Materials holding value", value: rows.filter((r) => r.value > 0).length },
          {
            label: "Largest category",
            value: categories[0]?.label ?? "—",
            hint: categories[0] && rupees0(categories[0].value_),
          },
          { label: "Ledger entries", value: data.movements.length },
        ]}
      />
      <DataTable
        rows={rows}
        rowKey={(r) => r.material.id}
        href={(r) => stockLink(r.material.id)}
        searchLabel="Search materials"
        initialSort={{ key: "value", descending: true }}
        filters={[{ label: "Category", value: (r) => r.material.categoryId, options: categoryOptions(masters) }]}
        columns={[
          { key: "name", label: "Material", value: (r) => r.material.name },
          {
            key: "qty",
            label: "Quantity",
            value: (r) => r.total,
            render: (r) => `${num(r.total)} ${unitSymbol(masters, r.material.stockUnitId)}`,
            align: "right",
          },
          { key: "rate", label: "Last Purchase Rate", value: rate, render: (r) => (rate(r) ? rupees(rate(r)) : "—"), align: "right" },
          {
            key: "avg",
            label: "Average Cost",
            value: (r) => r.averageCost,
            render: (r) => (r.averageCost ? rupees(r.averageCost) : "—"),
            align: "right",
          },
          { key: "value", label: "Stock Value", value: (r) => r.value, render: (r) => rupees(r.value), align: "right" },
        ]}
      />
      <SectionCard title="How values are calculated" icon={IndianRupee}>
        <ul className="list-disc space-y-1 pl-5 text-[13px] text-muted">
          <li>A confirmed receipt adds accepted quantity at the order price after discount, excluding GST and other charges.</li>
          <li>Average cost is total value divided by total quantity across all warehouses.</li>
          <li>Returns and adjustments are priced at the current average cost so they keep unit valuation stable.</li>
          <li>Transfers move quantity between warehouses without changing company value.</li>
        </ul>
      </SectionCard>
    </div>
  );
}

function LedgerValuationHub({ masters, data, defaultTab }: Erp & { defaultTab: LedgerTab }) {
  const param = useSearchParams().get("tab") as LedgerTab | null;
  const initial = param && LEDGER_TABS.includes(param) ? param : defaultTab;
  const [choice, setChoice] = useState<{ on: LedgerTab; tab: LedgerTab }>({ on: initial, tab: initial });
  const tab = choice.on === initial ? choice.tab : initial;
  const setTab = (next: LedgerTab) => setChoice({ on: initial, tab: next });

  return (
    <div className="space-y-4">
      <PageHeader
        icon={tab === "ledger" ? ScrollText : IndianRupee}
        eyebrow="Inventory Management"
        title="Ledger & Valuation"
        description="Complete stock movement audit trail and weighted-average inventory value."
      />
      <SegmentedControl<LedgerTab>
        label="Ledger and valuation views"
        value={tab}
        onChange={setTab}
        options={[
          { value: "ledger", label: "Stock Ledger", icon: <ScrollText /> },
          { value: "valuation", label: "Stock Valuation", icon: <IndianRupee /> },
        ]}
      />
      {tab === "ledger" ? <LedgerPanel masters={masters} data={data} /> : <ValuationPanel masters={masters} data={data} />}
    </div>
  );
}

export const MaterialStock = () => <ErpGate>{(erp) => <StockHub {...erp} defaultTab="all" />}</ErpGate>;
export const LowStock = () => <ErpGate>{(erp) => <StockHub {...erp} defaultTab="low-stock" />}</ErpGate>;
export const Warehouses = () => <ErpGate>{(erp) => <StockHub {...erp} defaultTab="warehouses" />}</ErpGate>;
export const Batches = () => <ErpGate>{(erp) => <StockHub {...erp} defaultTab="batches" />}</ErpGate>;

export const MaterialStockView = () => <ErpGate>{(erp) => <StockView {...erp} />}</ErpGate>;
export const BatchDetail = () => <ErpGate>{(erp) => <BatchView {...erp} />}</ErpGate>;

export const StockLedger = () => <ErpGate>{(erp) => <LedgerValuationHub {...erp} defaultTab="ledger" />}</ErpGate>;
export const Valuation = () => <ErpGate>{(erp) => <LedgerValuationHub {...erp} defaultTab="valuation" />}</ErpGate>;
