"use client";

/* Warehouse transfers and stock adjustments. */
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { ArrowLeftRight, Pencil, Plus, SlidersHorizontal, Trash2 } from "lucide-react";
import { ConfirmDialog, type Confirmation } from "@/components/masters/confirm-dialog";
import { PageHeader } from "@/components/masters/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Select } from "@/components/ui/select";
import { toBusinessDate } from "@/lib/date";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { newId, qty, sum } from "@/operations/core";
import { ADJUSTMENT_REASONS, adjustmentAction, saveAdjustment, saveTransfer, systemQuantity, transferAction } from "@/operations/inventory";
import { balances, freeQuantity } from "@/operations/stock";
import { run } from "@/operations/store";
import type { MasterData } from "@/types/masters";
import type { Adjustment, OperationsData, Transfer } from "@/types/operations";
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
  placeName,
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

const TRANSFERS = "/inventory/transfers";
const ADJUSTMENTS = "/inventory/adjustments";
const batchNo = (data: OperationsData, id: string) => data.batches.find((b) => b.id === id)?.number ?? "New batch";

/** One choice per storage location, as `warehouseId|locationId`. */
function placeOptions(masters: MasterData, activeOnly: boolean) {
  return masters.warehouses
    .filter((w) => !activeOnly || w.status === "active")
    .flatMap((w) => {
      const places = w.locations?.filter((p) => p.active) ?? [];
      return (places.length ? places : [{ id: "", name: "" }]).map((p) => ({ value: `${w.id}|${p.id}`, label: [w.name, p.name].filter(Boolean).join(" · ") }));
    });
}
const split = (place: string) => {
  const [warehouseId = "", locationId = ""] = place.split("|");
  return { warehouseId, locationId };
};

/* ====================== Transfers ====================== */

const transferTotal = (t: Transfer) => qty(sum(t.lines, (l) => l.quantity));

function MovementsHub({ masters, data, defaultTab }: Erp & { defaultTab: "transfers" | "adjustments" }) {
  const param = useSearchParams().get("tab");
  const initial = param === "transfers" || param === "adjustments" ? param : defaultTab;
  // A chosen tab holds only for the address it was chosen on, so links with ?tab= still work on a revisit.
  const [choice, setChoice] = useState<{ on: string; tab: "transfers" | "adjustments" }>({ on: initial, tab: initial });
  const tab = choice.on === initial ? choice.tab : initial;
  const setTab = (next: "transfers" | "adjustments") => setChoice({ on: initial, tab: next });

  return (
    <div className="space-y-4">
      <PageHeader
        icon={tab === "transfers" ? ArrowLeftRight : SlidersHorizontal}
        eyebrow="Inventory Management"
        title="Transfers & Adjustments"
        description="Move stock between warehouses or reconcile physical counts against the ledger."
        actions={
          <Button asChild>
            <Link href={tab === "transfers" ? `${TRANSFERS}/new` : `${ADJUSTMENTS}/new`}>
              <Plus /> {tab === "transfers" ? "New Transfer" : "New Adjustment"}
            </Link>
          </Button>
        }
      />

      <SegmentedControl<"transfers" | "adjustments">
        label="Movement views"
        value={tab}
        onChange={setTab}
        options={[
          { value: "transfers", label: `Transfers (${data.transfers.length})`, icon: <ArrowLeftRight /> },
          { value: "adjustments", label: `Adjustments (${data.adjustments.length})`, icon: <SlidersHorizontal /> },
        ]}
      />

      {tab === "transfers" ? (
        <DataTable
          key="transfers"
          rows={data.transfers}
          rowKey={(t) => t.id}
          href={(t) => `${TRANSFERS}/view?id=${t.id}`}
          searchLabel="Search transfers"
          initialSort={{ key: "number", descending: true }}
          dateOf={(t) => t.date}
          filters={[{ label: "Status", value: (t) => t.status, options: statusOptions("draft", "submitted", "confirmed", "cancelled") }]}
          columns={[
            { key: "number", label: "Transfer No.", value: (t) => t.number, mono: true },
            { key: "date", label: "Date", value: (t) => t.date, render: (t) => formatDate(t.date) },
            { key: "from", label: "Source", value: (t) => placeName(masters, t.fromWarehouseId, t.fromLocationId) },
            { key: "to", label: "Destination", value: (t) => placeName(masters, t.toWarehouseId, t.toLocationId) },
            { key: "count", label: "Materials", value: (t) => new Set(t.lines.map((l) => l.materialId)).size, align: "right" },
            {
              key: "qty",
              label: "Total Quantity",
              value: transferTotal,
              render: (t) =>
                `${num(transferTotal(t))}${new Set(t.lines.map((l) => l.unit)).size === 1 ? ` ${t.lines[0].unit}` : " (mixed)"}`,
              align: "right",
            },
            { key: "status", label: "Status", value: (t) => statusLabel(t.status), render: (t) => <StatusPill status={t.status} /> },
          ]}
        />
      ) : (
        <DataTable
          key="adjustments"
          rows={data.adjustments}
          rowKey={(a) => a.id}
          href={(a) => `${ADJUSTMENTS}/view?id=${a.id}`}
          searchLabel="Search adjustments"
          initialSort={{ key: "number", descending: true }}
          dateOf={(a) => a.date}
          filters={[
            { label: "Status", value: (a) => a.status, options: statusOptions("draft", "confirmed", "cancelled") },
            { label: "Type", value: typeOf, options: ["Increase Stock", "Decrease Stock"].map((v) => ({ value: v, label: v })) },
          ]}
          columns={[
            { key: "number", label: "Adjustment No.", value: (a) => a.number, mono: true },
            { key: "date", label: "Date", value: (a) => a.date, render: (a) => formatDate(a.date) },
            { key: "material", label: "Material", value: (a) => a.materialName },
            { key: "wh", label: "Warehouse", value: (a) => nameIn(masters.warehouses, a.warehouseId) },
            { key: "system", label: "System", value: (a) => a.systemQuantity, align: "right" },
            { key: "physical", label: "Physical", value: (a) => a.physicalQuantity, align: "right" },
            { key: "diff", label: "Difference", value: difference, render: (a) => signed(difference(a), a.unit), align: "right" },
            { key: "reason", label: "Reason", value: (a) => a.reason },
            { key: "status", label: "Status", value: (a) => statusLabel(a.status), render: (a) => <StatusPill status={a.status} /> },
          ]}
        />
      )}
    </div>
  );
}

