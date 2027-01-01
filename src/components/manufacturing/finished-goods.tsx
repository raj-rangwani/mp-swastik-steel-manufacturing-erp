"use client";

/* The Finished Goods workspace: what is available, where it is and how it got there. */
import { Allowed } from "@/components/access/allowed";
import Link from "next/link";
import { useState } from "react";
import { Printer } from "lucide-react";
import { DataTable, ErpGate, Facts, Grid, nameIn, num, options, placeName, StatusPill, statusOptions, type Erp } from "@/components/ops/kit";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { formatDate } from "@/lib/format";
import { finishedKey, finishedStock, finishedSummary, RECENT_DAYS, type FinishedRow } from "@/operations/finished-goods";
import { allocate } from "@/operations/fulfilment";
import { failedChecks } from "@/operations/quality";
import type { FinishedMovement } from "@/types/quality";
import { Drawer, ManufacturingHeader, todayDate, workOrderPath, specSummary } from "./common";
import { printPath, qualityPath } from "./quality";

const TYPE_LABELS: Record<FinishedMovement["type"], string> = { qc_receipt: "Received from inspection", dispatch: "Dispatch" };

type Stock = FinishedRow & { specs: string; producedOn: string; warehouse: string; status: "available" | "depleted" };

function stockList({ data, masters }: Erp): Stock[] {
  return finishedStock(data).map((row) => {
    const order = data.workOrders.find((o) => o.id === row.workOrderId);
    return {
      ...row,
      specs: order ? specSummary(order.specs) : "",
      // The day manufacturing finished.
      producedOn: order?.entries.at(-1)?.date ?? row.receivedDate,
      warehouse: placeName(masters, row.warehouseId, row.locationId),
      status: row.quantity > 0 ? "available" : "depleted",
    };
  });
}

function Details({ erp: { data, masters }, row, onClose }: { erp: Erp; row: Stock; onClose: () => void }) {
  const product = masters.products.find((p) => p.id === row.productId);
  const inspections = data.inspections.filter((i) => i.workOrderId === row.workOrderId);
  const movements = data.finishedMovements.filter((m) => finishedKey(m) === row.key);
  return (
    <Drawer
      title={row.productName}
      description={`${row.workOrderNumber} · ${row.warehouse}`}
      onClose={onClose}
      footer={
        <>
          <Allowed to="/manufacturing/work-orders/view"><Button asChild variant="outline">
            <Link href={workOrderPath(row.workOrderId)}>Open work order</Link>
          </Button></Allowed>
          <Allowed to="/manufacturing/work-orders/view"><Button asChild>
            <Link href={qualityPath(row.workOrderId)}>Inspection details</Link>
          </Button></Allowed>
        </>
      }
    >
      <Facts
        items={[
          ["Product code", row.productCode],
          ["Category", nameIn(masters.categories, product?.categoryId ?? "")],
          ["Specifications", row.specs],
          ["Available", `${num(row.quantity)} ${row.unit}`],
          ["Warehouse", row.warehouse],
          ["Work order", row.workOrderNumber],
          ["Production date", formatDate(row.producedOn)],
          ["Status", <StatusPill key="s" status={row.status} />],
        ]}
      />
      <div>
        <p className="mb-1 text-[13px] font-semibold">Inspection results</p>
        <Grid
          head={["Inspection", "Date", "Accepted", "Rework", "Rejected", "Checks", "Print"]}
          numeric={[2, 3, 4]}
          rows={inspections.map((i) => [
            <span key="n" className="whitespace-nowrap font-mono text-[11.5px] font-semibold">
              {i.number}
            </span>,
            formatDate(i.date),
            i.accepted,
            i.rework,
            i.rejected,
            failedChecks(i.checks).length ? `${failedChecks(i.checks).length} failed` : "All passed",
            <span key="p" className="flex gap-1">
              <Allowed to="/manufacturing/print"><Button asChild variant="ghost" size="icon" className="size-7">
                <Link href={printPath("inspection", i.id)} aria-label={`Print inspection report ${i.number}`} title="Inspection report">
                  <Printer />
                </Link>
              </Button></Allowed>
              {i.receiptNumber && (
                <Allowed to="/manufacturing/print" otherwise={<span className="font-mono text-[11.5px]">{i.receiptNumber}</span>}><Button asChild variant="outline" size="sm" className="h-7">
                  <Link href={printPath("receipt", i.id)}>{i.receiptNumber}</Link>
                </Button></Allowed>
              )}
            </span>,
          ])}
        />
      </div>
      <div>
        <p className="mb-1 text-[13px] font-semibold">Stock movements</p>
        <Grid
          head={["Date", "Movement", "Reference", "Quantity"]}
          numeric={[3]}
          rows={movements.map((m) => [formatDate(m.date), TYPE_LABELS[m.type], m.sourceNumber, `${m.quantity > 0 ? "+" : ""}${num(m.quantity)} ${m.unit}`])}
        />
      </div>
    </Drawer>
  );
}

type View = "stock" | "history";

