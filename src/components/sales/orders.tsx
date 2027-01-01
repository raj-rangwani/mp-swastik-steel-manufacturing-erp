"use client";

/* Sales orders: the list, and one order with availability and production. */
import { Allowed, May } from "@/components/access/allowed";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { Ban, CalendarClock, CheckCheck, ClipboardCheck, ClipboardList, Factory, FileText, Lock, PackageCheck, PackageMinus, Pencil, Plus, Printer, Truck } from "lucide-react";
import { Drawer, workOrderPath } from "@/components/manufacturing/common";
import { ConfirmDialog, type Confirmation } from "@/components/masters/confirm-dialog";
import { PageHeader } from "@/components/masters/page-header";
import { DataTable, ErpGate, Facts, FormGrid, Grid, History, NotFound, num, options, placeName, rupees, SampleTag, SelectField, StatusPill, statusOptions, TextField, toNumber, type Erp } from "@/components/ops/kit";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { awaitingInvoice, invoiceBalance, orderBilling, totalsOf } from "@/operations/billing";
import { dispatchesFor, dispatchQuantity } from "@/operations/dispatch";
import { orderPosition, orderPositions, salesTotals, type LinePosition, type OrderPosition } from "@/operations/fulfilment";
import { workOrderStatus } from "@/operations/manufacturing";
import { cancelSalesOrder, changeDeliveryDate, closeSalesOrder, confirmSalesOrder, createProductionOrder, releaseReservations, reserveStock } from "@/operations/sales";
import { run } from "@/operations/store";
import type { Priority } from "@/types/operations";
import type { SalesOrder } from "@/types/sales";
import { BASE, paths, SalesHeader, SalesTotals, specText, todayDate } from "./common";
import { PricedLines } from "./lines";

const summary = (o: SalesOrder) => o.lines.map((l) => l.productName).join(", ");

const dueTone = (p: OrderPosition) => (p.order.status === "confirmed" && p.remaining > 0 && p.order.requiredDate < todayDate() ? "font-semibold text-critical-dark" : "");
const dispatchPath = (orderId: string) => `/dispatch/new?order=${orderId}`;

function List({ data, masters }: Erp) {
  const rows = orderPositions(data);
  return (
    <div className="space-y-4">
      <SalesHeader
        tab="orders"
        description="Confirmed customer orders and how ready each one is."
        actions={
          <May resource="sales.order" action="create">
            <Button asChild>
              <Link href={paths.newOrder}>
                <Plus /> New sales order
              </Link>
            </Button>
          </May>
        }
      />
      <DataTable<OrderPosition>
        rows={rows}
        rowKey={(p) => p.order.id}
        href={(p) => paths.order(p.order.id)}
        searchLabel="Search sales orders"
        empty="No sales orders yet. Accept a quotation, or record a direct order."
        dateOf={(p) => p.order.date}
        initialSort={{ key: "number", descending: true }}
        filters={[
          { label: "Customer", value: (p) => p.order.customerId, options: options(masters.customers.filter((c) => data.salesOrders.some((o) => o.customerId === c.id))) },
          { label: "Status", value: (p) => p.status, options: statusOptions("draft", "awaiting_production", "in_production", "partially_ready", "ready_for_dispatch", "partially_dispatched", "fully_dispatched", "closed", "cancelled") },
          { label: "Product", value: (p) => p.order.lines.map((l) => l.productId), options: options(masters.products.filter((m) => data.salesOrders.some((o) => o.lines.some((l) => l.productId === m.id)))) },
        ]}
        columns={[
          { key: "number", label: "Order No.", value: (p) => p.order.number, mono: true },
          { key: "customer", label: "Customer", value: (p) => p.order.customerName },
          { key: "site", label: "Project / site", value: (p) => p.order.projectName || p.order.siteName },
          { key: "date", label: "Order date", value: (p) => p.order.date, render: (p) => <span className="whitespace-nowrap">{formatDate(p.order.date)}</span> },
          { key: "products", label: "Products", value: (p) => summary(p.order), render: (p) => <span className="block min-w-44 text-xs">{summary(p.order)}</span> },
          { key: "qty", label: "Quantity", value: (p) => p.ordered, align: "right" },
          { key: "sent", label: "Dispatched", value: (p) => p.dispatched, align: "right" },
          { key: "amount", label: "Amount", value: (p) => salesTotals(p.order).grandTotal, render: (p) => rupees(salesTotals(p.order).grandTotal), align: "right" },
          { key: "due", label: "Delivery by", value: (p) => p.order.requiredDate, render: (p) => <span className={cn("whitespace-nowrap", dueTone(p))}>{formatDate(p.order.requiredDate)}</span> },
          { key: "status", label: "Fulfilment", value: (p) => p.status, render: (p) => <StatusPill status={p.status} /> },
          { key: "billing", label: "Billing", value: (p) => orderBilling(data, p.order).state, render: (p) => <StatusPill status={orderBilling(data, p.order).state} /> },
        ]}
      />
    </div>
  );
}

