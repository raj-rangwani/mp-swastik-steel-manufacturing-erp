"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { AlertTriangle, Building2, CheckCircle2, Clock, FileText, PackageCheck, Pencil, Plus, Printer, Undo2, Warehouse } from "lucide-react";
import { ConfirmDialog, type Confirmation } from "@/components/masters/confirm-dialog";
import { PageHeader } from "@/components/masters/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Select } from "@/components/ui/select";
import { Tooltip } from "@/components/ui/tooltip";
import { BUSINESS_TIME_ZONE, toBusinessDate } from "@/lib/date";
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
  Grid,
  nameIn,
  NotFound,
  num,
  options,
  placeName,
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

const timeFormatter = new Intl.DateTimeFormat("en-IN", {
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
  timeZone: BUSINESS_TIME_ZONE,
});

function formatTime(iso?: string): string {
  if (!iso) return "";
  const parsed = new Date(iso);
  return Number.isNaN(parsed.getTime()) ? "" : timeFormatter.format(parsed);
}

const GRN_NO_TONE: Record<string, string> = {
  accepted: "text-[#047857]",
  partially_accepted: "text-[#a35a00]",
  pending_inspection: "text-[#9a5226]",
  rejected: "text-critical-dark",
  draft: "text-steel",
  cancelled: "text-muted",
};

type GrnQuickFilter = "all" | "accepted" | "partial_rejected" | "pending";