function TransferViewPage({ masters, data }: Erp) {
  const id = useSearchParams().get("id");
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const doc = data.transfers.find((t) => t.id === id);
  if (!doc) return <NotFound back={TRANSFERS} label="Back to transfers" />;
  const act = (action: "submit" | "confirm" | "cancel", done: string) =>
    void run((d, ctx) => transferAction(d, masters, ctx, doc.id, action), `${doc.number} ${done}`);
  const entries = data.movements.filter((m) => m.sourceType === "transfer" && m.sourceId === doc.id);

  return (
    <div className="space-y-4">
      <PageHeader
        icon={ArrowLeftRight}
        eyebrow={`Stock Transfer · ${formatDate(doc.date)}`}
        title={doc.number}
        badge={
          <>
            <StatusPill status={doc.status} />
            <SampleTag record={doc} />
          </>
        }
        description={`${placeName(masters, doc.fromWarehouseId, doc.fromLocationId)} → ${placeName(masters, doc.toWarehouseId, doc.toLocationId)}`}
        actions={
          <div className="flex flex-wrap justify-end gap-2">
            {(doc.status === "draft" || doc.status === "submitted") && (
              <Button
                variant="outline"
                onClick={() =>
                  setConfirmation({ title: `Cancel ${doc.number}?`, message: "No stock moves, and any reservation is released.", confirmLabel: "Cancel transfer", onConfirm: () => act("cancel", "cancelled") })
                }
              >
                Cancel transfer
              </Button>
            )}
            {doc.status === "draft" && (
              <>
                <Button asChild variant="outline">
                  <Link href={`${TRANSFERS}/new?id=${doc.id}`}>
                    <Pencil /> Edit
                  </Link>
                </Button>
                <Button onClick={() => act("submit", "submitted")}>Submit</Button>
              </>
            )}
            {doc.status === "submitted" && (
              <Button variant="success"
                onClick={() =>
                  setConfirmation({ title: `Confirm ${doc.number}?`, message: "Stock moves from the source to the destination.", confirmLabel: "Confirm and post", onConfirm: () => act("confirm", "confirmed and stock moved") })
                }
              >
                Confirm transfer
              </Button>
            )}
          </div>
        }
      />
      {/* Classic Unified Transfer Sheet (eliminates 3 sparse stacked boxes!) */}
      <div className="overflow-hidden rounded-2xl border border-line bg-white shadow-card">
        {/* Route Strip */}
        <div className="grid divide-y divide-line border-b border-line bg-canvas/45 text-xs sm:grid-cols-[1fr_auto_1fr] sm:divide-y-0">
          <div className="px-5 py-3">
            <p className="text-[10px] font-bold uppercase tracking-wider text-muted">From Warehouse</p>
            <p className="mt-0.5 text-sm font-bold text-charcoal">{placeName(masters, doc.fromWarehouseId, doc.fromLocationId)}</p>
          </div>
          <div className="hidden items-center justify-center px-3 text-copper-dark sm:flex">
            <ArrowLeftRight className="size-4" />
          </div>
          <div className="border-t border-line px-5 py-3 sm:border-l sm:border-t-0">
            <p className="text-[10px] font-bold uppercase tracking-wider text-muted">To Warehouse</p>
            <p className="mt-0.5 text-sm font-bold text-charcoal">{placeName(masters, doc.toWarehouseId, doc.toLocationId)}</p>
          </div>
        </div>

        {/* Materials Table */}
        <div className="px-5 py-4">
          <p className="mb-2 text-[10.5px] font-bold uppercase tracking-wider text-muted">Materials</p>
          <Grid
            head={["Material", "Code", "Batch", "Quantity"]}
            numeric={[3]}
            rows={doc.lines.map((l) => [
              <span key="n" className="font-semibold text-charcoal">{l.materialName}</span>,
              <span key="c" className="font-mono text-xs text-muted">{l.materialCode}</span>,
              <span key="b" className="font-mono text-xs text-steel">{batchNo(data, l.batchId)}</span>,
              <span key="q" className="font-bold tabular-nums text-charcoal">{`${num(l.quantity)} ${l.unit}`}</span>,
            ])}
          />
          {doc.remarks && (
            <p className="mt-3 border-t border-line/70 pt-2.5 text-xs text-muted">
              <strong className="text-steel">Remarks:</strong> {doc.remarks}
            </p>
          )}
        </div>

        {/* Balanced Attached Bottom Split: Ledger Entries | History */}
        <div className="grid divide-y divide-line border-t border-line lg:grid-cols-2 lg:divide-x lg:divide-y-0">
          <div className="px-5 py-4">
            <p className="mb-2 text-[10.5px] font-bold uppercase tracking-wider text-muted">Ledger Entries</p>
            {entries.length === 0 ? (
              <p className="py-3 text-xs text-muted">Not posted yet — stock moves once confirmed.</p>
            ) : (
              <Grid
                head={["Entry", "Warehouse", "Quantity"]}
                numeric={[2]}
                rows={entries.map((m) => [
                  <span key="e" className="font-mono text-xs font-semibold text-charcoal">{m.number}</span>,
                  placeName(masters, m.warehouseId, m.locationId),
                  <span key="q" className={cn("font-bold tabular-nums", m.quantity > 0 ? "text-[#047857]" : "text-critical-dark")}>
                    {`${m.quantity > 0 ? "+" : ""}${num(m.quantity)} ${m.unit}`}
                  </span>,
                ])}
              />
            )}
          </div>
          <div className="px-5 py-4">
            <p className="mb-2 text-[10.5px] font-bold uppercase tracking-wider text-muted">History</p>
            <History record={doc} />
          </div>
        </div>
      </div>
      <ConfirmDialog confirmation={confirmation} onClose={() => setConfirmation(null)} />
    </div>
  );
}

