"use client";

/* Compact "My Material Requests" section — shows ONLY requests submitted by the active signed-in user. */
import { useMemo, useState } from "react";
import { Ban, ClipboardList, Eye, Plus } from "lucide-react";
import { usePermissions } from "@/auth/use-permissions";
import { ConfirmDialog, type Confirmation } from "@/components/masters/confirm-dialog";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { formatDate } from "@/lib/format";
import { cancelMaterialRequest, requestFulfilment } from "@/operations/purchase";
import { run } from "@/operations/store";
import type { Requisition } from "@/types/operations";
import { num as fmtNum, StatusPill, type Erp } from "./kit";

const requestSummary = (r: Requisition) =>
  r.lines.map((l) => `${l.materialName} (${fmtNum(l.quantity)} ${l.unit})`).join(", ");

export function MyMaterialRequestsSection({
  erp,
  onRequestNew,
  className,
}: {
  erp: Erp;
  onRequestNew?: () => void;
  className?: string;
}) {
  const { user, can } = usePermissions();
  const { data, masters } = erp;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [confirmCancel, setConfirmCancel] = useState<Confirmation | null>(null);

  // Strictly filter to requests submitted by the currently active user profile.
  const myRequests = useMemo(() => {
    if (!user) return [];
    return data.requisitions
      .filter((r) => r.requesterUserId === user.id)
      .toSorted((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [data.requisitions, user]);

  const selected = selectedId ? myRequests.find((r) => r.id === selectedId) : undefined;
  const selectedInfo = selected ? requestFulfilment(data, selected) : null;
  const canManageAll = can("purchase.requisition", "approve");

  return (
    <>
      <SectionCard
        className={className}
        title="My Material Requests"
        description="Requests you have submitted and their current status."
        icon={ClipboardList}
        action={
          onRequestNew ? (
            <Button variant="outline" size="sm" onClick={onRequestNew}>
              <Plus className="size-3.5" /> Request Material
            </Button>
          ) : undefined
        }
      >
        {myRequests.length === 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs text-muted">
            <p>You haven&apos;t submitted any material requests yet.</p>
            {onRequestNew && (
              <Button variant="outline" size="sm" onClick={onRequestNew}>
                <Plus className="size-3.5" /> Request Material
              </Button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[12.5px]">
              <thead>
                <tr className="border-b border-line bg-canvas/65 text-[10px] font-bold uppercase tracking-wider text-muted">
                  <th className="px-3 py-2 text-left">Request No.</th>
                  <th className="px-3 py-2 text-left">Material</th>
                  <th className="px-3 py-2 text-right">Requested</th>
                  <th className="px-3 py-2 text-right">Fulfilled</th>
                  <th className="px-3 py-2 text-left">Date</th>
                  <th className="px-3 py-2 text-left">Purchase Order</th>
                  <th className="px-3 py-2 text-left">Status</th>
                  <th className="px-3 py-2 text-right" />
                </tr>
              </thead>
              <tbody className="divide-y divide-line/65">
                {myRequests.slice(0, 10).map((req) => {
                  const info = requestFulfilment(data, req);
                  const singleUnit = new Set(req.lines.map((l) => l.unit)).size === 1 ? req.lines[0]?.unit ?? "" : "";
                  return (
                    <tr
                      key={req.id}
                      onClick={() => setSelectedId(req.id)}
                      className="cursor-pointer transition-colors hover:bg-[#f5f8fb]"
                    >
                      <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[11.5px] font-bold text-charcoal">
                        {req.number}
                      </td>
                      <td className="max-w-56 truncate px-3 py-2.5 font-medium text-charcoal">
                        {requestSummary(req)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums text-charcoal">
                        {fmtNum(info.totalReq)} {singleUnit}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums text-[#2b684d]">
                        {fmtNum(info.totalFulfilled)} {singleUnit}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-muted">{formatDate(req.date)}</td>
                      <td className="whitespace-nowrap px-3 py-2.5">
                        {info.linkedOrders.length > 0 ? (
                          <span className="font-mono text-[11px] font-semibold text-copper-dark">
                            {info.linkedOrders.map((o) => o.number).join(", ")}
                          </span>
                        ) : (
                          <span className="text-muted">—</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5">
                        <StatusPill status={info.status} />
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-7 text-steel"
                          aria-label={`View ${req.number}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedId(req.id);
                          }}
                        >
                          <Eye className="size-3.5" />
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      {/* Read-only details modal for the requester */}
      {selected && selectedInfo && (
        <Dialog open onOpenChange={(open) => !open && setSelectedId(null)}>
          <DialogContent className="flex max-h-[88vh] w-[calc(100%-2rem)] max-w-lg flex-col overflow-hidden rounded-2xl border border-line bg-white p-0 shadow-2xl">
            <div className="relative border-b border-line bg-canvas/60 px-5 py-4 pr-12">
              <span className="absolute inset-x-0 top-0 h-[3px] bg-linear-to-r from-charcoal via-steel to-copper" />
              <div className="flex items-center gap-2">
                <DialogTitle className="font-mono text-base font-bold text-charcoal">{selected.number}</DialogTitle>
                <StatusPill status={selectedInfo.status} />
              </div>
              <DialogDescription className="mt-0.5 text-xs text-muted">
                Submitted on {formatDate(selected.date)} · Required by {formatDate(selected.requiredDate)}
              </DialogDescription>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 text-xs">
              <dl className="grid grid-cols-2 gap-3 rounded-xl bg-canvas/45 p-3">
                <div>
                  <dt className="text-[10px] font-bold uppercase tracking-wider text-muted">Department</dt>
                  <dd className="mt-0.5 font-semibold text-charcoal">
                    {masters.categories.find((c) => c.id === selected.departmentId)?.name ?? "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] font-bold uppercase tracking-wider text-muted">Assigned To</dt>
                  <dd className="mt-0.5 font-semibold text-charcoal">{selected.assignedToRole ?? "Purchase & Stores"}</dd>
                </div>
                {selected.workOrderNumber && (
                  <div>
                    <dt className="text-[10px] font-bold uppercase tracking-wider text-muted">Work Order</dt>
                    <dd className="mt-0.5 font-mono font-semibold text-copper-dark">{selected.workOrderNumber}</dd>
                  </div>
                )}
                {selectedInfo.linkedOrders.length > 0 && (
                  <div>
                    <dt className="text-[10px] font-bold uppercase tracking-wider text-muted">Linked PO</dt>
                    <dd className="mt-0.5 font-mono font-semibold text-charcoal">
                      {selectedInfo.linkedOrders.map((o) => o.number).join(", ")}
                    </dd>
                  </div>
                )}
              </dl>

              <div className="overflow-hidden rounded-xl border border-line">
                <table className="w-full text-xs">
                  <thead className="border-b border-line bg-canvas/65 text-[10px] font-bold uppercase text-muted">
                    <tr>
                      <th className="px-3 py-2 text-left">Material</th>
                      <th className="px-3 py-2 text-right">Requested</th>
                      <th className="px-3 py-2 text-right">Fulfilled</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line/65">
                    {selectedInfo.lines.map((item) => (
                      <tr key={item.line.id}>
                        <td className="px-3 py-2">
                          <p className="font-semibold text-charcoal">{item.line.materialName}</p>
                          <p className="font-mono text-[10.5px] text-muted">{item.line.materialCode}</p>
                        </td>
                        <td className="px-3 py-2 text-right font-semibold tabular-nums">
                          {fmtNum(item.line.quantity)} {item.line.unit}
                        </td>
                        <td className="px-3 py-2 text-right font-semibold tabular-nums text-[#2b684d]">
                          {fmtNum(item.fulfilledQty)} {item.line.unit}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {selected.remarks && (
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted">Your Remarks</p>
                  <p className="mt-0.5 text-steel">{selected.remarks}</p>
                </div>
              )}

              {selected.handlerRemarks && (
                <div className="rounded-xl border border-line bg-canvas/45 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted">Purchase Team Remarks</p>
                  <p className="mt-0.5 font-medium text-charcoal">{selected.handlerRemarks}</p>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-line bg-canvas/60 px-5 py-3">
              {(selected.status === "draft" || selected.status === "submitted") && (
                <Button
                  variant="outline"
                  size="sm"
                  className="mr-auto border-critical/35 text-critical-dark hover:bg-critical/10"
                  onClick={() =>
                    setConfirmCancel({
                      title: `Cancel ${selected.number}?`,
                      message: "This request will be withdrawn from the Purchase queue. Stock is unaffected.",
                      confirmLabel: "Cancel request",
                      onConfirm: async () => {
                        if (!user) return;
                        const res = await run(
                          (d, ctx) => cancelMaterialRequest(d, ctx, selected.id, user.id, canManageAll),
                          `${selected.number} cancelled`,
                        );
                        if (res) setSelectedId(null);
                      },
                    })
                  }
                >
                  <Ban className="size-3.5" /> Cancel Request
                </Button>
              )}
              <Button variant="outline" size="sm" onClick={() => setSelectedId(null)}>
                Close
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}

      <ConfirmDialog confirmation={confirmCancel} onClose={() => setConfirmCancel(null)} />
    </>
  );
}
