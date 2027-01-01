"use client";

/*
 * Quality inspection screens: the inspection form, the checklist editor, the
 * rework buttons and the Quality tab of a work order.
 */
import { usePermissions } from "@/auth/use-permissions";
import Link from "next/link";
import { useState } from "react";
import { ArrowDown, ArrowUp, CheckCheck, ClipboardCheck, ListChecks, Play, Plus, Printer, Trash2, Wrench } from "lucide-react";
import { ConfirmDialog, type Confirmation } from "@/components/masters/confirm-dialog";
import { Facts, FormGrid, Grid, nameIn, num, options, SelectField, StatusPill, TextField, toNumber, type Erp } from "@/components/ops/kit";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { newId } from "@/operations/core";
import { qcPosition } from "@/operations/manufacturing";
import { checklistFor, completeInspection, completeRework, failedChecks, openRework, resetChecklist, reworkLeft, saveChecklist, startRework } from "@/operations/quality";
import { run } from "@/operations/store";
import type { WorkOrder } from "@/types/manufacturing";
import type { MasterData } from "@/types/masters";
import type { ChecklistItem, Inspection } from "@/types/quality";
import { defaultWorker } from "./actions";
import { BASE, Drawer, workOrderPath, specSummary } from "./common";

const NONE = "__none";

export const printPath = (kind: "inspection" | "receipt", id: string) => `${BASE}/print?type=${kind}&id=${id}`;

const activeEmployees = (masters: MasterData) => masters.employees.filter((e) => e.status === "active");

const usualInspector = (masters: MasterData) => activeEmployees(masters).find((e) => e.employeeType === "Quality Inspector")?.id ?? "";

/* ====================== Checklist editor ====================== */

export function ChecklistDrawer({ erp: { data, masters }, categoryId: initial, onClose }: { erp: Erp; categoryId?: string; onClose: () => void }) {
  const categories = masters.categories.filter((c) => c.categoryType === "product" && c.status === "active");
  const itemsFor = (categoryId: string) => checklistFor(data, masters, categoryId).items.map((i) => ({ ...i }));
  const [categoryId, setCategoryId] = useState(initial || categories[0]?.id || "");
  const [items, setItems] = useState<ChecklistItem[]>(() => itemsFor(categoryId));
  const customised = data.checklists.some((c) => c.categoryId === categoryId);
  const change = (id: string, patch: Partial<ChecklistItem>) => setItems((all) => all.map((i) => (i.id === id ? { ...i, ...patch } : i)));
  const move = (index: number, by: -1 | 1) =>
    setItems((all) => {
      const next = [...all];
      [next[index], next[index + by]] = [next[index + by], next[index]];
      return next;
    });

  const save = async () => {
    const id = await run((d) => saveChecklist(d, masters, categoryId, items), "Checklist saved");
    if (id) onClose();
  };
  const restore = async () => {
    const id = await run((d) => resetChecklist(d, categoryId), "Suggested checklist restored");
    if (id) onClose();
  };

  return (
    <Drawer
      title="Inspection checklist"
      description="Used for every new inspection of this product category. Past inspections keep their own checks."
      onClose={onClose}
      footer={
        <>
          {customised && (
            <Button variant="ghost" className="mr-auto" onClick={() => void restore()}>
              Use suggested checks
            </Button>
          )}
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void save()}>Save checklist</Button>
        </>
      }
    >
      <SelectField
        label="Product category"
        value={categoryId}
        onChange={(value) => {
          setCategoryId(value);
          setItems(itemsFor(value));
        }}
        options={options(categories)}
      />
      <ol className="space-y-2">
        {items.map((item, i) => (
          <li key={item.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-line p-2.5">
            <Input aria-label={`Check ${i + 1}`} className="h-8 min-w-40 flex-1" value={item.label} onChange={(e) => change(item.id, { label: e.target.value })} />
            <label className="flex items-center gap-1.5 text-xs text-muted">
              <input type="checkbox" checked={item.important} onChange={(e) => change(item.id, { important: e.target.checked })} />
              Important
            </label>
            <Button variant="ghost" size="icon" className="size-8" aria-label={`Move check ${i + 1} up`} disabled={i === 0} onClick={() => move(i, -1)}>
              <ArrowUp />
            </Button>
            <Button variant="ghost" size="icon" className="size-8" aria-label={`Move check ${i + 1} down`} disabled={i === items.length - 1} onClick={() => move(i, 1)}>
              <ArrowDown />
            </Button>
            <Button variant="ghost" size="icon" className="size-8" aria-label={`Remove check ${i + 1}`} onClick={() => setItems((all) => all.filter((x) => x.id !== item.id))}>
              <Trash2 />
            </Button>
          </li>
        ))}
      </ol>
      <Button variant="outline" size="sm" onClick={() => setItems((all) => [...all, { id: newId(), label: "", important: false }])}>
        <Plus /> Add check
      </Button>
    </Drawer>
  );
}

