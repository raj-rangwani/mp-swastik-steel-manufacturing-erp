"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { PackageCheck, Pencil, Plus, Printer, Undo2 } from "lucide-react";
import { ConfirmDialog, type Confirmation } from "@/components/masters/confirm-dialog";
import { PageHeader } from "@/components/masters/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Select } from "@/components/ui/select";
import { toBusinessDate } from "@/lib/date";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { qty, sum } from "@/operations/core";
import { cancelGrn, confirmGrn, defaultReceiver, firstLocation, grnState, receivableOrders, receivedByOrderLine, saveGrn, sendForInspection } from "@/operations/purchase";
import { run } from "@/operations/store";
import type { Grn } from "@/types/operations";
import {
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
  placeName,
  SampleTag,
  SelectField,
  StatusPill,
  statusLabel,
  statusOptions,
  TextField,
  toNumber,
  useFormRound,
  RequiredMark,
  type Erp,
} from "./kit";

const BASE = "/purchase/receipts";
const CONDITIONS = ["Good", "Partly damaged", "Damaged", "Wrong specification"];
const inspection = (g: Grn) => (g.status === "confirmed" ? "Completed" : g.status === "cancelled" ? "—" : "Pending");
const total = (g: Grn, key: "received" | "accepted" | "rejected") => qty(sum(g.lines, (l) => l[key]));

function List({ masters, data }: Erp) {
  const [tab, setTab] = useState<"receipts" | "rejected">("receipts");
  const poNumber = (g: Grn) => data.orders.find((o) => o.id === g.orderId)?.number ?? "—";
  const rejected = data.receipts.filter((g) => g.status === "confirmed").flatMap((g) => g.lines.filter((l) => l.rejected > 0).map((line) => ({ grn: g, line })));

  return (
    <div className="space-y-4">
      <PageHeader
        icon={PackageCheck}
        eyebrow="Purchase Management"
        title="Goods Receipt (GRN)"
        description="Material that has physically arrived. Only accepted quantity reaches stock."
        actions={
          <Button asChild>
            <Link href={`${BASE}/new`}>
              <Plus /> New GRN
            </Link>
          </Button>
        }
      />
      <SegmentedControl
        label="Receipt view"
        value={tab}
        onChange={setTab}
        options={[
          { value: "receipts", label: "Receipts" },
          { value: "rejected", label: `Rejected material (${rejected.length})` },
        ]}
      />
      {tab === "receipts" ? (
        <DataTable
          key="receipts"
          rows={data.receipts}
          rowKey={(g) => g.id}
          href={(g) => `${BASE}/view?id=${g.id}`}
          searchLabel="Search goods receipts"
          initialSort={{ key: "number", descending: true }}
          dateOf={(g) => g.date}
          filters={[{ label: "Status", value: grnState, options: statusOptions("draft", "pending_inspection", "partially_accepted", "accepted", "rejected", "cancelled") }]}
          columns={[
            { key: "number", label: "GRN No.", value: (g) => g.number, mono: true },
            { key: "date", label: "Date", value: (g) => g.date, render: (g) => formatDate(g.date) },
            { key: "po", label: "PO No.", value: poNumber, mono: true },
            { key: "supplier", label: "Supplier", value: (g) => g.supplierName },
            { key: "by", label: "Received By", value: (g) => nameIn(masters.employees, g.receivedById) },
            { key: "wh", label: "Warehouse", value: (g) => [...new Set(g.lines.map((l) => nameIn(masters.warehouses, l.warehouseId)))].join(", ") },
            { key: "received", label: "Received", value: (g) => total(g, "received"), align: "right" },
            { key: "accepted", label: "Accepted", value: (g) => total(g, "accepted"), align: "right" },
            { key: "rejected", label: "Rejected", value: (g) => total(g, "rejected"), align: "right" },
            { key: "inspection", label: "Inspection", value: inspection },
            { key: "status", label: "Status", value: (g) => statusLabel(grnState(g)), render: (g) => <StatusPill status={grnState(g)} /> },
          ]}
        />
      ) : (
        <DataTable
          key="rejected"
          rows={rejected}
          rowKey={(r) => r.line.id}
          href={(r) => `${BASE}/view?id=${r.grn.id}`}
          empty="No material has been rejected."
          columns={[
            { key: "grn", label: "GRN No.", value: (r) => r.grn.number, mono: true },
            { key: "date", label: "Date", value: (r) => r.grn.date, render: (r) => formatDate(r.grn.date) },
            { key: "supplier", label: "Supplier", value: (r) => r.grn.supplierName },
            { key: "material", label: "Material", value: (r) => r.line.materialName },
            { key: "qty", label: "Rejected Qty", value: (r) => r.line.rejected, render: (r) => `${num(r.line.rejected)} ${r.line.unit}`, align: "right" },
            { key: "condition", label: "Condition", value: (r) => r.line.condition },
            { key: "remarks", label: "Inspection Remarks", value: (r) => r.line.remarks },
          ]}
        />
      )}
    </div>
  );
}

