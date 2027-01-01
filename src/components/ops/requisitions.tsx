"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { ClipboardList, Pencil, Plus, Printer, ShoppingCart, Trash2 } from "lucide-react";
import { ConfirmDialog, type Confirmation } from "@/components/masters/confirm-dialog";
import { PageHeader } from "@/components/masters/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { toBusinessDate, addDays } from "@/lib/date";
import { formatDate } from "@/lib/format";
import { newId, qty, sum } from "@/operations/core";
import {
  closeRequisition,
  decideRequisition,
  defaultReceiver,
  orderedByRequisitionLine,
  requisitionState,
  saveRequisition,
  submitRequisition,
} from "@/operations/purchase";
import { stockRows } from "@/operations/stock";
import { run } from "@/operations/store";
import type { Priority, Requisition } from "@/types/operations";
import {
  ApproveDialog,
  Cell,
  DataTable,
  ErpGate,
  Facts,
  FormGrid,
  Grid,
  History,
  nameIn,
  NotFound,
  num,
  options,
  SampleTag,
  SelectField,
  StatusPill,
  statusLabel,
  statusOptions,
  TextField,
  toNumber,
  useFormRound,
  type Erp,
} from "./kit";
import { QuickMaterial } from "./quick-records";

const BASE = "/purchase/requisitions";
const USUAL = "__usual";
const PRIORITIES = ["low", "normal", "high", "urgent"].map((value) => ({ value, label: value[0].toUpperCase() + value.slice(1) }));
/** "Low" priority must not borrow the Low Stock badge. */
const PriorityPill = ({ priority }: { priority: Priority }) => (priority === "low" ? <span className="text-xs text-muted">Low</span> : <StatusPill status={priority} />);
const totalOf = (r: Requisition) => qty(sum(r.lines, (l) => l.quantity));
/** Units differ between materials, so a mixed total is shown per unit. */
const quantityText = (r: Requisition) => {
  const units = new Map<string, number>();
  for (const l of r.lines) units.set(l.unit, qty((units.get(l.unit) ?? 0) + l.quantity));
  return [...units].map(([unit, total]) => `${num(total)} ${unit}`).join(", ");
};

function List({ masters, data }: Erp) {
  return (
    <div className="space-y-4">
      <PageHeader
        icon={ClipboardList}
        eyebrow="Purchase Management"
        title="Purchase Requisitions"
        description="Internal requests for raw material, before anything is ordered."
        actions={
          <Button asChild>
            <Link href={`${BASE}/new`}>
              <Plus /> New Requisition
            </Link>
          </Button>
        }
      />
      <DataTable
        rows={data.requisitions}
        rowKey={(r) => r.id}
        href={(r) => `${BASE}/view?id=${r.id}`}
        searchLabel="Search requisitions"
        initialSort={{ key: "number", descending: true }}
        filters={[
          { label: "Status", value: (r) => requisitionState(data, r), options: statusOptions("draft", "submitted", "approved", "partially_ordered", "ordered", "rejected", "closed") },
          { label: "Priority", value: (r) => r.priority, options: PRIORITIES },
        ]}
        columns={[
          { key: "number", label: "Requisition No.", value: (r) => r.number, mono: true },
          { key: "date", label: "Date", value: (r) => r.date, render: (r) => formatDate(r.date) },
          { key: "by", label: "Requested By", value: (r) => nameIn(masters.employees, r.requestedById) },
          { key: "dept", label: "Department", value: (r) => nameIn(masters.categories, r.departmentId) },
          { key: "count", label: "Materials", value: (r) => r.lines.length, align: "right" },
          { key: "qty", label: "Total Quantity", value: totalOf, render: quantityText, align: "right" },
          { key: "priority", label: "Priority", value: (r) => r.priority, render: (r) => <PriorityPill priority={r.priority} /> },
          { key: "required", label: "Required", value: (r) => r.requiredDate, render: (r) => formatDate(r.requiredDate) },
          { key: "status", label: "Status", value: (r) => statusLabel(requisitionState(data, r)), render: (r) => <StatusPill status={requisitionState(data, r)} /> },
        ]}
      />
    </div>
  );
}

