"use client";

/* Central Material Requests handling queue — visible ONLY to Purchase Managers & Owner. */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  Check,
  CheckCircle2,
  ClipboardList,
  ExternalLink,
  Search,
  ShieldAlert,
  ShoppingCart,
  X,
} from "lucide-react";
import { usePermissions } from "@/auth/use-permissions";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input, Textarea } from "@/components/ui/input";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { qty } from "@/operations/core";
import {
  allocateRequestStock,
  decideMaterialRequest,
  requestFulfilment,
  type RequestWorkflowStatus,
} from "@/operations/purchase";
import { requestShortage } from "@/operations/manufacturing";
import { stockRows } from "@/operations/stock";
import { run } from "@/operations/store";
import type { Requisition } from "@/types/operations";
import { nameIn, num, StatusPill, type Erp } from "./kit";

type FilterStatus = "all" | RequestWorkflowStatus;

const FILTERS: { id: FilterStatus; label: string }[] = [
  { id: "all", label: "All" },
  { id: "pending", label: "Pending" },
  { id: "accepted", label: "Accepted" },
  { id: "partially_fulfilled", label: "Partially Fulfilled" },
  { id: "fulfilled", label: "Fulfilled" },
  { id: "rejected", label: "Rejected" },
];

export function MaterialRequestsQueue({ erp }: { erp: Erp }) {
  const { data, masters } = erp;
  const { can, user } = usePermissions();
  const router = useRouter();

  const [filter, setFilter] = useState<FilterStatus>("all");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [handlerRemarks, setHandlerRemarks] = useState("");
  const [stockDraft, setStockDraft] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const stockMap = useMemo(
    () => new Map(stockRows(data, masters).map((r) => [r.material.id, r])),
    [data, masters],
  );

  // Guard: central request queue is strictly restricted to Purchase Manager / Owner.
  const canHandle = can("purchase.requisition", "approve");

  const enriched = useMemo(() => {
    return data.requisitions
      .filter((r) => r.status !== "draft")
      .toSorted((a, b) => {
        const ai = a.status === "submitted" ? 0 : 1;
        const bi = b.status === "submitted" ? 0 : 1;
        if (ai !== bi) return ai - bi;
        return b.createdAt.localeCompare(a.createdAt);
      })
      .map((req) => {
        const info = requestFulfilment(data, req);
        const primaryLine = req.lines[0];
        const availableSum = req.lines.reduce((acc, l) => {
          const factor = l.factor || 1;
          const availStock = stockMap.get(l.materialId)?.available ?? 0;
          return qty(acc + availStock / factor);
        }, 0);
        const shortageSum = qty(
          req.lines.reduce((acc, l) => {
            return acc + requestShortage(data, req, l, stockMap.get(l.materialId)?.available ?? 0);
          }, 0),
        );
        const deptName = nameIn(masters.categories, req.departmentId);
        const requestedBy = req.requesterName || nameIn(masters.employees, req.requestedById);
        return { req, info, primaryLine, availableSum, shortageSum, deptName, requestedBy };
      });
  }, [data, masters.categories, masters.employees, stockMap]);

  if (!canHandle) {
    return (
      <Card className="p-8 text-center">
        <span className="mx-auto grid size-10 place-items-center rounded-full bg-amber/15 text-[#945200]">
          <ShieldAlert className="size-5" />
        </span>
        <p className="mt-3 text-sm font-semibold text-charcoal">Access restricted</p>
        <p className="mt-1 text-xs text-muted">
          Only the Purchase Manager and Owner can review the central material request queue.
        </p>
      </Card>
    );
  }

  const term = query.trim().toLowerCase();
  const visible = enriched.filter((row) => {
    if (filter !== "all" && row.info.status !== filter) return false;
    if (!term) return true;
    return [
      row.req.number,
      row.requestedBy,
      row.deptName,
      row.req.workOrderNumber ?? "",
      ...row.req.lines.map((l) => `${l.materialName} ${l.materialCode}`),
    ]
      .join(" ")
      .toLowerCase()
      .includes(term);
  });

  const countFor = (id: FilterStatus) =>
    id === "all" ? enriched.length : enriched.filter((r) => r.info.status === id).length;

  const selected = selectedId ? enriched.find((r) => r.req.id === selectedId) : undefined;

  const openReview = (req: Requisition) => {
    setSelectedId(req.id);
    setHandlerRemarks(req.handlerRemarks ?? "");
    const initial: Record<string, string> = {};
    req.lines.forEach((l) => {
      initial[l.id] = req.stockFulfilledQty?.[l.id] ? String(req.stockFulfilledQty[l.id]) : "";
    });
    setStockDraft(initial);
  };

  const handleDecision = async (approve: boolean, stockOnly = false) => {
    if (!selected) return;
    setBusy(true);
    const stockAlloc: Record<string, number> = {};
    if (approve && stockOnly) {
      selected.req.lines.forEach((l) => {
        stockAlloc[l.id] = l.quantity;
      });
    }
    const ok = await run(
      (d, ctx) =>
        decideMaterialRequest(d, ctx, selected.req.id, {
          approve,
          remarks: handlerRemarks,
          stockAccepted: stockOnly,
          stockFulfilledQty: stockOnly ? stockAlloc : undefined,
          byName: user?.displayName,
        }),
      approve
        ? stockOnly
          ? `${selected.req.number} accepted from available stock`
          : `${selected.req.number} accepted`
        : `${selected.req.number} rejected`,
    );
    setBusy(false);
    if (ok && !approve) setSelectedId(null);
  };

  const saveAllocation = async () => {
    if (!selected) return;
    setBusy(true);
    const parsed: Record<string, number> = {};
    selected.req.lines.forEach((l) => {
      const v = Number(stockDraft[l.id] ?? 0);
      if (Number.isFinite(v) && v > 0) parsed[l.id] = v;
    });
    await run(
      (d, ctx) => allocateRequestStock(d, ctx, selected.req.id, parsed, handlerRemarks),
      `${selected.req.number} stock allocation updated`,
    );
    setBusy(false);
  };

  return (
    <div className="space-y-4">
      {/* Toolbar: status chips + search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter material requests">
          {FILTERS.map((f) => {
            const active = filter === f.id;
            const count = countFor(f.id);
            return (
              <button
                key={f.id}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(f.id)}
                className={cn(
                  "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-all",
                  active
                    ? "border-graphite bg-linear-to-b from-graphite to-charcoal text-white shadow-xs"
                    : "border-line bg-white text-steel hover:border-copper-light hover:text-charcoal",
                )}
              >
                <span>{f.label}</span>
                <span
                  className={cn(
                    "rounded-full px-1.5 py-px text-[10px] tabular-nums",
                    active ? "bg-white/20 text-white" : "bg-canvas text-muted",
                  )}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-2.5 top-2 size-4 text-muted" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search request, user, material…"
            className="h-8 bg-white pl-8 text-xs"
          />
        </div>
      </div>

      {/* Request Queue Table */}
      <Card className="overflow-hidden border-line/90 bg-white shadow-card">
        {visible.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <span className="mx-auto grid size-10 place-items-center rounded-xl bg-canvas text-muted">
              <ClipboardList className="size-5" />
            </span>
            <p className="mt-2.5 text-sm font-semibold text-charcoal">No material requests found</p>
            <p className="mt-0.5 text-xs text-muted">
              {filter === "all"
                ? "Requests submitted by Production or other staff will appear here."
                : "No requests match the selected status filter."}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[12.5px]">
              <thead>
                <tr className="border-b border-line bg-canvas/75 text-[10px] font-bold uppercase tracking-wider text-muted">
                  <th className="px-4 py-2.5 text-left">Request No.</th>
                  <th className="px-3 py-2.5 text-left">Requested By</th>
                  <th className="px-3 py-2.5 text-left">Department</th>
                  <th className="px-3 py-2.5 text-left">Material</th>
                  <th className="px-3 py-2.5 text-right">Required</th>
                  <th className="px-3 py-2.5 text-right">Available</th>
                  <th className="px-3 py-2.5 text-right">Shortage</th>
                  <th className="px-3 py-2.5 text-left">Required Date</th>
                  <th className="px-3 py-2.5 text-left">Status</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/65">
                {visible.map((row) => {
                  const singleUnit =
                    new Set(row.req.lines.map((l) => l.unit)).size === 1 ? row.primaryLine?.unit ?? "" : "";
                  const canConvert =
                    (row.info.status === "accepted" || row.info.status === "partially_fulfilled") &&
                    row.info.remainingToOrder > 0;
                  return (
                    <tr
                      key={row.req.id}
                      onClick={() => openReview(row.req)}
                      className="cursor-pointer bg-white transition-colors hover:bg-[#f5f8fb]"
                    >
                      <td className="whitespace-nowrap px-4 py-3">
                        <span className="inline-flex rounded-md bg-canvas px-2 py-0.5 font-mono text-[11.5px] font-bold text-charcoal ring-1 ring-line/80">
                          {row.req.number}
                        </span>
                        {row.req.workOrderNumber && (
                          <span className="mt-0.5 block font-mono text-[10px] text-copper-dark">
                            {row.req.workOrderNumber}
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3">
                        <p className="font-semibold text-charcoal">{row.requestedBy}</p>
                        {row.req.requesterRole && (
                          <p className="text-[10.5px] text-muted">{row.req.requesterRole}</p>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-steel">{row.deptName}</td>
                      <td className="min-w-44 px-3 py-3">
                        <p className="font-medium text-charcoal">
                          {row.primaryLine?.materialName}
                          {row.req.lines.length > 1 && (
                            <span className="ml-1.5 rounded bg-canvas px-1.5 py-0.5 text-[10px] text-muted">
                              +{row.req.lines.length - 1} more
                            </span>
                          )}
                        </p>
                        {row.info.linkedOrders.length > 0 && (
                          <p className="mt-0.5 font-mono text-[10.5px] text-copper-dark">
                            PO: {row.info.linkedOrders.map((o) => o.number).join(", ")}
                          </p>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-right font-semibold tabular-nums text-charcoal">
                        {num(row.info.totalReq)} {singleUnit}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums text-steel">
                        {num(row.availableSum)} {singleUnit}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-right font-semibold tabular-nums">
                        {row.shortageSum > 0 ? (
                          <span className="text-critical-dark">
                            {num(row.shortageSum)} {singleUnit}
                          </span>
                        ) : (
                          <span className="text-[#047857]">Covered</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-muted">{formatDate(row.req.requiredDate)}</td>
                      <td className="whitespace-nowrap px-3 py-3">
                        <StatusPill status={row.info.status} />
                      </td>
                      <td
                        className="whitespace-nowrap px-4 py-3 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1.5">
                          {row.info.status === "pending" && (
                            <Button size="sm" className="h-7 px-2.5 text-xs" onClick={() => openReview(row.req)}>
                              Review
                            </Button>
                          )}
                          {canConvert && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 gap-1 border-copper/40 px-2.5 text-xs text-copper-dark hover:bg-copper/10"
                              onClick={() =>
                                router.push(`/purchase/orders/new?requisition=${row.req.id}&shortage=1`)
                              }
                            >
                              <ShoppingCart className="size-3.5" /> Create PO
                            </Button>
                          )}
                          {row.info.status !== "pending" && !canConvert && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 px-2 text-xs text-steel"
                              onClick={() => openReview(row.req)}
                            >
                              Details
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Request Review & Action Modal */}
      {selected && (
        <Dialog open onOpenChange={(open) => !open && setSelectedId(null)}>
          <DialogContent className="flex max-h-[90vh] w-[calc(100%-2rem)] max-w-2xl flex-col overflow-hidden rounded-2xl border border-line bg-white p-0 shadow-2xl">
            <div className="relative border-b border-line bg-canvas/60 px-5 py-4 pr-12">
              <span className="absolute inset-x-0 top-0 h-[3px] bg-linear-to-r from-charcoal via-steel to-copper" />
              <div className="flex flex-wrap items-center gap-2">
                <DialogTitle className="font-mono text-lg font-bold text-charcoal">{selected.req.number}</DialogTitle>
                <StatusPill status={selected.info.status} />
              </div>
              <DialogDescription className="mt-0.5 text-xs text-muted">
                Requested by <strong className="text-charcoal">{selected.requestedBy}</strong> · {selected.deptName} · Required by{" "}
                {formatDate(selected.req.requiredDate)}
              </DialogDescription>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 text-xs">
              {/* Linked Work Order / Notice */}
              {selected.req.workOrderId && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-canvas/45 px-3.5 py-2.5">
                  <span className="text-steel">
                    Linked Work Order:{" "}
                    <strong className="font-mono text-charcoal">{selected.req.workOrderNumber}</strong>
                  </span>
                  <Button asChild variant="outline" size="sm" className="h-7 gap-1 px-2.5 text-xs">
                    <Link href={`/manufacturing/work-orders/view?id=${selected.req.workOrderId}&tab=materials`}>
                      View Work Order <ExternalLink className="size-3" />
                    </Link>
                  </Button>
                </div>
              )}

              {/* Material lines & stock check */}
              <div className="overflow-hidden rounded-xl border border-line">
                <table className="w-full text-xs">
                  <thead className="border-b border-line bg-canvas/70 text-[10px] font-bold uppercase text-muted">
                    <tr>
                      <th className="px-3 py-2 text-left">Material</th>
                      <th className="px-2.5 py-2 text-right">Req.</th>
                      <th className="px-2.5 py-2 text-right">Stock</th>
                      <th className="px-2.5 py-2 text-right">Shortage</th>
                      {selected.req.status === "approved" && (
                        <th className="w-28 px-2.5 py-2 text-right">From Stock</th>
                      )}
                      <th className="px-2.5 py-2 text-right">Ordered</th>
                      <th className="px-3 py-2 text-right">Received</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line/65">
                    {selected.info.lines.map((item) => {
                      const factor = item.line.factor || 1;
                      const avail = qty((stockMap.get(item.line.materialId)?.available ?? 0) / factor);
                      const short = requestShortage(data, selected.req, item.line, stockMap.get(item.line.materialId)?.available ?? 0);
                      return (
                        <tr key={item.line.id}>
                          <td className="px-3 py-2.5">
                            <p className="font-semibold text-charcoal">{item.line.materialName}</p>
                            <p className="font-mono text-[10.5px] text-muted">{item.line.materialCode}</p>
                            {item.line.reason && <p className="mt-0.5 text-[10.5px] text-steel">{item.line.reason}</p>}
                          </td>
                          <td className="px-2.5 py-2.5 text-right font-semibold tabular-nums">
                            {num(item.line.quantity)} {item.line.unit}
                          </td>
                          <td className="px-2.5 py-2.5 text-right tabular-nums text-steel">{num(avail)}</td>
                          <td className="px-2.5 py-2.5 text-right font-semibold tabular-nums">
                            {short > 0 ? (
                              <span className="text-critical-dark">{num(short)}</span>
                            ) : (
                              <span className="text-[#047857]">0</span>
                            )}
                          </td>
                          {selected.req.status === "approved" && (
                            <td className="px-2.5 py-2.5 text-right">
                              <Input
                                aria-label={`Stock allocation for ${item.line.materialName}`}
                                value={stockDraft[item.line.id] ?? ""}
                                onChange={(e) =>
                                  setStockDraft((s) => ({ ...s, [item.line.id]: e.target.value }))
                                }
                                placeholder="0"
                                className="ml-auto h-7 w-20 px-2 text-right text-xs tabular-nums"
                              />
                            </td>
                          )}
                          <td className="px-2.5 py-2.5 text-right tabular-nums text-charcoal">{num(item.orderedQty)}</td>
                          <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-[#047857]">
                            {num(item.receivedQty)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {selected.shortageSum === 0 && selected.info.status === "pending" && (
                <div className="flex items-center gap-2 rounded-xl border border-success/35 bg-success/10 px-3.5 py-2.5 text-xs font-medium text-[#047857]">
                  <CheckCircle2 className="size-4 shrink-0" />
                  Current stock already covers the full request. You can accept from stock without creating a PO.
                </div>
              )}

              {selected.req.remarks && (
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted">Requester Remarks</p>
                  <p className="mt-0.5 text-steel">{selected.req.remarks}</p>
                </div>
              )}

              {/* Linked POs */}
              {selected.info.linkedOrders.length > 0 && (
                <div>
                  <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-muted">
                    Linked Purchase Orders
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {selected.info.linkedOrders.map((o) => (
                      <Link
                        key={o.id}
                        href={`/purchase/orders/view?id=${o.id}`}
                        className="inline-flex items-center gap-2 rounded-lg border border-line bg-canvas/50 px-3 py-1.5 text-xs font-semibold text-charcoal hover:border-copper/45 hover:text-copper-dark"
                      >
                        <span className="font-mono">{o.number}</span>
                        <span className="text-muted">· {o.supplierName}</span>
                        <StatusPill status={o.status} />
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              {/* Handler Remarks */}
              {(selected.info.status === "pending" || selected.req.status === "approved") && (
                <div>
                  <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-muted">
                    Handler Remarks (optional)
                  </label>
                  <Textarea
                    rows={2}
                    value={handlerRemarks}
                    onChange={(e) => setHandlerRemarks(e.target.value)}
                    placeholder="Stock availability note, expected supplier date, rejection reason…"
                  />
                </div>
              )}
            </div>

            {/* Footer actions */}
            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line bg-canvas/60 px-5 py-3">
              <Button variant="ghost" className="mr-auto" onClick={() => setSelectedId(null)}>
                Close
              </Button>

              {selected.info.status === "pending" && (
                <>
                  <Button
                    variant="outline"
                    disabled={busy}
                    className="gap-1 border-critical/35 text-critical-dark hover:bg-critical/10"
                    onClick={() => void handleDecision(false)}
                  >
                    <X className="size-3.5" /> Reject
                  </Button>
                  {selected.shortageSum === 0 && (
                    <Button
                      variant="outline"
                      disabled={busy}
                      className="gap-1 border-success/40 bg-success/10 text-[#047857] hover:bg-success/20"
                      onClick={() => void handleDecision(true, true)}
                    >
                      <CheckCircle2 className="size-3.5" /> Accept from Stock
                    </Button>
                  )}
                  <Button variant="success" disabled={busy} className="gap-1" onClick={() => void handleDecision(true, false)}>
                    <Check className="size-3.5" /> Accept Request
                  </Button>
                </>
              )}

              {selected.req.status === "approved" && (
                <>
                  <Button variant="outline" disabled={busy} onClick={() => void saveAllocation()}>
                    Save Stock Allocation
                  </Button>
                  {selected.info.remainingToOrder > 0 && (
                    <Button
                      className="gap-1.5 shadow-copper"
                      onClick={() => {
                        setSelectedId(null);
                        router.push(`/purchase/orders/new?requisition=${selected.req.id}&shortage=1`);
                      }}
                    >
                      <ShoppingCart className="size-4" /> Convert to Purchase Order
                    </Button>
                  )}
                </>
              )}
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