function View({ masters, data }: Erp) {
  const id = useSearchParams().get("id");
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const doc = data.receipts.find((g) => g.id === id);
  if (!doc) return <NotFound back={BASE} label="Back to goods receipts" />;
  const order = data.orders.find((o) => o.id === doc.orderId);
  const open = doc.status === "draft" || doc.status === "pending_inspection";
  const posted = data.movements.filter((m) => m.sourceType === "grn" && m.sourceId === doc.id);

  return (
    <div className="space-y-4">
      <PageHeader
        icon={PackageCheck}
        eyebrow={`Goods Receipt Note · ${formatDate(doc.date)}`}
        title={doc.number}
        badge={
          <>
            <StatusPill status={grnState(doc)} />
            <SampleTag record={doc} />
          </>
        }
        description={`${doc.supplierName} · against ${order?.number ?? "—"}`}
        actions={
          <div className="flex flex-wrap justify-end gap-2">
            <Button asChild variant="outline">
              <Link href={`${BASE}/print?id=${doc.id}`}>
                <Printer /> Print / PDF
              </Link>
            </Button>
            {open && (
              <>
                <Button
                  variant="outline"
                  onClick={() =>
                    setConfirmation({
                      title: `Cancel ${doc.number}?`,
                      message: "Nothing has been posted to stock. A cancelled receipt cannot be reopened.",
                      confirmLabel: "Cancel receipt",
                      onConfirm: () => void run((d, ctx) => cancelGrn(d, ctx, doc.id), `${doc.number} cancelled`),
                    })
                  }
                >
                  Cancel receipt
                </Button>
                <Button asChild variant="outline">
                  <Link href={`${BASE}/new?id=${doc.id}`}>
                    <Pencil /> {doc.status === "draft" ? "Edit" : "Record inspection"}
                  </Link>
                </Button>
                {doc.status === "draft" && (
                  <Button variant="outline" onClick={() => void run((d, ctx) => sendForInspection(d, ctx, doc.id), `${doc.number} sent for inspection`)}>
                    Send for inspection
                  </Button>
                )}
                <Button
                  onClick={() =>
                    setConfirmation({
                      title: `Confirm ${doc.number}?`,
                      message: "Accepted quantities will be added to stock. This cannot be edited or undone afterwards.",
                      confirmLabel: "Confirm and post",
                      onConfirm: () => void run((d, ctx) => confirmGrn(d, masters, ctx, doc.id), `${doc.number} confirmed and stock updated`),
                    })
                  }
                >
                  Confirm GRN
                </Button>
              </>
            )}
            {doc.status === "confirmed" && doc.lines.some((l) => l.accepted > 0) && (
              <>
                <Button asChild variant="outline">
                  <Link href={`/purchase/returns/new?grn=${doc.id}`}>
                    <Undo2 /> Return material
                  </Link>
                </Button>
                <Button asChild>
                  <Link href={`/purchase/invoices/new?grn=${doc.id}`}>Record invoice</Link>
                </Button>
              </>
            )}
          </div>
        }
      />
      <SectionCard title="Receipt details">
        <Facts
          items={[
            [
              "Purchase order",
              order && (
                <Link key="po" href={`/purchase/orders/view?id=${order.id}`} className="font-medium text-copper-dark">
                  {order.number}
                </Link>
              ),
            ],
            ["Supplier", doc.supplierName],
            ["Received by", nameIn(masters.employees, doc.receivedById)],
            ["Inspection", inspection(doc)],
            ["Challan / LR reference", doc.attachment],
            ["Notes", doc.notes],
          ]}
        />
      </SectionCard>
      <SectionCard title="Materials">
        <Grid
          head={["Material", "Received", "Accepted", "Rejected", "Stored at", "Batch", "Condition", "Remarks"]}
          numeric={[1, 2, 3]}
          rows={doc.lines.map((l) => [
            <span key="m">
              <span className="font-medium">{l.materialName}</span>
              <span className="block text-xs text-muted">{l.materialCode}</span>
            </span>,
            `${num(l.received)} ${l.unit}`,
            num(l.accepted),
            num(l.rejected),
            placeName(masters, l.warehouseId, l.locationId),
            l.batchId ? (
              <Link key="b" href={`/inventory/batches/view?id=${l.batchId}`} className="font-mono text-[11.5px] text-copper-dark">
                {l.batchNumber}
              </Link>
            ) : (
              <span key="b" className="font-mono text-[11.5px]">{l.batchNumber || "—"}</span>
            ),
            l.condition,
            l.remarks || "—",
          ])}
        />
      </SectionCard>
      <div className="grid gap-4 lg:grid-cols-2">
        <SectionCard title="Stock posted">
          <Grid
            head={["Ledger entry", "Material", "Quantity in"]}
            numeric={[2]}
            empty="Nothing has been posted to stock."
            rows={posted.map((m) => [m.number, doc.lines.find((l) => l.materialId === m.materialId)?.materialName, `${num(m.quantity)} ${m.unit}`])}
          />
        </SectionCard>
        <SectionCard title="History">
          <History record={doc} />
        </SectionCard>
      </div>
      <ConfirmDialog confirmation={confirmation} onClose={() => setConfirmation(null)} />
    </div>
  );
}

