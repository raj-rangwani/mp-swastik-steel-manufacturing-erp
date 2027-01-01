"use client";

/* Clean, reusable centered modal for submitting internal Material Requests (Purchase Requisitions). */
import { useMemo, useState } from "react";
import { AlertTriangle, Boxes, Plus, Send, Trash2, UserRound } from "lucide-react";
import { usePermissions } from "@/auth/use-permissions";
import { Combobox } from "@/components/sales/common";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input, Textarea } from "@/components/ui/input";
import { addDays, toBusinessDate } from "@/lib/date";
import { cn } from "@/lib/utils";
import { newId, qty } from "@/operations/core";
import { workOrderStatus } from "@/operations/manufacturing";
import { defaultReceiver, saveRequisition, submitRequisition } from "@/operations/purchase";
import { stockRows } from "@/operations/stock";
import { run } from "@/operations/store";
import type { Priority } from "@/types/operations";
import { Field, num, options, SelectField, TextField, toNumber, type Erp } from "./kit";

export type RequestPrefillItem = {
  materialId: string;
  requiredQty?: number;
  availableQty?: number;
  shortageQty?: number;
  reason?: string;
};

export type RequestMaterialPrefill = {
  workOrderId?: string;
  workOrderNumber?: string;
  departmentName?: string;
  items?: RequestPrefillItem[];
  remarks?: string;
};

type DraftLine = {
  key: string;
  materialId: string;
  quantity: string;
  reason: string;
  /** Read-only context captured when launched from a Work Order shortage. */
  shortageMeta?: { required: number; available: number; shortage: number };
};

const PRIORITIES = [
  { value: "low", label: "Low" },
  { value: "normal", label: "Normal" },
  { value: "high", label: "High" },
  { value: "urgent", label: "Urgent" },
];

export function RequestMaterialModal({
  erp,
  open,
  onClose,
  prefill,
  onSubmitted,
}: {
  erp: Erp;
  open: boolean;
  onClose: () => void;
  prefill?: RequestMaterialPrefill;
  onSubmitted?: (id: string) => void;
}) {
  if (!open) return null;
  return (
    <RequestMaterialModalInner
      key={`${prefill?.workOrderId ?? "general"}|${prefill?.items?.map((i) => i.materialId).join(",") ?? ""}`}
      erp={erp}
      onClose={onClose}
      prefill={prefill}
      onSubmitted={onSubmitted}
    />
  );
}