function List({ masters, data }: Erp) {
  const [tab, setTab] = useState<"receipts" | "rejected">("receipts");
  const [quick, setQuick] = useState<GrnQuickFilter>("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [modalRound, setModalRound] = useState(0);

  const poMap = new Map(data.orders.map((o) => [o.id, o]));
  const rejected = data.receipts
    .filter((g) => g.status === "confirmed")
    .flatMap((g) => g.lines.filter((l) => l.rejected > 0).map((line) => ({ grn: g, line })));

  const hasPendingInspection = data.receipts.some((g) => g.status === "pending_inspection");

  const enriched = data.receipts.map((g) => {
    const state = grnState(g);
    const order = poMap.get(g.orderId);
    const recQty = total(g, "received");
    const accQty = total(g, "accepted");
    const rejQty = total(g, "rejected");
    const orderedQty = g.lines.reduce((acc, l) => {
      const orderLine = order?.lines.find((ol) => ol.id === l.orderLineId);
      return qty(acc + (orderLine?.quantity ?? l.received));
    }, 0);
    const uniqueUnits = new Set(g.lines.map((l) => l.unit));
    const unitLabel = uniqueUnits.size === 1 ? g.lines[0]?.unit ?? "" : "units";
    const pct = orderedQty > 0 ? Math.min(Math.round((recQty / orderedQty) * 100), 100) : 0;
    const warehouseNames = [...new Set(g.lines.map((l) => nameIn(masters.warehouses, l.warehouseId)))].join(", ");
    const materialSummary =
      g.lines.length === 0
        ? "—"
        : g.lines.length === 1
          ? g.lines[0].materialName
          : `${g.lines[0].materialName}`;
    const extraCount = Math.max(g.lines.length - 1, 0);
    return {
      grn: g,
      state,
      poNumber: order?.number ?? "—",
      recQty,
      accQty,
      rejQty,
      orderedQty,
      unitLabel,
      pct,
      warehouseNames,
      materialSummary,
      extraCount,
      receivedByName: nameIn(masters.employees, g.receivedById),
      timeText: formatTime(g.createdAt),
    };
  });

  const acceptedCount = enriched.filter((r) => r.state === "accepted").length;
  const partialRejectedCount = enriched.filter((r) => r.state === "partially_accepted" || r.state === "rejected").length;
  const pendingCount = enriched.filter((r) => r.state === "draft" || r.state === "pending_inspection").length;

  const visibleRows = enriched.filter((r) => {
    if (quick === "accepted") return r.state === "accepted";
    if (quick === "partial_rejected") return r.state === "partially_accepted" || r.state === "rejected";
    if (quick === "pending") return r.state === "draft" || r.state === "pending_inspection";
    return true;
  });

  const cards: {
    id: GrnQuickFilter;
    label: string;
    value: number;
    hint: string;
    icon: typeof PackageCheck;
    bar: string;
    wash: string;
    iconClass: string;
    ring: string;
    pulse?: boolean;
  }[] = [
    {
      id: "all",
      label: "Total Receipts",
      value: enriched.length,
      hint: `${data.receipts.filter((g) => g.status === "confirmed").length} posted to stock`,
      icon: PackageCheck,
      bar: "from-blue-800 to-sky-500",
      wash: "from-blue-600/[0.07]",
      iconClass: "bg-graphite/8 text-charcoal ring-1 ring-graphite/12",
      ring: "border-graphite/45 ring-2 ring-graphite/15",
    },
    {
      id: "accepted",
      label: "Fully Accepted",
      value: acceptedCount,
      hint: "Zero rejections",
      icon: CheckCircle2,
      bar: "from-success to-[#34d399]",
      wash: "from-success/[0.07]",
      iconClass: "bg-success/15 text-[#047857] ring-1 ring-success/25",
      ring: "border-success/55 ring-2 ring-success/20",
    },
    {
      id: "partial_rejected",
      label: "Partial / Rejected",
      value: partialRejectedCount,
      hint: `${rejected.length} rejected material line${rejected.length === 1 ? "" : "s"}`,
      icon: AlertTriangle,
      bar: "from-amber to-critical",
      wash: "from-amber/[0.08]",
      iconClass: "bg-amber/15 text-[#a35a00] ring-1 ring-amber/25",
      ring: "border-amber/60 ring-2 ring-amber/20",
    },
    {
      id: "pending",
      label: "Pending",
      value: pendingCount,
      hint: pendingCount > 0 ? "Awaiting confirmation" : "All caught up",
      icon: Clock,
      bar: "from-copper to-copper-light",
      wash: "from-copper/[0.06]",
      iconClass: "bg-copper/15 text-copper-dark ring-1 ring-copper/25",
      ring: "border-copper/60 ring-2 ring-copper/20",
      pulse: pendingCount > 0,
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        icon={PackageCheck}
        eyebrow="Purchase Management"
        title="Goods Receipt (GRN)"
        description=""
        actions={
          <Button
            onClick={() => {
              setModalRound((r) => r + 1);
              setModalOpen(true);
            }}
          >
            <Plus /> New GRN
          </Button>
        }
      />

      {tab === "receipts" && (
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
                className="group block text-left animate-rise focus-visible:outline-none"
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
                    <div>
                      <p className="flex items-center gap-1.5 text-xs font-medium text-muted">
                        {card.label}
                        {card.pulse && <span className="size-1.5 animate-pulse-soft rounded-full bg-copper" />}
                      </p>
                      <p className="mt-1 text-2xl font-semibold tabular-nums tracking-tight text-charcoal">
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
      )}

      <SegmentedControl
        label="Receipt view"
        value={tab}
        onChange={setTab}
        options={[
          { value: "receipts", label: `Receipts (${enriched.length})` },
          { value: "rejected", label: `Rejected material (${rejected.length})` },
        ]}
      />

      {tab === "receipts" ? (
        <DataTable
          key="receipts"
          rows={visibleRows}
          rowKey={(r) => r.grn.id}
          href={(r) => `${BASE}/view?id=${r.grn.id}`}
          searchLabel="Search goods receipts"
          initialSort={{ key: "number", descending: true }}
          dateOf={(r) => r.grn.date}
          filters={[
            {
              label: "Status",
              value: (r) => r.state,
              options: statusOptions("draft", "pending_inspection", "partially_accepted", "accepted", "rejected", "cancelled"),
            },
          ]}
          columns={[
            {
              key: "number",
              label: "GRN No.",
              value: (r) => r.grn.number,
              render: (r) => (
                <div className="min-w-28">
                  <span className={cn("block font-mono text-[12px] font-semibold", GRN_NO_TONE[r.state])}>
                    {r.grn.number}
                  </span>
                  <span className="mt-0.5 block font-mono text-[10.5px] text-muted">{r.poNumber}</span>
                </div>
              ),
            },
            {
              key: "supplier",
              label: "Supplier",
              value: (r) => r.grn.supplierName,
              render: (r) => (
                <div className="min-w-36">
                  <span className="block font-semibold text-charcoal">{r.grn.supplierName}</span>
                  <span className="mt-0.5 block text-[11px] text-muted">{r.warehouseNames || "—"}</span>
                </div>
              ),
            },
            {
              key: "material",
              label: "Material",
              value: (r) => r.grn.lines.map((l) => l.materialName).join(", "),
              render: (r) => (
                <Tooltip
                  side="top"
                  label={
                    <div className="space-y-0.5">
                      {r.grn.lines.map((l) => (
                        <p key={l.id}>
                          {l.materialName}: {num(l.received)} {l.unit}
                          {l.rejected > 0 ? ` (${num(l.rejected)} rejected)` : ""}
                        </p>
                      ))}
                    </div>
                  }
                >
                  <div className="max-w-56">
                    <span className="block truncate font-medium text-ink">{r.materialSummary}</span>
                    {r.extraCount > 0 && (
                      <span className="mt-0.5 inline-block rounded bg-canvas px-1.5 py-px text-[10px] font-semibold text-steel">
                        +{r.extraCount} more
                      </span>
                    )}
                  </div>
                </Tooltip>
              ),
            },
            {
              key: "by",
              label: "Received By",
              value: (r) => r.receivedByName,
              render: (r) => (
                <span className="inline-flex items-center gap-2 whitespace-nowrap font-medium text-ink">
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-graphite/10 text-[10px] font-bold text-charcoal">
                    {r.receivedByName
                      .split(" ")
                      .map((part) => part[0])
                      .join("")
                      .slice(0, 2)
                      .toUpperCase()}
                  </span>
                  {r.receivedByName}
                </span>
              ),
            },
            {
              key: "date",
              label: "Received On",
              value: (r) => `${r.grn.date} ${r.grn.createdAt}`,
              render: (r) => (
                <div className="whitespace-nowrap">
                  <span className="block font-medium text-charcoal tabular-nums">{formatDate(r.grn.date)}</span>
                  {r.timeText && <span className="mt-0.5 block text-[11px] text-muted tabular-nums uppercase">{r.timeText}</span>}
                </div>
              ),
            },
            {
              key: "progress",
              label: "Received Qty",
              value: (r) => r.pct,
              render: (r) => {
                const barTone =
                  r.state === "rejected"
                    ? "bg-linear-to-r from-critical to-[#f87171]"
                    : r.state === "accepted"
                      ? "bg-linear-to-r from-success to-[#34d399]"
                      : r.state === "partially_accepted" || r.rejQty > 0
                        ? "bg-linear-to-r from-amber to-[#fbbf24]"
                        : "bg-linear-to-r from-copper to-copper-light";
                const textTone =
                  r.state === "rejected"
                    ? "text-critical-dark"
                    : r.state === "accepted"
                      ? "text-[#047857]"
                      : r.state === "partially_accepted" || r.rejQty > 0
                        ? "text-[#a35a00]"
                        : "text-steel";

                return (
                  <Tooltip
                    side="top"
                    label={
                      <div className="space-y-0.5 tabular-nums">
                        <p className="font-semibold">
                          Received: {num(r.recQty)} / {num(r.orderedQty)} {r.unitLabel} ({r.pct}%)
                        </p>
                        <p className="text-white/75">
                          Accepted: {num(r.accQty)} · Rejected: {num(r.rejQty)} {r.unitLabel}
                        </p>
                      </div>
                    }
                  >
                    <div className="flex w-32 items-center gap-2">
                      <div
                        role="progressbar"
                        aria-valuenow={r.pct}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-label={`${num(r.recQty)} of ${num(r.orderedQty)} ${r.unitLabel} received`}
                        className="h-2 flex-1 overflow-hidden rounded-full bg-line"
                      >
                        <div
                          className={cn("h-full origin-left animate-grow rounded-full", barTone)}
                          style={{ width: `${r.pct}%` }}
                        />
                      </div>
                      <span className={cn("w-9 shrink-0 text-right text-[11.5px] font-semibold tabular-nums", textTone)}>
                        {r.pct}%
                      </span>
                    </div>
                  </Tooltip>
                );
              },
            },
            ...(hasPendingInspection
              ? [
                  {
                    key: "inspection",
                    label: "Inspection",
                    value: (r: (typeof enriched)[number]) => inspection(r.grn),
                    render: (r: (typeof enriched)[number]) => (
                      <span
                        className={cn(
                          "text-xs font-medium",
                          r.grn.status === "pending_inspection" ? "text-[#9a5226]" : "text-muted",
                        )}
                      >
                        {inspection(r.grn)}
                      </span>
                    ),
                  },
                ]
              : []),
            {
              key: "status",
              label: "Status",
              value: (r) => statusLabel(r.state),
              render: (r) => <StatusPill status={r.state} />,
            },
          ]}
          actions={(r) => (
            <Button
              asChild
              variant="ghost"
              size="icon"
              className="size-7 text-steel hover:text-copper-dark"
              aria-label={`Print ${r.grn.number}`}
              title={`Print ${r.grn.number}`}
            >
              <Link href={`${BASE}/print?id=${r.grn.id}`}>
                <Printer className="size-3.5" />
              </Link>
            </Button>
          )}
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

      <ReceiveGrnModal
        key={`grn-modal-${modalRound}`}
        masters={masters}
        data={data}
        open={modalOpen}
        onClose={() => setModalOpen(false)}
      />
    </div>
  );
}

function View({ masters, data }: Erp) {
  const id = useSearchParams().get("id");
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const doc = data.receipts.find((g) => g.id === id);
  if (!doc) return <NotFound back={BASE} label="Back to goods receipts" />;

  const state = grnState(doc);
  const order = data.orders.find((o) => o.id === doc.orderId);
  const invoices = data.invoices.filter((i) => i.status !== "cancelled" && i.grnIds.includes(doc.id));
  const open = doc.status === "draft" || doc.status === "pending_inspection";
  const receivedByName = nameIn(masters.employees, doc.receivedById);
  const receivedTime = formatTime(doc.createdAt);

  const recQty = total(doc, "received");
  const accQty = total(doc, "accepted");
  const rejQty = total(doc, "rejected");
  const uniqueUnits = new Set(doc.lines.map((l) => l.unit));
  const unitLabel = uniqueUnits.size === 1 ? doc.lines[0]?.unit ?? "" : "";
  const uniquePlaces = new Set(doc.lines.map((l) => placeName(masters, l.warehouseId, l.locationId)));
  const sharedPlace = uniquePlaces.size === 1 ? [...uniquePlaces][0] : null;
  const hasRejections = doc.lines.some((l) => l.rejected > 0);
  const hasNotesOrCondition = hasRejections || doc.lines.some((l) => l.remarks || (l.condition && l.condition !== "Good"));

  return (
    <div className="space-y-4">
      <PageHeader
        icon={PackageCheck}
        eyebrow={`Goods Receipt Note · ${formatDate(doc.date)}`}
        title={doc.number}
        badge={<StatusPill status={state} />}
        description=""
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
                <Button variant="success"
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

      {/* Single unified GRN document card (replaces 4 separate boxes) */}
      <Card className="overflow-hidden p-0">
        {/* Top summary band */}
        <div className="grid gap-5 border-b border-line bg-linear-to-r from-canvas/80 via-white to-canvas/40 px-6 py-5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="min-w-0">
            <p className="text-[10.5px] font-semibold uppercase tracking-wider text-muted">Supplier</p>
            <p className="mt-1 flex items-center gap-1.5 text-[16px] font-bold text-charcoal">
              <Building2 className="size-4 shrink-0 text-steel" />
              <span className="truncate">{doc.supplierName}</span>
            </p>
            {order && (
              <Link
                href={`/purchase/orders/view?id=${order.id}`}
                className="mt-1 inline-flex items-center gap-1 font-mono text-[12px] font-semibold text-copper-dark hover:underline"
              >
                <FileText className="size-3.5" /> {order.number}
              </Link>
            )}
          </div>

          <div className="min-w-0">
            <p className="text-[10.5px] font-semibold uppercase tracking-wider text-muted">Received By</p>
            <p className="mt-1 text-[16px] font-bold text-charcoal">{receivedByName}</p>
            <p className="mt-0.5 text-[12px] text-muted tabular-nums">
              {formatDate(doc.date)}
              {receivedTime && ` · ${receivedTime.toUpperCase()}`}
            </p>
          </div>

          <div className="min-w-0">
            <p className="text-[10.5px] font-semibold uppercase tracking-wider text-muted">Stored At</p>
            <p className="mt-1 flex items-center gap-1.5 text-[15px] font-bold text-charcoal">
              <Warehouse className="size-4 shrink-0 text-steel" />
              <span>{sharedPlace ?? `${uniquePlaces.size} locations`}</span>
            </p>
            {doc.attachment && (
              <p className="mt-0.5 text-[12px] text-muted">
                Challan: <strong className="font-semibold text-ink">{doc.attachment}</strong>
              </p>
            )}
          </div>

          <div className="min-w-0 sm:text-right">
            <p className="text-[10.5px] font-semibold uppercase tracking-wider text-muted">Accepted Summary</p>
            <p
              className={cn(
                "mt-1 text-[22px] font-bold leading-tight tabular-nums",
                rejQty > 0 ? "text-[#a35a00]" : accQty > 0 ? "text-[#047857]" : "text-charcoal",
              )}
            >
              {num(accQty)} / {num(recQty)}
              {unitLabel && <span className="ml-1 text-[13px] font-semibold text-muted">{unitLabel}</span>}
            </p>
            {rejQty > 0 ? (
              <p className="mt-0.5 text-[12px] font-semibold text-critical-dark tabular-nums">
                {num(rejQty)} {unitLabel} rejected
              </p>
            ) : (
              <p className="mt-0.5 text-[12px] font-medium text-[#047857]">All received accepted</p>
            )}
          </div>
        </div>

        {/* Embedded materials table (smart conditional columns) */}
        <div className="px-6 py-4">
          <p className="mb-2.5 text-[11px] font-bold uppercase tracking-[0.12em] text-steel">
            Received Materials ({doc.lines.length})
          </p>
          <Grid
            head={[
              "Material",
              "Received",
              "Accepted",
              ...(hasRejections ? ["Rejected"] : []),
              ...(!sharedPlace ? ["Stored At"] : []),
              "Batch No.",
              ...(hasNotesOrCondition ? ["Condition / Remarks"] : []),
            ]}
            numeric={hasRejections ? [1, 2, 3] : [1, 2]}
            rows={doc.lines.map((l) => [
              <span key="m">
                <span className="text-[14px] font-bold text-charcoal">{l.materialName}</span>
                <span className="block font-mono text-[11px] text-muted">{l.materialCode}</span>
              </span>,
              <span key="r" className="text-[14px] font-semibold text-charcoal">
                {num(l.received)} <span className="text-xs font-normal text-muted">{l.unit}</span>
              </span>,
              <span key="a" className={cn("text-[14px] font-bold", l.accepted > 0 ? "text-[#047857]" : "text-muted")}>
                {num(l.accepted)}
              </span>,
              ...(hasRejections
                ? [
                    <span key="rj" className={cn("text-[14px] font-bold", l.rejected > 0 ? "text-critical-dark" : "text-muted")}>
                      {num(l.rejected)}
                    </span>,
                  ]
                : []),
              ...(!sharedPlace ? [<span key="p" className="font-medium text-ink">{placeName(masters, l.warehouseId, l.locationId)}</span>] : []),
              l.batchId ? (
                <Link
                  key="b"
                  href={`/inventory/batches/view?id=${l.batchId}`}
                  className="font-mono text-[12px] font-semibold text-copper-dark hover:underline"
                >
                  {l.batchNumber}
                </Link>
              ) : (
                <span key="b" className="font-mono text-[12px] text-steel">{l.batchNumber || "—"}</span>
              ),
              ...(hasNotesOrCondition
                ? [
                    <span key="c">
                      <span className="font-semibold text-charcoal">{l.condition}</span>
                      {l.remarks && <span className="block text-xs text-muted">{l.remarks}</span>}
                    </span>,
                  ]
                : []),
            ])}
          />
        </div>

        {/* Optional footer bar: only shown when notes or a linked invoice exist */}
        {(doc.notes || invoices.length > 0) && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-canvas/45 px-6 py-3 text-[12.5px]">
            <div className="min-w-0 text-ink">
              {doc.notes && (
                <span>
                  <strong className="font-semibold text-muted">Note:</strong> {doc.notes}
                </span>
              )}
            </div>
            {invoices.length > 0 && (
              <Link
                href={`/purchase/invoices/view?id=${invoices[0].id}`}
                className="inline-flex items-center gap-1.5 rounded-full border border-copper/35 bg-copper/10 px-3 py-1 text-xs font-semibold text-copper-dark hover:bg-copper/20"
              >
                <FileText className="size-3.5" />
                Billed on {invoices.map((i) => i.supplierInvoiceNumber || i.number).join(", ")}
              </Link>
            )}
          </div>
        )}
      </Card>

      <ConfirmDialog confirmation={confirmation} onClose={() => setConfirmation(null)} />
    </div>
  );
}

/** Accepted is never typed: it is what was received less what was rejected. */
type Line = { id?: string; received: string; rejected: string; warehouseId: string; locationId: string; batchNumber: string; condition: string; remarks: string };

const acceptedOf = (line: Line) => qty((Number(line.received) || 0) - (Number(line.rejected) || 0));

function Editor({
  masters,
  data,
  existing,
  orderId: initialOrder,
  modal = false,
  onCancel,
  onSaved,
}: Erp & {
  existing?: Grn;
  orderId?: string;
  modal?: boolean;
  onCancel?: () => void;
  onSaved: () => void;
}) {
  const router = useRouter();
  const receivable = receivableOrders(data);
  const [head, setHead] = useState(() => ({
    date: existing?.date ?? toBusinessDate(new Date()),
    orderId: existing?.orderId ?? initialOrder ?? (receivable.length === 1 ? receivable[0].id : ""),
    receivedById: existing?.receivedById ?? defaultReceiver(masters),
    attachment: existing?.attachment ?? "",
    notes: existing?.notes ?? "",
  }));
  const received = receivedByOrderLine(data, existing?.id);
  const outstandingFor = (orderObj: typeof data.orders[number] | undefined) => {
    if (!orderObj) return {};
    return Object.fromEntries(
      orderObj.lines
        .map((l) => [l.id, Math.max(qty(l.quantity - (received.get(l.id)?.received ?? 0)), 0)] as const)
        .filter(([, out]) => out > 0)
        .map(([id, out]) => [id, { received: String(out), rejected: "" }]),
    );
  };
  /** Pre-fills outstanding qty for quick one-click receiving. */
  const [edits, setEdits] = useState<Record<string, Partial<Line>>>(() => {
    if (existing) {
      return Object.fromEntries(
        existing.lines.map((l) => [l.orderLineId, { ...l, received: String(l.received), rejected: String(l.rejected) }]),
      );
    }
    const targetOrder = data.orders.find((o) => o.id === (initialOrder ?? (receivable.length === 1 ? receivable[0].id : "")));
    return outstandingFor(targetOrder);
  });
  const order = data.orders.find((o) => o.id === head.orderId);
  const set = (key: keyof typeof head) => (value: string) => {
    if (key === "orderId") {
      setHead((h) => ({ ...h, orderId: value }));
      setEdits(outstandingFor(data.orders.find((o) => o.id === value)));
      return;
    }
    setHead((h) => ({ ...h, [key]: value }));
  };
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
  const change = (orderLineId: string, patch: Partial<Line>) =>
    setEdits((all) => ({ ...all, [orderLineId]: { ...all[orderLineId], ...patch } }));
  const outstandingOf = (l: { id: string; quantity: number }) => Math.max(qty(l.quantity - (received.get(l.id)?.received ?? 0)), 0);
  const receiveAll = () =>
    setEdits((all) => ({
      ...all,
      ...Object.fromEntries(
        (order?.lines ?? []).filter((l) => outstandingOf(l) > 0).map((l) => [l.id, { ...all[l.id], received: String(outstandingOf(l)), rejected: "" }]),
      ),
    }));

  const confirmNow = async () => {
    const id = await run(
      (d, ctx) => {
        const lines = (order?.lines ?? []).map((l) => {
          const line = lineOf(l.id, l.materialId);
          const arrived = line.received.trim() ? Number(line.received) : 0;
          const rejected = line.rejected.trim() ? toNumber(line.rejected) : 0;
          return { ...line, orderLineId: l.id, received: arrived, rejected, accepted: qty(arrived - rejected) };
        });
        const saved = saveGrn(d, masters, { ...head, lines }, ctx, existing?.id);
        return confirmGrn(saved.data, masters, ctx, saved.id);
      },
      "Material received and stock updated",
    );
    if (id) {
      onSaved();
      if (!modal) router.push(`${BASE}/view?id=${id}`);
    }
  };

  const orderList = order && !receivable.some((o) => o.id === order.id) ? [order, ...receivable] : receivable;
  const handleCancel = () => (onCancel ? onCancel() : router.back());

  const content = (
    <div className="space-y-3">
      {/* Compact receipt details bar */}
      <div className={cn("grid gap-3 sm:grid-cols-2 lg:grid-cols-4", modal ? "rounded-xl border border-line/80 bg-canvas/55 p-3.5" : "rounded-2xl border border-line/90 bg-white/95 p-4 shadow-card")}>
        <SelectField
          label="Purchase order"
          required
          value={head.orderId}
          disabled={Boolean(existing)}
          onChange={set("orderId")}
          options={orderList.map((o) => ({ value: o.id, label: `${o.number} · ${o.supplierName}` }))}
          hint={orderList.length === 0 ? "No open order waiting for material." : undefined}
        />
        <TextField label="GRN date" required type="date" value={head.date} onChange={set("date")} />
        <SelectField
          label="Received by"
          required
          value={head.receivedById}
          onChange={set("receivedById")}
          options={options(masters.employees.filter((e) => e.status === "active"))}
        />
        <TextField label="Challan / LR No." value={head.attachment} onChange={set("attachment")} placeholder="Optional" />
      </div>

      {/* Compact materials receiving list */}
      {order && (
        <div className={cn("space-y-2", !modal && "rounded-2xl border border-line/90 bg-white/95 p-4 shadow-card")}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[13.5px] font-semibold text-charcoal">
                Materials <span className="font-normal text-muted">({order.supplierName})</span>
              </h2>
            </div>
            <Button variant="outline" size="sm" className="h-7 px-2.5 text-xs" onClick={receiveAll} disabled={order.lines.every((l) => outstandingOf(l) === 0)}>
              <PackageCheck className="size-3.5" /> Fill all remaining
            </Button>
          </div>

          <div className="space-y-2">
            {order.lines.map((l, i) => {
              const line = lineOf(l.id, l.materialId);
              const before = received.get(l.id)?.received ?? 0;
              const outstanding = outstandingOf(l);
              const places = masters.warehouses.find((w) => w.id === line.warehouseId)?.locations?.filter((p) => p.active) ?? [];
              const rejected = Number(line.rejected) > 0;
              const accepted = acceptedOf(line);
              const n = i + 1;
              return (
                <fieldset
                  key={l.id}
                  disabled={outstanding === 0 && !line.received}
                  className="rounded-xl border border-line bg-white px-3 py-2.5 disabled:opacity-55"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                    <p className="text-[13px] font-semibold text-charcoal">
                      {l.materialName}{" "}
                      <span className="font-mono text-[11px] font-normal text-muted">{l.materialCode}</span>
                    </p>
                    <p className="text-[11px] text-muted tabular-nums">
                      Ord {num(l.quantity)} · Prev {num(before)} ·{" "}
                      <strong className="text-copper-dark">
                        Rem {num(outstanding)} {l.unit}
                      </strong>
                    </p>
                  </div>

                  <div className="mt-2 grid items-end gap-2 sm:grid-cols-3 lg:grid-cols-[100px_90px_84px_minmax(0,1fr)]">
                    <label className="text-[11px] font-medium text-muted">
                      Received <RequiredMark />
                      <Cell label={`Received now, row ${n}`} value={line.received} onChange={(v) => change(l.id, { received: v })} />
                    </label>
                    <label className="text-[11px] font-medium text-muted">
                      Rejected
                      <Cell label={`Rejected, row ${n}`} value={line.rejected} onChange={(v) => change(l.id, { rejected: v })} />
                    </label>
                    <div className="text-[11px] font-medium text-muted">
                      Accepted
                      <p
                        data-accepted={n}
                        className={cn(
                          "flex h-8 items-center justify-end rounded-lg border border-line bg-canvas px-2.5 text-[13px] font-semibold tabular-nums",
                          accepted < 0 ? "text-critical-dark" : accepted > 0 ? "text-[#047857]" : "text-muted",
                        )}
                      >
                        {line.received.trim() ? `${num(accepted)}` : "—"}
                      </p>
                    </div>
                    <details className="self-end pb-1">
                      <summary className="cursor-pointer truncate text-[11.5px] font-semibold text-copper-dark">
                        {placeName(masters, line.warehouseId, line.locationId)} · Batch: {line.batchNumber.trim() || "auto"}
                      </summary>
                      <div className="mt-2 grid gap-2 sm:grid-cols-3">
                        <label className="text-[11px] text-muted">
                          Warehouse
                          <Select
                            label={`Warehouse, row ${n}`}
                            className="h-8 w-full"
                            value={line.warehouseId}
                            options={options(masters.warehouses.filter((w) => w.status === "active"))}
                            onValueChange={(v) => change(l.id, { warehouseId: v, locationId: firstLocation(masters, v) })}
                          />
                        </label>
                        <label className="text-[11px] text-muted">
                          Location
                          <Select label={`Storage location, row ${n}`} className="h-8 w-full" value={line.locationId} options={options(places)} onValueChange={(v) => change(l.id, { locationId: v })} />
                        </label>
                        <label className="text-[11px] text-muted">
                          Batch / lot
                          <Input aria-label={`Batch number, row ${n}`} className="h-8" placeholder="Auto" value={line.batchNumber} onChange={(e) => change(l.id, { batchNumber: e.target.value })} />
                        </label>
                      </div>
                    </details>
                  </div>

                  {rejected && (
                    <div className="mt-2 grid gap-2 border-t border-line/70 pt-2 sm:grid-cols-3">
                      <label className="text-[11px] text-muted">
                        Condition
                        <Select label={`Condition, row ${n}`} className="h-8 w-full" value={line.condition} options={CONDITIONS.map((c) => ({ value: c, label: c }))} onValueChange={(v) => change(l.id, { condition: v })} />
                      </label>
                      <label className="text-[11px] text-muted sm:col-span-2">
                        Rejection remarks <RequiredMark />
                        <Input aria-label={`Inspection remarks, row ${n}`} className="h-8" value={line.remarks} onChange={(e) => change(l.id, { remarks: e.target.value })} />
                      </label>
                    </div>
                  )}
                </fieldset>
              );
            })}
          </div>
        </div>
      )}

      <TextField label="Notes (optional)" value={head.notes} onChange={set("notes")} placeholder="Any delivery note or discrepancy" />
    </div>
  );

  const footer = (
    <div
      className={cn(
        "flex flex-wrap items-center justify-end gap-2",
        modal ? "border-t border-line bg-canvas/70 px-5 py-3" : "pt-1",
      )}
    >
      <Button variant="outline" onClick={handleCancel}>
        Cancel
      </Button>
      <Button onClick={() => void confirmNow()} disabled={!order}>
        <PackageCheck /> Confirm &amp; Receive Stock
      </Button>
    </div>
  );

  if (modal) {
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="flex-1 overflow-y-auto px-5 py-3.5">{content}</div>
        {footer}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader
        icon={PackageCheck}
        eyebrow="Goods Receipt Note"
        title={existing ? `Edit ${existing.number}` : "Receive Material (GRN)"}
        description="Verify received quantities and confirm to post directly into stock."
      />
      {content}
      {footer}
    </div>
  );
}

/** Compact modal window for receiving material against a purchase order without leaving the page. */
export function ReceiveGrnModal({
  masters,
  data,
  open,
  orderId,
  onClose,
}: Erp & {
  open: boolean;
  orderId?: string;
  onClose: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      {open && (
        <DialogContent
          className="flex max-h-[calc(100vh-2rem)] w-[calc(100%-2rem)] max-w-3xl flex-col overflow-hidden p-0"
          onInteractOutside={(event) => event.preventDefault()}
        >
          <header className="relative flex items-start gap-3 border-b border-line bg-white px-5 py-3.5 pr-12">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-linear-to-r from-copper via-copper-light to-steel"
            />
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-linear-to-br from-graphite to-charcoal text-copper-light shadow-[0_6px_14px_-6px_rgb(19_29_38_/_0.5)]">
              <PackageCheck className="size-4.5" />
            </span>
            <div className="min-w-0">
              <p className="eyebrow text-copper-dark">Goods Receipt (GRN)</p>
              <DialogTitle className="text-base font-semibold tracking-tight text-charcoal">
                Receive Material
              </DialogTitle>
              <DialogDescription className="text-xs text-muted">
                Quantities are pre-filled. Confirm to update stock immediately.
              </DialogDescription>
            </div>
          </header>

          <Editor
            masters={masters}
            data={data}
            orderId={orderId}
            modal
            onCancel={onClose}
            onSaved={onClose}
          />
        </DialogContent>
      )}
    </Dialog>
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