type Row = { key: string; id?: string; materialId: string; batchId: string; quantity: string };

function TransferEditor({ masters, data, existing, materialId, onSaved }: Erp & { existing?: Transfer; materialId?: string; onSaved: () => void }) {
  const router = useRouter();
  const blank = (): Row => ({ key: newId(), materialId: "", batchId: "", quantity: "" });
  const initialHolding =
    !existing && materialId
      ? [...balances(data.movements).values()].find((b) => b.materialId === materialId && b.quantity > 0)
      : undefined;
  const [head, setHead] = useState({
    date: existing?.date ?? toBusinessDate(new Date()),
    from: existing
      ? `${existing.fromWarehouseId}|${existing.fromLocationId}`
      : initialHolding
        ? `${initialHolding.warehouseId}|${initialHolding.locationId}`
        : "",
    to: existing ? `${existing.toWarehouseId}|${existing.toLocationId}` : "",
    remarks: existing?.remarks ?? "",
  });
  const [rows, setRows] = useState<Row[]>(
    existing?.lines.map((l) => ({ key: l.id, id: l.id, materialId: l.materialId, batchId: l.batchId, quantity: String(l.quantity) })) ??
      (initialHolding
        ? [{ key: newId(), materialId: initialHolding.materialId, batchId: initialHolding.batchId, quantity: "" }]
        : [blank()]),
  );
  const set = (key: keyof typeof head) => (value: string) => setHead((h) => ({ ...h, [key]: value }));
  const change = (key: string, patch: Partial<Row>) => setRows((all) => all.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const source = split(head.from);
  const atSource = [...balances(data.movements).values()].filter((b) => b.warehouseId === source.warehouseId && b.locationId === source.locationId && b.quantity > 0);
  const materials = masters.materials.filter((m) => m.status === "active" && atSource.some((b) => b.materialId === m.id));
  const to = split(head.to);

  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  /** `now` runs the same submit and confirm rules straight after saving. */
  const save = async (next: "draft" | "submit" | "now") => {
    const id = await run(
      (d, ctx) => {
        const saved = saveTransfer(
          d,
          masters,
          {
            date: head.date,
            remarks: head.remarks,
            fromWarehouseId: source.warehouseId,
            fromLocationId: source.locationId,
            toWarehouseId: to.warehouseId,
            toLocationId: to.locationId,
            lines: rows.map((r) => ({ ...r, quantity: toNumber(r.quantity) })),
          },
          ctx,
          existing?.id,
        );
        if (next === "draft") return saved;
        const submitted = transferAction(saved.data, masters, ctx, saved.id, "submit");
        return next === "now" ? transferAction(submitted.data, masters, ctx, saved.id, "confirm") : submitted;
      },
      next === "now" ? "Stock transferred" : next === "submit" ? "Transfer submitted. Confirm it to move the stock." : "Draft saved",
    );
    if (id) {
      onSaved();
      router.push(`${TRANSFERS}/view?id=${id}`);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader icon={ArrowLeftRight} eyebrow="Stock Transfer" title={existing ? `Edit ${existing.number}` : "New Transfer"} description="Transfer now moves the stock at once. Submitting reserves it for confirmation later." />
      <SectionCard title="Route">
        <FormGrid>
          <TextField label="Transfer date" required type="date" value={head.date} onChange={set("date")} />
          <SelectField
            label="Source"
            required
            value={head.from}
            onChange={(value) => {
              set("from")(value);
              setRows([blank()]);
            }}
            options={placeOptions(masters, false)}
          />
          <SelectField label="Destination" required value={head.to} onChange={set("to")} options={placeOptions(masters, true)} />
          <TextField label="Remarks" wide value={head.remarks} onChange={set("remarks")} placeholder="Optional" />
        </FormGrid>
      </SectionCard>
      <SectionCard
        title="Materials"
        action={
          <Button variant="outline" size="sm" onClick={() => setRows((all) => [...all, blank()])}>
            <Plus /> Add row
          </Button>
        }
      >
        {head.from && materials.length === 0 ? (
          <p className="py-4 text-center text-[13px] text-muted">There is no stock at this source.</p>
        ) : (
          <Grid
            head={["Material *", "Batch *", "Available at source", "Transfer quantity *", ""]}
            numeric={[2]}
            empty="Add a material row."
            rows={rows.map((row, i) => {
              const batches = atSource.filter((b) => b.materialId === row.materialId);
              const unit = masters.units.find((u) => u.id === masters.materials.find((m) => m.id === row.materialId)?.stockUnitId)?.symbol ?? "";
              const free = row.batchId ? freeQuantity(data, { ...source, materialId: row.materialId, batchId: row.batchId }, existing?.id) : null;
              return [
                <Select
                  key="m"
                  label={`Material, row ${i + 1}`}
                  className="w-64"
                  value={row.materialId}
                  options={options(materials)}
                  onValueChange={(value) => {
                    const only = atSource.filter((b) => b.materialId === value);
                    change(row.key, { materialId: value, batchId: only.length === 1 ? only[0].batchId : "" });
                  }}
                />,
                <Select
                  key="b"
                  label={`Batch, row ${i + 1}`}
                  className="w-56"
                  value={row.batchId}
                  options={batches.map((b) => ({ value: b.batchId, label: batchNo(data, b.batchId) }))}
                  onValueChange={(value) => change(row.key, { batchId: value })}
                />,
                free === null ? "—" : `${num(free)} ${unit}`,
                <Cell key="q" label={`Quantity, row ${i + 1}`} value={row.quantity} onChange={(v) => change(row.key, { quantity: v })} />,
                <Button key="x" variant="ghost" size="icon" className="size-8" aria-label={`Remove row ${i + 1}`} onClick={() => setRows((all) => all.filter((r) => r.key !== row.key))}>
                  <Trash2 />
                </Button>,
              ];
            })}
          />
        )}
      </SectionCard>
      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={() => router.back()}>
          Cancel
        </Button>
        <Button variant="outline" onClick={() => void save("draft")}>
          Save draft
        </Button>
        <Button variant="outline" onClick={() => void save("submit")}>
          Save and submit
        </Button>
        <Button
          onClick={() =>
            setConfirmation({ title: "Transfer now?", message: "Stock moves from the source to the destination at once.", confirmLabel: "Transfer now", onConfirm: () => void save("now") })
          }
        >
          Transfer now
        </Button>
      </div>
      <ConfirmDialog confirmation={confirmation} onClose={() => setConfirmation(null)} />
    </div>
  );
}

function TransferFormPage(erp: Erp) {
  const params = useSearchParams();
  const { round: saved, next } = useFormRound();
  const id = params.get("id");
  const existing = id ? erp.data.transfers.find((t) => t.id === id) : undefined;
  if (id && !existing) return <NotFound back={TRANSFERS} label="Back to transfers" />;
  if (existing && existing.status !== "draft") {
    return <NotFound back={`${TRANSFERS}/view?id=${existing.id}`} label="View transfer" title={`${existing.number} can no longer be edited`} note="Only draft transfers can be changed." />;
  }
  return <TransferEditor key={`${params.toString()}|${saved}`} {...erp} onSaved={next} existing={existing} materialId={params.get("material") ?? undefined} />;
}

/* ====================== Adjustments ====================== */

const difference = (a: Adjustment) => qty(a.physicalQuantity - a.systemQuantity);
const signed = (value: number, unit: string) => `${value > 0 ? "+" : ""}${num(value)} ${unit}`;
const typeOf = (a: Adjustment) => (difference(a) > 0 ? "Increase Stock" : "Decrease Stock");

function AdjustmentViewPage({ masters, data }: Erp) {
  const id = useSearchParams().get("id");
  const [approving, setApproving] = useState(false);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const doc = data.adjustments.find((a) => a.id === id);
  if (!doc) return <NotFound back={`${TRANSFERS}?tab=adjustments`} label="Back to adjustments" />;
  const posted = data.movements.find((m) => m.sourceType === "adjustment" && m.sourceId === doc.id);
  const approvedBy = doc.history.find((h) => h.by)?.by;

  return (
    <div className="space-y-4">
      <PageHeader
        icon={SlidersHorizontal}
        eyebrow={`Stock Adjustment · ${formatDate(doc.date)}`}
        title={doc.number}
        badge={
          <>
            <StatusPill status={doc.status} />
            <SampleTag record={doc} />
          </>
        }
        description={`${typeOf(doc)} · ${doc.materialName}`}
        actions={
          doc.status === "draft" && (
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                variant="outline"
                onClick={() =>
                  setConfirmation({
                    title: `Cancel ${doc.number}?`,
                    message: "Stock is not affected.",
                    confirmLabel: "Cancel adjustment",
                    onConfirm: () => void run((d, ctx) => adjustmentAction(d, masters, ctx, doc.id, "cancel"), `${doc.number} cancelled`),
                  })
                }
              >
                Cancel adjustment
              </Button>
              <Button asChild variant="outline">
                <Link href={`${ADJUSTMENTS}/new?id=${doc.id}`}>
                  <Pencil /> Edit
                </Link>
              </Button>
              <Button onClick={() => setApproving(true)}>Confirm adjustment</Button>
            </div>
          )
        }
      />
      <SectionCard title="Count">
        <Facts
          items={[
            ["Stored at", placeName(masters, doc.warehouseId, doc.locationId)],
            ["Batch", batchNo(data, doc.batchId)],
            ["System quantity", `${num(doc.systemQuantity)} ${doc.unit}`],
            ["Physical quantity", `${num(doc.physicalQuantity)} ${doc.unit}`],
            ["Difference", signed(difference(doc), doc.unit)],
            ["Reason", doc.reason],
            ["Remarks", doc.remarks],
            ["Approved by", approvedBy],
            ["Ledger entry", posted ? posted.number : "Not posted"],
          ]}
        />
      </SectionCard>
      <SectionCard title="History">
        <History record={doc} />
      </SectionCard>
      <ApproveDialog
        masters={masters}
        onClose={() => setApproving(false)}
        request={
          approving
            ? {
                title: `Confirm ${doc.number}?`,
                message: `Stock changes by ${signed(difference(doc), doc.unit)}. The ledger entry cannot be edited.`,
                confirmLabel: "Confirm and post",
                onConfirm: (approverId) =>
                  void run((d, ctx) => adjustmentAction(d, masters, ctx, doc.id, "confirm", approverId), `${doc.number} confirmed and stock updated`),
              }
            : null
        }
      />
      <ConfirmDialog confirmation={confirmation} onClose={() => setConfirmation(null)} />
    </div>
  );
}

const NEW_BATCH = "__new";

function AdjustmentEditor({ masters, data, existing, materialId, onSaved }: Erp & { existing?: Adjustment; materialId?: string; onSaved: () => void }) {
  const router = useRouter();
  const [form, setForm] = useState({
    date: existing?.date ?? toBusinessDate(new Date()),
    materialId: existing?.materialId ?? materialId ?? "",
    place: existing ? `${existing.warehouseId}|${existing.locationId}` : "",
    batch: existing ? existing.batchId || NEW_BATCH : "",
    physical: existing ? String(existing.physicalQuantity) : "",
    reason: existing?.reason ?? "",
    remarks: existing?.remarks ?? "",
  });
  const set = (key: keyof typeof form) => (value: string) => setForm((f) => ({ ...f, [key]: value }));
  // Where the material is only in one place, or one batch, there is nothing to choose.
  const holding = [...balances(data.movements).values()].filter((b) => b.materialId === form.materialId && b.quantity > 0);
  const holdingPlaces = [...new Set(holding.map((b) => `${b.warehouseId}|${b.locationId}`))];
  const placeValue = form.place || (holdingPlaces.length === 1 ? holdingPlaces[0] : "");
  const place = split(placeValue);
  const material = masters.materials.find((m) => m.id === form.materialId);
  const unit = masters.units.find((u) => u.id === material?.stockUnitId)?.symbol ?? "";
  const batches = [...balances(data.movements).values()].filter(
    (b) => b.materialId === form.materialId && b.warehouseId === place.warehouseId && b.locationId === place.locationId,
  );
  const stocked = batches.filter((b) => b.quantity > 0);
  const batchValue = form.batch || (stocked.length === 1 ? stocked[0].batchId : "");
  const batchId = batchValue === NEW_BATCH ? "" : batchValue;
  const system = batchValue ? systemQuantity(data, { materialId: form.materialId, ...place, batchId }) : null;
  const delta = system !== null && form.physical.trim() ? qty(Number(form.physical) - system) : null;

  const [approving, setApproving] = useState(false);
  /** With an approver, the saved count is confirmed by the same rules in one step. */
  const save = async (approverId?: string) => {
    const id = await run(
      (d, ctx) => {
        const saved = saveAdjustment(d, masters, { ...form, ...place, batchId, physicalQuantity: toNumber(form.physical) }, ctx, existing?.id);
        return approverId === undefined ? saved : adjustmentAction(saved.data, masters, ctx, saved.id, "confirm", approverId);
      },
      approverId === undefined ? "Draft saved. Confirm it to update stock." : "Adjustment confirmed and stock updated",
    );
    if (id) {
      onSaved();
      router.push(`${ADJUSTMENTS}/view?id=${id}`);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader icon={SlidersHorizontal} eyebrow="Stock Adjustment" title={existing ? `Edit ${existing.number}` : "New Adjustment"} description="Enter what was physically counted; the difference is calculated." />
      <SectionCard title="Count">
        <FormGrid>
          <TextField label="Date" required type="date" value={form.date} onChange={set("date")} />
          <SelectField label="Material" required value={form.materialId} onChange={(v) => setForm((f) => ({ ...f, materialId: v, place: "", batch: "" }))} options={options(masters.materials.filter((m) => m.status === "active"))} />
          <SelectField label="Warehouse and location" required value={placeValue} onChange={(v) => setForm((f) => ({ ...f, place: v, batch: "" }))} options={placeOptions(masters, true)} />
          <SelectField
            label="Batch"
            required
            value={batchValue}
            onChange={set("batch")}
            options={[...batches.map((b) => ({ value: b.batchId, label: batchNo(data, b.batchId) })), { value: NEW_BATCH, label: "New batch (found stock)" }]}
          />
          <TextField label={`Physical quantity${unit ? ` (${unit})` : ""}`} required value={form.physical} onChange={set("physical")} />
          <SelectField label="Reason" required value={form.reason} onChange={set("reason")} options={ADJUSTMENT_REASONS.map((v) => ({ value: v, label: v }))} />
          <TextField label="Remarks" wide value={form.remarks} onChange={set("remarks")} hint="Required when the reason is Other." />
        </FormGrid>

        {(system !== null || delta !== null) && (
          <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl border border-line bg-linear-to-r from-canvas via-white to-canvas px-4 py-3 text-[13px]">
            <div>
              <span className="text-xs text-muted">System stock</span>
              <p className="font-semibold tabular-nums text-charcoal">{system === null ? "—" : `${num(system)} ${unit}`}</p>
            </div>
            <div>
              <span className="text-xs text-muted">Difference</span>
              <p
                className={cn(
                  "font-semibold tabular-nums",
                  delta === null || Number.isNaN(delta)
                    ? "text-muted"
                    : delta > 0
                      ? "text-success"
                      : delta < 0
                        ? "text-critical-dark"
                        : "text-charcoal",
                )}
              >
                {delta === null || Number.isNaN(delta) ? "—" : signed(delta, unit)}
              </p>
            </div>
            {delta !== null && !Number.isNaN(delta) && delta !== 0 && (
              <StatusPill status={delta > 0 ? "in" : "critical"} />
            )}
            {delta !== null && !Number.isNaN(delta) && delta !== 0 && (
              <span className="text-xs font-medium text-muted">
                {delta > 0 ? "Increase Stock" : "Decrease Stock"}
              </span>
            )}
          </div>
        )}
      </SectionCard>
      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={() => router.back()}>
          Cancel
        </Button>
        <Button variant="outline" onClick={() => void save()}>
          Save draft
        </Button>
        <Button onClick={() => setApproving(true)}>Save and confirm</Button>
      </div>
      <ApproveDialog
        masters={masters}
        onClose={() => setApproving(false)}
        request={
          approving
            ? {
                title: "Save and confirm adjustment?",
                message: delta !== null && !Number.isNaN(delta) ? `Stock changes by ${signed(delta, unit)}. The ledger entry cannot be edited.` : "Stock is updated and the ledger entry cannot be edited.",
                confirmLabel: "Confirm and post",
                onConfirm: (approverId) => void save(approverId),
              }
            : null
        }
      />
    </div>
  );
}

function AdjustmentFormPage(erp: Erp) {
  const params = useSearchParams();
  const { round: saved, next } = useFormRound();
  const id = params.get("id");
  const existing = id ? erp.data.adjustments.find((a) => a.id === id) : undefined;
  if (id && !existing) return <NotFound back={`${TRANSFERS}?tab=adjustments`} label="Back to adjustments" />;
  if (existing && existing.status !== "draft") {
    return <NotFound back={`${ADJUSTMENTS}/view?id=${existing.id}`} label="View adjustment" title={`${existing.number} can no longer be edited`} note="Only draft adjustments can be changed." />;
  }
  return <AdjustmentEditor key={`${params.toString()}|${saved}`} {...erp} onSaved={next} existing={existing} materialId={params.get("material") ?? undefined} />;
}

export const TransferList = () => <ErpGate>{(erp) => <MovementsHub {...erp} defaultTab="transfers" />}</ErpGate>;
export const TransferView = () => <ErpGate>{(erp) => <TransferViewPage {...erp} />}</ErpGate>;
export const TransferForm = () => <ErpGate>{(erp) => <TransferFormPage {...erp} />}</ErpGate>;
export const AdjustmentList = () => <ErpGate>{(erp) => <MovementsHub {...erp} defaultTab="adjustments" />}</ErpGate>;
export const AdjustmentView = () => <ErpGate>{(erp) => <AdjustmentViewPage {...erp} />}</ErpGate>;
export const AdjustmentForm = () => <ErpGate>{(erp) => <AdjustmentFormPage {...erp} />}</ErpGate>;
