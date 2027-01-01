"use client";

import { May } from "@/components/access/allowed";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { usePermissions } from "@/auth/use-permissions";
import { AlertTriangle, CheckCircle2, ChevronDown, Plus } from "lucide-react";
import { DataTable, ErpGate, num, options, rupees, SampleTag, SelectField, StatusPill, TextField, toNumber, type Erp } from "@/components/ops/kit";
import { Button } from "@/components/ui/button";
import { addDays } from "@/lib/date";
import { formatDate } from "@/lib/format";
import { qty } from "@/operations/core";
import { freeStock, requirements, saveWorkOrder, workOrderStatus, type WorkOrderInput } from "@/operations/manufacturing";
import { orderViews, type OrderView } from "@/operations/manufacturing-selectors";
import { run } from "@/operations/store";
import { stockRows } from "@/operations/stock";
import type { WorkOrder } from "@/types/manufacturing";
import type { ProductMaster } from "@/types/masters";
import { BASE, Drawer, ManufacturingHeader, ProgressBar, specSummary, todayDate, workOrderPath } from "./common";
import { InspectButton } from "./quality";

/* ====================== Create / edit ====================== */

const specsOf = (product?: ProductMaster) => ({
  width: String(product?.width ?? ""),
  height: String(product?.height ?? ""),
  thickness: String(product?.thickness ?? ""),
  grade: product?.materialType ?? "",
  fireRating: product?.fireRating ?? "",
  leafType: product?.doorType ?? product?.slatProfile ?? "",
  other: "",
});