function RequestMaterialModalInner({
  erp: { data, masters },
  onClose,
  prefill,
  onSubmitted,
}: {
  erp: Erp;
  onClose: () => void;
  prefill?: RequestMaterialPrefill;
  onSubmitted?: (id: string) => void;
}) {
  const { user } = usePermissions();
  const today = toBusinessDate(new Date());

  const activeMaterials = useMemo(() => masters.materials.filter((m) => m.status === "active"), [masters.materials]);
  const departments = useMemo(
    () => masters.categories.filter((c) => c.categoryType === "department" && c.status === "active"),
    [masters.categories],
  );
  const warehouses = useMemo(() => masters.warehouses.filter((w) => w.status === "active"), [masters.warehouses]);
  const stockByMaterial = useMemo(
    () => new Map(stockRows(data, masters).map((r) => [r.material.id, r])),
    [data, masters],
  );

  const defaultDeptId = useMemo(() => {
    const wanted = prefill?.departmentName?.toLowerCase();
    if (wanted) {
      const exact = departments.find((d) => d.name.toLowerCase().includes(wanted));
      if (exact) return exact.id;
    }
    const roleHint = user?.jobTitle.toLowerCase() ?? "";
    if (roleHint.includes("production")) {
      const prod = departments.find((d) => d.name.toLowerCase().includes("production"));
      if (prod) return prod.id;
    }
    if (roleHint.includes("store") || roleHint.includes("purchase")) {
      const store = departments.find((d) => d.name.toLowerCase().includes("store") || d.name.toLowerCase().includes("purchase"));
      if (store) return store.id;
    }
    return departments[0]?.id ?? "";
  }, [departments, prefill?.departmentName, user?.jobTitle]);

  const unitOf = (id?: string) => masters.units.find((u) => u.id === id)?.symbol ?? "";

  const [departmentId, setDepartmentId] = useState(defaultDeptId);
  const [requiredDate, setRequiredDate] = useState(addDays(today, 5));
  const [priority, setPriority] = useState<Priority>(prefill?.workOrderId ? "high" : "normal");
  const [warehouseId, setWarehouseId] = useState("");
  const [workOrderId, setWorkOrderId] = useState(prefill?.workOrderId ?? "");
  const [remarks, setRemarks] = useState(
    prefill?.remarks ?? (prefill?.workOrderNumber ? `Material shortage for ${prefill.workOrderNumber}` : ""),
  );
  const [busy, setBusy] = useState(false);

  const [lines, setLines] = useState<DraftLine[]>(() => {
    if (prefill?.items?.length) {
      return prefill.items.map((item) => ({
        key: newId(),
        materialId: item.materialId,
        quantity: item.shortageQty && item.shortageQty > 0 ? String(item.shortageQty) : item.requiredQty ? String(item.requiredQty) : "",
        reason: item.reason ?? (prefill.workOrderNumber ? `Shortage for ${prefill.workOrderNumber}` : ""),
        shortageMeta:
          item.requiredQty !== undefined && item.availableQty !== undefined && item.shortageQty !== undefined
            ? { required: item.requiredQty, available: item.availableQty, shortage: item.shortageQty }
            : undefined,
      }));
    }
    return [{ key: newId(), materialId: "", quantity: "", reason: "" }];
  });

  const selectedWo = data.workOrders.find((w) => w.id === workOrderId);

  // Warn about already-open requests for the same material + work order (prevents duplicate submissions).
  const duplicateAlerts = useMemo(() => {
    if (!workOrderId) return [];
    const openReqs = data.requisitions.filter(
      (r) =>
        (r.status === "submitted" || r.status === "approved") &&
        (r.workOrderId === workOrderId || (selectedWo && r.remarks.includes(selectedWo.number))),
    );
    const chosenIds = new Set(lines.map((l) => l.materialId).filter(Boolean));
    const matches: { reqNumber: string; materialName: string; status: string }[] = [];
    for (const req of openReqs) {
      for (const l of req.lines) {
        if (chosenIds.has(l.materialId)) {
          matches.push({ reqNumber: req.number, materialName: l.materialName, status: req.status === "submitted" ? "Pending" : "Accepted" });
        }
      }
    }
    return matches;
  }, [data.requisitions, lines, selectedWo, workOrderId]);

  const changeLine = (key: string, patch: Partial<DraftLine>) =>
    setLines((all) => all.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  const matchedEmployeeId = useMemo(() => {
    if (!user) return defaultReceiver(masters);
    const match = masters.employees.find(
      (e) =>
        e.status === "active" &&
        ((user.email && (e.email ?? "").toLowerCase() === user.email.toLowerCase()) ||
          e.name.toLowerCase() === user.displayName.toLowerCase()),
    );
    return match?.id ?? defaultReceiver(masters);
  }, [masters, user]);

  const submit = async () => {
    if (!user) return;
    setBusy(true);
    const id = await run(
      (d, ctx) => {
        const saved = saveRequisition(
          d,
          masters,
          {
            date: today,
            departmentId,
            requestedById: matchedEmployeeId,
            requesterUserId: user.id,
            requesterName: user.displayName,
            requesterRole: user.jobTitle,
            assignedToRole: "Purchase & Stores",
            workOrderId: workOrderId || undefined,
            workOrderNumber: selectedWo?.number || prefill?.workOrderNumber || undefined,
            requiredDate,
            priority,
            remarks,
            lines: lines.map((l) => {
              const mat = activeMaterials.find((m) => m.id === l.materialId);
              return {
                materialId: l.materialId,
                quantity: toNumber(l.quantity),
                warehouseId: warehouseId || mat?.warehouseId || "",
                reason: l.reason,
              };
            }),
          },
          ctx,
        );
        return submitRequisition(saved.data, ctx, saved.id);
      },
      (d, newIdVal) => {
        const req = d.requisitions.find((r) => r.id === newIdVal);
        return `${req?.number ?? "Material request"} submitted to Purchase & Stores`;
      },
    );
    setBusy(false);
    if (id) {
      onSubmitted?.(id);
      onClose();
    }
  };

  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent className="flex max-h-[90vh] w-[calc(100%-2rem)] max-w-2xl flex-col overflow-hidden rounded-2xl border border-line/85 bg-white p-0 shadow-2xl">
        {/* Header */}
        <div className="relative border-b border-line bg-canvas/60 px-5 py-4 pr-12">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-linear-to-r from-charcoal via-steel to-copper"
          />
          <DialogTitle className="text-lg font-bold tracking-tight text-charcoal">
            {prefill?.workOrderNumber ? "Request Missing Material" : "Request Material"}
          </DialogTitle>
          <DialogDescription className="mt-0.5 text-xs text-muted">
            Internal material request assigned to Purchase &amp; Stores. Stock and purchase orders are not changed automatically.
          </DialogDescription>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {/* Requester snapshot */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line/80 bg-canvas/45 px-3.5 py-2 text-xs">
            <span className="inline-flex items-center gap-2 font-medium text-charcoal">
              <UserRound className="size-3.5 text-steel" />
              {user?.displayName ?? "Signed-in User"}
              {user?.jobTitle && <span className="text-muted">· {user.jobTitle}</span>}
            </span>
            <span className="rounded-full bg-copper/10 px-2.5 py-0.5 text-[10.5px] font-semibold text-copper-dark">
              Assigned to Purchase &amp; Stores
            </span>
          </div>

          {duplicateAlerts.length > 0 && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber/45 bg-amber/10 px-3.5 py-2.5 text-xs text-[#945200]">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              <div>
                <p className="font-semibold">Similar open request already exists</p>
                <p className="mt-0.5">
                  {duplicateAlerts.map((a) => `${a.reqNumber} (${a.materialName} · ${a.status})`).join(", ")}. Check before submitting a duplicate.
                </p>
              </div>
            </div>
          )}

          {/* Core Details */}
          <div className="grid gap-3.5 sm:grid-cols-2">
            <SelectField label="Department" required value={departmentId} onChange={setDepartmentId} options={options(departments)} />
            <TextField label="Required by date" required type="date" value={requiredDate} onChange={setRequiredDate} />
            <SelectField label="Priority" value={priority} onChange={(v) => setPriority(v as Priority)} options={PRIORITIES} />
            <SelectField
              label="Preferred warehouse"
              value={warehouseId || "__auto"}
              onChange={(v) => setWarehouseId(v === "__auto" ? "" : v)}
              options={[{ value: "__auto", label: "Material's usual warehouse" }, ...options(warehouses)]}
            />
          </div>

          <SelectField
            label="Related Work Order (optional)"
            value={workOrderId || "__none"}
            onChange={(v) => setWorkOrderId(v === "__none" ? "" : v)}
            options={[
              { value: "__none", label: "General requirement (not linked)" },
              ...data.workOrders
                .filter((w) => workOrderStatus(data, w) !== "cancelled")
                .map((w) => ({ value: w.id, label: `${w.number} · ${w.productName}` })),
            ]}
          />

          {/* Materials list */}
          <div className="space-y-2.5 border-t border-line pt-3.5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold uppercase tracking-wider text-steel">Requested Materials</p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 gap-1 px-2.5 text-xs"
                onClick={() => setLines((all) => [...all, { key: newId(), materialId: "", quantity: "", reason: "" }])}
              >
                <Plus className="size-3.5" /> Add item
              </Button>
            </div>

            <div className="space-y-2.5">
              {lines.map((line, i) => {
                const mat = activeMaterials.find((m) => m.id === line.materialId);
                const stockRow = mat ? stockByMaterial.get(mat.id) : undefined;
                const avail = qty(stockRow?.available ?? 0);
                const minStock = mat ? qty(Number(mat.minimumStock ?? 0)) : 0;
                const buyUnit = unitOf(mat?.purchaseUnitId);
                const stockUnit = unitOf(mat?.stockUnitId);
                const isLow = mat && avail <= minStock;

                return (
                  <div key={line.key} className="space-y-2 rounded-xl border border-line/90 bg-canvas/25 p-3">
                    <div className="grid gap-2.5 sm:grid-cols-[minmax(0,1fr)_120px_auto]">
                      <Field label={`Material ${lines.length > 1 ? i + 1 : ""}`} required>
                        {(id) => (
                          <Combobox
                            id={id}
                            label={`Material ${i + 1}`}
                            value={line.materialId}
                            onChange={(val) => changeLine(line.key, { materialId: val, shortageMeta: undefined })}
                            options={activeMaterials.map((m) => ({
                              value: m.id,
                              label: m.name,
                              hint: `${m.code} · Stock: ${num(stockByMaterial.get(m.id)?.available ?? 0)} ${unitOf(m.stockUnitId)}`,
                            }))}
                            placeholder="Search material…"
                          />
                        )}
                      </Field>

                      <div>
                        <TextField
                          label={`Qty${buyUnit ? ` (${buyUnit})` : ""}`}
                          required
                          value={line.quantity}
                          onChange={(val) => changeLine(line.key, { quantity: val })}
                          placeholder="0"
                        />
                      </div>

                      {lines.length > 1 && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="mt-6 size-9 text-muted hover:bg-critical/10 hover:text-critical-dark"
                          aria-label={`Remove item ${i + 1}`}
                          onClick={() => setLines((all) => all.filter((l) => l.key !== line.key))}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      )}
                    </div>

                    {/* Auto-fetched stock info */}
                    {mat && (
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg bg-white px-2.5 py-1.5 text-[11px] ring-1 ring-line/75">
                        <span className="font-mono font-semibold text-steel">{mat.code}</span>
                        <span className={cn("inline-flex items-center gap-1 font-medium", isLow ? "text-critical-dark" : "text-[#047857]")}>
                          <Boxes className="size-3" /> Available: {num(avail)} {stockUnit}
                        </span>
                        <span className="text-muted">
                          Min stock: {num(minStock)} {stockUnit}
                        </span>
                        {line.shortageMeta && (
                          <span className="font-semibold text-critical-dark">
                            WO Required: {num(line.shortageMeta.required)} · Shortage: {num(line.shortageMeta.shortage)} {stockUnit}
                          </span>
                        )}
                      </div>
                    )}

                    <Input
                      aria-label={`Reason for item ${i + 1}`}
                      value={line.reason}
                      onChange={(e) => changeLine(line.key, { reason: e.target.value })}
                      placeholder="Item reason / note (optional)"
                      className="h-8 bg-white text-xs"
                    />
                  </div>
                );
              })}
            </div>
          </div>

          <Field label="Remarks / Reason">
            {(id) => (
              <Textarea
                id={id}
                rows={2}
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="Any urgent details, drawing note or delivery instructions…"
              />
            )}
          </Field>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-line bg-canvas/60 px-5 py-3">
          <Button variant="ghost" className="mr-auto" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={busy} className="gap-1.5 shadow-copper" onClick={() => void submit()}>
            <Send className="size-3.5" /> Submit Request
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