/* ====================== Production order ====================== */

function ProductionDrawer({ erp: { data, masters }, order, position, onClose }: { erp: Erp; order: SalesOrder; position: LinePosition; onClose: () => void }) {
  const today = todayDate();
  const { line } = position;
  const boms = data.boms.filter((b) => b.productId === line.productId && b.status === "active");
  const routings = data.routings.filter((r) => r.status === "active");
  const [head, setHead] = useState(() => ({
    quantity: String(position.toProduce),
    dueDate: order.requiredDate >= today ? order.requiredDate : today,
    priority: "normal",
    bomId: "",
    routingId: "",
  }));
  const set = (key: keyof typeof head) => (value: string) => setHead((h) => ({ ...h, [key]: value }));
  const bomId = head.bomId || (boms.length === 1 ? boms[0].id : "");
  const routingId = head.routingId || routings.find((r) => r.productIds.includes(line.productId))?.id || (routings.length === 1 ? routings[0].id : "");
  const missing = !boms.length ? "bill of materials" : !routings.length ? "routing" : "";

  const create = async () => {
    const id = await run(
      (d, ctx) => createProductionOrder(d, masters, order.id, line.id, { quantity: toNumber(head.quantity), dueDate: head.dueDate, priority: head.priority as Priority, bomId, routingId }, ctx),
      (d, workOrderId) => `${d.workOrders.find((w) => w.id === workOrderId)?.number} created for ${order.number}`,
    );
    if (id) onClose();
  };

  return (
    <Drawer
      title="Create Production Order"
      description={`${order.number} · ${line.productName}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          {!missing && (
            <Button onClick={() => void create()}>
              <Factory /> Create work order
            </Button>
          )}
        </>
      }
    >
      <div className="rounded-xl bg-canvas p-3">
        <Facts
          items={[
            ["Customer", order.customerName],
            ["Specifications", specText(line.specs)],
            ["Still to produce", `${num(position.toProduce)} of ${num(line.quantity)} ${line.unit} ordered`],
          ]}
        />
      </div>
      {missing ? (
        <div className="rounded-xl border border-amber/45 bg-amber/10 px-4 py-3 text-[13px]">
          <p className="font-semibold">
            {line.productName} has no active {missing} yet.
          </p>
          <p className="text-muted">Production needs one to work out materials and operations.</p>
          <Allowed to="/manufacturing/bom"><Button asChild size="sm" className="mt-2">
            <Link href="/manufacturing/bom">Set up BOM and routing</Link>
          </Button></Allowed>
        </div>
      ) : (
        <FormGrid>
          <TextField label="Quantity to produce" required value={head.quantity} onChange={set("quantity")} />
          <TextField label="Target date" required type="date" value={head.dueDate} onChange={set("dueDate")} />
          <SelectField label="Priority" value={head.priority} onChange={set("priority")} options={statusOptions("low", "normal", "high", "urgent")} />
          <SelectField label="Bill of materials" required value={bomId} onChange={set("bomId")} options={boms.map((b) => ({ value: b.id, label: `${b.number} v${b.version}${b.variant ? ` · ${b.variant}` : ""}` }))} />
          <SelectField label="Routing" required value={routingId} onChange={set("routingId")} options={options(routings)} />
        </FormGrid>
      )}
      <p className="text-xs text-muted">No raw material is taken from stock now. It is issued from the work order, as usual.</p>
    </Drawer>
  );
}

/* ====================== One order ====================== */

const StatCell = ({ label, value, hint, tone }: { label: string; value: number; hint: string; tone?: string }) => (
  <div className="px-3.5 py-3 text-center sm:text-left">
    <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted">{label}</dt>
    <dd className={cn("mt-0.5 text-xl font-bold leading-tight tabular-nums", tone ?? "text-charcoal")}>{num(value)}</dd>
    <dd className="mt-0.5 text-[10.5px] text-muted">{hint}</dd>
  </div>
);

function FulfilmentStrip({ position, confirmed }: { position: OrderPosition; confirmed: boolean }) {
  return (
    <dl className="grid grid-cols-2 divide-x divide-y divide-line/70 overflow-hidden rounded-xl border border-line bg-white sm:grid-cols-4 xl:grid-cols-7 xl:divide-y-0">
      <StatCell label="Ordered" value={position.ordered} hint="units" />
      <StatCell label="Dispatched" value={position.dispatched} hint="on challans" />
      <StatCell label="Remaining" value={position.remaining} hint="to deliver" />
      <StatCell label="Ready" value={position.ready} hint="finished goods" tone="text-[#2b684d]" />
      <StatCell label="In Production" value={position.inProduction} hint="on work orders" />
      <StatCell label="Built" value={position.manufactured} hint="for this order" />
      <StatCell label="To Produce" value={confirmed ? position.toProduce : position.remaining} hint="not planned" tone={position.toProduce > 0 ? "text-critical-dark" : undefined} />
    </dl>
  );
}

function Availability({ erp, position, onPlan }: { erp: Erp; position: OrderPosition; onPlan: (line: LinePosition) => void }) {
  const { data, masters } = erp;
  const { order } = position;
  const confirmed = order.status === "confirmed";
  const canReserve = confirmed && position.lines.some((l) => l.ready < l.remaining && l.freeMatching > 0);
  return (
    <div className="space-y-4">
      {(canReserve || order.reservations.length > 0) && (
        <May resource="sales.order" action="edit">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/70 pb-3">
            <p className="text-xs text-muted">
              {confirmed ? "Reserved goods stay in stock until dispatched and cannot be promised to another order." : "Stock is reserved when the order is confirmed."}
            </p>
            <div className="flex flex-wrap gap-2">
              {canReserve && (
                <Button size="sm" onClick={() => void run((d, ctx) => reserveStock(d, order.id, ctx), "Stock reserved")}>
                  <PackageCheck /> Reserve available stock
                </Button>
              )}
              {order.reservations.length > 0 && (
                <Button variant="ghost" size="sm" onClick={() => void run((d, ctx) => releaseReservations(d, order.id, ctx), "Reserved stock released")}>
                  <PackageMinus /> Release reserved
                </Button>
              )}
            </div>
          </div>
        </May>
      )}
      <Grid
        head={["Product", "Ordered", "Dispatched", "Free stock", "Reserved", "From production", "In production", "Still required", ""]}
        numeric={[1, 2, 3, 4, 5, 6, 7]}
        rows={position.lines.map((l) => [
          <span key="p" className="block min-w-40">
            <span className="font-medium text-charcoal">{l.line.productName}</span>
            <span className="block text-xs text-muted">{specText(l.line.specs)}</span>
            {l.freeOther > 0 && l.ready < l.remaining && (
              <span className="block text-xs text-[#7d5620]">
                {num(l.freeOther)} more in stock with different specifications
              </span>
            )}
          </span>,
          num(l.line.quantity),
          num(l.dispatched),
          <span key="a" title="Free matching stock, not yet reserved">
            {num(l.freeMatching)}
          </span>,
          num(l.reserved),
          num(l.fromProduction),
          num(l.inProduction),
          confirmed ? <strong key="r">{num(l.toProduce)}</strong> : num(Math.max(l.remaining - l.freeMatching, 0)),
          l.toProduce > 0 ? (
            <May key="b" resource="manufacturing.workOrder" action="create" otherwise={<span className="text-xs text-muted">With production</span>}>
              <Button size="sm" onClick={() => onPlan(l)}>
                <Factory /> Create Production Order
              </Button>
            </May>
          ) : confirmed && l.remaining === 0 ? (
            <StatusPill key="s" status="fully_dispatched" />
          ) : confirmed && l.ready >= l.remaining ? (
            <StatusPill key="s" status="ready_for_dispatch" />
          ) : null,
        ])}
      />

      {position.lines.some((l) => l.claims.length > 0) && (
        <div className="border-t border-line/70 pt-3">
          <p className="mb-1.5 text-xs font-bold uppercase tracking-wider text-muted">Stock held for this order</p>
          <Grid
            head={["Product", "From work order", "Warehouse", "How", "Quantity"]}
            numeric={[4]}
            rows={position.lines.flatMap((l) =>
              l.claims.map((c) => [
                l.line.productName,
                <Allowed key="w" to="/manufacturing/work-orders/view" otherwise={c.lot.workOrderNumber}>
                  <Link href={workOrderPath(c.lot.workOrderId)} className="font-semibold text-copper-dark hover:underline">
                    {c.lot.workOrderNumber}
                  </Link>
                </Allowed>,
                placeName(masters, c.lot.warehouseId, c.lot.locationId),
                c.source === "reserved" ? "Reserved from stock" : "Made for this order",
                `${num(c.quantity)} ${l.line.unit}`,
              ]),
            )}
          />
        </div>
      )}

      {position.workOrders.length > 0 && (
        <div className="border-t border-line/70 pt-3">
          <p className="mb-1.5 text-xs font-bold uppercase tracking-wider text-muted">Linked work orders</p>
          <Grid
            head={["Work order", "Product", "Quantity", "Target date", "Status"]}
            numeric={[2]}
            rows={data.workOrders
              .filter((w) => w.salesOrderId === order.id)
              .map((w) => [
                <Allowed key="w" to="/manufacturing/work-orders/view" otherwise={w.number}>
                  <Link href={workOrderPath(w.id)} className="whitespace-nowrap font-semibold text-copper-dark hover:underline">
                    {w.number}
                  </Link>
                </Allowed>,
                w.productName,
                num(w.quantity),
                formatDate(w.dueDate),
                <StatusPill key="s" status={workOrderStatus(data, w)} />,
              ])}
          />
        </div>
      )}
    </div>
  );
}

type OrderDetailTab = "fulfilment" | "dispatches" | "billing" | "history";

function Record({ erp, order }: { erp: Erp; order: SalesOrder }) {
  const { data } = erp;
  const position = orderPosition(data, order);
  const [planning, setPlanning] = useState("");
  const [newDate, setNewDate] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [detailTab, setDetailTab] = useState<OrderDetailTab>("fulfilment");
  const open = order.status === "draft" || order.status === "confirmed";
  const planned = position.lines.find((l) => l.line.id === planning);
  const linked = data.workOrders.filter((w) => w.salesOrderId === order.id && !w.cancelled);
  const dispatchList = dispatchesFor(data, order.id);
  const latestChallan = dispatchList.filter((d) => d.status === "dispatched").at(-1);
  const billing = orderBilling(data, order);
  const waitingToBill = awaitingInvoice(data).filter((w) => w.dispatch.salesOrderId === order.id);
  const totals = salesTotals(order);
  const today = todayDate();
  const running = linked.length ? ` Its ${linked.length} work order${linked.length === 1 ? "" : "s"} will carry on; what they make becomes free stock.` : "";

  const refRows: [string, string][] = (
    [
      ["Order Date", formatDate(order.date)],
      ["Expected Delivery", formatDate(order.requiredDate)],
      order.projectName ? ["Project", order.projectName] : null,
      order.customerPo ? ["Customer PO", order.customerPo] : null,
      order.drawingReference ? ["Drawing Ref.", order.drawingReference] : null,
      order.paymentTerms ? ["Payment Terms", order.paymentTerms] : null,
      order.deliveryTerms ? ["Delivery Terms", order.deliveryTerms] : null,
    ].filter(Boolean) as [string, string][]
  );

  const cancel = () =>
    setConfirmation({
      title: `Cancel ${order.number}?`,
      message: `Reserved stock is released.${running}`,
      confirmLabel: "Cancel order",
      onConfirm: () => void run((d, ctx) => cancelSalesOrder(d, order.id, ctx), "Sales order cancelled"),
    });
  const close = () =>
    setConfirmation({
      title: `Close ${order.number}?`,
      message:
        position.remaining > 0
          ? `${num(position.remaining)} units have not been dispatched. Closing ends the order as it is and releases any stock held for it.`
          : "Everything has been dispatched. Closing files the order.",
      confirmLabel: "Close order",
      onConfirm: () => void run((d, ctx) => closeSalesOrder(d, order.id, ctx), "Sales order closed"),
    });

  return (
    <div className="space-y-4">
      <PageHeader
        icon={ClipboardList}
        eyebrow={`Sales order · ${formatDate(order.date)}`}
        title={order.number}
        badge={<StatusPill status={position.status} />}
        description={
          <>
            {order.customerName} · deliver by {formatDate(order.requiredDate)} <SampleTag record={order} />
          </>
        }
        actions={
          <div className="flex flex-wrap justify-end gap-2">
            {order.status === "confirmed" && position.available > 0 && (
              <May resource="dispatch" action="create">
                <Button asChild>
                  <Link href={dispatchPath(order.id)}>
                    <Truck /> Create Dispatch
                  </Link>
                </Button>
              </May>
            )}
            {order.quotationId && (
              <Allowed to="/sales/quotations/view">
                <Button asChild variant="outline">
                  <Link href={paths.quotation(order.quotationId)}>
                    <FileText /> Quotation
                  </Link>
                </Button>
              </Allowed>
            )}
            <Allowed to="/sales/orders/print">
              <Button asChild variant="outline">
                <Link href={paths.print("order", order.id)}>
                  <Printer /> Print
                </Link>
              </Button>
            </Allowed>
            <May resource="sales.order" action="edit">
              {open && (
                <Button variant="outline" onClick={() => setNewDate(order.requiredDate)}>
                  <CalendarClock /> Delivery date
                </Button>
              )}
              {order.status === "draft" && (
                <>
                  <Button asChild variant="outline">
                    <Link href={paths.editOrder(order.id)}>
                      <Pencil /> Edit
                    </Link>
                  </Button>
                  <Button onClick={() => void run((d, ctx) => confirmSalesOrder(d, order.id, ctx), "Sales order confirmed")}>
                    <ClipboardCheck /> Confirm order
                  </Button>
                </>
              )}
              {order.status === "confirmed" && (
                <Button variant="ghost" onClick={close}>
                  <Lock /> Close
                </Button>
              )}
              {open && position.dispatched === 0 && (
                <Button variant="ghost" onClick={cancel}>
                  <Ban /> Cancel
                </Button>
              )}
            </May>
          </div>
        }
      />

      {position.status === "ready_for_dispatch" && (
        <p role="status" className="flex items-center gap-2 rounded-xl border border-success/35 bg-success/10 px-4 py-2 text-[13px] font-medium text-[#2b684d]">
          <CheckCheck className="size-4 shrink-0" /> Everything on this order is in stock and reserved — ready for dispatch.
        </p>
      )}
      {position.status === "fully_dispatched" && (
        <p role="status" className="flex items-center gap-2 rounded-xl border border-success/35 bg-success/10 px-4 py-2 text-[13px] font-medium text-[#2b684d]">
          <CheckCheck className="size-4 shrink-0" /> The entire order has been dispatched.
        </p>
      )}

      {/* Classic Unified Fulfilment Metric Strip (replaces 7 separate mini boxes!) */}
      {(order.status === "confirmed" || order.status === "draft") && (
        <FulfilmentStrip position={position} confirmed={order.status === "confirmed"} />
      )}

      {/* Classic Unified Commercial Order Sheet (matches Quotation view!) */}
      <div className="overflow-hidden rounded-2xl border border-line bg-white shadow-card">
        <div className="grid divide-y divide-line md:grid-cols-[1.35fr_1fr] md:divide-x md:divide-y-0">
          <div className="p-5">
            <p className="text-[10.5px] font-bold uppercase tracking-wider text-muted">Customer &amp; Delivery</p>
            <p className="mt-1.5 text-base font-bold text-charcoal">{order.customerName}</p>
            {(order.contactPerson || order.mobile || order.gstin) && (
              <p className="mt-0.5 text-xs text-steel">
                {[order.contactPerson, order.mobile].filter(Boolean).join(" · ")}
                {order.gstin && (
                  <span className="ml-2 font-mono font-semibold text-charcoal">GSTIN: {order.gstin}</span>
                )}
              </p>
            )}
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted">Billing Address</p>
                <p className="mt-1 text-xs leading-relaxed text-steel">{order.billingAddress || "—"}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted">Delivery Site</p>
                <p className="mt-1 text-xs leading-relaxed text-steel">
                  {order.siteName && <strong className="text-charcoal">{order.siteName}: </strong>}
                  {order.siteAddress || order.billingAddress || "—"}
                </p>
              </div>
            </div>
            {order.notes && (
              <p className="mt-4 border-t border-line/70 pt-2.5 text-xs text-muted">
                <strong className="text-steel">Remarks:</strong> {order.notes}
              </p>
            )}
          </div>

          <div className="p-5">
            <p className="text-[10.5px] font-bold uppercase tracking-wider text-muted">Reference Details</p>
            <dl className="mt-2 divide-y divide-line/60 text-xs">
              {refRows.map(([label, value]) => (
                <div key={label} className="flex items-baseline justify-between gap-3 py-1.5">
                  <dt className="shrink-0 text-muted">{label}</dt>
                  <dd className="text-right font-semibold text-charcoal">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>

        {/* Full-bleed Products Table + Totals Footer */}
        <div className="border-t border-line px-5 py-4">
          <PricedLines lines={order.lines} />
          <div className="mt-4 flex justify-end border-t border-line/70 pt-3">
            <SalesTotals totals={totals} />
          </div>
        </div>
      </div>

      {/* Compact Tabbed Fulfilment Workspace (eliminates 5 stacked boxes!) */}
      <div className="overflow-hidden rounded-2xl border border-line bg-white shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-canvas/45 px-4 py-2.5">
          <div role="tablist" aria-label="Order tracking" className="flex gap-1 overflow-x-auto">
            {(
              [
                { id: "fulfilment", label: "Availability & Production", show: order.status === "confirmed" || order.status === "draft" },
                { id: "dispatches", label: `Dispatches (${dispatchList.length})`, show: true },
                { id: "billing", label: `Billing (${billing.invoices.length})`, show: billing.dispatched > 0 || billing.invoices.length > 0 },
                { id: "history", label: `History (${order.history.length})`, show: true },
              ] as { id: OrderDetailTab; label: string; show: boolean }[]
            )
              .filter((t) => t.show)
              .map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={detailTab === t.id}
                  onClick={() => setDetailTab(t.id)}
                  className={cn(
                    "whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-all",
                    detailTab === t.id ? "bg-charcoal text-white shadow-2xs" : "text-steel hover:bg-white hover:text-charcoal",
                  )}
                >
                  {t.label}
                </button>
              ))}
          </div>

          {detailTab === "dispatches" && latestChallan && (
            <Allowed to="/dispatch/print">
              <Button asChild variant="outline" size="sm" className="h-7 text-xs">
                <Link href={`/dispatch/print?id=${latestChallan.id}`}>
                  <Printer className="size-3.5" /> Latest challan {latestChallan.challanNumber}
                </Link>
              </Button>
            </Allowed>
          )}
          {detailTab === "billing" && billing.dispatched > 0 && <StatusPill status={billing.state} />}
        </div>

        <div className="p-5">
          {detailTab === "fulfilment" && (order.status === "confirmed" || order.status === "draft") && (
            <Availability erp={erp} position={position} onPlan={(l) => setPlanning(l.line.id)} />
          )}

          {detailTab === "dispatches" && (
            <Grid
              head={["Dispatch", "Delivery challan", "Date", "Quantity", "Vehicle", "Status"]}
              numeric={[3]}
              empty="No dispatches created yet for this order."
              rows={dispatchList.map((d) => [
                <Allowed key="n" to="/dispatch/view" otherwise={d.number}>
                  <Link href={`/dispatch/view?id=${d.id}`} className="whitespace-nowrap font-semibold text-copper-dark hover:underline">
                    {d.number}
                  </Link>
                </Allowed>,
                d.challanNumber ? (
                  <Allowed key="c" to="/dispatch/print" otherwise={d.challanNumber}>
                    <Link href={`/dispatch/print?id=${d.id}`} className="whitespace-nowrap font-medium text-copper-dark hover:underline">
                      {d.challanNumber}
                    </Link>
                  </Allowed>
                ) : (
                  "—"
                ),
                formatDate(d.date),
                num(dispatchQuantity(d)),
                d.transport.vehicleNumber || "—",
                <StatusPill key="s" status={d.status} />,
              ])}
            />
          )}

          {detailTab === "billing" && (
            <div className="space-y-3">
              <p className="text-xs text-muted">
                {num(billing.invoiced)} of {num(billing.dispatched)} dispatched units invoiced
              </p>
              <Grid
                head={["Invoice", "Date", "Amount", "Outstanding"]}
                numeric={[2, 3]}
                empty="No invoice has been raised yet."
                rows={billing.invoices.map((i) => [
                  <Allowed key="n" to="/billing/invoices/view" otherwise={i.invoiceNumber || `${i.number} (draft)`}>
                    <Link href={`/billing/invoices/view?id=${i.id}`} className="whitespace-nowrap font-semibold text-copper-dark hover:underline">
                      {i.invoiceNumber || `${i.number} (draft)`}
                    </Link>
                  </Allowed>,
                  formatDate(i.date),
                  rupees(totalsOf(i).grandTotal),
                  i.status === "confirmed" ? rupees(invoiceBalance(data, i, today).outstanding) : "—",
                ])}
              />
              {waitingToBill.length > 0 && (
                <May resource="billing.invoice" action="create">
                  <div className="flex flex-wrap gap-2 border-t border-line/70 pt-3">
                    {waitingToBill.map(({ dispatch, open: openQty }) => (
                      <Button key={dispatch.id} asChild variant="outline" size="sm">
                        <Link href={`/billing/invoices/new?dispatch=${dispatch.id}`}>
                          Create Invoice for {dispatch.challanNumber} ({num(openQty)})
                        </Link>
                      </Button>
                    ))}
                  </div>
                </May>
              )}
            </div>
          )}

          {detailTab === "history" && <History record={order} />}
        </div>
      </div>

      {planned && <ProductionDrawer erp={erp} order={order} position={planned} onClose={() => setPlanning("")} />}
      {newDate !== null && (
        <Drawer
          title={`Delivery date for ${order.number}`}
          onClose={() => setNewDate(null)}
          footer={
            <>
              <Button variant="outline" onClick={() => setNewDate(null)}>
                Cancel
              </Button>
              <Button
                onClick={async () => {
                  const id = await run((d, ctx) => changeDeliveryDate(d, order.id, newDate, ctx), "Delivery date changed");
                  if (id) setNewDate(null);
                }}
              >
                Save date
              </Button>
            </>
          }
        >
          <TextField label="Required delivery date" required type="date" value={newDate} onChange={setNewDate} />
        </Drawer>
      )}
      <ConfirmDialog confirmation={confirmation} onClose={() => setConfirmation(null)} />
    </div>
  );
}

function View(erp: Erp) {
  const id = useSearchParams().get("id");
  const order = erp.data.salesOrders.find((o) => o.id === id);
  if (!order) return <NotFound back={`${BASE}/orders`} label="Back to sales orders" />;
  return <Record key={order.id} erp={erp} order={order} />;
}

export const SalesOrderList = () => <ErpGate>{(erp) => <List {...erp} />}</ErpGate>;
export const SalesOrderView = () => <ErpGate>{(erp) => <View {...erp} />}</ErpGate>;
