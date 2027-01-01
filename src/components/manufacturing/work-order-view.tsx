"use client";

import { May } from "@/components/access/allowed";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { usePermissions } from "@/auth/use-permissions";
import { CheckCircle2, ClipboardList, Factory, Package, PackageMinus, PencilLine, Play, ShoppingCart, Truck, Undo2 } from "lucide-react";
import { ConfirmDialog, type Confirmation } from "@/components/masters/confirm-dialog";
import { PageHeader } from "@/components/masters/page-header";
import { ErpGate, Grid, nameIn, NotFound, num, placeName, SampleTag, StatusPill, type Erp } from "@/components/ops/kit";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { formatDate, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { qty } from "@/operations/core";
import {
  accountedAt,
  availability,
  cancelWorkOrder,
  currentIndex,
  finishedUnits,
  issuableStock,
  issueMaterials,
  materialPosition,
  operationAction,
  qcPosition,
  pendingAt,
  progressPercent,
  released,
  returnable,
  isOpen,
  workOrderStatus,
} from "@/operations/manufacturing";
import { defaultReceiver } from "@/operations/purchase";
import { RequestMaterialModal, type RequestMaterialPrefill } from "@/components/ops/request-material-modal";
import { openRework, reworkLeft } from "@/operations/quality";
import { run } from "@/operations/store";
import type { MaterialDoc, WorkOrder } from "@/types/manufacturing";
import { InspectButton, QualityTab, ReworkActions } from "./quality";
import { defaultWorker, IssueDrawer, OperationActions, ProgressDrawer, ReturnDrawer } from "./actions";
import { BASE, ProgressBar, specSummary, todayDate } from "./common";
import { WorkOrderDrawer } from "./work-orders";

type Tab = "overview" | "materials" | "progress" | "quality" | "history";
const TABS: readonly Tab[] = ["overview", "materials", "progress", "quality", "history"];
type Panel = "issue" | "return" | "progress" | "edit" | null;

/** Requisition already raised for this order's shortage, if any. */
const requisitionFor = (erp: Erp, order: WorkOrder) =>
  erp.data.requisitions.find(
    (r) =>
      r.status !== "rejected" &&
      r.status !== "closed" &&
      (r.workOrderId === order.id || r.remarks.includes(order.number)),
  );

export function RequisitionButton({ erp, order, size, materialId }: { erp: Erp; order: WorkOrder; size?: "sm"; materialId?: string }) {
  const raised = requisitionFor(erp, order);
  const { can } = usePermissions();
  const [open, setOpen] = useState(false);

  if (!can("purchase.requisition", "create")) {
    return <span className="text-xs text-muted">{raised ? `Request ${raised.number} raised` : "Purchase team handles shortages."}</span>;
  }

  const position = materialPosition(erp.data, order).filter((m) => m.shortage > 0 && (!materialId || m.materialId === materialId));
  const prefill: RequestMaterialPrefill = {
    workOrderId: order.id,
    workOrderNumber: order.number,
    departmentName: "Production",
    remarks: `Material shortage for ${order.number} (${order.productName})`,
    items: position.map((m) => {
      const mat = erp.masters.materials.find((x) => x.id === m.materialId);
      const factor = mat && mat.purchaseUnitId !== mat.stockUnitId ? Number(mat.purchaseFactor) || 1 : 1;
      const toBuy = (val: number) => Math.round((val / factor) * 1000) / 1000;
      return {
        materialId: m.materialId,
        requiredQty: toBuy(m.remaining),
        availableQty: toBuy(m.available),
        shortageQty: Math.max(0.001, Math.ceil((m.shortage / factor) * 100) / 100),
        reason: `Short by ${m.shortage} ${m.unit} for ${order.number}`,
      };
    }),
  };

  if (raised) {
    return (
      <>
        <span className="inline-flex flex-wrap items-center justify-end gap-1">
          <span className="inline-flex items-center gap-1 rounded-full border border-amber/35 bg-amber/10 px-2.5 py-1 text-[11px] font-semibold text-[#945200]">
            <ClipboardList className="size-3" /> {raised.number}
          </span>
          <Button type="button" variant="ghost" size={size} className="h-7 px-2 text-xs" onClick={() => setOpen(true)}>
            Request again
          </Button>
        </span>
        <RequestMaterialModal erp={erp} open={open} onClose={() => setOpen(false)} prefill={prefill} />
      </>
    );
  }

  return (
    <>
      <Button type="button" variant="outline" size={size} className="gap-1.5" onClick={() => setOpen(true)}>
        <ShoppingCart className="size-3.5" /> Request Missing Material
      </Button>
      <RequestMaterialModal erp={erp} open={open} onClose={() => setOpen(false)} prefill={prefill} />
    </>
  );
}

/** Detects when a Work Order's materials arrived via confirmed GRN after the order was created. */
function arrivedReceiptNote(erp: Erp, order: WorkOrder) {
  const { data } = erp;
  const materialIds = new Set(order.materials.map((m) => m.materialId));
  // 1. Check any confirmed GRN linked through a Purchase Request raised for this WO.
  const linkedReqs = data.requisitions.filter(
    (r) => r.workOrderId === order.id || r.remarks.includes(order.number),
  );
  const linkedReqIds = new Set(linkedReqs.map((r) => r.id));
  const linkedOrderIds = new Set(
    data.orders.filter((o) => o.requisitionId && linkedReqIds.has(o.requisitionId)).map((o) => o.id),
  );
  const fromLinkedPo = data.receipts
    .filter((g) => g.status === "confirmed" && linkedOrderIds.has(g.orderId))
    .toSorted((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  if (fromLinkedPo.length > 0) {
    return {
      grn: fromLinkedPo[0].number,
      pr: linkedReqs[0]?.number ?? "",
    };
  }
  // 2. Otherwise check any confirmed GRN containing this WO's materials received after WO creation.
  const recentGrn = data.receipts
    .filter(
      (g) =>
        g.status === "confirmed" &&
        g.updatedAt >= order.createdAt &&
        g.lines.some((l) => materialIds.has(l.materialId) && l.accepted > 0),
    )
    .toSorted((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  if (recentGrn.length > 0) {
    return {
      grn: recentGrn[0].number,
      pr: linkedReqs[0]?.number ?? "",
    };
  }
  return null;
}

/** One sentence saying what has to happen next, with one-click shortcuts for common steps. */
function NextStep({ erp, order, open }: { erp: Erp; order: WorkOrder; open: (panel: Panel) => void }) {
  const { can } = usePermissions();
  const [busyQuick, setBusyQuick] = useState(false);
  const status = workOrderStatus(erp.data, order);
  const position = materialPosition(erp.data, order);
  const index = currentIndex(order);
  const op = order.operations[index];
  const issued = erp.data.materialIssues.some((i) => i.workOrderId === order.id);
  const short = position.filter((m) => m.shortage > 0);
  const allInStock = !issued && position.length > 0 && short.length === 0;
  const arrived = allInStock ? arrivedReceiptNote(erp, order) : null;

  const canIssueAndStart =
    allInStock &&
    order.operations.length > 0 &&
    order.operations[0].status === "pending" &&
    can("manufacturing.materialIssue", "create") &&
    can("manufacturing.workOrder", "edit");

  const handleIssueAndStart = async () => {
    const warehouses = erp.masters.warehouses.filter((w) => w.status === "active");
    const stockIn = (materialId: string, whId: string) =>
      qty(issuableStock(erp.data, materialId, whId).reduce((sum, b) => sum + b.quantity, 0));

    const issueLines = position
      .filter((m) => m.remaining > 0)
      .map((m) => {
        const usual = erp.masters.materials.find((x) => x.id === m.materialId)?.warehouseId ?? "";
        const bestWh =
          usual && stockIn(m.materialId, usual) >= m.remaining
            ? usual
            : warehouses.toSorted((a, b) => stockIn(m.materialId, b.id) - stockIn(m.materialId, a.id))[0]?.id ?? "";
        if (!bestWh || stockIn(m.materialId, bestWh) < m.remaining) return null;
        return { materialId: m.materialId, warehouseId: bestWh, quantity: m.remaining };
      });

    // If any material is split across multiple stores, let the user pick batches cleanly.
    if (issueLines.some((l) => l === null)) {
      open("issue");
      return;
    }

    const byId = defaultReceiver(erp.masters);
    const firstOp = order.operations[0];
    const workerId =
      defaultWorker(erp.masters, firstOp) ||
      byId ||
      erp.masters.employees.find((e) => e.status === "active")?.id ||
      "";

    setBusyQuick(true);
    await run(
      (d, ctx) => {
        const issuedRes = issueMaterials(
          d,
          erp.masters,
          order.id,
          {
            byId,
            remarks: `Issued & started ${firstOp.name} (1-click)`,
            lines: issueLines as { materialId: string; warehouseId: string; quantity: number }[],
          },
          ctx,
        );
        const latestOp = issuedRes.data.workOrders.find((w) => w.id === order.id)?.operations[0];
        if (!latestOp || latestOp.status !== "pending") return issuedRes;
        return operationAction(issuedRes.data, erp.masters, order.id, latestOp.id, "start", { workerId }, ctx);
      },
      `Materials issued & ${firstOp.name} started`,
    );
    setBusyQuick(false);
  };

  let toneClass = "border-copper/30 bg-copper/[0.06]";
  let icon: React.ReactNode = null;
  let text = "";
  let subtext = "";
  let action: React.ReactNode = null;

  if (status === "cancelled") {
    text = "This work order is cancelled.";
  } else if (status === "rejected") {
    text = "Every unit was rejected. Return any unused material, and raise a new work order to remake them.";
  } else if (status === "ready_for_qc") {
    const { awaiting } = qcPosition(erp.data, order);
    text = `${awaiting} unit${awaiting === 1 ? " is" : "s are"} ready for quality inspection. Only accepted units go into finished goods.`;
    action = <InspectButton erp={erp} order={order} />;
  } else if (status === "rework") {
    const [first] = openRework(erp.data, order.id);
    text = `${reworkLeft(first)} unit${reworkLeft(first) === 1 ? "" : "s"} need rework at ${first.reworkOperationName}: ${first.reworkReason}`;
    action = <ReworkActions erp={erp} inspection={first} size="default" />;
  } else if (status === "completed") {
    const { accepted, rejected } = qcPosition(erp.data, order);
    const hasSo = Boolean(order.salesOrderId) && accepted > 0;
    const canCreateDispatch = can("dispatch", "create");
    const canViewDispatch = can("dispatch", "view");
    toneClass = "border-success/40 bg-success/[0.08]";
    icon = <CheckCircle2 className="size-5 shrink-0 text-[#047857]" />;
    text = `Inspection complete: ${accepted} unit${accepted === 1 ? "" : "s"} added to finished goods${rejected ? `, ${rejected} rejected` : ""}.`;
    if (hasSo && (canCreateDispatch || canViewDispatch)) {
      subtext = `Linked to ${order.salesOrderNumber || "Sales Order"} — ready for dispatch.`;
    }
    action = (
      <>
        {hasSo && canCreateDispatch && (
          <Button asChild className="gap-1.5 bg-[#047857] text-white shadow-xs hover:bg-[#065f46]">
            <Link href={`/dispatch/new?order=${order.salesOrderId}`}>
              <Truck className="size-4" /> Ready → Go to Dispatch
            </Link>
          </Button>
        )}
        {hasSo && !canCreateDispatch && canViewDispatch && (
          <Button asChild className="gap-1.5 bg-[#047857] text-white shadow-xs hover:bg-[#065f46]">
            <Link href="/dispatch/ready">
              <Truck className="size-4" /> View Ready for Dispatch
            </Link>
          </Button>
        )}
        <Button asChild variant="outline" className="bg-white">
          <Link href={`${BASE}/finished-goods`}>
            <Package /> View finished goods
          </Link>
        </Button>
      </>
    );
  } else if (!issued && short.length === position.length) {
    text = "No material is in stock for this order. Request it from Purchase.";
    action = <RequisitionButton erp={erp} order={order} />;
  } else if (!issued && allInStock) {
    if (arrived) {
      toneClass = "border-success/45 bg-success/10";
      icon = <CheckCircle2 className="size-5 shrink-0 text-[#047857]" />;
      text = "Material arrived — ready to issue!";
      subtext = `${arrived.grn} confirmed${arrived.pr ? ` for ${arrived.pr}` : ""}. All required materials are now in stock.`;
    } else {
      toneClass = "border-success/35 bg-success/[0.07]";
      icon = <CheckCircle2 className="size-5 shrink-0 text-[#047857]" />;
      text = "All material is in stock — ready to start production.";
    }
    action = (
      <>
        {canIssueAndStart && (
          <Button
            disabled={busyQuick}
            className="gap-1.5 bg-[#047857] text-white shadow-xs hover:bg-[#065f46]"
            onClick={() => void handleIssueAndStart()}
          >
            <Play className="size-4" /> Issue &amp; Start Production
          </Button>
        )}
        <May resource="manufacturing.materialIssue" action="create">
          <Button variant="outline" className="bg-white" onClick={() => open("issue")}>
            <PackageMinus /> Issue materials
          </Button>
        </May>
      </>
    );
  } else if (!issued) {
    text = `Issue what is in stock; ${short.length} material${short.length === 1 ? " is" : "s are"} short.`;
    action = (
      <>
        <May resource="manufacturing.materialIssue" action="create">
          <Button onClick={() => open("issue")}>
            <PackageMinus /> Issue materials
          </Button>
        </May>
        <RequisitionButton erp={erp} order={order} />
      </>
    );
  } else if (op.status === "on_hold") {
    text = `${op.name} is on hold: ${op.holdReason}`;
    action = (
      <May resource="manufacturing.workOrder" action="edit">
        <OperationActions erp={erp} order={order} size="default" />
      </May>
    );
  } else {
    text = op.status === "pending" ? `Next: start ${op.name}.` : `${op.name} is in progress: ${pendingAt(order, index)} unit${pendingAt(order, index) === 1 ? "" : "s"} still to do.`;
    action = (
      <May resource="manufacturing.workOrder" action="edit">
        <OperationActions erp={erp} order={order} size="default" />
      </May>
    );
  }

  return (
    <div className={cn("flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 transition-colors", toneClass)}>
      <div className="flex min-w-0 items-start gap-2.5">
        {icon}
        <div className="min-w-0">
          <p className="text-sm font-semibold text-charcoal">{text}</p>
          {subtext && <p className="mt-0.5 text-xs text-steel">{subtext}</p>}
        </div>
      </div>
      {action && <div className="flex flex-wrap items-center gap-2">{action}</div>}
    </div>
  );
}

function Overview({ erp: { data }, order }: { erp: Erp; order: WorkOrder }) {
  const index = currentIndex(order);
  const rejected = order.operations.reduce((total, o) => total + o.rejected, 0);
  const pct = progressPercent(order);
  const specs = specSummary(order.specs);
  const metaRows: [string, React.ReactNode][] = [
    ["Planned Quantity", <strong key="q" className="tabular-nums">{num(order.quantity)}</strong>],
    ["Completed Quantity", <strong key="c" className="tabular-nums text-[#047857]">{num(finishedUnits(order))}</strong>],
    ...(rejected > 0 ? ([["Rejected", <strong key="r" className="tabular-nums text-critical-dark">{num(rejected)}</strong>]] as [string, React.ReactNode][]) : []),
    ["Current Stage", index === -1 ? "All operations complete" : order.operations[index].name],
    ["Required By", formatDate(order.dueDate)],
    ["Priority", <StatusPill key="p" status={order.priority} />],
    ...(order.reference ? ([["Customer / Project", order.reference]] as [string, React.ReactNode][]) : []),
    ...(order.salesOrderId
      ? ([["Sales Order", <Link key="so" href={`/sales/orders/view?id=${order.salesOrderId}`} className="font-semibold text-copper-dark hover:underline">{order.salesOrderNumber}</Link>]] as [string, React.ReactNode][])
      : []),
    ["BOM", <Link key="b" href={`${BASE}/bom?bom=${order.bomId}`} className="font-semibold text-copper-dark hover:underline">{`${order.bomNumber} · v${order.bomVersion}`}</Link>],
    ["Routing", order.routingName],
    ["Status", <StatusPill key="s" status={workOrderStatus(data, order)} />],
  ];

  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-white shadow-card">
      {/* Sleek Progress Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-canvas/45 px-5 py-3">
        <div className="min-w-0 flex-1">
          <div className="mb-1 flex items-center justify-between text-xs">
            <span className="font-bold uppercase tracking-wider text-muted">Overall Progress</span>
            <span className="text-sm font-bold tabular-nums text-charcoal">{pct}%</span>
          </div>
          <ProgressBar percent={pct} label="Overall progress" className="h-2" />
        </div>
      </div>

      {/* Classic 2-Zone Production Spec Sheet */}
      <div className="grid divide-y divide-line md:grid-cols-[1.2fr_1fr] md:divide-x md:divide-y-0">
        <div className="p-5">
          <p className="text-[10.5px] font-bold uppercase tracking-wider text-muted">Product Details</p>
          <p className="mt-1.5 text-lg font-bold tracking-tight text-charcoal">{order.productName}</p>
          <p className="mt-0.5 font-mono text-xs font-semibold text-steel">{order.productCode}</p>

          {specs && (
            <div className="mt-4">
              <p className="text-[10px] font-bold uppercase tracking-wider text-muted">Specifications</p>
              <p className="mt-1 text-xs leading-relaxed text-charcoal">{specs}</p>
            </div>
          )}

          {order.instructions && (
            <div className="mt-4 border-t border-line/70 pt-3">
              <p className="text-[10px] font-bold uppercase tracking-wider text-muted">Special Instructions</p>
              <p className="mt-1 text-xs leading-relaxed text-steel">{order.instructions}</p>
            </div>
          )}
        </div>

        <div className="p-5">
          <p className="text-[10.5px] font-bold uppercase tracking-wider text-muted">Order &amp; Routing Ledger</p>
          <dl className="mt-2 divide-y divide-line/60 text-xs">
            {metaRows.map(([label, value]) => (
              <div key={label} className="flex items-center justify-between gap-3 py-1.5">
                <dt className="shrink-0 text-muted">{label}</dt>
                <dd className="text-right font-semibold text-charcoal">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </div>
  );
}

function Materials({ erp, order, open }: { erp: Erp; order: WorkOrder; open: (panel: Panel) => void }) {
  const { data, masters } = erp;
  const position = materialPosition(data, order);
  const state = workOrderStatus(data, order);
  const live = isOpen(state);
  const docs: [MaterialDoc, string][] = [
    ...data.materialIssues.filter((d) => d.workOrderId === order.id).map((d): [MaterialDoc, string] => [d, "Issue"]),
    ...data.materialReturns.filter((d) => d.workOrderId === order.id).map((d): [MaterialDoc, string] => [d, "Return"]),
  ];
  return (
    <div className="space-y-4">
      <SectionCard
        title="Materials"
        description="Quantities are in each material's stock unit."
        action={
          <div className="flex flex-wrap items-center gap-2">
            {live && <StatusPill status={availability(position)} />}
            {position.some((m) => m.shortage > 0) && <RequisitionButton erp={erp} order={order} size="sm" />}
            {returnable(data, order).length > 0 && (
              <May resource="manufacturing.materialIssue" action="create"><Button variant="outline" size="sm" onClick={() => open("return")}>
                <Undo2 /> Return unused
              </Button></May>
            )}
            {((live && position.some((m) => m.remaining > 0)) || state === "rework") && (
              <May resource="manufacturing.materialIssue" action="create"><Button size="sm" onClick={() => open("issue")}>
                <PackageMinus /> Issue materials
              </Button></May>
            )}
          </div>
        }
      >
        <Grid
          head={["Material", "Required", "In stock", "Issued", "Still needed", "Shortage", "Used", "Scrap", "Status"]}
          numeric={[1, 2, 3, 4, 5, 6, 7]}
          rows={position.map((m) => [
            <Link key="m" href={`/inventory/stock/view?id=${m.materialId}`} className="block min-w-40 hover:text-copper-dark">
              <span className="font-medium">{m.materialName}</span>
              <span className="block text-xs text-muted">{m.materialCode}</span>
            </Link>,
            `${num(m.planned)} ${m.unit}`,
            num(m.available),
            <span key="i">
              {num(m.issued)}
              {m.returned > 0 && <span className="block text-xs text-muted">{num(m.returned)} returned</span>}
            </span>,
            num(m.remaining),
            m.shortage > 0 ? <span key="s" className="font-semibold text-critical-dark">{num(m.shortage)}</span> : "—",
            m.used ? num(m.used) : "—",
            m.scrap ? num(m.scrap) : "—",
            <StatusPill key="p" status={m.state} />,
          ])}
        />
      </SectionCard>
      <SectionCard title="Issues and returns">
        <Grid
          head={["Document", "Type", "By", "Materials taken or returned", "Date"]}
          empty="No material has been issued yet."
          rows={docs
            .toSorted(([a], [b]) => b.createdAt.localeCompare(a.createdAt))
            .map(([doc, kind]) => [
              <span key="n" className="font-mono text-[11.5px] font-semibold">{doc.number}</span>,
              kind,
              nameIn(masters.employees, doc.byId),
              <ul key="l">
                {doc.lines.map((l) => (
                  <li key={l.id}>
                    {l.materialName}: {num(l.quantity)} {l.unit}
                    <span className="text-xs text-muted">
                      {" "}
                      · batch {data.batches.find((b) => b.id === l.batchId)?.number ?? "—"} · {placeName(masters, l.warehouseId, l.locationId)}
                    </span>
                  </li>
                ))}
                {doc.remarks && <li className="text-xs text-muted">{doc.remarks}</li>}
              </ul>,
              formatDate(doc.date),
            ])}
        />
      </SectionCard>
    </div>
  );
}

function Progress({ erp, order, open }: { erp: Erp; order: WorkOrder; open: (panel: Panel) => void }) {
  const { data, masters } = erp;
  const current = currentIndex(order);
  const live = isOpen(workOrderStatus(data, order));
  return (
    <div className="space-y-4">
      <SectionCard
        title="Operations"
        description="Each operation can only work on what the one before has completed."
        action={
          live && (
            <May resource="manufacturing.workOrder" action="edit"><Button size="sm" onClick={() => open("progress")}>
              <PencilLine /> Update progress
            </Button></May>
          )
        }
      >
        <ol className="space-y-2">
          {order.operations.map((op, i) => {
            const percent = Math.min(Math.round((accountedAt(order, i) / order.quantity) * 100), 100);
            return (
              <li key={op.id} className={cn("flex flex-wrap items-center gap-3 rounded-xl border p-3", i === current && live ? "border-copper/50 bg-copper/[0.05]" : "border-line")}>
                <span className={cn("grid size-7 shrink-0 place-items-center rounded-lg text-xs font-semibold", op.status === "completed" ? "bg-success text-white" : "bg-graphite text-white")}>{i + 1}</span>
                <div className="min-w-44 flex-1">
                  <p className="text-[13px] font-semibold">{op.name}</p>
                  <p className="text-xs text-muted">
                    {[nameIn(masters.categories, op.workCentreId), op.workerId && nameIn(masters.employees, op.workerId), op.machineId && nameIn(masters.machines, op.machineId)]
                      .filter((v) => v && v !== "—")
                      .join(" · ") || "Not assigned"}
                  </p>
                  {op.status === "on_hold" && <p className="text-xs font-medium text-amber">On hold: {op.holdReason}</p>}
                </div>
                <div className="w-40">
                  <ProgressBar percent={percent} label={`${op.name} progress`} />
                  <p className="mt-1 text-xs tabular-nums text-muted">
                    {op.completed} done · {pendingAt(order, i)} waiting
                    {released(order, i) < order.quantity && ` · ${released(order, i)} received`}
                  </p>
                </div>
                <p className="w-28 text-xs tabular-nums text-muted">
                  {op.rejected > 0 && <span className="block text-critical-dark">{op.rejected} rejected</span>}
                  {op.rework > 0 && <span className="block text-[#945200]">{op.rework} in rework</span>}
                </p>
                <StatusPill status={op.status} />
              </li>
            );
          })}
          <li className={cn("flex items-center gap-3 rounded-xl border border-dashed p-3", current === -1 ? "border-success/60 bg-success/10" : "border-line")}>
            <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-canvas text-xs font-semibold text-steel">QC</span>
            <p className="flex-1 text-[13px] font-semibold">Quality Check</p>
            <p className="text-xs text-muted">{current === -1 ? `${finishedUnits(order)} units waiting for inspection` : "After the operations above"}</p>
          </li>
        </ol>
      </SectionCard>
      <SectionCard title="Progress entries">
        <Grid
          head={["When", "Operation", "Done", "Rejected", "Rework", "By", "Remarks"]}
          numeric={[2, 3, 4]}
          empty="No progress has been recorded."
          rows={order.entries.toReversed().map((e) => [
            formatDateTime(e.at),
            e.operationName,
            e.completed,
            e.rejected || "—",
            e.rework || "—",
            nameIn(masters.employees, e.workerId),
            [e.remarks, e.exception && `Authorised ahead: ${e.exception}`].filter(Boolean).join(" · ") || "—",
          ])}
        />
      </SectionCard>
    </div>
  );
}

function Detail(erp: Erp) {
  const params = useSearchParams();
  const id = params.get("id");
  const param = params.get("tab") as Tab | null;
  const initial = param && TABS.includes(param) ? param : "overview";
  // A chosen tab holds only for the address it was chosen on, so links with ?tab= still work on a revisit.
  const [choice, setChoice] = useState({ on: `${id}|${initial}`, tab: initial });
  const tab = choice.on === `${id}|${initial}` ? choice.tab : initial;
  const setTab = (next: Tab) => setChoice({ on: `${id}|${initial}`, tab: next });
  const [panel, setPanel] = useState<Panel>(null);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);

  // Stock history links here with the issue or return number's id.
  const doc = params.get("doc");
  const issued = doc ? [...erp.data.materialIssues, ...erp.data.materialReturns].find((d) => d.id === doc) : undefined;
  const order = erp.data.workOrders.find((o) => o.id === (issued?.workOrderId ?? id));
  if (!order) return <NotFound back={`${BASE}/work-orders`} label="Back to work orders" />;
  const status = workOrderStatus(erp.data, order);
  const late = isOpen(status) && order.dueDate < todayDate();
  const close = () => setPanel(null);

  return (
    <div className="space-y-4">
      <PageHeader
        icon={Factory}
        eyebrow={`Work Order · ${formatDate(order.date)}`}
        title={order.number}
        badge={
          <>
            <StatusPill status={status} />
            {late && <span className="rounded-full border border-critical/40 bg-critical/10 px-2.5 py-0.5 text-[11px] font-semibold text-critical-dark">Delayed</span>}
            <SampleTag record={order} />
          </>
        }
        description={`${order.quantity} × ${order.productName}`}
        actions={
          <div className="flex flex-wrap justify-end gap-2">
            {status === "planned" && (
              <May resource="manufacturing.workOrder" action="edit"><Button variant="outline" onClick={() => setPanel("edit")}>
                <PencilLine /> Edit
              </Button></May>
            )}
            {isOpen(status) && (
              <May resource="manufacturing.workOrder" action="cancel"><Button
                variant="danger"
                onClick={() =>
                  setConfirmation({
                    title: `Cancel ${order.number}?`,
                    message: "A cancelled work order cannot be reopened.",
                    confirmLabel: "Cancel work order",
                    onConfirm: () => void run((d, ctx) => cancelWorkOrder(d, ctx, order.id), `${order.number} cancelled`),
                  })
                }
              >
                Cancel order
              </Button></May>
            )}
          </div>
        }
      />
      <NextStep erp={erp} order={order} open={setPanel} />
      <SegmentedControl<Tab>
        label="Work order views"
        value={tab}
        onChange={setTab}
        options={[
          { value: "overview", label: "Overview" },
          { value: "materials", label: "Materials" },
          { value: "progress", label: "Production Progress" },
          { value: "quality", label: "Quality" },
          { value: "history", label: "Activity History" },
        ]}
      />
      {tab === "overview" && <Overview erp={erp} order={order} />}
      {tab === "materials" && <Materials erp={erp} order={order} open={setPanel} />}
      {tab === "progress" && <Progress erp={erp} order={order} open={setPanel} />}
      {tab === "quality" && <QualityTab erp={erp} order={order} />}
      {tab === "history" && (
        <SectionCard title="Activity history">
          <ol className="space-y-2 text-[13px]">
            {order.history.toReversed().map((entry, i) => (
              <li key={i} className="flex flex-wrap justify-between gap-3 border-b border-line/60 pb-2 last:border-0">
                <span>
                  {entry.action}
                  {(entry.by ?? entry.actor?.name) && <span className="text-muted"> by {entry.by ?? entry.actor?.name}</span>}
                </span>
                <span className="text-xs text-muted">{formatDateTime(entry.at)}</span>
              </li>
            ))}
          </ol>
        </SectionCard>
      )}
      {panel === "issue" && <IssueDrawer erp={erp} order={order} onClose={close} />}
      {panel === "return" && <ReturnDrawer erp={erp} order={order} onClose={close} />}
      {panel === "progress" && <ProgressDrawer erp={erp} order={order} onClose={close} />}
      {panel === "edit" && <WorkOrderDrawer erp={erp} existing={order} onClose={close} />}
      <ConfirmDialog confirmation={confirmation} onClose={() => setConfirmation(null)} />
    </div>
  );
}

export const WorkOrderDetail = () => <ErpGate>{(erp) => <Detail {...erp} />}</ErpGate>;
