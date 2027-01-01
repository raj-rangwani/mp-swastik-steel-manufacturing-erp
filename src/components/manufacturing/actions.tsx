"use client";

/*
 * The shop-floor actions, used from the work order page and the production
 * board: issue and return material, start, update, hold and complete.
 */
import { useState } from "react";
import { AlertTriangle, Check, CheckCheck, ChevronDown, Minus, PackageMinus, Pause, PencilLine, Play, Plus, RotateCcw } from "lucide-react";
import { ConfirmDialog, type Confirmation } from "@/components/masters/confirm-dialog";
import { Cell, FormGrid, num, options, placeName, SelectField, TextField, toNumber, type Erp } from "@/components/ops/kit";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { approvers, qty } from "@/operations/core";
import {
  completeOperation,
  currentIndex,
  issuableStock,
  issueMaterials,
  materialPosition,
  operationAction,
  pendingAt,
  recordProgress,
  released,
  returnable,
  returnMaterials,
  isClosed,
} from "@/operations/manufacturing";
import { defaultReceiver } from "@/operations/purchase";
import { run } from "@/operations/store";
import type { WorkOrder, WorkOrderOperation } from "@/types/manufacturing";
import type { MasterData } from "@/types/masters";
import { Drawer } from "./common";

const NONE = "__none";
const AUTO = "__auto";

const activeEmployees = (masters: MasterData) => masters.employees.filter((e) => e.status === "active");

/** Who usually runs an operation: a supervisor or operator of its department. */
export function defaultWorker(masters: MasterData, op: WorkOrderOperation) {
  const team = activeEmployees(masters).filter((e) => e.departmentId === op.departmentId);
  const lead = team.find((e) => e.employeeType === "Supervisor") ?? team.find((e) => e.employeeType === "Machine Operator") ?? team[0];
  return op.workerId || lead?.id || "";
}

/* ====================== Issue materials ====================== */