/* ====================== Inspection ====================== */

type Answer = { result: "pass" | "fail" | ""; remarks: string };
const BLANK: Answer = { result: "", remarks: "" };

export function InspectionDrawer({ erp, order, onClose }: { erp: Erp; order: WorkOrder; onClose: () => void }) {
  const { data, masters } = erp;
  const position = qcPosition(data, order);
  const product = masters.products.find((p) => p.id === order.productId);
  const list = checklistFor(data, masters, product?.categoryId ?? "");
  const unit = masters.units.find((u) => u.id === product?.defaultUnitId)?.symbol ?? "";
  const stores = masters.warehouses.filter((w) => w.status === "active");
  const finishedStore = stores.find((w) => w.warehouseType === "Finished Goods") ?? stores[0];
  const placesIn = (warehouseId: string) => masters.warehouses.find((w) => w.id === warehouseId)?.locations?.filter((l) => l.active) ?? [];

  const [inspector, setInspector] = useState(() => usualInspector(masters));
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [inspectedText, setInspected] = useState(() => String(position.awaiting));
  // Follows the other figures until it is typed into.
  const [acceptedText, setAccepted] = useState<string | null>(null);
  const [reworkText, setRework] = useState("");
  const [rejectedText, setRejected] = useState("");
  const [head, setHead] = useState(() => ({
    reworkOperationId: order.operations.at(-1)?.id ?? "",
    reworkReason: "",
    rejectReason: "",
    remarks: "",
    warehouseId: finishedStore?.id ?? "",
    locationId: placesIn(finishedStore?.id ?? "")[0]?.id ?? "",
  }));
  const [editing, setEditing] = useState(false);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const set = (key: keyof typeof head) => (value: string) => setHead((h) => ({ ...h, [key]: value }));
  const answer = (id: string, patch: Partial<Answer>) => setAnswers((all) => ({ ...all, [id]: { ...(all[id] ?? BLANK), ...patch } }));

  const count = (text: string) => (text.trim() ? toNumber(text) : 0);
  const inspected = count(inspectedText);
  const rework = count(reworkText);
  const rejected = count(rejectedText);
  const accepted = acceptedText === null ? Math.max(inspected - rework - rejected, 0) || 0 : count(acceptedText);
  const balanced = accepted + rework + rejected === inspected;
  const marked = list.items.map((item) => ({ ...item, result: answers[item.id]?.result ?? "" }));
  const failed = failedChecks(marked);
  const failedImportant = failed.filter((c) => c.important);
  const failedNames = failed.map((c) => c.label).join(", ");

  const save = async () => {
    const id = await run(
      (d, ctx) =>
        completeInspection(
          d,
          masters,
          order.id,
          {
            inspectorId: inspector,
            inspected,
            accepted,
            rework,
            rejected,
            checks: list.items.map((item) => ({ id: item.id, ...(answers[item.id] ?? BLANK) })),
            ...head,
          },
          ctx,
        ),
      accepted > 0 ? `Inspection completed. ${accepted} added to finished goods.` : "Inspection completed. Nothing was added to finished goods.",
    );
    if (id) onClose();
  };

  const complete = () => {
    if (failedImportant.length && accepted > 0) {
      setConfirmation({
        title: "Accept units with a failed important check?",
        message: `${failedImportant.map((c) => c.label).join(", ")} failed. ${accepted} ${unit} will still go into finished goods.`,
        confirmLabel: "Accept anyway",
        onConfirm: () => void save(),
      });
    } else void save();
  };

  if (editing) return <ChecklistDrawer erp={erp} categoryId={list.categoryId} onClose={() => setEditing(false)} />;

  const again = position.inspections.length > 0;
  return (
    <Drawer
      title={again ? "Reinspect product" : "Inspect product"}
      description={`${order.number} · ${order.productName} · ${position.awaiting} ${unit} waiting`}
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={complete}>
            <ClipboardCheck /> Complete Inspection
          </Button>
        </>
      }
    >
      <div className="rounded-xl bg-canvas p-3">
        <Facts
          items={[
            ["Product", `${order.productName} (${order.productCode})`],
            ["Specifications", specSummary(order.specs)],
            ["Manufactured", `${position.manufactured} of ${order.quantity} planned`],
          ]}
        />
        <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Completed operations">
          {order.operations.map((op) => (
            <li key={op.id} className="flex items-center gap-1 rounded-full border border-success/30 bg-success/10 px-2 py-0.5 text-[11px] font-medium text-[#047857]">
              <CheckCheck className="size-3" />
              {op.name}
            </li>
          ))}
        </ul>
      </div>

      <SelectField
        label="Inspector"
        required
        value={inspector}
        onChange={setInspector}
        options={activeEmployees(masters).map((e) => ({ value: e.id, label: `${e.name} (${e.employeeType})` }))}
      />

      <div>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <p className="text-[13px] font-semibold">Quality checks</p>
          <div className="flex gap-1.5">
            <Button variant="ghost" size="sm" onClick={() => setEditing(true)}>
              <ListChecks /> Edit checklist
            </Button>
            <Button variant="outline" size="sm" onClick={() => list.items.forEach((item) => answer(item.id, { result: "pass" }))}>
              <CheckCheck /> Mark all pass
            </Button>
          </div>
        </div>
        <ul className="divide-y divide-line/70 rounded-xl border border-line">
          {list.items.map((item) => {
            const given = answers[item.id] ?? BLANK;
            return (
              <li key={item.id} className="flex flex-wrap items-center gap-2 px-3 py-2">
                <p className="min-w-40 flex-1 text-[13px] font-medium">
                  {item.label}
                  {item.important && <span className="ml-1.5 text-[10px] font-semibold uppercase tracking-wide text-copper-dark">Important</span>}
                </p>
                <div role="radiogroup" aria-label={item.label} className="flex gap-1">
                  {(["pass", "fail"] as const).map((result) => (
                    <button
                      key={result}
                      type="button"
                      role="radio"
                      aria-checked={given.result === result}
                      onClick={() => answer(item.id, { result })}
                      className={cn(
                        "h-7 rounded-lg border px-3 text-xs font-semibold capitalize transition-colors",
                        given.result !== result && "border-line bg-white text-muted hover:text-charcoal",
                        given.result === result && result === "pass" && "border-success bg-success text-white",
                        given.result === result && result === "fail" && "border-critical bg-critical text-white",
                      )}
                    >
                      {result}
                    </button>
                  ))}
                </div>
                <Input
                  aria-label={`Remarks for ${item.label}`}
                  className={cn("h-7 text-xs", given.result === "fail" ? "w-full" : "w-36")}
                  placeholder="Remarks (optional)"
                  value={given.remarks}
                  onChange={(e) => answer(item.id, { remarks: e.target.value })}
                />
              </li>
            );
          })}
        </ul>
      </div>

      {failed.length > 0 && (
        <p role="alert" className={cn("rounded-lg border px-3 py-2 text-[13px] font-medium", failedImportant.length ? "border-critical/40 bg-critical/10 text-critical-dark" : "border-amber/45 bg-amber/10 text-[#945200]")}>
          {failedImportant.length ? "Important check failed: " : "Check failed: "}
          {(failedImportant.length ? failedImportant : failed).map((c) => c.label).join(", ")}. Consider rework or rejection before completing.
        </p>
      )}

      <div>
        <p className="mb-2 text-[13px] font-semibold">Quantities ({unit})</p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <TextField label="Inspected" value={inspectedText} onChange={setInspected} />
          <TextField label="Accepted" value={acceptedText ?? String(accepted)} onChange={setAccepted} />
          <TextField label="Rework" value={reworkText} onChange={setRework} placeholder="0" />
          <TextField label="Rejected" value={rejectedText} onChange={setRejected} placeholder="0" />
        </div>
        <p aria-live="polite" className={cn("mt-1.5 text-xs", balanced ? "text-muted" : "font-semibold text-critical-dark")}>
          Accepted + Rework + Rejected = {Number.isFinite(accepted + rework + rejected) ? num(accepted + rework + rejected) : "?"}
          {balanced ? ". Only accepted units go into finished goods." : `, but ${Number.isFinite(inspected) ? inspected : "?"} were inspected.`}
        </p>
      </div>

      {rework > 0 && (
        <div className="space-y-3 rounded-xl border border-amber/45 bg-amber/[0.06] p-3">
          <SelectField label="Send rework to" required value={head.reworkOperationId} onChange={set("reworkOperationId")} options={order.operations.map((o) => ({ value: o.id, label: o.name }))} />
          <TextField label="Reason for rework" required={!failedNames} value={head.reworkReason} onChange={set("reworkReason")} placeholder={failedNames || "What needs correcting"} />
        </div>
      )}
      {rejected > 0 && (
        <div className="rounded-xl border border-critical/40 bg-critical/[0.05] p-3">
          <TextField label="Reason for rejection" required={!failedNames} value={head.rejectReason} onChange={set("rejectReason")} placeholder={failedNames || "Why they cannot be used"} />
        </div>
      )}
      {accepted > 0 && (
        <FormGrid>
          <SelectField
            label="Finished goods warehouse"
            required
            value={head.warehouseId}
            onChange={(value) => setHead((h) => ({ ...h, warehouseId: value, locationId: placesIn(value)[0]?.id ?? "" }))}
            options={options(stores)}
          />
          {placesIn(head.warehouseId).length > 0 && (
            <SelectField
              label="Location"
              value={head.locationId || NONE}
              onChange={(value) => set("locationId")(value === NONE ? "" : value)}
              options={[{ value: NONE, label: "Not set" }, ...options(placesIn(head.warehouseId))]}
            />
          )}
        </FormGrid>
      )}
      <TextField label="Inspection remarks" value={head.remarks} onChange={set("remarks")} placeholder="Optional" />
      <ConfirmDialog confirmation={confirmation} onClose={() => setConfirmation(null)} />
    </Drawer>
  );
}