function Page(erp: Erp) {
  const { data, masters } = erp;
  const [view, setView] = useState<View>("stock");
  const [openKey, setOpenKey] = useState("");
  const rows = stockList(erp);
  const summary = finishedSummary(data, todayDate());
  const held = [...allocate(data).claims.values()].flat().reduce((total, claim) => total + claim.quantity, 0);
  const open = rows.find((r) => r.key === openKey);
  const productFilter = <T extends { productId: string }>() => ({ label: "Product", value: (r: T) => r.productId, options: options(masters.products.filter((p) => data.finishedMovements.some((m) => m.productId === p.id))) });
  const warehouseFilter = <T extends { warehouseId: string }>() => ({ label: "Warehouse", value: (r: T) => r.warehouseId, options: options(masters.warehouses.filter((w) => data.finishedMovements.some((m) => m.warehouseId === w.id))) });

  return (
    <div className="space-y-4">
      <ManufacturingHeader tab="finished-goods" description="Inspected and accepted products, ready for dispatch." />
      <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          ["Product Types", summary.productTypes, "With stock available"],
          ["Available Finished Goods", summary.available, "Units accepted by inspection"],
          ["Held for Orders", held, `${num(summary.available - held)} units free to allocate`],
          ["Recently Approved", summary.recentlyApproved, `Units in the last ${RECENT_DAYS} days`],
        ].map(([label, value, hint]) => (
          <Card key={label} className="relative overflow-hidden px-4 py-3.5">
            <span className="absolute inset-x-0 top-0 h-[3px] bg-linear-to-r from-copper to-copper-light" />
            <dt className="text-xs font-medium text-muted">{label}</dt>
            <dd className="mt-1 text-2xl font-semibold tabular-nums tracking-tight text-charcoal">{num(Number(value))}</dd>
            <dd className="mt-0.5 text-[11px] text-muted">{hint}</dd>
          </Card>
        ))}
      </dl>

      <SegmentedControl<View>
        label="Finished goods views"
        value={view}
        onChange={setView}
        options={[
          { value: "stock", label: "Stock" },
          { value: "history", label: "Movement History" },
        ]}
      />

      {view === "stock" ? (
        <DataTable<Stock>
          key="stock"
          rows={rows}
          rowKey={(r) => r.key}
          searchLabel="Search finished goods"
          empty="No finished goods yet. Accepted units appear here after quality inspection."
          filters={[productFilter<Stock>(), warehouseFilter<Stock>(), { label: "Status", value: (r) => r.status, options: statusOptions("available", "depleted") }]}
          columns={[
            { key: "code", label: "Code", value: (r) => r.productCode, mono: true },
            { key: "name", label: "Product", value: (r) => r.productName, render: (r) => <span className="font-medium">{r.productName}</span> },
            { key: "specs", label: "Specifications", value: (r) => r.specs, render: (r) => <span className="block min-w-40 text-xs text-muted">{r.specs}</span> },
            { key: "wo", label: "Work Order", value: (r) => r.workOrderNumber, render: (r) => <Allowed to="/manufacturing/work-orders/view" otherwise={r.workOrderNumber}><Link href={workOrderPath(r.workOrderId)} className="whitespace-nowrap font-semibold text-copper-dark">{r.workOrderNumber}</Link></Allowed> },
            { key: "qty", label: "Available", value: (r) => r.quantity, align: "right" },
            { key: "unit", label: "Unit", value: (r) => r.unit },
            { key: "date", label: "Produced", value: (r) => r.producedOn, render: (r) => <span className="whitespace-nowrap">{formatDate(r.producedOn)}</span> },
            { key: "warehouse", label: "Warehouse", value: (r) => r.warehouse },
            { key: "status", label: "Status", value: (r) => r.status, render: (r) => <StatusPill status={r.status} /> },
          ]}
          actions={(r) => (
            <Button variant="outline" size="sm" onClick={() => setOpenKey(r.key)}>
              View
            </Button>
          )}
        />
      ) : (
        <DataTable<FinishedMovement>
          key="history"
          rows={data.finishedMovements}
          rowKey={(m) => m.id}
          searchLabel="Search movements"
          empty="Nothing has moved yet."
          dateOf={(m) => m.date}
          initialSort={{ key: "number", descending: true }}
          filters={[productFilter<FinishedMovement>(), warehouseFilter<FinishedMovement>()]}
          columns={[
            { key: "date", label: "Date", value: (m) => m.date, render: (m) => <span className="whitespace-nowrap">{formatDate(m.date)}</span> },
            { key: "number", label: "Entry No.", value: (m) => m.number, mono: true },
            { key: "product", label: "Product", value: (m) => m.productName },
            { key: "type", label: "Movement", value: (m) => TYPE_LABELS[m.type] },
            { key: "wo", label: "Work Order", value: (m) => m.workOrderNumber },
            { key: "warehouse", label: "Warehouse", value: (m) => placeName(masters, m.warehouseId, m.locationId) },
            { key: "in", label: "In", value: (m) => Math.max(m.quantity, 0), align: "right" },
            { key: "out", label: "Out", value: (m) => Math.max(-m.quantity, 0), align: "right" },
            {
              key: "ref",
              label: "Reference",
              value: (m) => m.sourceNumber,
              render: (m) =>
                m.sourceType === "inspection" ? (
                  <Allowed to="/manufacturing/print" otherwise={m.sourceNumber}>
                    <Link href={printPath("inspection", m.sourceId)} className="whitespace-nowrap font-medium text-copper-dark hover:underline">
                      {m.sourceNumber}
                    </Link>
                  </Allowed>
                ) : (
                  m.sourceNumber
                ),
            },
          ]}
        />
      )}
      {open && <Details erp={erp} row={open} onClose={() => setOpenKey("")} />}
    </div>
  );
}

export const FinishedGoods = () => <ErpGate>{(erp) => <Page {...erp} />}</ErpGate>;