export function WorkOrderDrawer({ erp: { data, masters }, existing, productId: initial, onClose }: { erp: Erp; existing?: WorkOrder; productId?: string; onClose: () => void }) {
  const router = useRouter();
  const today = todayDate();
  const [productId, setProductId] = useState(existing?.productId ?? initial ?? "");
  const { canViewField } = usePermissions();
  const product = masters.products.find((p) => p.id === productId);
  const boms = data.boms.filter((b) => b.productId === productId && (b.status === "active" || b.id === existing?.bomId));
  const routings = data.routings.filter((r) => r.status === "active" || r.id === existing?.routingId);

  const [specs, setSpecs] = useState(() =>
    existing
      ? { ...existing.specs, width: String(existing.specs.width ?? ""), height: String(existing.specs.height ?? ""), thickness: String(existing.specs.thickness ?? "") }
      : specsOf(product),
  );
  const [head, setHead] = useState(() => ({
    quantity: String(existing?.quantity ?? ""),
    dueDate: existing?.dueDate ?? addDays(today, 14),
    priority: existing?.priority ?? "normal",
    reference: existing?.reference ?? "",
    instructions: existing?.instructions ?? "",
    bomId: existing?.bomId ?? "",
    routingId: existing?.routingId ?? "",
  }));
  const set = (key: keyof typeof head) => (value: string) => setHead((h) => ({ ...h, [key]: value }));
  const setSpec = (key: keyof typeof specs) => (value: string) => setSpecs((s) => ({ ...s, [key]: value }));

  // Chosen for you while there is only one sensible answer.
  const bomId = head.bomId || (boms.length === 1 ? boms[0].id : "");
  const assigned = routings.find((r) => r.productIds.includes(productId));
  const routingId = head.routingId || assigned?.id || (routings.length === 1 ? routings[0].id : "");

  const measure = (text: string) => (text.trim() ? toNumber(text) : null);
  const input: WorkOrderInput = {
    productId,
    specs: { ...specs, width: measure(specs.width), height: measure(specs.height), thickness: measure(specs.thickness) },
    quantity: toNumber(head.quantity),
    dueDate: head.dueDate,
    priority: head.priority as WorkOrderInput["priority"],
    reference: head.reference,
    instructions: head.instructions,
    bomId,
    routingId,
  };

  // What this order will need, worked out by the same rules that save it.
  const bom = boms.find((b) => b.id === bomId);
  let preview: ReturnType<typeof requirements> = [];
  let previewError = "";
  if (bom && input.quantity > 0) {
    try {
      preview = requirements(bom, masters, input.specs, input.quantity);
    } catch (error) {
      previewError = error instanceof Error ? error.message : "Could not calculate the materials.";
    }
  }
  const free = freeStock(data);
  const costs = new Map(stockRows(data, masters).map((r) => [r.material.id, r.averageCost]));
  const costOf = (materialId: string) => {
    const material = masters.materials.find((m) => m.id === materialId);
    return costs.get(materialId) || (Number(material?.purchaseRate) || 0) / (Number(material?.purchaseFactor) || 1);
  };
  const estimate = preview.reduce((total, m) => total + m.planned * costOf(m.materialId), 0);

  const save = async () => {
    const id = await run((d, ctx) => saveWorkOrder(d, masters, input, ctx, existing?.id), existing ? "Work order updated" : "Work order created");
    if (!id) return;
    onClose();
    if (!existing) router.push(workOrderPath(id));
  };

  return (
    <Drawer
      size="md"
      title={existing ? `Edit ${existing.number}` : "Create work order"}
      description="Materials and operations auto-fill from the product's BOM and routing."
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button className="shadow-copper" onClick={() => void save()}>
            {existing ? "Save changes" : "Create work order"}
          </Button>
        </>
      }
    >
      <div className="space-y-3.5 rounded-xl border border-line/85 bg-canvas/40 p-3.5 sm:p-4">
        <SelectField
          label="Product"
          required
          value={productId}
          disabled={Boolean(existing)}
          onChange={(value) => {
            setProductId(value);
            setSpecs(specsOf(masters.products.find((p) => p.id === value)));
            setHead((h) => ({ ...h, bomId: "", routingId: "" }));
          }}
          options={masters.products.filter((p) => p.status === "active" || p.id === productId).map((p) => ({ value: p.id, label: `${p.name} (${p.code})` }))}
        />

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <TextField label="Planned quantity" required value={head.quantity} onChange={set("quantity")} placeholder="0" />
          <TextField label="Expected completion" required type="date" value={head.dueDate} onChange={set("dueDate")} />
          <SelectField label="Priority" value={head.priority} onChange={set("priority")} options={[{ value: "low", label: "Low" }, { value: "normal", label: "Normal" }, { value: "high", label: "High" }, { value: "urgent", label: "Urgent" }]} />
        </div>

        {/* Compact dimensions row — works nicely even on 360px phones */}
        <div className="rounded-lg border border-line/75 bg-white p-2.5 sm:p-3">
          <p className="mb-2 text-[10.5px] font-bold uppercase tracking-wider text-muted">Dimensions (mm)</p>
          <div className="grid grid-cols-3 gap-2">
            <TextField label="Width" value={specs.width} onChange={setSpec("width")} />
            <TextField label="Height" value={specs.height} onChange={setSpec("height")} />
            <TextField label="Thickness" value={specs.thickness} onChange={setSpec("thickness")} />
          </div>
        </div>
      </div>

      {product && boms.length === 0 && (
        <p className="flex items-start gap-2 rounded-xl border border-amber/45 bg-amber/10 px-3 py-2.5 text-xs text-[#945200]">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <span>
            {product.name} has no active BOM.{" "}
            <Link href={`${BASE}/bom?new=${product.id}`} onClick={onClose} className="font-bold text-copper-dark underline">
              Create its BOM
            </Link>
          </span>
        </p>
      )}
      {product && routings.length === 0 && (
        <p className="flex items-start gap-2 rounded-xl border border-amber/45 bg-amber/10 px-3 py-2.5 text-xs text-[#945200]">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <span>
            There is no routing yet.{" "}
            <Link href={`${BASE}/bom?view=routing&new=${product.id}`} onClick={onClose} className="font-bold text-copper-dark underline">
              Create a routing
            </Link>
          </span>
        </p>
      )}
      {(boms.length > 1 || (routings.length > 1 && !assigned)) && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {boms.length > 1 && <SelectField label="BOM variant" required value={bomId} onChange={set("bomId")} options={boms.map((b) => ({ value: b.id, label: `${b.variant || "Standard"} · version ${b.version}` }))} />}
          {routings.length > 1 && <SelectField label="Routing" required value={routingId} onChange={set("routingId")} options={options(routings)} />}
        </div>
      )}

      {bom && routingId && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-success/25 bg-success/[0.07] px-3 py-2 text-xs text-[#047857]">
          <CheckCircle2 className="size-4 shrink-0" />
          <span>
            Auto-linked: <strong>{bom.number} v{bom.version}</strong> ·{" "}
            <strong>{routings.find((r) => r.id === routingId)?.name}</strong>
          </span>
        </div>
      )}

      <details className="group overflow-hidden rounded-xl border border-line/90 bg-white">
        <summary className="flex cursor-pointer list-none items-center justify-between bg-canvas/40 px-3.5 py-2.5 text-[12.5px] font-semibold text-charcoal hover:bg-canvas/75">
          <span>Specifications, customer reference &amp; instructions</span>
          <ChevronDown className="size-4 text-muted transition-transform group-open:rotate-180" />
        </summary>
        <div className="grid grid-cols-1 gap-3 border-t border-line p-3.5 sm:grid-cols-2">
          <TextField label="Material grade" value={specs.grade} onChange={setSpec("grade")} />
          <TextField label="Fire rating" value={specs.fireRating} onChange={setSpec("fireRating")} />
          <TextField label="Leaf or slat type" value={specs.leafType} onChange={setSpec("leafType")} />
          <TextField label="Other specification" value={specs.other} onChange={setSpec("other")} />
          <TextField label="Customer / project reference" value={head.reference} onChange={set("reference")} />
          <TextField label="Special instructions" value={head.instructions} onChange={set("instructions")} />
          {routings.length > 1 && assigned && <SelectField label="Routing" value={routingId} onChange={set("routingId")} options={options(routings)} />}
        </div>
      </details>

      {previewError && <p className="text-xs font-medium text-critical-dark">{previewError}</p>}
      {preview.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-line/90 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-canvas/55 px-3.5 py-2.5">
            <p className="text-[12px] font-bold uppercase tracking-wider text-steel">Material Requirement Preview</p>
            {canViewField("production", "cost") && (
              <span className="rounded-full bg-copper/10 px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-copper-dark">
                Est. {rupees(estimate)}
              </span>
            )}
          </div>
          <ul className="divide-y divide-line/65 text-xs">
            {preview.map((m) => {
              const available = Math.max(free.get(m.materialId) ?? 0, 0);
              const short = qty(Math.max(m.planned - available, 0));
              return (
                <li key={m.materialId} className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5">
                  <span className="min-w-0 font-semibold text-charcoal">{m.materialName}</span>
                  <span className="flex shrink-0 items-center gap-2 tabular-nums">
                    <span className="font-semibold text-charcoal">
                      {num(m.planned)} <span className="font-normal text-muted">{m.unit}</span>
                    </span>
                    <span
                      className={
                        short > 0
                          ? "rounded-full bg-critical/10 px-2 py-0.5 text-[10.5px] font-semibold text-critical-dark"
                          : "rounded-full bg-success/12 px-2 py-0.5 text-[10.5px] font-semibold text-[#047857]"
                      }
                    >
                      {short > 0 ? `Short ${num(short)}` : `${num(available)} in stock`}
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </Drawer>
  );
}

/* ====================== List ====================== */

function List(erp: Erp) {
  const { data, masters } = erp;
  const params = useSearchParams();
  const wanted = params.get("new");
  // Opened by the button, or by a link carrying ?new until it is closed.
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const open = creating || wanted !== null;
  const close = () => {
    setCreating(false);
    // Clear ?new, so the same link opens the form again next time.
    if (wanted !== null) router.replace(`${BASE}/work-orders`, { scroll: false });
  };
  const rows = orderViews(data, todayDate());

  return (
    <div className="space-y-4">
      <ManufacturingHeader
        tab="work-orders"
        description="Manufacturing instructions for a product and quantity."
        actions={
          <May resource="manufacturing.workOrder" action="create"><Button onClick={() => setCreating(true)}>
            <Plus /> Create work order
          </Button></May>
        }
      />
      <DataTable<OrderView>
        rows={rows}
        rowKey={(v) => v.order.id}
        href={(v) => workOrderPath(v.order.id)}
        searchLabel="Search work orders"
        empty="No work orders yet. Create one to plan material and track production."
        dateOf={(v) => v.order.dueDate}
        initialSort={{ key: "number", descending: true }}
        filters={[
          { label: "Product", value: (v) => v.order.productId, options: options(masters.products) },
          {
            label: "Status",
            value: (v) => workOrderStatus(data, v.order),
            options: [
              { value: "planned", label: "Planned" },
              { value: "in_progress", label: "In Progress" },
              { value: "on_hold", label: "On Hold" },
              { value: "ready_for_qc", label: "Ready for Inspection" },
              { value: "rework", label: "Rework Required" },
              { value: "completed", label: "Completed" },
              { value: "rejected", label: "Rejected" },
              { value: "cancelled", label: "Cancelled" },
            ],
          },
        ]}
        columns={[
          {
            key: "number",
            label: "Work Order",
            value: (v) => v.order.number,
            render: (v) => (
              <span className="whitespace-nowrap font-semibold">
                {v.order.number} <SampleTag record={v.order} />
              </span>
            ),
          },
          {
            key: "product",
            label: "Product",
            value: (v) => `${v.order.productName} ${specSummary(v.order.specs)}`,
            render: (v) => (
              <span>
                <span className="font-medium">{v.order.productName}</span>
                <span className="block text-xs text-muted">{specSummary(v.order.specs)}</span>
              </span>
            ),
          },
          { key: "planned", label: "Planned", value: (v) => v.order.quantity, align: "right" },
          { key: "done", label: "Completed", value: (v) => v.finished, align: "right" },
          {
            key: "stage",
            label: "Current Stage",
            value: (v) => v.stage,
            render: (v) => (
              <span className="block min-w-36">
                {v.stage}
                <ProgressBar percent={v.percent} label={`${v.order.number} progress`} className="mt-1 w-28" />
              </span>
            ),
          },
          {
            key: "due",
            label: "Required By",
            value: (v) => v.order.dueDate,
            render: (v) => <span className={v.delayed ? "whitespace-nowrap font-semibold text-critical-dark" : "whitespace-nowrap"}>{formatDate(v.order.dueDate)}</span>,
          },
          { key: "status", label: "Status", value: (v) => v.status, render: (v) => <StatusPill status={v.status} /> },
        ]}
        actions={rows.some((v) => v.status === "ready_for_qc") ? (v) => (v.status === "ready_for_qc" ? <InspectButton erp={erp} order={v.order} size="sm" /> : null) : undefined}
      />
      {open && <WorkOrderDrawer erp={erp} productId={wanted || undefined} onClose={close} />}
    </div>
  );
}

export const WorkOrderList = () => <ErpGate>{(erp) => <List {...erp} />}</ErpGate>;