function View({ masters, data }: Erp) {
  const id = useSearchParams().get("id");
  const router = useRouter();
  const [decision, setDecision] = useState<boolean | null>(null);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const doc = data.requisitions.find((r) => r.id === id);
  if (!doc) return <NotFound back={BASE} label="Back to requisitions" />;

  const state = requisitionState(data, doc);
  const ordered = orderedByRequisitionLine(data);
  const orders = data.orders.filter((o) => o.requisitionId === doc.id);
  const canOrder = state === "approved" || state === "partially_ordered";

  return (
    <div className="space-y-4">
      <PageHeader
        icon={ClipboardList}
        eyebrow={`Purchase Requisition · ${formatDate(doc.date)}`}
        title={doc.number}
        badge={
          <>
            <StatusPill status={state} />
            <SampleTag record={doc} />
          </>
        }
        description={`Requested by ${nameIn(masters.employees, doc.requestedById)}`}
        actions={
          <div className="flex flex-wrap justify-end gap-2">
            <Button asChild variant="outline">
              <Link href={`${BASE}/print?id=${doc.id}`}>
                <Printer /> Print / PDF
              </Link>
            </Button>
            {doc.status === "draft" && (
              <>
                <Button asChild variant="outline">
                  <Link href={`${BASE}/new?id=${doc.id}`}>
                    <Pencil /> Edit
                  </Link>
                </Button>
                <Button onClick={() => void run((d, ctx) => submitRequisition(d, ctx, doc.id), `${doc.number} submitted`)}>Submit</Button>
              </>
            )}
            {doc.status === "submitted" && (
              <>
                <Button variant="outline" onClick={() => setDecision(false)}>
                  Reject
                </Button>
                <Button onClick={() => setDecision(true)}>Approve</Button>
              </>
            )}
            {canOrder && (
              <>
                <Button
                  variant="outline"
                  onClick={() =>
                    setConfirmation({
                      title: `Close ${doc.number}?`,
                      message: "The remaining quantity will no longer be available to order.",
                      confirmLabel: "Close requisition",
                      onConfirm: () => void run((d, ctx) => closeRequisition(d, ctx, doc.id), `${doc.number} closed`),
                    })
                  }
                >
                  Close
                </Button>
                <Button onClick={() => router.push(`/purchase/orders/new?requisition=${doc.id}`)}>
                  <ShoppingCart /> Convert to Purchase Order
                </Button>
              </>
            )}
          </div>
        }
      />
      <SectionCard title="Details">
        <Facts
          items={[
            ["Department", nameIn(masters.categories, doc.departmentId)],
            ["Required by", formatDate(doc.requiredDate)],
            ["Priority", <PriorityPill key="p" priority={doc.priority} />],
            ["Remarks", doc.remarks],
          ]}
        />
      </SectionCard>
      <SectionCard title="Materials">
        <Grid
          head={["Material", "Code", "Requested", "Ordered", "Remaining", "Warehouse", "Reason"]}
          numeric={[2, 3, 4]}
          rows={doc.lines.map((l) => [
            l.materialName,
            l.materialCode,
            `${num(l.quantity)} ${l.unit}`,
            num(ordered.get(l.id) ?? 0),
            num(Math.max(qty(l.quantity - (ordered.get(l.id) ?? 0)), 0)),
            nameIn(masters.warehouses, l.warehouseId),
            l.reason || "—",
          ])}
        />
      </SectionCard>
      <div className="grid gap-4 lg:grid-cols-2">
        <SectionCard title="Purchase orders">
          <Grid
            head={["PO", "Supplier", "Status"]}
            empty="Nothing has been ordered from this requisition."
            rows={orders.map((o) => [
              <Link key="l" href={`/purchase/orders/view?id=${o.id}`} className="font-medium hover:text-copper-dark">
                {o.number}
              </Link>,
              o.supplierName,
              <StatusPill key="s" status={o.status} />,
            ])}
          />
        </SectionCard>
        <SectionCard title="History">
          <History record={doc} />
        </SectionCard>
      </div>
      <ApproveDialog
        masters={masters}
        onClose={() => setDecision(null)}
        request={
          decision === null
            ? null
            : {
                title: `${decision ? "Approve" : "Reject"} ${doc.number}?`,
                message: decision ? "Approved requisitions can be converted into purchase orders." : "A rejected requisition cannot be ordered.",
                confirmLabel: decision ? "Approve" : "Reject",
                onConfirm: (approverId) =>
                  void run((d, ctx) => decideRequisition(d, masters, ctx, doc.id, decision, approverId), `${doc.number} ${decision ? "approved" : "rejected"}`),
              }
        }
      />
      <ConfirmDialog confirmation={confirmation} onClose={() => setConfirmation(null)} />
    </div>
  );
}

