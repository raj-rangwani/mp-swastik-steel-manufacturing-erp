"use client";

/* Unified Inventory views: Stock Hub (All / Low Stock / Warehouses / Batches) and Ledger & Valuation Hub. */
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { usePermissions } from "@/auth/use-permissions";
import { useState } from "react";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Boxes,
  ChevronDown,
  IndianRupee,
  Layers,
  PackageCheck,
  ScrollText,
  ShoppingCart,
  SlidersHorizontal,
  TrendingUp,
  Warehouse,
} from "lucide-react";
import { PageHeader } from "@/components/masters/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { UnifiedStockPage, type RawSubTab } from "./stock-view";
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
  material_return: "Production Return",
  dispatch: "Sales / Dispatch",
};

const SOURCE_PATH = {
  grn: "/purchase/receipts",
  return: "/purchase/returns",
  adjustment: "/inventory/adjustments",
  transfer: "/inventory/transfers",
} as const;

const PRODUCTION_SOURCE = "/manufacturing/work-orders/view?tab=materials&doc=";

export function SourceLink({ movement }: { movement: Movement }) {
  const { canAccessPath } = usePermissions();
  if (movement.sourceType === "opening") return <>Opening balance</>;
  const href =
    movement.sourceType === "material_issue" || movement.sourceType === "material_return"
      ? `${PRODUCTION_SOURCE}${movement.sourceId}`
      : `${SOURCE_PATH[movement.sourceType]}/view?id=${movement.sourceId}`;
  // The number is still useful to a role that cannot open the document behind it.
  if (!canAccessPath(href.split("?")[0])) return <span className="whitespace-nowrap">{movement.sourceNumber}</span>;
  return (
    <Link href={href} className="whitespace-nowrap font-medium text-copper-dark hover:underline">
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

type StockTab = RawSubTab;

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
          { key: "reorder", label: "Reorder Level", value: (r) => Number(r.material.reorderLevel) || 0, align: "right" },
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
  const alertsCount = alertRows(data, masters).length;
  return (
    <UnifiedStockPage
      erp={{ masters, data }}
      defaultTab={defaultTab}
      alertsCount={alertsCount}
      typeLabels={TYPE_LABELS}
      renderSourceLink={(movement) => <SourceLink movement={movement} />}
      renderLowStock={() => <LowStockPanel masters={masters} data={data} />}
      renderWarehouses={() => <WarehousesPanel masters={masters} data={data} />}
      renderBatches={() => <BatchesPanel masters={masters} data={data} />}
    />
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
type DirectionFilter = "all" | "in" | "out" | "transfer";

const MOVEMENT_BADGE: Record<MovementType, string> = {
  opening: "bg-steel/10 text-steel ring-1 ring-steel/20",
  grn: "bg-success/12 text-[#047857] ring-1 ring-success/25",
  material_return: "bg-success/12 text-[#047857] ring-1 ring-success/25",
  adjustment_in: "bg-amber/15 text-[#a35a00] ring-1 ring-amber/25",
  material_issue: "bg-copper/12 text-copper-dark ring-1 ring-copper/25",
  purchase_return: "bg-critical/10 text-critical-dark ring-1 ring-critical/25",
  adjustment_out: "bg-critical/10 text-critical-dark ring-1 ring-critical/25",
  dispatch: "bg-critical/10 text-critical-dark ring-1 ring-critical/25",
  transfer_in: "bg-steel/12 text-steel ring-1 ring-steel/25",
  transfer_out: "bg-steel/12 text-steel ring-1 ring-steel/25",
};

function LedgerStatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone,
  active,
  onClick,
}: {
  label: string;
  value: React.ReactNode;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
  tone: "steel" | "success" | "critical" | "copper" | "amber";
  active?: boolean;
  onClick?: () => void;
}) {
  const styles = {
    steel: { bar: "from-blue-800 to-sky-500", wash: "from-blue-600/[0.07]", icon: "bg-blue-600/12 text-blue-700 ring-1 ring-blue-600/25", text: "text-charcoal", ring: "border-steel/50 ring-2 ring-steel/20" },
    success: { bar: "from-success to-[#34d399]", wash: "from-success/[0.07]", icon: "bg-success/15 text-[#047857] ring-1 ring-success/25", text: "text-[#047857]", ring: "border-success/55 ring-2 ring-success/20" },
    critical: { bar: "from-critical to-[#f87171]", wash: "from-critical/[0.07]", icon: "bg-critical/14 text-critical-dark ring-1 ring-critical/25", text: "text-critical-dark", ring: "border-critical/55 ring-2 ring-critical/20" },
    copper: { bar: "from-copper to-copper-light", wash: "from-copper/[0.07]", icon: "bg-copper/15 text-copper-dark ring-1 ring-copper/20", text: "text-charcoal", ring: "border-copper/55 ring-2 ring-copper/20" },
    amber: { bar: "from-amber to-[#fbbf24]", wash: "from-amber/[0.08]", icon: "bg-amber/18 text-[#a35a00] ring-1 ring-amber/25", text: "text-charcoal", ring: "border-amber/60 ring-2 ring-amber/20" },
  }[tone];

  const card = (
    <Card
      className={cn(
        "group relative h-full animate-rise overflow-hidden bg-linear-to-br to-white px-4 py-3.5 transition-all duration-200",
        styles.wash,
        onClick && "cursor-pointer hover:-translate-y-0.5 hover:shadow-lift",
        active && styles.ring,
      )}
    >
      <span className={cn("absolute inset-x-0 top-0 h-[3px] bg-linear-to-r", styles.bar)} />
      <div className="flex items-start justify-between gap-2.5">
        <div className="min-w-0">
          <p className="text-xs font-medium text-muted">{label}</p>
          <p className={cn("mt-1 truncate text-[1.4rem] font-bold leading-tight tabular-nums tracking-tight", styles.text)}>
            {value}
          </p>
        </div>
        <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl transition-transform group-hover:scale-105", styles.icon)}>
          <Icon className="size-4" />
        </span>
      </div>
      <p className="mt-1.5 truncate text-[11.5px] text-muted">{hint}</p>
    </Card>
  );

  return onClick ? (
    <button type="button" onClick={onClick} className="block text-left focus-visible:outline-none">
      {card}
    </button>
  ) : (
    card
  );
}

function LedgerPanel({ masters, data }: Erp) {
  const [direction, setDirection] = useState<DirectionFilter>("all");
  const allRows = ledger(data.movements).toReversed();

  const isTransfer = (m: Movement) => m.type === "transfer_in" || m.type === "transfer_out";
  const inCount = allRows.filter((m) => m.quantity > 0 && !isTransfer(m)).length;
  const outCount = allRows.filter((m) => m.quantity < 0 && !isTransfer(m)).length;
  const transferCount = allRows.filter(isTransfer).length;
  const uniqueMaterials = new Set(allRows.map((m) => m.materialId)).size;

  const filtered = allRows.filter((m) => {
    if (direction === "all") return true;
    if (direction === "transfer") return isTransfer(m);
    if (direction === "in") return m.quantity > 0 && !isTransfer(m);
    return m.quantity < 0 && !isTransfer(m);
  });

  const chips: { id: DirectionFilter; label: string; count: number; tone: string }[] = [
    { id: "all", label: "All Movements", count: allRows.length, tone: "border-graphite bg-charcoal text-white" },
    { id: "in", label: "Stock IN", count: inCount, tone: "border-success/50 bg-[#047857] text-white" },
    { id: "out", label: "Stock OUT", count: outCount, tone: "border-critical/50 bg-critical-dark text-white" },
    { id: "transfer", label: "Transfers", count: transferCount, tone: "border-steel/50 bg-steel text-white" },
  ];

  return (
    <div className="space-y-4">
      {/* Interactive Color-Coded Summary KPIs */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <LedgerStatCard
          label="Total Entries"
          value={num(allRows.length)}
          hint={`${num(uniqueMaterials)} materials tracked`}
          icon={ScrollText}
          tone="steel"
          active={false}
          onClick={() => setDirection("all")}
        />
        <LedgerStatCard
          label="Stock Received (IN)"
          value={num(inCount)}
          hint="GRN receipts, returns & adj. in"
          icon={ArrowDownLeft}
          tone="success"
          active={direction === "in"}
          onClick={() => setDirection((d) => (d === "in" ? "all" : "in"))}
        />
        <LedgerStatCard
          label="Stock Issued (OUT)"
          value={num(outCount)}
          hint="Material issues, returns & dispatch"
          icon={ArrowUpRight}
          tone="critical"
          active={direction === "out"}
          onClick={() => setDirection((d) => (d === "out" ? "all" : "out"))}
        />
        <LedgerStatCard
          label="Warehouse Transfers"
          value={num(transferCount)}
          hint="Internal store-to-store moves"
          icon={ArrowLeftRight}
          tone="amber"
          active={direction === "transfer"}
          onClick={() => setDirection((d) => (d === "transfer" ? "all" : "transfer"))}
        />
      </div>

      {/* Direction Quick Chips */}
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter stock direction">
        {chips.map((chip) => {
          const active = direction === chip.id;
          return (
            <button
              key={chip.id}
              type="button"
              aria-pressed={active}
              onClick={() => setDirection(chip.id)}
              className={cn(
                "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-all duration-150",
                active
                  ? `${chip.tone} shadow-xs`
                  : "border-line bg-white/90 text-steel hover:border-copper-light/70 hover:text-charcoal",
              )}
            >
              <span>{chip.label}</span>
              <span
                className={cn(
                  "rounded-full px-1.5 py-px text-[10px] tabular-nums",
                  active ? "bg-white/20 text-white" : "bg-canvas text-muted",
                )}
              >
                {chip.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Clean, Readable 7-Column Color-Coded Ledger Table */}
      <DataTable
        rows={filtered}
        rowKey={(m) => m.id}
        searchLabel="Search entry, material, batch or reference"
        dateOf={(m) => m.date}
        empty="No stock movements match your filters."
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
          {
            key: "date",
            label: "Date & Entry",
            value: (m) => `${m.date} ${m.number}`,
            render: (m) => (
              <div className="whitespace-nowrap">
                <p className="font-semibold text-charcoal">{formatDate(m.date)}</p>
                <p className="mt-0.5 font-mono text-[10.5px] font-medium text-muted">{m.number}</p>
              </div>
            ),
          },
          {
            key: "material",
            label: "Material & Batch",
            value: (m) => `${nameIn(masters.materials, m.materialId)} ${data.batches.find((b) => b.id === m.batchId)?.number ?? ""}`,
            render: (m) => {
              const batchNo = data.batches.find((b) => b.id === m.batchId)?.number;
              return (
                <div className="min-w-44">
                  <p className="font-semibold text-charcoal">{nameIn(masters.materials, m.materialId)}</p>
                  {batchNo && (
                    <span className="mt-0.5 inline-flex rounded bg-canvas px-1.5 py-px font-mono text-[10px] font-medium text-steel ring-1 ring-line/70">
                      {batchNo}
                    </span>
                  )}
                </div>
              );
            },
          },
          {
            key: "type",
            label: "Movement",
            value: (m) => TYPE_LABELS[m.type],
            render: (m) => (
              <span className={cn("inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold", MOVEMENT_BADGE[m.type])}>
                {TYPE_LABELS[m.type]}
              </span>
            ),
          },
          {
            key: "wh",
            label: "Warehouse",
            value: (m) => nameIn(masters.warehouses, m.warehouseId),
            render: (m) => (
              <span className="whitespace-nowrap text-[12.5px] font-medium text-steel">
                {nameIn(masters.warehouses, m.warehouseId)}
              </span>
            ),
          },
          {
            key: "change",
            label: "In / Out",
            value: (m) => m.quantity,
            align: "right",
            render: (m) => {
              const incoming = m.quantity > 0;
              const abs = Math.abs(m.quantity);
              return (
                <span
                  className={cn(
                    "inline-flex items-center gap-0.5 whitespace-nowrap rounded-md px-2 py-0.5 text-[12px] font-bold tabular-nums",
                    incoming
                      ? "bg-success/12 text-[#047857] ring-1 ring-success/25"
                      : "bg-critical/10 text-critical-dark ring-1 ring-critical/25",
                  )}
                >
                  {incoming ? "+" : "−"}
                  {num(abs)}
                  <span className="ml-0.5 text-[10.5px] font-medium opacity-80">{m.unit}</span>
                </span>
              );
            },
          },
          {
            key: "balance",
            label: "Balance",
            value: (m) => m.totalBalance,
            align: "right",
            render: (m) => (
              <div className="whitespace-nowrap text-right">
                <p className="font-bold tabular-nums text-charcoal">
                  {num(m.totalBalance)} <span className="text-[11px] font-normal text-muted">{m.unit}</span>
                </p>
                {m.warehouseBalance !== m.totalBalance && (
                  <p className="text-[10.5px] tabular-nums text-muted">Store: {num(m.warehouseBalance)}</p>
                )}
              </div>
            ),
          },
          {
            key: "ref",
            label: "Reference",
            value: (m) => m.sourceNumber,
            render: (m) => (
              <span className="font-mono text-[11.5px] font-semibold">
                <SourceLink movement={m} />
              </span>
            ),
          },
        ]}
      />
    </div>
  );
}

function ValuationPanel({ masters, data }: Erp) {
  const rows = stockRows(data, masters);
  const total = round(sum(rows, (r) => r.value));
  const valuedCount = rows.filter((r) => r.value > 0).length;
  const categories = categoryOptions(masters)
    .map((c) => ({ ...c, value_: round(sum(rows.filter((r) => r.material.categoryId === c.value), (r) => r.value)) }))
    .filter((c) => c.value_ > 0)
    .sort((a, b) => b.value_ - a.value_);
  const rate = (r: StockRow) => lastPurchaseCost(data.movements, r.material.id) ?? 0;
  const catName = (id: string) => masters.categories.find((c) => c.id === id)?.name ?? "";

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <LedgerStatCard
          label="Total Stock Value"
          value={rupees0(total)}
          hint="Weighted average cost"
          icon={IndianRupee}
          tone="copper"
        />
        <LedgerStatCard
          label="Valued Materials"
          value={num(valuedCount)}
          hint={`of ${num(rows.length)} total materials`}
          icon={Boxes}
          tone="steel"
        />
        <LedgerStatCard
          label="Largest Category"
          value={categories[0]?.label ?? "—"}
          hint={categories[0] ? `${rupees0(categories[0].value_)} held` : "No valued stock"}
          icon={TrendingUp}
          tone="success"
        />
        <LedgerStatCard
          label="Ledger Entries"
          value={num(data.movements.length)}
          hint="Audited stock movements"
          icon={ScrollText}
          tone="amber"
        />
      </div>

      <DataTable
        rows={rows}
        rowKey={(r) => r.material.id}
        href={(r) => stockLink(r.material.id)}
        searchLabel="Search materials"
        initialSort={{ key: "value", descending: true }}
        filters={[{ label: "Category", value: (r) => r.material.categoryId, options: categoryOptions(masters) }]}
        columns={[
          {
            key: "name",
            label: "Material",
            value: (r) => `${r.material.name} ${r.material.code}`,
            render: (r) => (
              <div className="min-w-48">
                <p className="font-semibold text-charcoal">{r.material.name}</p>
                <p className="mt-0.5 text-[11px] text-muted">
                  <span className="font-mono text-steel">{r.material.code}</span>
                  {catName(r.material.categoryId) ? ` · ${catName(r.material.categoryId)}` : ""}
                </p>
              </div>
            ),
          },
          {
            key: "qty",
            label: "Quantity",
            value: (r) => r.total,
            render: (r) => (
              <span className="font-semibold tabular-nums text-charcoal">
                {num(r.total)} <span className="text-[11px] font-normal text-muted">{unitSymbol(masters, r.material.stockUnitId)}</span>
              </span>
            ),
            align: "right",
          },
          {
            key: "rate",
            label: "Last Purchase Rate",
            value: rate,
            render: (r) => <span className="tabular-nums text-steel">{rate(r) ? rupees(rate(r)) : "—"}</span>,
            align: "right",
          },
          {
            key: "avg",
            label: "Average Cost",
            value: (r) => r.averageCost,
            render: (r) => <span className="font-medium tabular-nums text-charcoal">{r.averageCost ? rupees(r.averageCost) : "—"}</span>,
            align: "right",
          },
          {
            key: "value",
            label: "Stock Value",
            value: (r) => r.value,
            align: "right",
            render: (r) => {
              const pct = total > 0 ? Math.round((r.value / total) * 100) : 0;
              return (
                <div className="ml-auto min-w-36 text-right">
                  <p className="font-bold tabular-nums text-copper-dark">{rupees(r.value)}</p>
                  {total > 0 && r.value > 0 && (
                    <div className="mt-1 flex items-center justify-end gap-1.5">
                      <div className="h-1.5 w-16 overflow-hidden rounded-full bg-line">
                        <div
                          className="h-full rounded-full bg-linear-to-r from-copper to-copper-light"
                          style={{ width: `${Math.max(3, Math.min(100, pct))}%` }}
                        />
                      </div>
                      <span className="w-7 text-[10px] font-semibold tabular-nums text-muted">{pct}%</span>
                    </div>
                  )}
                </div>
              );
            },
          },
        ]}
      />

      <SectionCard title="How values are calculated" icon={IndianRupee}>
        <ul className="grid gap-2 text-[12.5px] text-steel sm:grid-cols-2">
          <li className="flex items-start gap-2">
            <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-success" />
            Confirmed receipts add accepted quantity at order price after discount, excluding GST.
          </li>
          <li className="flex items-start gap-2">
            <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-copper" />
            Average cost equals total value divided by total quantity across all warehouses.
          </li>
          <li className="flex items-start gap-2">
            <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-amber" />
            Returns and adjustments use the current average cost to keep unit valuation stable.
          </li>
          <li className="flex items-start gap-2">
            <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-steel" />
            Transfers move quantity between stores without altering total company stock value.
          </li>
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
