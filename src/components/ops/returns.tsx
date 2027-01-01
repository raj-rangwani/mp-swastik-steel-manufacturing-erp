"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Ban,
  Check,
  CheckCircle2,
  Circle,
  Clock,
  MapPin,
  PackageMinus,
  Pencil,
  Plus,
  Printer,
  Save,
  Undo2,
} from "lucide-react";
import { ConfirmDialog, type Confirmation } from "@/components/masters/confirm-dialog";
import { PageHeader } from "@/components/masters/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { toBusinessDate } from "@/lib/date";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { qty } from "@/operations/core";
import { returnable, returnAction, saveReturn } from "@/operations/purchase";
import { balances, freeQuantity } from "@/operations/stock";
import { run } from "@/operations/store";
import type { PurchaseReturn } from "@/types/operations";
import {
  DataTable,
  ErpGate,
  History,
  NotFound,
  num,
  placeName,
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

type QuickFilter = "all" | "draft" | "confirmed" | "cancelled";

function reasonBadgeClass(reason: string) {
  switch (reason) {
    case "Damaged Material":
      return "bg-critical/10 text-critical-dark ring-1 ring-critical/25";
    case "Incorrect Material":
      return "bg-amber/12 text-[#8a5b1d] ring-1 ring-amber/25";
    case "Quality Rejection After Receipt":
      return "bg-copper/12 text-copper-dark ring-1 ring-copper/25";
    case "Excess Material":
      return "bg-steel/10 text-steel ring-1 ring-steel/20";
    default:
      return "bg-canvas text-steel ring-1 ring-line";
  }
}

/* ---------- Return List ---------- */

function List({ masters, data }: Erp) {
  const [quick, setQuick] = useState<QuickFilter>("all");
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);

  const grnOf = (r: PurchaseReturn) => data.receipts.find((g) => g.id === r.grnId);
  const grnNumber = (r: PurchaseReturn) => grnOf(r)?.number ?? "—";

  const totalCount = data.returns.length;
  const confirmedCount = data.returns.filter((r) => r.status === "confirmed").length;
  const draftCount = data.returns.filter((r) => r.status === "draft").length;
  const cancelledCount = data.returns.filter((r) => r.status === "cancelled").length;
  const uniqueSuppliers = new Set(data.returns.map((r) => r.supplierId)).size;

  const filtered = data.returns.filter((r) => (quick === "all" ? true : r.status === quick));

  const cards: {
    id: QuickFilter;
    label: string;
    value: number;
    hint: string;
    icon: typeof Undo2;
    bar: string;
    wash: string;
    iconClass: string;
    ring: string;
    pulse?: boolean;
  }[] = [
    {
      id: "all",
      label: "Total Returns",
      value: totalCount,
      hint: `${uniqueSuppliers} ${uniqueSuppliers === 1 ? "supplier" : "suppliers"} involved`,
      icon: Undo2,
      bar: "from-graphite to-steel",
      wash: "from-steel/[0.06]",
      iconClass: "bg-graphite/8 text-charcoal ring-1 ring-graphite/12",
      ring: "border-graphite/45 ring-2 ring-graphite/15",
    },
    {
      id: "confirmed",
      label: "Confirmed",
      value: confirmedCount,
      hint: "Stock reduced & ledger posted",
      icon: CheckCircle2,
      bar: "from-success to-[#6eb090]",
      wash: "from-success/[0.07]",
      iconClass: "bg-success/15 text-[#2b684d] ring-1 ring-success/25",
      ring: "border-success/55 ring-2 ring-success/20",
    },
    {
      id: "draft",
      label: "Drafts Pending",
      value: draftCount,
      hint: draftCount > 0 ? "Awaiting confirmation" : "All drafts cleared",
      icon: Clock,
      bar: "from-amber to-[#e3b165]",
      wash: "from-amber/[0.08]",
      iconClass: "bg-amber/15 text-[#8a5b1d] ring-1 ring-amber/25",
      ring: "border-amber/60 ring-2 ring-amber/20",
      pulse: draftCount > 0,
    },
    {
      id: "cancelled",
      label: "Cancelled",
      value: cancelledCount,
      hint: "Closed with no stock impact",
      icon: Ban,
      bar: "from-slate-400 to-slate-300",
      wash: "from-slate-200/35",
      iconClass: "bg-canvas text-steel ring-1 ring-line",
      ring: "border-slate-400/60 ring-2 ring-slate-300/35",
    },
  ];

  const chips: { id: QuickFilter; label: string; count: number }[] = [
    { id: "all", label: "All", count: totalCount },
    { id: "confirmed", label: "Confirmed", count: confirmedCount },
    { id: "draft", label: "Draft", count: draftCount },
    { id: "cancelled", label: "Cancelled", count: cancelledCount },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        icon={Undo2}
        eyebrow="Purchase Management"
        title="Purchase Returns"
        description="Track accepted materials returned to suppliers, reasons, and automatic stock deductions."
        actions={
          <Button asChild className="shadow-copper">
            <Link href={`${BASE}/new`}>
              <Plus /> New Return
            </Link>
          </Button>
        }
      />

      {/* Interactive KPI Filter Cards */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card, index) => {
          const active = quick === card.id && card.id !== "all";
          const Icon = card.icon;
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => setQuick((cur) => (cur === card.id ? "all" : card.id))}
              style={{ animationDelay: `${index * 40}ms` }}
              className="group block animate-rise text-left focus-visible:outline-none"
            >
              <Card
                className={cn(
                  "relative h-full overflow-hidden bg-linear-to-br to-white p-4 transition-all duration-200 group-hover:-translate-y-0.5 group-hover:shadow-lift",
                  card.wash,
                  active && card.ring,
                )}
              >
                <span className={cn("absolute inset-x-0 top-0 h-[3px] bg-linear-to-r", card.bar)} />
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 text-xs font-medium text-muted">
                      {card.label}
                      {card.pulse && <span className="size-1.5 animate-pulse-soft rounded-full bg-amber" />}
                    </p>
                    <p className="mt-1 text-2xl font-bold tabular-nums tracking-tight text-charcoal">
                      {card.value}
                    </p>
                  </div>
                  <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl transition-transform duration-200 group-hover:scale-105", card.iconClass)}>
                    <Icon className="size-4" />
                  </span>
                </div>
                <p className="mt-1.5 text-[11.5px] text-muted">{card.hint}</p>
              </Card>
            </button>
          );
        })}
      </div>

      {/* Quick Status Chips */}
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Quick return filters">
        {chips.map((chip) => {
          const active = quick === chip.id;
          return (
            <button
              key={chip.id}
              type="button"
              aria-pressed={active}
              onClick={() => setQuick(chip.id)}
              className={cn(
                "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-all duration-150",
                active
                  ? "border-graphite bg-linear-to-b from-graphite to-charcoal text-white shadow-[0_4px_12px_-4px_rgb(19_29_38_/_0.45)]"
                  : "border-line bg-white/90 text-steel hover:border-copper-light/70 hover:text-charcoal",
              )}
            >
              <span>{chip.label}</span>
              <span
                className={cn(
                  "rounded-full px-1.5 py-px text-[10.5px] tabular-nums",
                  active ? "bg-white/20 text-white" : "bg-canvas text-muted",
                )}
              >
                {chip.count}
              </span>
            </button>
          );
        })}
      </div>

      <DataTable
        rows={filtered}
        rowKey={(r) => r.id}
        href={(r) => `${BASE}/view?id=${r.id}`}
        searchLabel="Search returns, suppliers, GRN or materials"
        initialSort={{ key: "number", descending: true }}
        dateOf={(r) => r.date}
        empty={quick === "all" ? "No purchase returns recorded yet." : "No returns match this filter."}
        filters={[
          { label: "Status", value: (r) => r.status, options: statusOptions("draft", "confirmed", "cancelled") },
          { label: "Reason", value: (r) => r.reason, options: REASONS.map((v) => ({ value: v, label: v })) },
        ]}
        columns={[
          {
            key: "number",
            label: "Return",
            value: (r) => r.number,
            render: (r) => (
              <div className="min-w-28">
                <span className="inline-flex rounded-md bg-canvas px-2 py-0.5 font-mono text-[11.5px] font-bold text-charcoal ring-1 ring-line/80 group-hover:text-copper-dark">
                  {r.number}
                </span>
                <span className="mt-0.5 block text-[11px] font-normal text-muted">{formatDate(r.date)}</span>
              </div>
            ),
          },
          {
            key: "supplier",
            label: "Supplier & GRN",
            value: (r) => `${r.supplierName} ${grnNumber(r)}`,
            render: (r) => (
              <div className="min-w-44">
                <p className="font-semibold text-charcoal">{r.supplierName}</p>
                <p className="mt-0.5 font-mono text-[11px] text-steel">{grnNumber(r)}</p>
              </div>
            ),
          },
          {
            key: "material",
            label: "Material",
            value: (r) => `${r.materialName} ${r.materialCode}`,
            render: (r) => (
              <div className="min-w-40">
                <p className="font-medium text-charcoal">{r.materialName}</p>
                <p className="font-mono text-[11px] text-muted">{r.materialCode}</p>
              </div>
            ),
          },
          {
            key: "qty",
            label: "Quantity",
            value: (r) => r.quantity,
            align: "right",
            render: (r) => (
              <span className="font-semibold tabular-nums text-charcoal">
                {num(r.quantity)} <span className="text-xs font-normal text-muted">{r.unit}</span>
              </span>
            ),
          },
          {
            key: "reason",
            label: "Reason",
            value: (r) => r.reason,
            render: (r) => (
              <span className={cn("inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap", reasonBadgeClass(r.reason))}>
                {r.reason}
              </span>
            ),
          },
          {
            key: "status",
            label: "Status",
            value: (r) => statusLabel(r.status),
            render: (r) => <StatusPill status={r.status} />,
          },
        ]}
        actions={(r) => (
          <div className="inline-flex items-center gap-1.5">
            {r.status === "draft" && (
              <>
                <Button
                  size="sm"
                  className="h-7 gap-1 px-2.5 text-xs"
                  onClick={() =>
                    setConfirmation({
                      title: `Confirm ${r.number}?`,
                      message: `${num(r.quantity)} ${r.unit} of ${r.materialName} will be deducted from stock. This cannot be undone.`,
                      confirmLabel: "Confirm & post",
                      onConfirm: () =>
                        void run((d, ctx) => returnAction(d, masters, ctx, r.id, "confirm"), `${r.number} confirmed and stock updated`),
                    })
                  }
                >
                  <Check className="size-3.5" /> Confirm
                </Button>
                <Button asChild variant="outline" size="icon" className="size-7" title={`Edit ${r.number}`}>
                  <Link href={`${BASE}/new?id=${r.id}`} aria-label={`Edit ${r.number}`}>
                    <Pencil className="size-3.5" />
                  </Link>
                </Button>
              </>
            )}
            <Button asChild variant="ghost" size="icon" className="size-7 text-steel hover:text-copper-dark" title={`Print ${r.number}`}>
              <Link href={`${BASE}/print?id=${r.id}`} aria-label={`Print ${r.number}`}>
                <Printer className="size-3.5" />
              </Link>
            </Button>
          </div>
        )}
      />

      <ConfirmDialog confirmation={confirmation} onClose={() => setConfirmation(null)} />
    </div>
  );
}