type Line = { key: string; id?: string; materialId: string; quantity: string; warehouseId: string; reason: string };

function Editor({ masters, data, existing, materialId, onSaved }: Erp & { existing?: Requisition; materialId?: string; onSaved: () => void }) {
  const router = useRouter();
  const today = toBusinessDate(new Date());
  const usualWarehouse = (material: string) => masters.materials.find((m) => m.id === material)?.warehouseId ?? "";
  const materials = masters.materials.filter((m) => m.status === "active");
  const departments = masters.categories.filter((c) => c.categoryType === "department" && c.status === "active");
  /** Set when one warehouse is chosen for the whole request. */
  const [warehouseId, setWarehouseId] = useState(() => {
    const used = new Set(existing?.lines.map((l) => l.warehouseId));
    return used.size === 1 ? [...used][0] : "";
  });
  const lineFor = (material = ""): Line => ({
    key: newId(),
    materialId: material,
    quantity: "",
    warehouseId: warehouseId || usualWarehouse(material),
    reason: "",
  });
  const [head, setHead] = useState({
    date: existing?.date ?? today,
    departmentId: existing?.departmentId ?? (departments.find((d) => d.name === "Stores") ?? departments[0])?.id ?? "",
    requestedById: existing?.requestedById ?? defaultReceiver(masters),
    requiredDate: existing?.requiredDate ?? addDays(today, 7),
    priority: (existing?.priority ?? "normal") as Priority,
    remarks: existing?.remarks ?? "",
  });
  const [lines, setLines] = useState<Line[]>(
    existing?.lines.map((l) => ({ key: l.id, id: l.id, materialId: l.materialId, quantity: String(l.quantity), warehouseId: l.warehouseId, reason: l.reason })) ?? [lineFor(materialId)],
  );
  const [adding, setAdding] = useState(false);
  const set = (key: keyof typeof head) => (value: string) => setHead((h) => ({ ...h, [key]: value }));
  const change = (key: string, patch: Partial<Line>) => setLines((all) => all.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const chooseWarehouse = (value: string) => {
    const chosen = value === USUAL ? "" : value;
    setWarehouseId(chosen);
    setLines((all) => all.map((l) => ({ ...l, warehouseId: chosen || usualWarehouse(l.materialId) })));
  };
  const stock = new Map(stockRows(data, masters).map((r) => [r.material.id, r]));
  const unitOfMaterial = (id?: string) => masters.units.find((u) => u.id === id)?.symbol ?? "";

  const save = async (submit: boolean) => {
    const id = await run(
      (d, ctx) => {
        const saved = saveRequisition(d, masters, { ...head, lines: lines.map((l) => ({ ...l, quantity: toNumber(l.quantity) })) }, ctx, existing?.id);
        return submit ? submitRequisition(saved.data, ctx, saved.id) : saved;
      },
      submit ? "Requisition submitted" : "Draft saved",
    );
    if (id) {
      onSaved();
      router.push(`${BASE}/view?id=${id}`);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader icon={ClipboardList} eyebrow="Purchase Requisition" title={existing ? `Edit ${existing.number}` : "New Requisition"} description="The number is assigned when first saved." />
      <SectionCard title="Request details">
        <FormGrid>
          <TextField label="Requisition date" required type="date" value={head.date} onChange={set("date")} />
          <SelectField label="Department" required value={head.departmentId} onChange={set("departmentId")} options={options(departments)} />
          <SelectField label="Requested by" required value={head.requestedById} onChange={set("requestedById")} options={options(masters.employees.filter((e) => e.status === "active"))} />
          <TextField label="Required delivery date" required type="date" value={head.requiredDate} onChange={set("requiredDate")} />
          <SelectField label="Priority" value={head.priority} onChange={set("priority")} options={PRIORITIES} />
          <SelectField
            label="Warehouse"
            value={warehouseId || USUAL}
            onChange={chooseWarehouse}
            options={[{ value: USUAL, label: "Each material's usual warehouse" }, ...options(masters.warehouses.filter((w) => w.status === "active"))]}
          />
          <TextField label="Remarks" wide value={head.remarks} onChange={set("remarks")} placeholder="Optional" />
        </FormGrid>
      </SectionCard>
      <SectionCard
        title="Materials"
        action={
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" size="sm" onClick={() => setAdding(true)}>
              <Plus /> New material
            </Button>
            <Button variant="outline" size="sm" onClick={() => setLines((all) => [...all, lineFor()])}>
              <Plus /> Add row
            </Button>
          </div>
        }
      >
        <Grid
          head={["Material *", "Quantity *", "Unit", "Reason", ""]}
          empty="Add a material row."
          rows={lines.map((line, i) => {
            const material = masters.materials.find((m) => m.id === line.materialId);
            return [
              <div key="m">
                <Select
                  label={`Material, row ${i + 1}`}
                  className="w-72"
                  value={line.materialId}
                  options={options(materials)}
                  onValueChange={(value) => change(line.key, { materialId: value, warehouseId: warehouseId || usualWarehouse(value) })}
                />
                {material && (
                  <p className="mt-1 text-[11px] text-muted">
                    {material.code} · In stock {num(stock.get(material.id)?.available ?? 0)} {unitOfMaterial(material.stockUnitId)}
                  </p>
                )}
              </div>,
              <Cell key="q" label={`Quantity, row ${i + 1}`} value={line.quantity} onChange={(v) => change(line.key, { quantity: v })} />,
              unitOfMaterial(material?.purchaseUnitId) || "—",
              <Input key="r" aria-label={`Reason, row ${i + 1}`} className="h-8 min-w-40" placeholder="Optional" value={line.reason} onChange={(e) => change(line.key, { reason: e.target.value })} />,
              <Button key="x" variant="ghost" size="icon" className="size-8" aria-label={`Remove row ${i + 1}`} onClick={() => setLines((all) => all.filter((l) => l.key !== line.key))}>
                <Trash2 />
              </Button>,
            ];
          })}
        />
      </SectionCard>
      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={() => router.back()}>
          Cancel
        </Button>
        <Button variant="outline" onClick={() => void save(false)}>
          Save draft
        </Button>
        <Button onClick={() => void save(true)}>Save and submit</Button>
      </div>
      <QuickMaterial
        masters={masters}
        open={adding}
        onClose={() => setAdding(false)}
        onCreated={(created) =>
          setLines((all) => {
            const blank = all.find((l) => !l.materialId);
            const patch = { materialId: created.id, warehouseId: warehouseId || created.warehouseId || "" };
            return blank ? all.map((l) => (l.key === blank.key ? { ...l, ...patch } : l)) : [...all, { key: newId(), quantity: "", reason: "", ...patch }];
          })
        }
      />
    </div>
  );
}

function Form(erp: Erp) {
  const params = useSearchParams();
  const { round: saved, next } = useFormRound();
  const id = params.get("id");
  const existing = id ? erp.data.requisitions.find((r) => r.id === id) : undefined;
  if (id && !existing) return <NotFound back={BASE} label="Back to requisitions" />;
  if (existing && existing.status !== "draft") {
    return <NotFound back={`${BASE}/view?id=${existing.id}`} label="View requisition" title={`${existing.number} can no longer be edited`} note="Only draft requisitions can be changed." />;
  }
  return <Editor key={`${params.toString()}|${saved}`} {...erp} onSaved={next} existing={existing} materialId={params.get("material") ?? undefined} />;
}

export const RequisitionList = () => <ErpGate>{(erp) => <List {...erp} />}</ErpGate>;
export const RequisitionView = () => <ErpGate>{(erp) => <View {...erp} />}</ErpGate>;
export const RequisitionForm = () => <ErpGate>{(erp) => <Form {...erp} />}</ErpGate>;
