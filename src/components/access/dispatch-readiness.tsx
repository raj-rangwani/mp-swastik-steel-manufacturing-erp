"use client";

/* What is ready to leave and what is still owed. Read only, quantities only. */
import { PackageCheck } from "lucide-react";
import { PageHeader } from "@/components/masters/page-header";
import { DataTable, ErpGate, Kpis, num, StatusPill, type Erp } from "@/components/ops/kit";
import { formatDate } from "@/lib/format";
import { orderPositions, type OrderPosition } from "@/operations/fulfilment";

function Screen({ data }: Erp) {
  const rows = orderPositions(data).filter((p) => p.order.status === "confirmed" && p.remaining > 0);
  return (
    <div className="space-y-4">
      <PageHeader icon={PackageCheck} eyebrow="Dispatch" title="Dispatch Readiness" description="Finished quantity available against each open order. Dispatches are made by the dispatch team." />
      <Kpis
        items={[
          { label: "Orders Open", value: num(rows.length) },
          { label: "Units Ready Now", value: num(rows.reduce((t, p) => t + p.available, 0)) },
          { label: "Units Still Owed", value: num(rows.reduce((t, p) => t + p.remaining, 0)) },
          { label: "Fully Ready Orders", value: num(rows.filter((p) => p.available >= p.remaining).length) },
        ]}
      />
      <DataTable<OrderPosition>
        rows={rows}
        rowKey={(p) => p.order.id}
        href={(p) => `/sales/orders/view?id=${p.order.id}`}
        searchLabel="Search order or customer"
        empty="No confirmed order is waiting for dispatch."
        initialSort={{ key: "due", descending: false }}
        columns={[
          { key: "number", label: "Order", value: (p) => p.order.number, mono: true },
          { key: "customer", label: "Customer", value: (p) => p.order.customerName },
          { key: "due", label: "Delivery by", value: (p) => p.order.requiredDate, render: (p) => formatDate(p.order.requiredDate) },
          { key: "ordered", label: "Ordered", value: (p) => p.ordered, align: "right" },
          { key: "sent", label: "Dispatched", value: (p) => p.dispatched, align: "right" },
          { key: "ready", label: "Ready now", value: (p) => p.available, align: "right" },
          { key: "owed", label: "Still owed", value: (p) => p.remaining, align: "right" },
          { key: "status", label: "Status", value: (p) => p.status, render: (p) => <StatusPill status={p.status} /> },
        ]}
      />
    </div>
  );
}

export const DispatchReadiness = () => <ErpGate>{(erp) => <Screen {...erp} />}</ErpGate>;