/* ---------- Return Detail View ---------- */

function View({ masters, data }: Erp) {
  const id = useSearchParams().get("id");
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const doc = data.returns.find((r) => r.id === id);
  if (!doc) return <NotFound back={BASE} label="Back to returns" />;

  const grn = data.receipts.find((g) => g.id === doc.grnId);
  const posted = data.movements.find((m) => m.sourceType === "return" && m.sourceId === doc.id);
  const ask = (action: "confirm" | "cancel", title: string, message: string, label: string, done: string) =>
    setConfirmation({
      title,
      message,
      confirmLabel: label,
      onConfirm: () => void run((d, ctx) => returnAction(d, masters, ctx, doc.id, action), `${doc.number} ${done}`),
    });

  const refRows: [string, React.ReactNode][] = [
    ["Return Date", formatDate(doc.date)],
    ["Supplier", doc.supplierName],
    [
      "Original GRN",
      grn ? (
        <Link href={`/purchase/receipts/view?id=${grn.id}`} className="font-mono font-bold text-copper-dark hover:underline">
          {grn.number}
        </Link>
      ) : (
        "—"
      ),
    ],
    ["From Location", placeName(masters, doc.warehouseId, doc.locationId)],
    [
      "Stock Ledger",
      posted ? (
        <span className="font-mono font-semibold text-[#2b684d]">
          {posted.number} ({num(posted.quantity)} {posted.unit})
        </span>
      ) : (
        <span className="text-muted">Not posted yet</span>
      ),
    ],
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        icon={Undo2}
        eyebrow={`Purchase Return · ${formatDate(doc.date)}`}
        title={doc.number}
        badge={<StatusPill status={doc.status} />}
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
                <Button
                  className="shadow-copper"
                  onClick={() => ask("confirm", `Confirm ${doc.number}?`, "Stock will be reduced. This cannot be undone.", "Confirm and post", "confirmed and stock updated")}
                >
                  Confirm return
                </Button>
              </>
            )}
          </div>
        }
      />

      {/* Compact Lifecycle Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line/80 bg-white/90 px-5 py-3 shadow-card">
        <div className="flex items-center gap-2">
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold",
              doc.status === "draft"
                ? "bg-linear-to-b from-graphite to-charcoal text-white"
                : doc.status === "confirmed"
                  ? "bg-success/12 text-[#2b684d] ring-1 ring-success/25"
                  : "bg-canvas text-muted",
            )}
          >
            {doc.status === "confirmed" ? <Check className="size-3.5" /> : <span className="size-1.5 rounded-full bg-current opacity-75" />}
            Draft
          </span>
          <span className="h-px w-6 bg-line" aria-hidden="true" />
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold",
              doc.status === "confirmed"
                ? "bg-success/15 text-[#2b684d] ring-1 ring-success/30"
                : doc.status === "cancelled"
                  ? "bg-critical/10 text-critical-dark ring-1 ring-critical/20"
                  : "bg-canvas text-muted",
            )}
          >
            {doc.status === "confirmed" ? <Check className="size-3.5" /> : doc.status === "cancelled" ? <Ban className="size-3.5" /> : <span className="size-1.5 rounded-full bg-current opacity-60" />}
            {doc.status === "cancelled" ? "Cancelled" : "Confirmed & Stock Deducted"}
          </span>
        </div>

        <p className="text-xs font-semibold text-charcoal tabular-nums">
          {num(doc.quantity)} <span className="font-normal text-muted">{doc.unit}</span>
        </p>
      </div>

      {/* ONE Unified Document Card — zero nested boxes */}
      <Card className="animate-rise overflow-hidden border-line/90 bg-white shadow-card">
        <span className="block h-[3px] w-full bg-linear-to-r from-charcoal via-steel to-copper" />
        <div className="grid border-b border-line lg:grid-cols-[1.35fr_1fr]">
          {/* Left: Returned Item Summary */}
          <div className="space-y-4 px-5 py-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-[10.5px] font-bold uppercase tracking-widest text-muted">Returned Material</p>
                <p className="mt-1 text-lg font-bold text-charcoal">{doc.materialName}</p>
                <p className="font-mono text-xs text-steel">{doc.materialCode}</p>
              </div>
              <div className="text-left sm:text-right">
                <p className="text-[10.5px] font-bold uppercase tracking-widest text-muted">Return Quantity</p>
                <p className="mt-0.5 text-2xl font-bold tabular-nums text-charcoal">
                  {num(doc.quantity)} <span className="text-sm font-medium text-muted">{doc.unit}</span>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 border-t border-line/65 pt-4">
              <span className="text-[10.5px] font-bold uppercase tracking-wider text-muted">Reason</span>
              <span className={cn("inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold", reasonBadgeClass(doc.reason))}>
                {doc.reason}
              </span>
            </div>

            {doc.remarks && (
              <div className="border-t border-line/65 pt-3.5 text-xs">
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted">Remarks</p>
                <p className="mt-1 leading-relaxed text-steel">{doc.remarks}</p>
              </div>
            )}
          </div>

          {/* Right: Reference Ledger */}
          <div className="border-t border-line bg-canvas/35 px-5 py-5 lg:border-l lg:border-t-0">
            <p className="mb-2.5 text-[10.5px] font-bold uppercase tracking-widest text-muted">Reference Details</p>
            <dl className="divide-y divide-line/60 text-xs">
              {refRows.map(([label, value]) => (
                <div key={label} className="flex items-baseline justify-between gap-4 py-2">
                  <dt className="text-muted">{label}</dt>
                  <dd className="text-right font-semibold text-charcoal">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>

        {/* History inside the same card */}
        <div className="px-5 py-4">
          <p className="mb-2 text-[10.5px] font-bold uppercase tracking-widest text-muted">Activity History</p>
          <History record={doc} />
        </div>
      </Card>

      <ConfirmDialog confirmation={confirmation} onClose={() => setConfirmation(null)} />
    </div>
  );
}

/* ---------- New / Edit Return Editor ---------- */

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
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [busy, setBusy] = useState<"" | "draft" | "confirm">("");

  const set = (key: keyof typeof form) => (value: string) => setForm((f) => ({ ...f, [key]: value }));

  const receipts = data.receipts.filter((g) => g.status === "confirmed" && g.lines.some((l) => l.batchId));
  const grn = receipts.find((g) => g.id === form.grnId);
  const returnableLines = grn?.lines.filter((l) => l.batchId) ?? [];
  const grnLineId = form.grnLineId || (returnableLines.length === 1 ? returnableLines[0].id : "");
  const line = grn?.lines.find((l) => l.id === grnLineId);
  const position = grn && line ? returnable(data, grn.id, line.id, existing?.id) : null;
  const eligible = position ? qty(position.eligible) : 0;

  const places = line?.batchId
    ? [...balances(data.movements).values()]
        .filter((b) => b.materialId === line.materialId && b.batchId === line.batchId && b.quantity > 0)
        .map((b) => ({
          value: `${b.warehouseId}|${b.locationId}`,
          label: `${placeName(masters, b.warehouseId, b.locationId)} (${num(freeQuantity(data, b))} ${line.stockUnit} free)`,
        }))
    : [];
  const place = form.place || (places.length === 1 ? places[0].value : "");
  const selectedPlaceLabel = places.find((p) => p.value === place)?.label.split(" (")[0] ?? "";

  const parsedQty = Number(form.quantity) || 0;
  const overLimit = position !== null && parsedQty > eligible;

  const readySource = Boolean(grn && line && place);
  const readyQty = parsedQty > 0 && !overLimit;
  const readyReason = Boolean(form.reason && form.date);

  const save = async (confirm: boolean) => {
    setBusy(confirm ? "confirm" : "draft");
    const [warehouseId = "", locationId = ""] = place.split("|");
    const id = await run(
      (d, ctx) => {
        const saved = saveReturn(d, masters, { ...form, grnLineId, warehouseId, locationId, quantity: toNumber(form.quantity) }, ctx, existing?.id);
        return confirm ? returnAction(saved.data, masters, ctx, saved.id, "confirm") : saved;
      },
      confirm ? "Return confirmed and stock updated" : "Draft saved. Stock is unchanged.",
    );
    setBusy("");
    if (id) {
      onSaved();
      router.push(`${BASE}/view?id=${id}`);
    }
  };

  return (
    <div className="space-y-4 pb-24 xl:pb-8">
      {/* Compact Header */}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button asChild variant="outline" size="icon" className="size-9 shrink-0 rounded-xl" aria-label="Back to returns">
            <Link href={existing ? `${BASE}/view?id=${existing.id}` : BASE}>
              <ArrowLeft className="size-4" />
            </Link>
          </Button>
          <div>
            <p className="text-[10.5px] font-bold uppercase tracking-[0.14em] text-copper-dark">Purchase Return</p>
            <h1 className="text-xl font-bold tracking-tight text-charcoal">
              {existing ? `Edit ${existing.number}` : "New Purchase Return"}
            </h1>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-3 py-1 text-xs font-semibold text-steel">
          <PackageMinus className="size-3.5 text-copper-dark" />
          Stock deducts on confirm
        </span>
      </header>

      {/* 2-Column Workspace: Unified Form Sheet + Sticky Summary Rail */}
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_332px] xl:items-start">
        <Card className="animate-rise overflow-hidden border-line/90 bg-white shadow-card">
          <span className="block h-[3px] w-full bg-linear-to-r from-charcoal via-steel to-copper" />

          {/* Section 01: Source Receipt & Batch */}
          <section className="space-y-4 border-b border-line px-5 py-5">
            <div className="flex items-center gap-2">
              <span className="rounded bg-steel/10 px-1.5 py-0.5 font-mono text-[10px] font-bold text-steel">01</span>
              <h2 className="text-[12.5px] font-bold uppercase tracking-wider text-steel">Source Receipt &amp; Material</h2>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField
                label="Original GRN"
                required
                value={form.grnId}
                onChange={(value) => setForm((f) => ({ ...f, grnId: value, grnLineId: "", place: "" }))}
                options={receipts.map((g) => ({ value: g.id, label: `${g.number} · ${g.supplierName}` }))}
              />
              <SelectField
                label="Material"
                required
                value={grnLineId}
                onChange={(value) => setForm((f) => ({ ...f, grnLineId: value, place: "" }))}
                options={returnableLines.map((l) => ({ value: l.id, label: l.materialName }))}
              />
            </div>

            {/* Live Eligibility Strip */}
            {position && line && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line/85 bg-canvas/55 px-4 py-3">
                <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs">
                  <div>
                    <span className="text-muted">Accepted</span>
                    <span className="ml-1.5 font-bold tabular-nums text-charcoal">{num(position.accepted)} {line.unit}</span>
                  </div>
                  <div>
                    <span className="text-muted">Already Returned</span>
                    <span className="ml-1.5 font-bold tabular-nums text-charcoal">{num(position.returned)} {line.unit}</span>
                  </div>
                  <div>
                    <span className="text-muted">Eligible Now</span>
                    <span className={cn("ml-1.5 font-bold tabular-nums", eligible > 0 ? "text-[#2b684d]" : "text-critical-dark")}>
                      {num(eligible)} {line.unit}
                    </span>
                  </div>
                </div>
                {eligible > 0 && (
                  <button
                    type="button"
                    onClick={() => set("quantity")(String(eligible))}
                    className="rounded-md bg-white px-2.5 py-1 text-[11px] font-semibold text-copper-dark ring-1 ring-copper/30 transition-colors hover:bg-copper/10"
                  >
                    Return max ({num(eligible)})
                  </button>
                )}
              </div>
            )}

            <SelectField
              label="Source warehouse / location"
              required
              value={place}
              onChange={set("place")}
              options={places}
              hint={line && places.length === 0 ? "None of this batch is currently left in stock." : undefined}
            />
          </section>

          {/* Section 02: Return Details */}
          <section className="space-y-4 px-5 py-5">
            <div className="flex items-center gap-2">
              <span className="rounded bg-copper/12 px-1.5 py-0.5 font-mono text-[10px] font-bold text-copper-dark">02</span>
              <h2 className="text-[12.5px] font-bold uppercase tracking-wider text-steel">Return Details</h2>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <TextField label="Return date" required type="date" value={form.date} onChange={set("date")} />
              <div>
                <TextField
                  label={`Return quantity${line ? ` (${line.unit})` : ""}`}
                  required
                  value={form.quantity}
                  onChange={set("quantity")}
                  placeholder="0"
                />
                {overLimit && (
                  <p className="mt-1 flex items-center gap-1 text-[11px] font-semibold text-critical-dark">
                    <AlertTriangle className="size-3" /> Exceeds eligible ({num(eligible)} {line?.unit})
                  </p>
                )}
              </div>
              <SelectField label="Reason" required value={form.reason} onChange={set("reason")} options={REASONS.map((v) => ({ value: v, label: v }))} />
            </div>

            <TextField
              label="Remarks"
              value={form.remarks}
              onChange={set("remarks")}
              placeholder="Optional: batch defect note, debit note reference, transport details…"
            />
          </section>
        </Card>

        {/* Right Sticky Live Summary Rail */}
        <aside className="xl:sticky xl:top-4">
          <Card className="animate-rise overflow-hidden border-line/90 bg-white shadow-[0_14px_34px_-18px_rgb(19_29_38_/_0.26)]">
            <div className="relative bg-linear-to-br from-charcoal via-[#1b2733] to-[#223140] px-5 py-4 text-white">
              <span className="absolute inset-x-0 top-0 h-[3px] bg-linear-to-r from-copper via-copper-light to-amber" />
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-copper-light">Return Summary</p>
              <p className="mt-1 truncate text-[13px] font-semibold text-white/95">
                {grn ? grn.supplierName : "Select original GRN"}
              </p>
              {selectedPlaceLabel && (
                <p className="mt-0.5 flex items-center gap-1 text-[11px] text-white/65">
                  <MapPin className="size-3 shrink-0" /> {selectedPlaceLabel}
                </p>
              )}

              <div className="mt-4 rounded-xl bg-white/[0.07] px-3.5 py-3 ring-1 ring-white/10">
                <p className="text-[10px] uppercase tracking-wider text-white/65">Quantity to Return</p>
                <p className="mt-1 text-[1.65rem] font-bold leading-none tabular-nums text-white">
                  {parsedQty > 0 ? num(parsedQty) : "0"}{" "}
                  <span className="text-sm font-medium text-white/70">{line?.unit ?? ""}</span>
                </p>
              </div>
            </div>

            <div className="space-y-4 p-5">
              <dl className="divide-y divide-line/65 text-[12.5px]">
                <div className="flex justify-between gap-3 py-1.5">
                  <dt className="text-muted">GRN</dt>
                  <dd className="font-mono font-semibold text-charcoal">{grn?.number ?? "—"}</dd>
                </div>
                <div className="flex justify-between gap-3 py-1.5">
                  <dt className="text-muted">Material</dt>
                  <dd className="truncate font-semibold text-charcoal">{line?.materialName ?? "—"}</dd>
                </div>
                <div className="flex justify-between gap-3 py-1.5">
                  <dt className="text-muted">Reason</dt>
                  <dd className="truncate font-semibold text-charcoal">{form.reason || "—"}</dd>
                </div>
              </dl>

              {/* Readiness Checklist */}
              <div className="space-y-1.5 rounded-xl bg-canvas/55 px-3.5 py-3">
                <p className="text-[10px] font-bold uppercase tracking-widest text-muted">Checklist</p>
                {[
                  { ok: readySource, text: "GRN, material & location set" },
                  { ok: readyQty, text: "Valid return quantity" },
                  { ok: readyReason, text: "Return date & reason chosen" },
                ].map((item) => (
                  <p key={item.text} className={cn("flex items-center gap-2 text-xs", item.ok ? "font-medium text-[#2b684d]" : "text-muted")}>
                    {item.ok ? <CheckCircle2 className="size-3.5 shrink-0 text-success" /> : <Circle className="size-3.5 shrink-0 text-slate-300" />}
                    {item.text}
                  </p>
                ))}
              </div>

              <div className="hidden space-y-2 xl:block">
                <Button
                  className="h-10 w-full gap-2 shadow-copper"
                  disabled={busy !== ""}
                  onClick={() =>
                    setConfirmation({
                      title: "Confirm return?",
                      message: "Stock will be reduced immediately. This cannot be undone.",
                      confirmLabel: "Confirm and post",
                      onConfirm: () => void save(true),
                    })
                  }
                >
                  <Check className="size-4" /> Confirm Return
                </Button>
                <Button variant="outline" className="h-9.5 w-full gap-2" disabled={busy !== ""} onClick={() => void save(false)}>
                  <Save className="size-4" /> Save as Draft
                </Button>
                <Button variant="ghost" className="h-8.5 w-full text-xs text-muted hover:text-charcoal" onClick={() => router.back()}>
                  Cancel
                </Button>
              </div>
            </div>
          </Card>
        </aside>
      </div>

      {/* Mobile / Tablet Bottom Bar */}
      <div className="fixed inset-x-0 bottom-0 z-20 flex flex-wrap items-center justify-between gap-3 border-t border-line bg-white/95 px-4 py-3 shadow-[0_-8px_24px_-12px_rgb(19_29_38_/_0.22)] backdrop-blur-md xl:hidden">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">Return Qty</p>
          <p className="text-base font-bold tabular-nums text-charcoal">
            {parsedQty > 0 ? `${num(parsedQty)} ${line?.unit ?? ""}` : "0"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={() => router.back()}>
            Cancel
          </Button>
          <Button variant="outline" size="sm" disabled={busy !== ""} onClick={() => void save(false)}>
            Draft
          </Button>
          <Button
            size="sm"
            className="shadow-copper"
            disabled={busy !== ""}
            onClick={() =>
              setConfirmation({
                title: "Confirm return?",
                message: "Stock will be reduced immediately. This cannot be undone.",
                confirmLabel: "Confirm and post",
                onConfirm: () => void save(true),
              })
            }
          >
            Confirm
          </Button>
        </div>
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
    return (
      <NotFound
        back={`${BASE}/view?id=${existing.id}`}
        label="View return"
        title={`${existing.number} can no longer be edited`}
        note="Only draft returns can be changed."
      />
    );
  }
  return <Editor key={`${params.toString()}|${saved}`} {...erp} onSaved={next} existing={existing} grnId={params.get("grn") ?? undefined} />;
}

export const ReturnList = () => <ErpGate>{(erp) => <List {...erp} />}</ErpGate>;
export const ReturnView = () => <ErpGate>{(erp) => <View {...erp} />}</ErpGate>;
export const ReturnForm = () => <ErpGate>{(erp) => <Form {...erp} />}</ErpGate>;