export function InspectButton({ erp, order, size }: { erp: Erp; order: WorkOrder; size?: "sm" }) {
  const [open, setOpen] = useState(false);
  const { can } = usePermissions();
  const position = qcPosition(erp.data, order);
  if (!can("quality.inspection", "create")) return null;
  return (
    <>
      {position.awaiting > 0 && (
        <Button size={size} onClick={() => setOpen(true)}>
          <ClipboardCheck /> {position.inspections.length ? "Reinspect" : "Inspect Product"}
        </Button>
      )}
      {open && <InspectionDrawer erp={erp} order={order} onClose={() => setOpen(false)} />}
    </>
  );
}

/* ====================== Rework ====================== */

function ReworkDoneDrawer({ erp: { data, masters }, inspection, worker: initial, onClose }: { erp: Erp; inspection: Inspection; worker: string; onClose: () => void }) {
  const left = reworkLeft(inspection);
  const [quantity, setQuantity] = useState(String(left));
  const [worker, setWorker] = useState(initial);
  const [remarks, setRemarks] = useState("");
  const save = async () => {
    const id = await run((d, ctx) => completeRework(d, masters, inspection.id, { quantity: toNumber(quantity), workerId: worker, remarks }, ctx), "Rework completed. Ready for reinspection.");
    if (id) onClose();
  };
  const order = data.workOrders.find((o) => o.id === inspection.workOrderId);
  return (
    <Drawer
      title="Rework completed"
      description={`${inspection.workOrderNumber} · ${order?.productName ?? ""} · ${inspection.reworkOperationName}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void save()}>Send for reinspection</Button>
        </>
      }
    >
      <p className="rounded-lg bg-canvas px-3 py-2 text-[13px]">
        Reason: <strong>{inspection.reworkReason}</strong>
      </p>
      <TextField label="Reworked quantity" required value={quantity} onChange={setQuantity} hint={`${left} waiting`} />
      <SelectField label="Worker / supervisor" required value={worker} onChange={setWorker} options={options(activeEmployees(masters))} />
      <TextField label="Remarks" value={remarks} onChange={setRemarks} placeholder="Optional" />
    </Drawer>
  );
}

export function ReworkActions({ erp, inspection, size = "sm" }: { erp: Erp; inspection: Inspection; size?: "sm" | "default" }) {
  const { data, masters } = erp;
  const [finishing, setFinishing] = useState(false);
  const { can } = usePermissions();
  const operation = data.workOrders.find((o) => o.id === inspection.workOrderId)?.operations.find((o) => o.id === inspection.reworkOperationId);
  const worker = inspection.reworkWorkerId || (operation ? defaultWorker(masters, operation) : "");
  if (reworkLeft(inspection) === 0 || !can("quality.inspection", "edit")) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {!inspection.reworkStartedAt && (
        <Button
          size={size}
          variant="outline"
          onClick={() => (worker ? void run((d, ctx) => startRework(d, masters, inspection.id, worker, ctx), `Rework started at ${inspection.reworkOperationName}`) : setFinishing(true))}
        >
          <Play /> Start rework
        </Button>
      )}
      <Button size={size} onClick={() => setFinishing(true)}>
        <Wrench /> Rework done
      </Button>
      {finishing && <ReworkDoneDrawer erp={erp} inspection={inspection} worker={worker} onClose={() => setFinishing(false)} />}
    </div>
  );
}

/* ====================== Work order Quality tab ====================== */

export function QualityTab({ erp, order }: { erp: Erp; order: WorkOrder }) {
  const { data, masters } = erp;
  const position = qcPosition(data, order);
  const rework = openRework(data, order.id);
  return (
    <div className="space-y-4">
      <SectionCard title="Inspection position" action={<InspectButton erp={erp} order={order} size="sm" />}>
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {([
            ["Manufactured", position.manufactured, ""],
            ["Accepted", position.accepted, "text-[#047857]"],
            ["Rework pending", position.reworkPending, "text-[#945200]"],
            ["Rejected", position.rejected, "text-critical-dark"],
            ["Awaiting inspection", position.awaiting, ""],
          ] as const).map(([label, value, tone]) => (
            <div key={label} className="rounded-xl border border-line px-3 py-2.5">
              <dt className="text-xs text-muted">{label}</dt>
              <dd className={cn("text-xl font-semibold tabular-nums", tone || "text-charcoal")}>{value}</dd>
            </div>
          ))}
        </dl>
        {position.manufactured === 0 && <p className="mt-3 text-[13px] text-muted">Inspection opens when every operation is complete.</p>}
      </SectionCard>

      {rework.length > 0 && (
        <SectionCard title="Rework" description="Finish the correction, then inspect these units again.">
          <ul className="space-y-2">
            {rework.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber/45 bg-amber/[0.06] px-3 py-2.5">
                <div className="text-[13px]">
                  <p className="font-semibold">
                    {reworkLeft(i)} {i.unit} at {i.reworkOperationName}
                    {i.reworkStartedAt && <StatusPill status="in_progress" />}
                  </p>
                  <p className="text-xs text-muted">
                    {i.reworkReason} · from {i.number}
                  </p>
                </div>
                <ReworkActions erp={erp} inspection={i} />
              </li>
            ))}
          </ul>
        </SectionCard>
      )}

      <SectionCard title="Inspections">
        <Grid
          head={["Inspection", "Inspector", "Inspected", "Accepted", "Rework", "Rejected", "Checks and reasons", "Print"]}
          numeric={[2, 3, 4, 5]}
          empty="No inspection has been recorded."
          rows={position.inspections.map((i) => [
            <span key="n" className="whitespace-nowrap">
              <span className="font-mono text-[11.5px] font-semibold">{i.number}</span>
              <span className="block text-xs text-muted">
                {formatDate(i.date)}
                {i.round > 1 && " · reinspection"}
              </span>
            </span>,
            nameIn(masters.employees, i.inspectorId),
            i.inspected,
            i.accepted,
            i.rework,
            i.rejected,
            <span key="c" className="block min-w-48 text-xs">
              <span className={failedChecks(i.checks).length ? "font-semibold text-critical-dark" : "text-muted"}>
                {failedChecks(i.checks).length ? `Failed: ${failedChecks(i.checks).map((c) => c.label).join(", ")}` : "All checks passed"}
              </span>
              {i.reworkReason && <span className="block">Rework: {i.reworkReason}</span>}
              {i.rejectReason && <span className="block">Rejected: {i.rejectReason}</span>}
              {i.remarks && <span className="block text-muted">{i.remarks}</span>}
            </span>,
            <span key="p" className="flex flex-wrap gap-1">
              <Button asChild variant="outline" size="sm">
                <Link href={printPath("inspection", i.id)}>
                  <Printer /> Report
                </Link>
              </Button>
              {i.receiptNumber && (
                <Button asChild variant="outline" size="sm">
                  <Link href={printPath("receipt", i.id)}>
                    <Printer /> {i.receiptNumber}
                  </Link>
                </Button>
              )}
            </span>,
          ])}
        />
      </SectionCard>
    </div>
  );
}

/** Link to a work order's Quality tab. */
export const qualityPath = (orderId: string) => workOrderPath(orderId, "quality");
