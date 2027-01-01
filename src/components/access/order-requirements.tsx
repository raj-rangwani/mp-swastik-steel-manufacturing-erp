"use client";

/*
 * Confirmed orders as production needs them: what to make, how many and by when.
 * No rate, value or payment detail is read here.
 */
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ClipboardList } from "lucide-react";
import { PageHeader } from "@/components/masters/page-header";
import { DataTable, ErpGate, Facts, Grid, Kpis, NotFound, num, StatusPill, type Erp } from "@/components/ops/kit";
import { specText } from "@/components/sales/common";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { toBusinessDate } from "@/lib/date";
import { formatDate } from "@/lib/format";
import { orderPositions, type OrderPosition } from "@/operations/fulfilment";

const confirmedOrders = (erp: Erp) => orderPositions(erp.data).filter((p) => p.order.status === "confirmed");
const view = (id: string) => `/sales/orders/view?id=${id}`;

function List(erp: Erp) {
  const today = toBusinessDate(new Date());
  const rows = confirmedOrders(erp);
  const open = rows.filter((p) => p.remaining > 0);

  return (
    <div className="space-y-4">
      <PageHeader icon={ClipboardList} eyebrow="Sales & Orders" title="Order Requirements" description="Confirmed orders: what has to be made, how many and by when." />
      <Kpis
        items={[
          { label: "Orders to Supply", value: num(open.length) },
          { label: "Units Ordered", value: num(open.reduce((t, p) => t + p.ordered, 0)) },
          { label: "Still to Produce", value: num(open.reduce((t, p) => t + p.toProduce, 0)) },
          { label: "Past Delivery Date", value: num(open.filter((p) => p.order.requiredDate < today).length) },
        ]}
      />
      <DataTable<OrderPosition>
        rows={rows}
        rowKey={(p) => p.order.id}
        href={(p) => view(p.order.id)}
        searchLabel="Search order, customer or project"
        empty="No confirmed orders yet."
        initialSort={{ key: "due", descending: false }}
        columns={[
          { key: "number", label: "Order", value: (p) => p.order.number, mono: true },
          { key: "customer", label: "Customer", value: (p) => `${p.order.customerName} ${p.order.projectName}`, render: (p) => <span>{p.order.customerName}<span className="block text-xs text-muted">{p.order.projectName}</span></span> },
          { key: "products", label: "Products", value: (p) => p.lines.map((l) => `${l.line.productName} × ${l.line.quantity}`).join(", ") },
          { key: "due", label: "Delivery by", value: (p) => p.order.requiredDate, render: (p) => <span className={p.order.requiredDate < today && p.remaining > 0 ? "font-semibold text-critical-dark" : ""}>{formatDate(p.order.requiredDate)}</span> },
          { key: "ordered", label: "Ordered", value: (p) => p.ordered, align: "right" },
          { key: "sent", label: "Dispatched", value: (p) => p.dispatched, align: "right" },
          { key: "status", label: "Status", value: (p) => p.status, render: (p) => <StatusPill status={p.status} /> },
        ]}
      />
    </div>
  );
}

function Detail({ erp, position }: { erp: Erp; position: OrderPosition }) {
  const { order } = position;
  return (
    <div className="space-y-4">
      <PageHeader
        icon={ClipboardList}
        eyebrow="Order requirement"
        title={order.number}
        badge={<StatusPill status={position.status} />}
        description={order.customerName}
        actions={
          <Button asChild variant="outline">
            <Link href="/sales/orders">All orders</Link>
          </Button>
        }
      />
      <SectionCard title="Order">
        <Facts
          items={[
            ["Customer", order.customerName],
            ["Project", order.projectName],
            ["Customer PO", order.customerPo],
            ["Drawing reference", order.drawingReference],
            ["Order date", formatDate(order.date)],
            ["Delivery by", formatDate(order.requiredDate)],
          ]}
        />
      </SectionCard>
      <SectionCard title="What to make" description="Quantities only; specifications as confirmed with the customer.">
        <Grid
          head={["Product and specifications", "Ordered", "Dispatched", "Ready", "In production", "To produce", "Work orders"]}
          numeric={[1, 2, 3, 4, 5]}
          rows={position.lines.map((l) => [
            <span key="p" className="block min-w-52">
              <span className="font-medium">{l.line.productName}</span> <span className="font-mono text-[11px] text-steel">{l.line.productCode}</span>
              <span className="block text-xs text-muted">{specText(l.line.specs)}</span>
            </span>,
            `${num(l.line.quantity)} ${l.line.unit}`,
            num(l.dispatched),
            num(l.ready),
            num(l.inProduction),
            num(l.toProduce),
            <span key="w" className="flex flex-wrap gap-x-2">
              {l.workOrders.length
                ? l.workOrders.map((w) => (
                    <Link key={w.id} href={`/manufacturing/work-orders/view?id=${w.id}`} className="font-mono text-xs font-semibold text-copper-dark hover:underline">
                      {erp.data.workOrders.find((o) => o.id === w.id)?.number}
                    </Link>
                  ))
                : "—"}
            </span>,
          ])}
        />
      </SectionCard>
    </div>
  );
}

function Screen(erp: Erp) {
  const id = useSearchParams().get("id");
  if (!id) return <List {...erp} />;
  const position = confirmedOrders(erp).find((p) => p.order.id === id);
  if (!position) return <NotFound back="/sales/orders" label="All orders" title="No confirmed order here" note="Only confirmed orders are visible to production." />;
  return <Detail erp={erp} position={position} />;
}

export const OrderRequirements = () => <ErpGate>{(erp) => <Screen {...erp} />}</ErpGate>;
