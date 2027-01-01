"use client";

/*
 * The dashboard of everyone but the owner: built from what they may do, so each
 * person sees their own work, the figures for it and the things they enter.
 */
import Link from "next/link";
import {
  ArrowLeftRight,
  ClipboardList,
  Columns3,
  Cog,
  FileText,
  Handshake,
  HardHat,
  LayoutDashboard,
  MessageSquare,
  Package,
  PackageCheck,
  ReceiptText,
  ShoppingCart,
  SlidersHorizontal,
  Truck,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { Access, AreaId, Level } from "@/auth/types";
import { usePermissions } from "@/auth/use-permissions";
import { PageHeader } from "@/components/masters/page-header";
import { ActionList } from "@/components/ops/action-list";
import { ErpGate, Grid, Kpis, num, rupees, StatusPill, type Erp } from "@/components/ops/kit";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { toBusinessDate } from "@/lib/date";
import { formatDate, formatDateTime } from "@/lib/format";
import { billingSummary } from "@/operations/billing";
import { unitOf } from "@/operations/core";
import { finishedSummary } from "@/operations/finished-goods";
import { orderPositions } from "@/operations/fulfilment";
import { manufacturingSummary, shortages } from "@/operations/manufacturing-selectors";
import { pendingWork, recentActivity } from "@/operations/selectors";

type Shortcut = { href: string; label: string; icon: LucideIcon; area: AreaId; levels?: Level[] };

/** In the order a person would use them. */
const SHORTCUTS: Shortcut[] = [
  { area: "sales", levels: ["work"], href: "/sales/enquiries?new=1", label: "New Enquiry", icon: MessageSquare },
  { area: "sales", levels: ["work"], href: "/sales/quotations/edit", label: "New Quotation", icon: FileText },
  { area: "sales", levels: ["work"], href: "/sales/orders", label: "Sales Orders", icon: Handshake },
  { area: "sales", levels: ["work"], href: "/masters/customers", label: "Customers", icon: Users },
  { area: "purchase", href: "/purchase/orders/new", label: "New Purchase Order", icon: ShoppingCart },
  { area: "purchase", href: "/purchase/receipts/new", label: "Receive Material", icon: PackageCheck },
  { area: "purchase", href: "/purchase/invoices/new", label: "Record Supplier Invoice", icon: FileText },
  { area: "purchase", href: "/masters/suppliers", label: "Suppliers", icon: Users },
  { area: "inventory", levels: ["work"], href: "/inventory/transfers/new", label: "Transfer Stock", icon: ArrowLeftRight },
  { area: "inventory", levels: ["work"], href: "/inventory/adjustments/new", label: "Adjust Stock", icon: SlidersHorizontal },
  { area: "manufacturing", href: "/manufacturing/work-orders", label: "Work Orders", icon: ClipboardList },
  { area: "manufacturing", href: "/manufacturing/board", label: "Production Board", icon: Columns3 },
  { area: "manufacturing", href: "/masters/employees", label: "Workers", icon: HardHat },
  { area: "manufacturing", href: "/masters/machines", label: "Machines", icon: Cog },
  { area: "quality", href: "/manufacturing/finished-goods", label: "Finished Goods", icon: Package },
  { area: "inventory", levels: ["view"], href: "/inventory/stock", label: "Material Availability", icon: PackageCheck },
  { area: "sales", levels: ["view"], href: "/sales/orders", label: "Order Requirements", icon: ClipboardList },
  { area: "dispatch", levels: ["work"], href: "/dispatch/new", label: "New Dispatch", icon: Truck },
  { area: "dispatch", levels: ["view"], href: "/dispatch/ready", label: "Dispatch Readiness", icon: Truck },
  { area: "billing", href: "/billing/invoices/new", label: "Create Sales Invoice", icon: ReceiptText },
  { area: "billing", href: "/billing/payments", label: "Payments", icon: FileText },
];

const has = (access: Access, area: AreaId, levels?: Level[]) => (levels ? levels.includes(access[area]) : access[area] !== "none");

const greeting = () => {
  const hour = new Date().getHours();
  return hour < 12 ? "Good Morning" : hour < 17 ? "Good Afternoon" : "Good Evening";
};

const docLink = (href: string, number: string) => (
  <Link href={href} className="font-mono text-xs font-semibold text-copper-dark hover:underline">
    {number}
  </Link>
);

function Work({ data, masters }: Erp) {
  const { user, canAccessPath } = usePermissions();
  if (!user) return null;
  const { access } = user;
  const today = toBusinessDate(new Date());
  const work = pendingWork(data, masters);

  const buying = has(access, "purchase");
  const producing = has(access, "manufacturing");
  const selling = has(access, "sales", ["work"]);
  const stocking = has(access, "inventory", ["work"]) || buying;
  const orders = orderPositions(data)
    .filter((p) => p.order.status === "confirmed" && p.remaining > 0)
    .toSorted((a, b) => a.order.requiredDate.localeCompare(b.order.requiredDate));
  const showOrders = canAccessPath("/sales/orders") && (producing || selling || has(access, "dispatch"));

  const shortcuts = SHORTCUTS.filter((s) => has(access, s.area, s.levels) && canAccessPath(s.href.split("?")[0]));

  const figures: { label: string; value: string; hint?: string }[] = [];
  if (selling) {
    figures.push(
      { label: "Quotations Awaiting Reply", value: num(work.quotationsWaiting.length) },
      { label: "Orders to Deliver", value: num(orders.length), hint: work.lateDeliveries.length ? `${num(work.lateDeliveries.length)} past the date` : "" },
    );
  }
  if (buying) {
    figures.push(
      { label: "Orders Awaiting Material", value: num(work.awaiting.length) },
      { label: "Receipts to Confirm", value: num(work.receipts.length), hint: "Not yet in stock" },
      { label: "Unpaid Supplier Invoices", value: num(work.unpaid.length), hint: rupees(work.unpaid.reduce((total, i) => total + i.total, 0)) },
    );
  }
  if (stocking) figures.push({ label: "Materials Low or Out", value: num(work.lowStock.length) });
  if (producing) {
    const summary = manufacturingSummary(data, today);
    figures.push(
      { label: "Active Work Orders", value: num(summary.active), hint: `${num(summary.delayed)} delayed` },
      { label: "Units in Production", value: num(summary.unitsInProduction) },
      { label: "Waiting for Inspection", value: num(summary.awaitingUnits), hint: `${num(summary.reworkUnits)} in rework` },
    );
  }
  if (has(access, "quality")) figures.push({ label: "Finished Goods Available", value: num(finishedSummary(data, today).available) });
  if (has(access, "dispatch")) {
    figures.push({ label: "Orders Ready to Dispatch", value: num(work.readyToDispatch.length) });
    if (has(access, "dispatch", ["work"])) figures.push({ label: "Dispatch Drafts", value: num(work.dispatchDrafts.length), hint: "Stock not yet reduced" });
  }
  if (has(access, "billing")) {
    const money = billingSummary(data, today);
    figures.push({ label: "Invoiced This Month", value: rupees(money.invoicedThisMonth) }, { label: "Customer Outstanding", value: rupees(money.outstanding) });
  }

  const short = producing ? shortages(data) : [];

  return (
    <div className="space-y-4">
      <PageHeader icon={LayoutDashboard} eyebrow={user.jobTitle} title={`${greeting()}, ${user.displayName}`} description="Your work for today." />

      <div className="flex flex-wrap gap-2">
        {shortcuts.map(({ href, label, icon: Icon }, index) => (
          <Button key={href} asChild variant={index === 0 ? "default" : "outline"}>
            <Link href={href}>
              <Icon /> {label}
            </Link>
          </Button>
        ))}
      </div>

      {figures.length > 0 && <Kpis items={figures} />}

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          {showOrders && (
            <SectionCard title={producing && !selling ? "Orders to supply" : "Orders to deliver"} description="Confirmed orders by delivery date">
              <Grid
                head={["Order", "Customer", "Delivery by", "Owed", "To produce"]}
                numeric={[3, 4]}
                empty="No confirmed order is waiting."
                rows={orders.slice(0, 8).map((p) => [
                  <span key="o">{docLink(`/sales/orders/view?id=${p.order.id}`, p.order.number)}</span>,
                  p.order.customerName,
                  formatDate(p.order.requiredDate),
                  num(p.remaining),
                  num(p.toProduce),
                ])}
              />
            </SectionCard>
          )}
          {stocking && (
            <SectionCard title="Raw material to reorder" description="Available stock at or below the reorder level">
              <Grid
                head={buying ? ["Material", "Available", "Minimum", "Status", ""] : ["Material", "Available", "Minimum", "Status"]}
                numeric={[1, 2]}
                empty="Every material is above its reorder level."
                rows={work.lowStock.slice(0, 8).map((r) => [
                  <Link key="m" href={`/inventory/stock/view?id=${r.material.id}`} className="font-medium hover:text-copper-dark">
                    {r.material.name}
                    <span className="block font-mono text-[11px] text-steel">{r.material.code}</span>
                  </Link>,
                  `${num(r.available)} ${unitOf(masters, r.material.stockUnitId).symbol}`,
                  <span key="min">
                    {num(Number(r.material.minimumStock) || 0)}
                    {Number(r.material.reorderLevel) > (Number(r.material.minimumStock) || 0) && (
                      <span className="block whitespace-nowrap text-[11px] text-muted">Reorder at {num(Number(r.material.reorderLevel))}</span>
                    )}
                  </span>,
                  <StatusPill key="s" status={r.status} />,
                  ...(buying
                    ? [
                        <Button key="o" asChild size="sm" variant="outline">
                          <Link href={`/purchase/orders/new?material=${r.material.id}`}>Order</Link>
                        </Button>,
                      ]
                    : []),
                ])}
              />
            </SectionCard>
          )}
          {producing && (
            <SectionCard title="Material shortages" description="Work orders that cannot be fully issued from stock">
              <Grid
                head={["Work order", "Material", "Short by"]}
                numeric={[2]}
                empty="No work order is short of material."
                rows={short.slice(0, 8).map(({ order, material }) => [
                  <span key="w">{docLink(`/manufacturing/work-orders/view?id=${order.id}`, order.number)}</span>,
                  masters.materials.find((m) => m.id === material.materialId)?.name ?? "Material",
                  num(material.shortage),
                ])}
              />
            </SectionCard>
          )}
        </div>
        <SectionCard title="Needs attention">
          <ActionList work={work} />
        </SectionCard>
      </div>

      {buying && (
        <SectionCard title="Recent purchase activity">
          <Grid
            head={["When", "Document", "Activity"]}
            rows={recentActivity(data, masters, 8, true).map((a) => [formatDateTime(a.occurredAt), <span key="r" className="font-mono text-xs">{a.reference}</span>, a.description])}
          />
        </SectionCard>
      )}
    </div>
  );
}

export const StaffDashboard = () => <ErpGate>{(erp) => <Work {...erp} />}</ErpGate>;