/** Accepted is never typed: it is what was received less what was rejected. */
type Line = { id?: string; received: string; rejected: string; warehouseId: string; locationId: string; batchNumber: string; condition: string; remarks: string };

const acceptedOf = (line: Line) => qty((Number(line.received) || 0) - (Number(line.rejected) || 0));

function Editor({ masters, data, existing, orderId: initialOrder, onSaved }: Erp & { existing?: Grn; orderId?: string; onSaved: () => void }) {
  const router = useRouter();
  const receivable = receivableOrders(data);
  const [head, setHead] = useState(() => ({
    date: existing?.date ?? toBusinessDate(new Date()),
    orderId: existing?.orderId ?? initialOrder ?? (receivable.length === 1 ? receivable[0].id : ""),
    receivedById: existing?.receivedById ?? defaultReceiver(masters),
    attachment: existing?.attachment ?? "",
    notes: existing?.notes ?? "",
  }));
  /** Keyed by order line, so it survives switching orders back and forth. */
  const [edits, setEdits] = useState<Record<string, Partial<Line>>>(() =>
    Object.fromEntries((existing?.lines ?? []).map((l) => [l.orderLineId, { ...l, received: String(l.received), rejected: String(l.rejected) }])),
  );
  const order = data.orders.find((o) => o.id === head.orderId);
  const received = receivedByOrderLine(data, existing?.id);
  const set = (key: keyof typeof head) => (value: string) => setHead((h) => ({ ...h, [key]: value }));
  const lineOf = (orderLineId: string, materialId: string): Line => {
    const warehouseId = edits[orderLineId]?.warehouseId ?? (masters.materials.find((m) => m.id === materialId)?.warehouseId || order?.warehouseId || "");
    return {
      received: "",
      rejected: "",
      locationId: firstLocation(masters, warehouseId),
      batchNumber: "",
      condition: "Good",
      remarks: "",
      ...edits[orderLineId],
      warehouseId,
    };
  };
  const change = (orderLineId: string, patch: Partial<Line>) => setEdits((all) => ({ ...all, [orderLineId]: { ...all[orderLineId], ...patch } }));
  const outstandingOf = (l: { id: string; quantity: number }) => Math.max(qty(l.quantity - (received.get(l.id)?.received ?? 0)), 0);
  const receiveAll = () =>
    setEdits((all) => ({
      ...all,
      ...Object.fromEntries((order?.lines ?? []).filter((l) => outstandingOf(l) > 0).map((l) => [l.id, { ...all[l.id], received: String(outstandingOf(l)), rejected: "" }])),
    }));

  const save = async (next: "draft" | "inspection" | "confirm") => {
    const id = await run(
      (d, ctx) => {
        const lines = (order?.lines ?? []).map((l) => {
          const line = lineOf(l.id, l.materialId);
          const arrived = line.received.trim() ? Number(line.received) : 0;
          const rejected = line.rejected.trim() ? toNumber(line.rejected) : 0;
          return { ...line, orderLineId: l.id, received: arrived, rejected, accepted: qty(arrived - rejected) };
        });
        const saved = saveGrn(d, masters, { ...head, lines }, ctx, existing?.id);
        if (next === "confirm") return confirmGrn(saved.data, masters, ctx, saved.id);
        return next === "inspection" && existing?.status !== "pending_inspection" ? sendForInspection(saved.data, ctx, saved.id) : saved;
      },
      next === "confirm" ? "GRN confirmed and stock updated" : next === "inspection" ? "Saved for inspection" : "Draft saved. Stock is unchanged.",
    );
    if (id) {
      onSaved();
      router.push(`${BASE}/view?id=${id}`);
    }
  };
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);

  const orderList = order && !receivable.some((o) => o.id === order.id) ? [order, ...receivable] : receivable;

  return (
    <div className="space-y-4">
      <PageHeader icon={PackageCheck} eyebrow="Goods Receipt Note" title={existing ? `Edit ${existing.number}` : "New GRN"} description="Record what arrived, note anything rejected, then confirm to update stock." />
      <SectionCard title="Receipt details">
        <FormGrid>
          <SelectField
            label="Purchase order"
            required
            value={head.orderId}
            disabled={Boolean(existing)}
            onChange={set("orderId")}
            options={orderList.map((o) => ({ value: o.id, label: `${o.number} · ${o.supplierName}` }))}
            hint={orderList.length === 0 ? "No approved order is waiting for material." : order ? order.supplierName : "Approved orders with material outstanding."}
          />
          <TextField label="GRN date" required type="date" value={head.date} onChange={set("date")} />
          <SelectField label="Received by" required value={head.receivedById} onChange={set("receivedById")} options={options(masters.employees.filter((e) => e.status === "active"))} />
          <TextField label="Challan / LR reference" value={head.attachment} onChange={set("attachment")} placeholder="Optional" />
          <TextField label="Notes" value={head.notes} onChange={set("notes")} placeholder="Optional" />
        </FormGrid>
      </SectionCard>
      {order && (
        <SectionCard
          title="Materials"
          description="Quantities are in the purchase unit. Leave a row blank if nothing of it arrived."
          action={
            <Button variant="outline" size="sm" onClick={receiveAll} disabled={order.lines.every((l) => outstandingOf(l) === 0)}>
              <PackageCheck /> Receive all remaining
            </Button>
          }
        >
          <div className="space-y-3">
            {order.lines.map((l, i) => {
              const line = lineOf(l.id, l.materialId);
              const before = received.get(l.id)?.received ?? 0;
              const outstanding = outstandingOf(l);
              const places = masters.warehouses.find((w) => w.id === line.warehouseId)?.locations?.filter((p) => p.active) ?? [];
              const rejected = Number(line.rejected) > 0;
              const accepted = acceptedOf(line);
              const n = i + 1;
              return (
                <fieldset key={l.id} className="rounded-xl border border-line p-3" disabled={outstanding === 0 && !line.received}>
                  <legend className="px-1 text-[13px] font-semibold">
                    {l.materialName} <span className="font-mono text-[11px] font-normal text-muted">{l.materialCode}</span>
                  </legend>
                  <p className="mb-2 text-xs text-muted">
                    Ordered {num(l.quantity)} · Previously received {num(before)} · Outstanding{" "}
                    <strong>
                      {num(outstanding)} {l.unit}
                    </strong>
                  </p>
                  <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-6">
                    <label className="text-xs text-muted">
                      Received now
                      <RequiredMark />
                      <Cell label={`Received now, row ${n}`} value={line.received} onChange={(v) => change(l.id, { received: v })} />
                    </label>
                    <label className="text-xs text-muted">
                      Rejected
                      <Cell label={`Rejected, row ${n}`} value={line.rejected} onChange={(v) => change(l.id, { rejected: v })} />
                    </label>
                    <div className="text-xs text-muted">
                      Accepted
                      <p
                        data-accepted={n}
                        className={cn("flex h-8 items-center justify-end rounded-lg border border-line bg-canvas px-3 text-sm font-semibold tabular-nums", accepted < 0 ? "text-critical-dark" : "text-charcoal")}
                      >
                        {line.received.trim() ? num(accepted) : "—"}
                      </p>
                    </div>
                    {rejected && (
                      <>
                        <label className="text-xs text-muted">
                          Condition
                          <Select label={`Condition, row ${n}`} className="h-8 w-full" value={line.condition} options={CONDITIONS.map((c) => ({ value: c, label: c }))} onValueChange={(v) => change(l.id, { condition: v })} />
                        </label>
                        <label className="text-xs text-muted sm:col-span-2">
                          Inspection remarks
                          <RequiredMark />
                          <Input aria-label={`Inspection remarks, row ${n}`} className="h-8" value={line.remarks} onChange={(e) => change(l.id, { remarks: e.target.value })} />
                        </label>
                      </>
                    )}
                  </div>
                  <details className="mt-2" open={places.length === 0 ? undefined : existing ? true : undefined}>
                    <summary className="cursor-pointer text-xs font-semibold text-copper-dark">
                      Storage: {placeName(masters, line.warehouseId, line.locationId)} · Batch: {line.batchNumber.trim() || "automatic"}
                    </summary>
                    <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                      <label className="text-xs text-muted">
                        Warehouse
                        <Select
                          label={`Warehouse, row ${n}`}
                          className="h-8 w-full"
                          value={line.warehouseId}
                          options={options(masters.warehouses.filter((w) => w.status === "active"))}
                          onValueChange={(v) => change(l.id, { warehouseId: v, locationId: firstLocation(masters, v) })}
                        />
                      </label>
                      <label className="text-xs text-muted">
                        Storage location
                        <Select label={`Storage location, row ${n}`} className="h-8 w-full" value={line.locationId} options={options(places)} onValueChange={(v) => change(l.id, { locationId: v })} />
                      </label>
                      <label className="text-xs text-muted">
                        Batch / lot no.
                        <Input aria-label={`Batch number, row ${n}`} className="h-8" placeholder="Automatic" value={line.batchNumber} onChange={(e) => change(l.id, { batchNumber: e.target.value })} />
                      </label>
                      {!rejected && (
                        <label className="text-xs text-muted">
                          Inspection remarks
                          <Input aria-label={`Inspection remarks, row ${n}`} className="h-8" placeholder="Optional" value={line.remarks} onChange={(e) => change(l.id, { remarks: e.target.value })} />
                        </label>
                      )}
                    </div>
                  </details>
                </fieldset>
              );
            })}
          </div>
        </SectionCard>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="outline" onClick={() => router.back()}>
          Cancel
        </Button>
        <Button variant="outline" onClick={() => void save("draft")}>
          Save draft
        </Button>
        <Button variant="outline" onClick={() => void save("inspection")}>
          Save for inspection
        </Button>
        <Button
          onClick={() =>
            setConfirmation({
              title: "Confirm goods receipt?",
              message: "Accepted quantities will be added to stock. A confirmed receipt cannot be edited.",
              confirmLabel: "Confirm and post",
              onConfirm: () => void save("confirm"),
            })
          }
        >
          Confirm GRN
        </Button>
      </div>
      <ConfirmDialog confirmation={confirmation} onClose={() => setConfirmation(null)} />
    </div>
  );
}

function Form(erp: Erp) {
  const params = useSearchParams();
  const { round: saved, next } = useFormRound();
  const id = params.get("id");
  const existing = id ? erp.data.receipts.find((g) => g.id === id) : undefined;
  if (id && !existing) return <NotFound back={BASE} label="Back to goods receipts" />;
  if (existing && (existing.status === "confirmed" || existing.status === "cancelled")) {
    return (
      <NotFound
        back={`${BASE}/view?id=${existing.id}`}
        label="View receipt"
        title={`${existing.number} can no longer be edited`}
        note={existing.status === "confirmed" ? "It has been posted to stock. Use a purchase return or stock adjustment to correct it." : "This receipt was cancelled."}
      />
    );
  }
  return <Editor key={`${params.toString()}|${saved}`} {...erp} onSaved={next} existing={existing} orderId={params.get("order") ?? undefined} />;
}

export const ReceiptList = () => <ErpGate>{(erp) => <List {...erp} />}</ErpGate>;
export const ReceiptView = () => <ErpGate>{(erp) => <View {...erp} />}</ErpGate>;
export const ReceiptForm = () => <ErpGate>{(erp) => <Form {...erp} />}</ErpGate>;