export function IssueDrawer({ erp: { data, masters }, order, onClose }: { erp: Erp; order: WorkOrder; onClose: () => void }) {
  // During rework nothing is still required, but any material may be needed again.
  const rework = order.operations.length > 0 && currentIndex(order) === -1;
  const position = materialPosition(data, order).filter((m) => rework || m.remaining > 0);
  const stockIn = (materialId: string, warehouseId: string) => qty(issuableStock(data, materialId, warehouseId).reduce((total, b) => total + b.quantity, 0));
  const warehouses = masters.warehouses.filter((w) => w.status === "active");
  // The material's own store if it has stock, otherwise wherever most of it is.
  const bestWarehouse = (materialId: string) => {
    const usual = masters.materials.find((m) => m.id === materialId)?.warehouseId ?? "";
    if (usual && stockIn(materialId, usual) > 0) return usual;
    return warehouses.toSorted((a, b) => stockIn(materialId, b.id) - stockIn(materialId, a.id))[0]?.id ?? "";
  };

  const [by, setBy] = useState(() => defaultReceiver(masters));
  const [remarks, setRemarks] = useState("");
  const [showBatches, setShowBatches] = useState(false);
  const [lines, setLines] = useState(() =>
    Object.fromEntries(
      position.map((m) => {
        const warehouseId = bestWarehouse(m.materialId);
        const quantity = Math.min(m.remaining, stockIn(m.materialId, warehouseId));
        return [m.materialId, { warehouseId, batch: AUTO, quantity: quantity > 0 ? String(quantity) : "" }];
      }),
    ),
  );
  const change = (id: string, patch: Partial<(typeof lines)[string]>) => setLines((all) => ({ ...all, [id]: { ...all[id], ...patch } }));

  const selectedCount = position.filter((m) => {
    const val = Number(lines[m.materialId]?.quantity);
    return Number.isFinite(val) && val > 0;
  }).length;
  const shortageCount = position.filter((m) => m.shortage > 0).length;
  const multiBatchItems = position.filter((m) => issuableStock(data, m.materialId, lines[m.materialId].warehouseId).length > 1);

  const toggleItem = (m: (typeof position)[number]) => {
    const line = lines[m.materialId];
    const current = Number(line.quantity);
    if (Number.isFinite(current) && current > 0) {
      change(m.materialId, { quantity: "" });
    } else {
      const fill = Math.min(m.remaining, stockIn(m.materialId, line.warehouseId));
      change(m.materialId, { quantity: fill > 0 ? String(fill) : String(m.remaining) });
    }
  };

  const save = async () => {
    const id = await run(
      (d, ctx) =>
        issueMaterials(
          d,
          masters,
          order.id,
          {
            byId: by,
            remarks,
            lines: position.flatMap((m) => {
              const line = lines[m.materialId];
              if (!line.quantity.trim() || Number(line.quantity) === 0) return [];
              const [batchId, locationId] = line.batch === AUTO ? [undefined, undefined] : line.batch.split("|");
              return [{ materialId: m.materialId, warehouseId: line.warehouseId, quantity: toNumber(line.quantity), batchId, locationId }];
            }),
          },
          ctx,
        ),
      "Materials issued and stock updated",
    );
    if (id) onClose();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[88vh] w-[calc(100%-2rem)] max-w-3xl flex-col overflow-hidden rounded-2xl border border-line/85 bg-white p-0 shadow-[0_24px_60px_-16px_rgb(19_29_38_/_0.35)]">
        {/* Top accent + compact header */}
        <div className="relative shrink-0 overflow-hidden border-b border-line bg-linear-to-br from-canvas/80 via-white to-white px-5 py-4 pr-12">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-linear-to-r from-copper via-copper-light to-steel"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <span className="rounded-md bg-canvas px-2 py-0.5 font-mono text-[11px] font-bold text-charcoal ring-1 ring-line/80">
                  {order.number}
                </span>
                {shortageCount > 0 ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-critical/35 bg-critical/10 px-2 py-0.5 text-[11px] font-semibold text-critical-dark">
                    <AlertTriangle className="size-3" /> {shortageCount} short
                  </span>
                ) : position.length > 0 ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-success/30 bg-success/10 px-2 py-0.5 text-[11px] font-semibold text-[#2b684d]">
                    <Check className="size-3" /> All in stock
                  </span>
                ) : null}
              </div>
              <DialogTitle className="mt-1.5 text-lg font-bold tracking-tight text-charcoal">
                Issue Materials
              </DialogTitle>
              <DialogDescription className="text-[13px] text-muted">
                {order.productName}
              </DialogDescription>
            </div>
          </div>
        </div>

        {/* Clean scrollable table body */}
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {position.length === 0 ? (
            <div className="rounded-xl border border-dashed border-line bg-canvas/50 px-6 py-10 text-center text-sm text-muted">
              Everything this work order needs has already been issued.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-line/85 bg-white">
              <table className="w-full text-[13px]">
                <thead className="border-b border-line bg-canvas/75 text-[10.5px] font-semibold uppercase tracking-wider text-muted">
                  <tr>
                    <th className="w-10 px-3 py-2.5 text-center">
                      <span className="sr-only">Include</span>
                    </th>
                    <th className="px-3 py-2.5 text-left">Material</th>
                    <th className="whitespace-nowrap px-3 py-2.5 text-right">Needed</th>
                    <th className="w-32 px-3 py-2.5 text-right">Issue Qty</th>
                    <th className="w-56 px-3 py-2.5 text-left">From Store</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/65">
                  {position.map((m) => {
                    const line = lines[m.materialId];
                    const here = stockIn(m.materialId, line.warehouseId);
                    const val = Number(line.quantity);
                    const checked = Number.isFinite(val) && val > 0;
                    const overStock = checked && val > here;

                    return (
                      <tr
                        key={m.materialId}
                        className={cn(
                          "transition-colors",
                          checked ? "bg-white hover:bg-canvas/40" : "bg-canvas/35 opacity-70",
                        )}
                      >
                        <td className="px-3 py-2.5 text-center">
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={checked}
                            aria-label={`Include ${m.materialName}`}
                            onClick={() => toggleItem(m)}
                            className={cn(
                              "grid size-5 mx-auto place-items-center rounded-md border transition-all",
                              checked
                                ? "border-copper bg-copper text-white shadow-xs"
                                : "border-line bg-white hover:border-copper/60",
                            )}
                          >
                            {checked && <Check className="size-3.5 stroke-[2.5]" />}
                          </button>
                        </td>

                        <td className="px-3 py-2.5">
                          <p className="font-semibold text-charcoal">{m.materialName}</p>
                          {(m.shortage > 0 || m.issued - m.returned > 0) && (
                            <p className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px]">
                              {m.issued - m.returned > 0 && (
                                <span className="text-muted">Already issued: {num(m.issued - m.returned)} {m.unit}</span>
                              )}
                              {m.shortage > 0 && (
                                <span className="font-semibold text-critical-dark">
                                  Short by {num(m.shortage)} {m.unit}
                                </span>
                              )}
                            </p>
                          )}
                        </td>

                        <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums text-steel">
                          <span className="font-semibold text-charcoal">{num(m.remaining)}</span>{" "}
                          <span className="text-[11px] uppercase text-muted">{m.unit}</span>
                        </td>

                        <td className="px-3 py-2.5">
                          <div className="relative flex items-center justify-end gap-1.5">
                            <Cell
                              label={`Issue quantity, ${m.materialName}`}
                              value={line.quantity}
                              onChange={(v) => change(m.materialId, { quantity: v })}
                              className={cn(
                                "h-8 w-24 text-right font-bold tabular-nums",
                                overStock && "border-critical text-critical-dark focus-visible:outline-critical",
                              )}
                            />
                            <span className="w-8 text-left text-[11px] font-semibold uppercase text-muted">
                              {m.unit}
                            </span>
                          </div>
                        </td>

                        <td className="px-3 py-2.5">
                          <Select
                            label={`Warehouse, ${m.materialName}`}
                            className="h-8 w-full text-xs"
                            value={line.warehouseId}
                            options={warehouses.map((w) => ({
                              value: w.id,
                              label: w.name,
                            }))}
                            onValueChange={(v) => change(m.materialId, { warehouseId: v, batch: AUTO })}
                          />
                          <p
                            className={cn(
                              "mt-1 text-[10.5px] tabular-nums",
                              overStock ? "font-semibold text-critical-dark" : "text-muted",
                            )}
                          >
                            Available: {num(here)} {m.unit}
                          </p>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Optional batch override (hidden by default to keep form clean) */}
          {multiBatchItems.length > 0 && (
            <div className="mt-3">
              <button
                type="button"
                onClick={() => setShowBatches((prev) => !prev)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-steel transition-colors hover:text-copper-dark"
              >
                <ChevronDown className={cn("size-3.5 transition-transform duration-200", showBatches && "rotate-180")} />
                {showBatches ? "Hide batch options" : "Select specific batch (optional)"}
              </button>
              {showBatches && (
                <div className="mt-2 grid gap-2 rounded-xl border border-line/80 bg-canvas/50 p-3 sm:grid-cols-2">
                  {multiBatchItems.map((m) => {
                    const line = lines[m.materialId];
                    const batches = issuableStock(data, m.materialId, line.warehouseId);
                    return (
                      <label key={m.materialId} className="block text-xs font-medium text-muted">
                        <span className="mb-1 block font-semibold text-charcoal">{m.materialName}</span>
                        <Select
                          label={`Batch, ${m.materialName}`}
                          className="h-8 w-full bg-white text-xs"
                          value={line.batch}
                          options={[
                            { value: AUTO, label: "Auto (oldest batch first)" },
                            ...batches.map((b) => ({
                              value: `${b.batchId}|${b.locationId}`,
                              label: `${data.batches.find((x) => x.id === b.batchId)?.number ?? "No batch"} · ${num(b.quantity)} ${m.unit}`,
                            })),
                          ]}
                          onValueChange={(v) => change(m.materialId, { batch: v })}
                        />
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Compact single-row Issued by + Remarks */}
          <div className="mt-4 grid gap-3 rounded-xl border border-line/75 bg-canvas/45 p-3 sm:grid-cols-[14rem_1fr]">
            <label className="text-[11.5px] font-semibold text-steel">
              Issued by <span className="text-critical">*</span>
              <Select
                label="Issued by"
                className="mt-1 h-9 w-full bg-white text-[13px]"
                value={by}
                options={options(activeEmployees(masters))}
                onValueChange={setBy}
              />
            </label>
            <label className="text-[11.5px] font-semibold text-steel">
              Remarks <span className="font-normal text-muted">(optional)</span>
              <Input
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder={rework ? "Reason for extra issue" : "Any note for storekeeper…"}
                className="mt-1 h-9 bg-white text-[13px]"
              />
            </label>
          </div>
        </div>

        {/* Clean sticky footer */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-line bg-canvas/60 px-5 py-3">
          <p className="text-xs font-medium text-muted">
            {selectedCount > 0 ? (
              <>
                <span className="font-bold text-charcoal">{selectedCount}</span> of {position.length} material
                {position.length === 1 ? "" : "s"} selected
              </>
            ) : (
              "Select at least 1 material to issue"
            )}
          </p>
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={() => void save()} disabled={position.length === 0 || selectedCount === 0}>
              <PackageMinus className="size-4" />
              Issue {selectedCount > 0 ? `${selectedCount} Material${selectedCount === 1 ? "" : "s"}` : "Materials"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/* ====================== Return unused material ====================== */

export function ReturnDrawer({ erp: { data, masters }, order, onClose }: { erp: Erp; order: WorkOrder; onClose: () => void }) {
  const rows = returnable(data, order);
  const [by, setBy] = useState(() => defaultReceiver(masters));
  const [remarks, setRemarks] = useState("");
  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const keyOf = (r: (typeof rows)[number]) => `${r.materialId}|${r.warehouseId}|${r.locationId}|${r.batchId}`;

  const save = async () => {
    const id = await run(
      (d, ctx) =>
        returnMaterials(
          d,
          masters,
          order.id,
          {
            byId: by,
            remarks,
            lines: rows.flatMap((r) => {
              const text = quantities[keyOf(r)] ?? "";
              return text.trim() && Number(text) !== 0
                ? [{ materialId: r.materialId, warehouseId: r.warehouseId, locationId: r.locationId, batchId: r.batchId, quantity: toNumber(text) }]
                : [];
            }),
          },
          ctx,
        ),
      "Material returned to stock",
    );
    if (id) onClose();
  };

  return (
    <Drawer
      title="Return unused material"
      description={`${order.number} · goes back into the batch it was issued from`}
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void save()} disabled={rows.length === 0}>
            Return to stock
          </Button>
        </>
      }
    >
      <FormGrid>
        <SelectField label="Returned by" required value={by} onChange={setBy} options={options(activeEmployees(masters))} />
        <TextField label="Remarks" value={remarks} onChange={setRemarks} placeholder="Optional" />
      </FormGrid>
      {rows.length === 0 && <p className="text-sm text-muted">There is no unused issued material.</p>}
      {rows.map((r) => (
        <div key={keyOf(r)} className="grid items-end gap-2 rounded-xl border border-line p-3 sm:grid-cols-[1fr_9rem]">
          <div className="text-[13px]">
            <p className="font-semibold">{r.materialName}</p>
            <p className="text-xs text-muted">
              Batch {data.batches.find((b) => b.id === r.batchId)?.number ?? "—"} · {placeName(masters, r.warehouseId, r.locationId)} · up to {num(r.quantity)} {r.unit}
            </p>
          </div>
          <label className="text-xs text-muted">
            Return ({r.unit})
            <Cell label={`Return quantity, ${r.materialName}`} value={quantities[keyOf(r)] ?? ""} onChange={(v) => setQuantities((all) => ({ ...all, [keyOf(r)]: v }))} />
          </label>
        </div>
      ))}
    </Drawer>
  );
}

/* ====================== Update progress ====================== */

export function ProgressDrawer({ erp: { data, masters }, order, operationId, onClose }: { erp: Erp; order: WorkOrder; operationId?: string; onClose: () => void }) {
  const openOps = order.operations.filter((_, i) => !isClosed(order, i));
  const [selected, setSelected] = useState(() => operationId ?? order.operations[currentIndex(order)]?.id ?? "");
  const index = order.operations.findIndex((o) => o.id === selected);
  const op = order.operations[index];
  const blank = { completed: "", rejected: "", rework: "", reworkDone: "", remarks: "" };
  const [form, setForm] = useState(blank);
  const [worker, setWorker] = useState(() => (op ? defaultWorker(masters, op) : ""));
  const [machine, setMachine] = useState(() => op?.machineId || NONE);
  const [consumption, setConsumption] = useState<Record<string, { used: string; scrap: string }>>({});
  const [ahead, setAhead] = useState({ on: false, approverId: "", reason: "" });
  const [showAdvanced, setShowAdvanced] = useState(() => Boolean(op && op.rework > 0));
  const set = (key: keyof typeof blank) => (value: string) => setForm((f) => ({ ...f, [key]: value }));
  const position = materialPosition(data, order).filter((m) => m.onFloor > 0);

  const choose = (id: string) => {
    const next = order.operations.find((o) => o.id === id)!;
    setSelected(id);
    setForm(blank);
    setWorker(defaultWorker(masters, next));
    setMachine(next.machineId || NONE);
    setShowAdvanced(next.rework > 0);
  };

  const save = async () => {
    const count = (text: string) => (text.trim() ? toNumber(text) : 0);
    const amounts = (key: "used" | "scrap") =>
      position.flatMap((m) => {
        const text = consumption[m.materialId]?.[key] ?? "";
        return text.trim() ? [{ materialId: m.materialId, quantity: toNumber(text) }] : [];
      });
    const id = await run(
      (d, ctx) =>
        recordProgress(
          d,
          masters,
          order.id,
          {
            operationId: selected,
            completed: count(form.completed),
            rejected: count(form.rejected),
            rework: count(form.rework),
            reworkDone: count(form.reworkDone),
            workerId: worker,
            machineId: machine === NONE ? "" : machine,
            remarks: form.remarks,
            used: amounts("used"),
            scrap: amounts("scrap"),
            exception: ahead.on ? { approverId: ahead.approverId, reason: ahead.reason } : undefined,
          },
          ctx,
        ),
      "Progress saved",
    );
    if (id) onClose();
  };

  if (!op) return null;
  const waiting = pendingAt(order, index);
  const available = released(order, index);
  const entered = Number(form.completed.trim());
  const addQty = form.completed.trim() !== "" && Number.isFinite(entered) && entered > 0 ? entered : 0;
  const currentPct = available > 0 ? Math.min(100, Math.round((op.completed / available) * 100)) : 0;
  const previewPct = available > 0 ? Math.min(100, Math.round(((op.completed + addQty) / available) * 100)) : 0;
  const stepCompleted = (delta: number) => {
    const next = Math.max(0, (Number.isFinite(entered) ? entered : 0) + delta);
    set("completed")(next === 0 ? "" : String(next));
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[88vh] w-[calc(100%-2rem)] max-w-xl flex-col overflow-hidden rounded-2xl border border-line/85 bg-white p-0 shadow-[0_24px_60px_-16px_rgb(19_29_38_/_0.35)]">
        {/* Top accent + compact header */}
        <div className="relative shrink-0 overflow-hidden border-b border-line bg-linear-to-br from-canvas/80 via-white to-white px-5 py-4 pr-12">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-linear-to-r from-copper via-copper-light to-steel"
          />
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md bg-canvas px-2 py-0.5 font-mono text-[11px] font-bold text-charcoal ring-1 ring-line/80">
              {order.number}
            </span>
            <span className="rounded-full border border-copper/30 bg-copper/10 px-2.5 py-0.5 text-[11px] font-semibold text-copper-dark">
              {op.name}
            </span>
          </div>
          <DialogTitle className="mt-1.5 text-lg font-bold tracking-tight text-charcoal">
            Update Progress
          </DialogTitle>
          <DialogDescription className="text-[13px] text-muted">
            {order.productName} · {num(order.quantity)} planned
          </DialogDescription>
        </div>

        {/* Clean compact body */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {/* Live visual progress snapshot */}
          <div className="rounded-xl border border-line/80 bg-linear-to-br from-canvas/75 via-canvas/45 to-white p-3.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-steel">Stage Progress</span>
              <span className="font-bold tabular-nums text-charcoal">
                {addQty > 0 ? (
                  <>
                    <span className="text-muted">{currentPct}%</span>
                    <span className="mx-1 text-copper">→</span>
                    <span className="text-[#2b684d]">{previewPct}%</span>
                  </>
                ) : (
                  `${currentPct}%`
                )}
              </span>
            </div>
            <div className="relative mt-2 h-2.5 overflow-hidden rounded-full bg-line/80">
              {addQty > 0 && (
                <div
                  className="absolute inset-y-0 left-0 rounded-full bg-linear-to-r from-success/45 to-success/70 transition-[width] duration-300"
                  style={{ width: `${previewPct}%` }}
                />
              )}
              <div
                className="relative h-full rounded-full bg-linear-to-r from-copper to-copper-light transition-[width] duration-300"
                style={{ width: `${currentPct}%` }}
              />
            </div>
            <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg bg-white/85 px-2.5 py-2 ring-1 ring-line/60">
                <dt className="text-[10.5px] font-medium text-muted">Available</dt>
                <dd className="text-base font-bold tabular-nums text-charcoal">{num(available)}</dd>
              </div>
              <div className="rounded-lg bg-white/85 px-2.5 py-2 ring-1 ring-line/60">
                <dt className="text-[10.5px] font-medium text-muted">Done</dt>
                <dd className="text-base font-bold tabular-nums text-[#2b684d]">{num(op.completed)}</dd>
              </div>
              <div className="rounded-lg bg-white/85 px-2.5 py-2 ring-1 ring-line/60">
                <dt className="text-[10.5px] font-medium text-muted">Remaining</dt>
                <dd className="text-base font-bold tabular-nums text-copper-dark">{num(waiting)}</dd>
              </div>
            </dl>
            {op.rework > 0 && (
              <p className="mt-2.5 rounded-lg border border-amber/35 bg-amber/10 px-2.5 py-1.5 text-center text-xs font-semibold text-[#8a5b1d]">
                {num(op.rework)} unit{op.rework === 1 ? "" : "s"} awaiting rework at this operation
              </p>
            )}
          </div>

          {op.instructions && (
            <p className="rounded-xl border border-line/80 bg-canvas/35 px-3 py-2 text-[12.5px] text-steel">
              {op.instructions}
            </p>
          )}

          {/* Hero Completed Quantity input with stepper & Fill All */}
          <div>
            <label htmlFor="wo-progress-completed" className="text-xs font-semibold text-charcoal">
              Completed now
            </label>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <div className="flex items-center overflow-hidden rounded-xl border border-line bg-white shadow-xs focus-within:border-copper focus-within:ring-2 focus-within:ring-copper/15">
                <button
                  type="button"
                  aria-label="Decrease quantity"
                  onClick={() => stepCompleted(-1)}
                  className="grid size-11 place-items-center text-steel transition-colors hover:bg-canvas hover:text-charcoal"
                >
                  <Minus className="size-4" />
                </button>
                <input
                  id="wo-progress-completed"
                  type="text"
                  inputMode="decimal"
                  placeholder="0"
                  value={form.completed}
                  onChange={(e) => set("completed")(e.target.value)}
                  className="h-11 w-24 border-x border-line/70 bg-transparent text-center text-lg font-bold tabular-nums text-charcoal focus:outline-none"
                />
                <button
                  type="button"
                  aria-label="Increase quantity"
                  onClick={() => stepCompleted(1)}
                  className="grid size-11 place-items-center text-steel transition-colors hover:bg-canvas hover:text-charcoal"
                >
                  <Plus className="size-4" />
                </button>
              </div>
              {waiting > 0 && (
                <button
                  type="button"
                  onClick={() => set("completed")(String(waiting))}
                  className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-copper/40 bg-copper/10 px-4 text-xs font-bold text-copper-dark transition-all hover:bg-copper hover:text-white active:scale-[0.98]"
                >
                  <CheckCheck className="size-4" />
                  Fill all {num(waiting)}
                </button>
              )}
            </div>
          </div>

          {/* Compact Assignment Row */}
          <div className="grid gap-2.5 rounded-xl border border-line/75 bg-canvas/40 p-3 sm:grid-cols-3">
            <label className="text-[11px] font-semibold text-steel">
              Operation <span className="text-critical">*</span>
              <Select
                label="Operation"
                className="mt-1 h-9 w-full bg-white text-xs"
                value={selected}
                options={openOps.map((o) => ({ value: o.id, label: o.name }))}
                onValueChange={choose}
              />
            </label>
            <label className="text-[11px] font-semibold text-steel">
              Worker <span className="text-critical">*</span>
              <Select
                label="Worker / supervisor"
                className="mt-1 h-9 w-full bg-white text-xs"
                value={worker}
                options={options(activeEmployees(masters))}
                onValueChange={setWorker}
              />
            </label>
            <label className="text-[11px] font-semibold text-steel">
              Machine
              <Select
                label="Machine"
                className="mt-1 h-9 w-full bg-white text-xs"
                value={machine}
                options={[
                  { value: NONE, label: "No machine" },
                  ...options(masters.machines.filter((m) => m.status === "active" || m.id === op.machineId)),
                ]}
                onValueChange={setMachine}
              />
            </label>
          </div>

          {/* Single-line Remarks */}
          <div>
            <label htmlFor="wo-progress-remarks" className="text-[11.5px] font-semibold text-steel">
              Remarks <span className="font-normal text-muted">(optional)</span>
            </label>
            <Input
              id="wo-progress-remarks"
              value={form.remarks}
              onChange={(e) => set("remarks")(e.target.value)}
              placeholder="Add note (optional)…"
              className="mt-1 h-9 text-[13px]"
            />
          </div>

          {/* Collapsible optional extra details */}
          <div>
            <button
              type="button"
              onClick={() => setShowAdvanced((prev) => !prev)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-steel transition-colors hover:text-copper-dark"
            >
              <ChevronDown className={cn("size-3.5 transition-transform duration-200", showAdvanced && "rotate-180")} />
              Rejected, rework, scrap & material used
            </button>
            {showAdvanced && (
              <div className="mt-2 space-y-3 rounded-xl border border-line/80 bg-canvas/35 p-3.5">
                <FormGrid>
                  <TextField label="Rejected quantity" value={form.rejected} onChange={set("rejected")} hint="Lost: does not move on." />
                  <TextField label="Rework quantity" value={form.rework} onChange={set("rework")} hint="Held here until reworked." />
                  {op.rework > 0 && (
                    <TextField
                      label="Reworked and completed"
                      value={form.reworkDone}
                      onChange={set("reworkDone")}
                      hint={`Up to ${op.rework}.`}
                    />
                  )}
                </FormGrid>
                {position.length === 0 ? (
                  <p className="text-xs text-muted">No issued material is waiting to be accounted for.</p>
                ) : (
                  position.map((m) => (
                    <div key={m.materialId} className="grid items-end gap-2 sm:grid-cols-[1fr_7rem_7rem]">
                      <p className="text-[13px]">
                        {m.materialName}
                        <span className="block text-xs text-muted">
                          {num(m.onFloor)} {m.unit} on the floor
                        </span>
                      </p>
                      {(["used", "scrap"] as const).map((key) => (
                        <label key={key} className="text-xs text-muted">
                          {key === "used" ? "Actual used" : "Scrap"}
                          <Cell
                            label={`${key === "used" ? "Used" : "Scrap"}, ${m.materialName}`}
                            value={consumption[m.materialId]?.[key] ?? ""}
                            onChange={(v) =>
                              setConsumption((all) => ({
                                ...all,
                                [m.materialId]: { ...(all[m.materialId] ?? { used: "", scrap: "" }), [key]: v },
                              }))
                            }
                          />
                        </label>
                      ))}
                    </div>
                  ))
                )}
                {index > 0 && (
                  <div className="space-y-2 rounded-lg border border-line/70 bg-white p-3">
                    <label className="flex items-center gap-2 text-[12.5px] font-medium text-charcoal">
                      <input
                        type="checkbox"
                        checked={ahead.on}
                        onChange={(e) => setAhead((a) => ({ ...a, on: e.target.checked }))}
                      />
                      Allow more than the previous operation has passed on
                    </label>
                    {ahead.on && (
                      <FormGrid>
                        <SelectField
                          label="Authorised by"
                          required
                          value={ahead.approverId}
                          onChange={(v) => setAhead((a) => ({ ...a, approverId: v }))}
                          options={options(approvers(masters))}
                        />
                        <TextField
                          label="Reason"
                          required
                          value={ahead.reason}
                          onChange={(v) => setAhead((a) => ({ ...a, reason: v }))}
                        />
                      </FormGrid>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Sticky footer */}
        <div className="flex shrink-0 items-center justify-end gap-2 border-t border-line bg-canvas/60 px-5 py-3">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void save()}>
            <Check className="size-4" />
            Save Progress
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/* ====================== Operation buttons ====================== */

/** The next actions for the operation an order is at. */
export function OperationActions({ erp, order, size = "sm" }: { erp: Erp; order: WorkOrder; size?: "sm" | "default" }) {
  const [progress, setProgress] = useState(false);
  const [issuing, setIssuing] = useState(false);
  const [holding, setHolding] = useState(false);
  const [reason, setReason] = useState("");
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const index = currentIndex(order);
  const op = order.operations[index];
  if (!op || order.cancelled) return null;
  const { masters } = erp;
  const worker = defaultWorker(masters, op);
  const issued = erp.data.materialIssues.some((i) => i.workOrderId === order.id);
  const waiting = pendingAt(order, index);

  const act = (action: "start" | "hold" | "resume", done: string, why?: string) =>
    run((d, ctx) => operationAction(d, masters, order.id, op.id, action, { workerId: worker, reason: why }, ctx), done);

  return (
    <div className="flex flex-wrap gap-1.5">
      {op.status === "pending" &&
        (index === 0 && !issued ? (
          <Button size={size} onClick={() => setIssuing(true)}>
            <PackageMinus /> Issue materials
          </Button>
        ) : (
          <Button size={size} onClick={() => (worker ? void act("start", `${op.name} started`) : setProgress(true))}>
            <Play /> Start
          </Button>
        ))}
      {op.status === "in_progress" && (
        <>
          <Button size={size} onClick={() => setProgress(true)}>
            <PencilLine /> Update
          </Button>
          {waiting > 0 && (
            <Button
              size={size}
              variant="outline"
              onClick={() =>
                setConfirmation({
                  title: `Complete ${op.name}?`,
                  message: `${waiting} unit${waiting === 1 ? "" : "s"} waiting here will be recorded as completed.`,
                  confirmLabel: "Complete operation",
                  onConfirm: () => void run((d, ctx) => completeOperation(d, masters, order.id, op.id, worker, ctx), `${op.name}: ${waiting} completed`),
                })
              }
            >
              <CheckCheck /> Complete
            </Button>
          )}
          <Button size={size} variant="ghost" onClick={() => setHolding(true)}>
            <Pause /> Hold
          </Button>
        </>
      )}
      {op.status === "on_hold" && (
        <Button size={size} onClick={() => void act("resume", `${op.name} resumed`)}>
          <RotateCcw /> Resume
        </Button>
      )}
      {issuing && <IssueDrawer erp={erp} order={order} onClose={() => setIssuing(false)} />}
      {progress && <ProgressDrawer erp={erp} order={order} operationId={op.id} onClose={() => setProgress(false)} />}
      <Dialog open={holding} onOpenChange={setHolding}>
        {holding && (
          <DialogContent>
            <DialogTitle className="pr-6 text-base font-semibold">Put {op.name} on hold</DialogTitle>
            <DialogDescription className="mt-1.5 text-sm text-muted">{order.number} waits until it is resumed.</DialogDescription>
            <div className="mt-4">
              <TextField label="Reason" required value={reason} onChange={setReason} />
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setHolding(false)}>
                Cancel
              </Button>
              <Button
                onClick={async () => {
                  if (await act("hold", `${op.name} on hold`, reason)) {
                    setHolding(false);
                    setReason("");
                  }
                }}
              >
                Put on hold
              </Button>
            </div>
          </DialogContent>
        )}
      </Dialog>
      <ConfirmDialog confirmation={confirmation} onClose={() => setConfirmation(null)} />
    </div>
  );
}
