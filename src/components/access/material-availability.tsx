"use client";

/*
 * Raw material as production needs it: how much is there, how much is spoken for
 * and how it moved. No rate or value is shown, and nothing can be changed here.
 */
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Boxes } from "lucide-react";
import { PageHeader } from "@/components/masters/page-header";
import { DataTable, ErpGate, Grid, Kpis, NotFound, num, placeName, StatusPill, statusOptions, type Erp } from "@/components/ops/kit";
import { TYPE_LABELS } from "@/components/ops/stock-pages";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/format";
import { unitOf } from "@/operations/core";
import { balances, stockRows, type StockRow } from "@/operations/stock";

const view = (id: string) => `/inventory/stock/view?id=${id}`;

function List({ data, masters }: Erp) {
  const rows = stockRows(data, masters).filter((r) => r.material.status === "active");
  const unit = (r: StockRow) => unitOf(masters, r.material.stockUnitId).symbol;
  return (
    <div className="space-y-4">
      <PageHeader icon={Boxes} eyebrow="Inventory" title="Material Availability" description="Raw material on hand and free to use. Material is issued from a work order." />
      <Kpis
        items={[
          { label: "Materials", value: num(rows.length) },
          { label: "Low or Critical", value: num(rows.filter((r) => r.status === "low" || r.status === "critical").length) },
          { label: "Out of Stock", value: num(rows.filter((r) => r.status === "out").length) },
          { label: "Reserved for Work", value: num(rows.filter((r) => r.reserved > 0).length), hint: "Materials with a reservation" },
        ]}
      />
      <DataTable<StockRow>
        rows={rows}
        rowKey={(r) => r.material.id}
        href={(r) => view(r.material.id)}
        searchLabel="Search material name or code"
        filters={[{ label: "Status", value: (r) => r.status, options: statusOptions("in", "low", "critical", "out") }]}
        columns={[
          { key: "code", label: "Code", value: (r) => r.material.code, mono: true },
          { key: "name", label: "Material", value: (r) => r.material.name },
          { key: "total", label: "On hand", value: (r) => r.total, render: (r) => `${num(r.total)} ${unit(r)}`, align: "right" },
          { key: "reserved", label: "Reserved", value: (r) => r.reserved, render: (r) => num(r.reserved), align: "right" },
          { key: "available", label: "Available", value: (r) => r.available, render: (r) => `${num(r.available)} ${unit(r)}`, align: "right" },
          { key: "min", label: "Minimum", value: (r) => Number(r.material.minimumStock) || 0, align: "right" },
          { key: "status", label: "Status", value: (r) => r.status, render: (r) => <StatusPill status={r.status} /> },
        ]}
      />
    </div>
  );
}

function Detail({ erp: { data, masters }, row }: { erp: Erp; row: StockRow }) {
  const { material } = row;
  const unit = unitOf(masters, material.stockUnitId).symbol;
  const held = [...balances(data.movements).values()].filter((b) => b.materialId === material.id && b.quantity !== 0);
  const moves = data.movements.filter((m) => m.materialId === material.id).toSorted((a, b) => b.seq - a.seq);
  return (
    <div className="space-y-4">
      <PageHeader
        icon={Boxes}
        eyebrow="Raw material"
        title={material.name}
        badge={<StatusPill status={row.status} />}
        description={material.code}
        actions={
          <Button asChild variant="outline">
            <Link href="/inventory/stock">All materials</Link>
          </Button>
        }
      />
      <Kpis
        items={[
          { label: "On Hand", value: `${num(row.total)} ${unit}` },
          { label: "Reserved", value: `${num(row.reserved)} ${unit}` },
          { label: "Available", value: `${num(row.available)} ${unit}` },
          { label: "Minimum Stock", value: `${num(Number(material.minimumStock) || 0)} ${unit}` },
        ]}
      />
      <SectionCard title="Where it is">
        <Grid head={["Location", "Batch", "Quantity"]} numeric={[2]} empty="None in stock." rows={held.map((b) => [placeName(masters, b.warehouseId, b.locationId), data.batches.find((x) => x.id === b.batchId)?.number ?? "—", `${num(b.quantity)} ${unit}`])} />
      </SectionCard>
      <SectionCard title="Stock history">
        <Grid
          head={["Date", "Movement", "Reference", "Warehouse", "Quantity"]}
          numeric={[4]}
          empty="No movement yet."
          rows={moves.map((m) => [formatDate(m.date), TYPE_LABELS[m.type], m.sourceNumber, placeName(masters, m.warehouseId, m.locationId), `${m.quantity > 0 ? "+" : ""}${num(m.quantity)} ${unit}`])}
        />
      </SectionCard>
    </div>
  );
}

function Screen(erp: Erp) {
  const id = useSearchParams().get("id");
  if (!id) return <List {...erp} />;
  const row = stockRows(erp.data, erp.masters).find((r) => r.material.id === id);
  if (!row) return <NotFound back="/inventory/stock" label="All materials" />;
  return <Detail erp={erp} row={row} />;
}

export const MaterialAvailability = () => <ErpGate>{(erp) => <Screen {...erp} />}</ErpGate>;
