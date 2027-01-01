"use client";

import Link from "next/link";
import { Activity, AlertTriangle, ArrowLeftRight, BarChart3, Boxes, ClipboardList, ScrollText, ShoppingCart, SlidersHorizontal, Users, Warehouse } from "lucide-react";
import { RecentActivity } from "@/components/dashboard/recent-activity";
import { PageHeader } from "@/components/masters/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { toBusinessDate } from "@/lib/date";
import { formatMoney } from "@/lib/format";
import { round, sum } from "@/operations/core";
import { inventoryAnalytics, purchaseAnalytics } from "@/operations/analytics";
import { orderTotals } from "@/operations/purchase";
import { monthlyPurchases, pendingWork, placedOrders, recentActivity } from "@/operations/selectors";
import { balances, stockRows } from "@/operations/stock";
import { ActionList } from "./action-list";
import { Donut, MonthBars, MovementLines, RankBars } from "./charts";
import { ErpGate, Grid, Kpis, nameIn, num, rupees0, StatusPill, type Erp } from "./kit";
import { SourceLink, TYPE_LABELS } from "./stock-pages";

const linkTo = (href: string, text: string) => (
  <Link key={href} href={href} className="font-medium hover:text-copper-dark">
    {text}
  </Link>
);
const viewAll = (href: string) => (
  <Link href={href} className="text-xs font-semibold text-copper-dark hover:underline">
    View all
  </Link>
);

function Purchase({ masters, data }: Erp) {
  const today = toBusinessDate(new Date());
  const work = pendingWork(data, masters);
  const suppliers = purchaseAnalytics(data, masters, today).suppliers;
  const placed = placedOrders(data);
  return (
    <div className="space-y-4">
      <PageHeader
        icon={ShoppingCart}
        eyebrow="Purchase Management"
        title="Purchase Dashboard"
        description="Orders, receipts and supplier invoices at a glance."
        actions={
          <Button asChild>
            <Link href="/purchase/orders/new">New Purchase Order</Link>
          </Button>
        }
      />
      <Kpis
        items={[
          { label: "Total Purchase Value", value: formatMoney(round(sum(placed, (o) => orderTotals(o).grandTotal))), hint: `${num(placed.length)} approved orders, including GST` },
          { label: "Orders Awaiting Material", value: work.awaiting.length, hint: `${num(work.approvals.length)} waiting for approval` },
          { label: "Pending Goods Receipts", value: work.receipts.length, hint: "Draft or awaiting inspection" },
          { label: "Unpaid Supplier Invoices", value: formatMoney(round(sum(work.unpaid, (i) => i.total))), hint: `${num(work.unpaid.length)} invoices` },
        ]}
      />
      <div className="grid gap-4 xl:grid-cols-12">
        <SectionCard className="xl:col-span-5" icon={ClipboardList} title="Needs Attention">
          <ActionList work={work} purchaseOnly />
        </SectionCard>
        <SectionCard className="xl:col-span-7" icon={BarChart3} title="Monthly Purchase Trend" description="Last six months, by order date">
          <MonthBars items={monthlyPurchases(data, today)} />
        </SectionCard>
        <SectionCard className="xl:col-span-6" icon={Users} title="Purchases by Supplier" description="Approved order value" action={viewAll("/reports")}>
          <RankBars items={suppliers} label="Purchase value by supplier" />
        </SectionCard>
        <SectionCard className="xl:col-span-6" icon={Activity} title="Recent Purchase Activity">
          <RecentActivity activities={recentActivity(data, masters, 6, true)} asOf={new Date()} />
        </SectionCard>
      </div>
    </div>
  );
}

