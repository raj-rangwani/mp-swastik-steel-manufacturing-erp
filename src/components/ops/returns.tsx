"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Pencil, Plus, Printer, Undo2 } from "lucide-react";
import { ConfirmDialog, type Confirmation } from "@/components/masters/confirm-dialog";
import { PageHeader } from "@/components/masters/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { toBusinessDate } from "@/lib/date";
import { formatDate } from "@/lib/format";
import { qty } from "@/operations/core";
import { returnable, returnAction, saveReturn } from "@/operations/purchase";
import { balances, freeQuantity } from "@/operations/stock";
import { run } from "@/operations/store";
import type { PurchaseReturn } from "@/types/operations";
import {
  DataTable,
  ErpGate,
  Facts,
  FormGrid,
  History,
  NotFound,
  num,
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

const BASE = "/purchase/returns";
const REASONS = ["Damaged Material", "Incorrect Material", "Quality Rejection After Receipt", "Excess Material", "Other"];

function List({ data }: Erp) {
  const grn = (r: PurchaseReturn) => data.receipts.find((g) => g.id === r.grnId)?.number ?? "—";
  return (
    <div className="space-y-4">
      <PageHeader
        icon={Undo2}
        eyebrow="Purchase Management"
        title="Purchase Returns"
        description="Accepted material sent back to the supplier."
        actions={
          <Button asChild>
            <Link href={`${BASE}/new`}>
              <Plus /> New Return
            </Link>
          </Button>
        }
      />
      <DataTable
        rows={data.returns}
        rowKey={(r) => r.id}
        href={(r) => `${BASE}/view?id=${r.id}`}
        searchLabel="Search returns"
        initialSort={{ key: "number", descending: true }}
        dateOf={(r) => r.date}
        filters={[
          { label: "Status", value: (r) => r.status, options: statusOptions("draft", "confirmed", "cancelled") },
          { label: "Reason", value: (r) => r.reason, options: REASONS.map((v) => ({ value: v, label: v })) },
        ]}
        columns={[
          { key: "number", label: "Return No.", value: (r) => r.number, mono: true },
          { key: "date", label: "Date", value: (r) => r.date, render: (r) => formatDate(r.date) },
          { key: "supplier", label: "Supplier", value: (r) => r.supplierName },
          { key: "grn", label: "Original GRN", value: grn, mono: true },
          { key: "material", label: "Material", value: (r) => r.materialName },
          { key: "qty", label: "Quantity", value: (r) => r.quantity, render: (r) => `${num(r.quantity)} ${r.unit}`, align: "right" },
          { key: "reason", label: "Reason", value: (r) => r.reason },
          { key: "status", label: "Status", value: (r) => statusLabel(r.status), render: (r) => <StatusPill status={r.status} /> },
        ]}
      />
    </div>
  );
}

function View({ masters, data }: Erp) {
  const id = useSearchParams().get("id");
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const doc = data.returns.find((r) => r.id === id);
  if (!doc) return <NotFound back={BASE} label="Back to returns" />;
  const grn = data.receipts.find((g) => g.id === doc.grnId);
  const posted = data.movements.find((m) => m.sourceType === "return" && m.sourceId === doc.id);
  const ask = (action: "confirm" | "cancel", title: string, message: string, label: string, done: string) =>
    setConfirmation({ title, message, confirmLabel: label, onConfirm: () => void run((d, ctx) => returnAction(d, masters, ctx, doc.id, action), `${doc.number} ${done}`) });

  return (
    <div className="space-y-4">
      <PageHeader
        icon={Undo2}
        eyebrow={`Purchase Return · ${formatDate(doc.date)}`}
        title={doc.number}
        badge={
          <>
            <StatusPill status={doc.status} />
            <SampleTag record={doc} />
          </>
        }
        description={doc.supplierName}
        actions={
          <div className="flex flex-wrap justify-end gap-2">
            <Button asChild variant="outline">
              <Link href={`${BASE}/print?id=${doc.id}`}>
                <Printer /> Print / PDF
              </Link>
            </Button>
            {doc.status === "draft" && (
              <>
                <Button variant="outline" onClick={() => ask("cancel", `Cancel ${doc.number}?`, "Stock is not affected.", "Cancel return", "cancelled")}>
                  Cancel return
                </Button>
                <Button asChild variant="outline">
                  <Link href={`${BASE}/new?id=${doc.id}`}>
                    <Pencil /> Edit
                  </Link>
                </Button>
                <Button onClick={() => ask("confirm", `Confirm ${doc.number}?`, "Stock will be reduced. This cannot be undone.", "Confirm and post", "confirmed and stock updated")}>
                  Confirm return
                </Button>
              </>
            )}
          </div>
        }
      />
      <SectionCard title="Return details">
        <Facts
          items={[
            [
              "Original GRN",
              grn && (
                <Link key="g" href={`/purchase/receipts/view?id=${grn.id}`} className="font-medium text-copper-dark">
                  {grn.number}
                </Link>
              ),
            ],
            ["Material", `${doc.materialName} (${doc.materialCode})`],
            ["Quantity", `${num(doc.quantity)} ${doc.unit}`],
            ["From", placeName(masters, doc.warehouseId, doc.locationId)],
            ["Reason", doc.reason],
            ["Remarks", doc.remarks],
            ["Ledger entry", posted ? `${posted.number} (${num(posted.quantity)} ${posted.unit})` : "Not posted"],
          ]}
        />
      </SectionCard>
      <SectionCard title="History">
        <History record={doc} />
      </SectionCard>
      <ConfirmDialog confirmation={confirmation} onClose={() => setConfirmation(null)} />
    </div>
  );
}

function Editor({ masters, data, existing, grnId, onSaved }: Erp & { existing?: PurchaseReturn; grnId?: string; onSaved: () => void }) {
  const router = useRouter();
  const [form, setForm] = useState({
    date: existing?.date ?? toBusinessDate(new Date()),
    grnId: existing?.grnId ?? grnId ?? "",
    grnLineId: existing?.grnLineId ?? "",
    place: existing ? `${existing.warehouseId}|${existing.locationId}` : "",
    quantity: existing ? String(existing.quantity) : "",
    reason: existing?.reason ?? "",
    remarks: existing?.remarks ?? "",
  });
  const set = (key: keyof typeof form) => (value: string) => setForm((f) => ({ ...f, [key]: value }));

  const receipts = data.receipts.filter((g) => g.status === "confirmed" && g.lines.some((l) => l.batchId));
  const grn = receipts.find((g) => g.id === form.grnId);
  const returnableLines = grn?.lines.filter((l) => l.batchId) ?? [];
  // A receipt with one material needs no choosing.
  const grnLineId = form.grnLineId || (returnableLines.length === 1 ? returnableLines[0].id : "");
  const line = grn?.lines.find((l) => l.id === grnLineId);
  const position = grn && line ? returnable(data, grn.id, line.id, existing?.id) : null;
  // Where this batch currently sits; it may have been transferred since receipt.
  const places = line?.batchId
    ? [...balances(data.movements).values()]
        .filter((b) => b.materialId === line.materialId && b.batchId === line.batchId && b.quantity > 0)
        .map((b) => ({
          value: `${b.warehouseId}|${b.locationId}`,
          label: `${placeName(masters, b.warehouseId, b.locationId)} (${num(freeQuantity(data, b))} ${line.stockUnit} free)`,
        }))
    : [];
  const place = form.place || (places.length === 1 ? places[0].value : "");

  const save = async (confirm: boolean) => {
    const [warehouseId = "", locationId = ""] = place.split("|");
    const id = await run(
      (d, ctx) => {
        const saved = saveReturn(d, masters, { ...form, grnLineId, warehouseId, locationId, quantity: toNumber(form.quantity) }, ctx, existing?.id);
        return confirm ? returnAction(saved.data, masters, ctx, saved.id, "confirm") : saved;
      },
      confirm ? "Return confirmed and stock updated" : "Draft saved. Stock is unchanged.",
    );
    if (id) {
      onSaved();
      router.push(`${BASE}/view?id=${id}`);
    }
  };
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);

  return (
    <div className="space-y-4">
      <PageHeader icon={Undo2} eyebrow="Purchase Return" title={existing ? `Edit ${existing.number}` : "New Return"} description="Choose the receipt the material came in on." />
      <SectionCard title="Return details">
        <FormGrid>
          <SelectField
            label="Original GRN"
            required
            value={form.grnId}
            onChange={(value) => setForm((f) => ({ ...f, grnId: value, grnLineId: "", place: "" }))}
            options={receipts.map((g) => ({ value: g.id, label: `${g.number} · ${g.supplierName}` }))}
            hint={grn && `Supplier: ${grn.supplierName}`}
          />
          <SelectField
            label="Material"
            required
            value={grnLineId}
            onChange={(value) => setForm((f) => ({ ...f, grnLineId: value, place: "" }))}
            options={returnableLines.map((l) => ({ value: l.id, label: l.materialName }))}
            hint={
              position &&
              line &&
              `Accepted ${num(position.accepted)} · Returned ${num(position.returned)} · Eligible ${num(qty(position.eligible))} ${line.unit}`
            }
          />
          <SelectField label="Warehouse" required value={place} onChange={set("place")} options={places} hint={line && places.length === 0 ? "None of this batch is left in stock." : undefined} />
          <TextField label="Return date" required type="date" value={form.date} onChange={set("date")} />
          <TextField label={`Return quantity${line ? ` (${line.unit})` : ""}`} required value={form.quantity} onChange={set("quantity")} />
          <SelectField label="Reason" required value={form.reason} onChange={set("reason")} options={REASONS.map((v) => ({ value: v, label: v }))} />
          <TextField label="Remarks" wide value={form.remarks} onChange={set("remarks")} placeholder="Optional" />
        </FormGrid>
      </SectionCard>
      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={() => router.back()}>
          Cancel
        </Button>
        <Button variant="outline" onClick={() => void save(false)}>
          Save draft
        </Button>
        <Button
          onClick={() =>
            setConfirmation({ title: "Confirm return?", message: "Stock will be reduced. This cannot be undone.", confirmLabel: "Confirm and post", onConfirm: () => void save(true) })
          }
        >
          Confirm return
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
  const existing = id ? erp.data.returns.find((r) => r.id === id) : undefined;
  if (id && !existing) return <NotFound back={BASE} label="Back to returns" />;
  if (existing && existing.status !== "draft") {
    return <NotFound back={`${BASE}/view?id=${existing.id}`} label="View return" title={`${existing.number} can no longer be edited`} note="Only draft returns can be changed." />;
  }
  return <Editor key={`${params.toString()}|${saved}`} {...erp} onSaved={next} existing={existing} grnId={params.get("grn") ?? undefined} />;
}

export const ReturnList = () => <ErpGate>{(erp) => <List {...erp} />}</ErpGate>;
export const ReturnView = () => <ErpGate>{(erp) => <View {...erp} />}</ErpGate>;
export const ReturnForm = () => <ErpGate>{(erp) => <Form {...erp} />}</ErpGate>;