function Inventory({ masters, data }: Erp) {
  const a = inventoryAnalytics(data, masters, toBusinessDate(new Date()));
  const unit = (id: string) => masters.units.find((u) => u.id === id)?.symbol ?? "";
  const material = (id: string) => linkTo(`/inventory/stock/view?id=${id}`, nameIn(masters.materials, id));
  const held = [...balances(data.movements).values()].filter((b) => b.quantity > 0);
  const cost = new Map(stockRows(data, masters).map((r) => [r.material.id, r.averageCost]));
  // Quantities are in different units, so warehouses are compared by value and count only.
  const warehouses = masters.warehouses.map((w) => {
    const here = held.filter((b) => b.warehouseId === w.id);
    return { w, materials: new Set(here.map((b) => b.materialId)).size, value: round(sum(here, (b) => b.quantity * (cost.get(b.materialId) ?? 0))) };
  });

  return (
    <div className="space-y-4">
      <PageHeader
        icon={Boxes}
        eyebrow="Inventory Management"
        title="Inventory Overview"
        description="Raw material levels, stock value, alerts and warehouse movement."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline">
              <Link href="/inventory/adjustments/new">
                <SlidersHorizontal /> Adjust
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/inventory/transfers/new">
                <ArrowLeftRight /> Transfer
              </Link>
            </Button>
            <Button asChild>
              <Link href="/inventory/stock">
                <Boxes /> View Stock
              </Link>
            </Button>
          </div>
        }
      />
      <Kpis
        items={[
          { label: "Material Types", value: a.kpis.materials, hint: `Across ${a.kpis.warehouses} warehouses` },
          { label: "Stock Value", value: formatMoney(a.kpis.value), hint: "Weighted average cost" },
          { label: "Low Stock", value: a.kpis.low + a.kpis.critical, hint: `${a.kpis.critical} critical` },
          { label: "Out of Stock", value: a.kpis.out, hint: "Nothing available" },
        ]}
      />
      <div className="grid gap-4 xl:grid-cols-2">
        <SectionCard
          title="Stock Alerts & Reorder Queue"
          icon={AlertTriangle}
          description="Materials below reorder level — act directly"
          className="xl:col-span-2"
          action={viewAll("/inventory/stock?tab=low-stock")}
        >
          <Grid
            head={["Material", "Shortage", "Preferred supplier", "Status", "Action"]}
            numeric={[1]}
            empty="All materials are comfortably stocked."
            rows={a.replenish.slice(0, 8).map((r) => [
              material(r.material.id),
              `${num(r.shortage)} ${unit(r.material.stockUnitId)}`,
              nameIn(masters.suppliers, r.material.preferredSupplierId ?? ""),
              <StatusPill key="s" status={r.status} />,
              <div key="a" className="inline-flex gap-1.5">
                <Button asChild variant="outline" size="sm">
                  <Link href={`/purchase/requisitions/new?material=${r.material.id}`}>Request</Link>
                </Button>
                <Button asChild size="sm">
                  <Link href={`/purchase/orders/new?material=${r.material.id}`}>Order</Link>
                </Button>
              </div>,
            ])}
          />
        </SectionCard>
        <SectionCard title="Warehouse Overview" icon={Warehouse} description="Warehouse stock held now" action={viewAll("/inventory/stock?tab=warehouses")}>
          <Grid
            head={["Warehouse", "Materials", "Stock value"]}
            numeric={[1, 2]}
            rows={warehouses.map((x) => [x.w.name, x.materials, rupees0(x.value)])}
          />
        </SectionCard>
        <SectionCard title="Stock Value by Category" icon={Boxes}>
          <Donut items={a.categories} label="Stock value by category" />
        </SectionCard>
        <SectionCard title="Monthly Stock Movement" icon={BarChart3} description="Value in and out; transfers excluded">
          <MovementLines items={a.months} />
        </SectionCard>
        <SectionCard title="Recent Stock Movements" icon={ScrollText} action={viewAll("/inventory/ledger")}>
          <Grid
            head={["Type", "Material", "Quantity", "Reference"]}
            numeric={[2]}
            rows={a.recent.map((m) => [
              TYPE_LABELS[m.type],
              material(m.materialId),
              `${m.quantity > 0 ? "+" : ""}${num(m.quantity)} ${m.unit}`,
              <SourceLink key="s" movement={m} />,
            ])}
          />
        </SectionCard>
      </div>
    </div>
  );
}

export const PurchaseDashboard = () => <ErpGate>{(erp) => <Purchase {...erp} />}</ErpGate>;
export const InventoryDashboard = () => <ErpGate>{(erp) => <Inventory {...erp} />}</ErpGate>;
