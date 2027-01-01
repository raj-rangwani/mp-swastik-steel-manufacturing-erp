"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { ArrowDown, ArrowUp, CheckCircle2, ChevronDown, Clock, Layers, Plus, Route, Trash2 } from "lucide-react";
import { ConfirmDialog, type Confirmation } from "@/components/masters/confirm-dialog";
import { Cell, DataTable, ErpGate, nameIn, num, options, RequiredMark, SampleTag, SelectField, StatusPill, TextField, toNumber, type Erp } from "@/components/ops/kit";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Select } from "@/components/ui/select";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { newId, qty } from "@/operations/core";
import { bomAction, quantityPerProduct, routingAction, saveBom, saveRouting } from "@/operations/manufacturing";
import { emptyComponent, productKind, TEMPLATE_NAMES, templateComponents, templateSteps, type ProductKind } from "@/operations/manufacturing-templates";
import { run } from "@/operations/store";
import type { Bom, BomComponent, CalcMethod, Routing, RunBasis } from "@/types/manufacturing";
import { BASE, Drawer, ManufacturingHeader, todayDate } from "./common";

const METHODS: { value: CalcMethod; label: string; rate: string }[] = [
  { value: "fixed", label: "Fixed quantity per product", rate: "Quantity" },
  { value: "per_sqm", label: "Per square metre", rate: "Per sq.m" },
  { value: "per_sqft", label: "Per square foot", rate: "Per sq.ft" },
  { value: "per_metre", label: "Per running metre", rate: "Per metre" },
  { value: "formula", label: "Size formula", rate: "Per metre of formula" },
];

const BASES: { value: RunBasis; label: string }[] = [
  { value: "perimeter", label: "All four sides" },
  { value: "frame", label: "Frame: two sides and top" },
  { value: "width", label: "Width" },
  { value: "height", label: "Height" },
];

/* ====================== BOM editor ====================== */

type Row = { key: string; id?: string; materialId: string; method: CalcMethod; rate: string; basis: RunBasis; widthFactor: string; heightFactor: string; extra: string; wastagePercent: string; notes: string };

const toRow = (c: Omit<BomComponent, "id" | "materialCode" | "materialName" | "unit"> & { id?: string }): Row => ({
  key: c.id ?? newId(),
  id: c.id,
  materialId: c.materialId,
  method: c.method,
  rate: c.rate === null ? "" : String(c.rate),
  basis: c.basis,
  widthFactor: String(c.widthFactor || ""),
  heightFactor: String(c.heightFactor || ""),
  extra: String(c.extra || ""),
  wastagePercent: String(c.wastagePercent || ""),
  notes: c.notes,
});

const amount = (text: string) => (text.trim() ? toNumber(text) : 0);

function BomDrawer({ erp: { masters }, bom, productId: initial, onClose, onSwitch }: { erp: Erp; bom?: Bom; productId?: string; onClose: () => void; onSwitch: (id: string) => void }) {
  const editable = !bom || bom.status === "draft";
  const [head, setHead] = useState(() => ({ productId: bom?.productId ?? initial ?? "", variant: bom?.variant ?? "", date: bom?.date ?? todayDate(), notes: bom?.notes ?? "" }));
  const [rows, setRows] = useState<Row[]>(() => bom?.components.map(toRow) ?? [toRow(emptyComponent())]);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const set = (key: keyof typeof head) => (value: string) => setHead((h) => ({ ...h, [key]: value }));
  const change = (key: string, patch: Partial<Row>) => setRows((all) => all.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const product = masters.products.find((p) => p.id === head.productId);
  const size = { width: product?.width ?? null, height: product?.height ?? null };
  const kind = productKind(masters, product);

  const components = () =>
    rows.map((r) => ({
      id: r.id,
      materialId: r.materialId,
      method: r.method,
      rate: r.rate.trim() ? toNumber(r.rate) : null,
      basis: r.basis,
      widthFactor: amount(r.widthFactor),
      heightFactor: amount(r.heightFactor),
      extra: amount(r.extra),
      wastagePercent: amount(r.wastagePercent),
      notes: r.notes,
    }));

  const save = async (activate: boolean) => {
    const id = await run(
      (d, ctx) => {
        const saved = saveBom(d, masters, { ...head, components: components() }, ctx, bom?.id);
        return activate ? bomAction(saved.data, ctx, saved.id, "activate") : saved;
      },
      activate ? "BOM saved and activated" : "BOM saved as draft",
    );
    if (id) onClose();
  };

  const act = async (action: "activate" | "deactivate" | "new_version", done: string) => {
    const id = await run((d, ctx) => bomAction(d, ctx, bom!.id, action), done);
    if (!id) return;
    if (action === "new_version") onSwitch(id);
    else onClose();
  };

  /** Quantity for one product at its master size, when it can be worked out. */
  const preview = (row: Row, index: number) => {
    try {
      const c = components()[index];
      return num(qty(quantityPerProduct({ ...c, id: row.key, materialCode: "", materialName: "this material", unit: "" }, size)));
    } catch {
      return null;
    }
  };

  return (
    <Drawer
      title={bom ? `${bom.number} · version ${bom.version}` : "New bill of materials"}
      description={editable ? "Quantities are per one product. Leave a quantity empty until it is confirmed." : "Activated versions are not edited, so earlier work orders keep their figures."}
      onClose={onClose}
      footer={
        editable ? (
          <>
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button variant="outline" onClick={() => void save(false)}>
              Save draft
            </Button>
            <Button onClick={() => void save(true)}>Save and activate</Button>
          </>
        ) : (
          <>
            <Button variant="outline" onClick={onClose}>
              Close
            </Button>
            {bom.status === "active" ? (
              <Button
                variant="outline"
                onClick={() =>
                  setConfirmation({ title: "Deactivate this BOM?", message: "New work orders will not be able to use it.", confirmLabel: "Deactivate", onConfirm: () => void act("deactivate", "BOM deactivated") })
                }
              >
                Deactivate
              </Button>
            ) : (
              <Button variant="outline" onClick={() => void act("activate", "BOM activated")}>
                Activate
              </Button>
            )}
            <Button onClick={() => void act("new_version", "New version created as a draft")}>Create new version</Button>
          </>
        )
      }
    >
      <fieldset disabled={!editable} className="space-y-4">
        <div className="rounded-xl border border-line/85 bg-canvas/40 p-3.5 sm:p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <SelectField
              label="Product"
              required
              disabled={!editable}
              value={head.productId}
              onChange={set("productId")}
              options={masters.products.filter((p) => p.status === "active" || p.id === head.productId).map((p) => ({ value: p.id, label: `${p.name} (${p.code})` }))}
              hint={product && (size.width && size.height ? `Master size ${size.width} × ${size.height} mm` : "No size in the Product Master")}
            />
            <TextField label="Product variant" value={head.variant} onChange={set("variant")} placeholder="Standard" />
            <TextField label="Effective date" required type="date" value={head.date} onChange={set("date")} />
            <TextField label="Notes" value={head.notes} onChange={set("notes")} placeholder="Optional" />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <p className="text-[12.5px] font-bold uppercase tracking-wider text-steel">
              Materials
              <RequiredMark />
            </p>
            <span className="rounded-full bg-canvas px-2 py-0.5 font-mono text-[10.5px] font-semibold text-charcoal ring-1 ring-line">
              {rows.length}
            </span>
          </div>
          {editable && product && rows.every((r) => !r.materialId) && (
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5 border-copper/40 bg-copper/[0.05] text-xs text-copper-dark hover:bg-copper/10"
              onClick={() => {
                const listed = templateComponents(masters, kind);
                if (listed.length) setRows(listed.map(toRow));
              }}
            >
              <Layers className="size-3.5" /> Load usual {kind} materials
            </Button>
          )}
        </div>

        <div className="space-y-3">
          {rows.map((row, i) => {
            const material = masters.materials.find((m) => m.id === row.materialId);
            const unit = masters.units.find((u) => u.id === material?.consumptionUnitId)?.symbol ?? "";
            const method = METHODS.find((m) => m.value === row.method)!;
            const each = material ? preview(row, i) : null;
            return (
              <div
                key={row.key}
                className="overflow-hidden rounded-xl border border-line/90 bg-white shadow-[0_2px_8px_-5px_rgb(19_29_38_/_0.12)] transition-colors hover:border-copper-light/60"
              >
                {/* Mobile-proof card header */}
                <div className="flex items-center justify-between gap-2 border-b border-line/65 bg-canvas/45 px-3 py-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="grid size-6 shrink-0 place-items-center rounded-md bg-charcoal font-mono text-[10.5px] font-bold text-copper-light">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <span className="truncate text-xs font-semibold text-charcoal">
                      {material ? material.name : `Material ${i + 1}`}
                    </span>
                    {material && (
                      <span className="hidden rounded bg-white px-1.5 py-0.5 font-mono text-[10px] font-medium text-steel ring-1 ring-line sm:inline">
                        {material.code}
                      </span>
                    )}
                  </div>
                  {editable && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-7 shrink-0 text-muted hover:bg-critical/10 hover:text-critical-dark"
                      aria-label={`Remove row ${i + 1}`}
                      onClick={() => setRows((all) => all.filter((r) => r.key !== row.key))}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  )}
                </div>

                <div className="space-y-2.5 p-3">
                  <Select
                    label={`Material, row ${i + 1}`}
                    className="w-full min-w-0"
                    disabled={!editable}
                    value={row.materialId}
                    options={options(masters.materials.filter((m) => m.status === "active" || m.id === row.materialId))}
                    onValueChange={(v) => change(row.key, { materialId: v })}
                  />

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-[minmax(0,1fr)_8.5rem_6.5rem]">
                    <label className="text-[11px] font-medium text-muted">
                      Calculation
                      <Select label={`Calculation, row ${i + 1}`} className="mt-0.5 h-9 w-full" disabled={!editable} value={row.method} options={METHODS} onValueChange={(v) => change(row.key, { method: v as CalcMethod })} />
                    </label>
                    <label className="text-[11px] font-medium text-muted">
                      {method.rate} {unit && `(${unit})`}
                      <Cell label={`Quantity rule, row ${i + 1}`} className="mt-0.5 h-9 w-full" value={row.rate} onChange={(v) => change(row.key, { rate: v })} />
                    </label>
                    <label className="text-[11px] font-medium text-muted">
                      Wastage %
                      <Cell label={`Wastage, row ${i + 1}`} className="mt-0.5 h-9 w-full" value={row.wastagePercent} onChange={(v) => change(row.key, { wastagePercent: v })} />
                    </label>
                  </div>

                  {row.method === "per_metre" && (
                    <label className="block text-[11px] font-medium text-muted">
                      Measured along
                      <Select label={`Measured along, row ${i + 1}`} className="mt-0.5 h-9 w-full" disabled={!editable} value={row.basis} options={BASES} onValueChange={(v) => change(row.key, { basis: v as RunBasis })} />
                    </label>
                  )}

                  {row.method === "formula" && (
                    <div className="rounded-lg bg-canvas/55 p-2.5">
                      <p className="mb-1.5 text-[11px] text-muted">Length in metres = (width × A) + (height × B) + C</p>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                        {([["widthFactor", "A: times width"], ["heightFactor", "B: times height"], ["extra", "C: extra metres"]] as const).map(([key, label]) => (
                          <label key={key} className="text-[11px] text-muted">
                            {label}
                            <Cell label={`${label}, row ${i + 1}`} className="mt-0.5 h-8 w-full" value={row[key]} onChange={(v) => change(row.key, { [key]: v })} />
                          </label>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <Input aria-label={`Notes, row ${i + 1}`} className="h-8 w-full min-w-0 flex-1 text-xs" placeholder="Notes (optional)" value={row.notes} onChange={(e) => change(row.key, { notes: e.target.value })} />
                    {material && (
                      <p className="shrink-0 text-[11px]">
                        {!row.rate.trim() ? (
                          <span className="inline-flex rounded-full bg-amber/15 px-2 py-0.5 font-semibold text-[#a35a00]">
                            Quantity rule not set
                          </span>
                        ) : each ? (
                          <span className="inline-flex rounded-full bg-success/12 px-2 py-0.5 font-semibold text-[#047857]">
                            {each} {unit} / product
                          </span>
                        ) : (
                          <span className="inline-flex rounded-full bg-steel/10 px-2 py-0.5 font-medium text-steel">
                            Uses work order size
                          </span>
                        )}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {editable && (
          <Button
            type="button"
            variant="outline"
            className="w-full border-dashed border-copper/45 bg-copper/[0.03] py-2.5 text-xs font-semibold text-copper-dark hover:border-copper hover:bg-copper/[0.08]"
            onClick={() => setRows((all) => [...all, toRow(emptyComponent())])}
          >
            <Plus className="size-4" /> Add another material
          </Button>
        )}
      </fieldset>
      <ConfirmDialog confirmation={confirmation} onClose={() => setConfirmation(null)} />
    </Drawer>
  );
}

/* ====================== Routing editor ====================== */

const NONE = "__none";
type Step = { key: string; id?: string; name: string; workCentreId: string; departmentId: string; machineId: string; minutes: string; instructions: string };

const blankStep = (): Step => ({ key: newId(), name: "", workCentreId: "", departmentId: "", machineId: "", minutes: "", instructions: "" });

function RoutingDrawer({ erp: { masters }, routing, productId: initial, onClose }: { erp: Erp; routing?: Routing; productId?: string; onClose: () => void }) {
  const [name, setName] = useState(routing?.name ?? "");
  const [products, setProducts] = useState<string[]>(routing?.productIds ?? (initial ? [initial] : []));
  const [steps, setSteps] = useState<Step[]>(() => routing?.steps.map((s) => ({ ...s, key: s.id, minutes: s.minutes === null ? "" : String(s.minutes) })) ?? [blankStep()]);
  const change = (key: string, patch: Partial<Step>) => setSteps((all) => all.map((s) => (s.key === key ? { ...s, ...patch } : s)));
  const move = (index: number, by: -1 | 1) =>
    setSteps((all) => {
      const next = [...all];
      [next[index], next[index + by]] = [next[index + by], next[index]];
      return next;
    });
  const centres = masters.categories.filter((c) => c.categoryType === "work_centre" && c.status === "active");
  const departments = masters.categories.filter((c) => c.categoryType === "department" && c.status === "active");
  const optional = (list: { id: string; name: string }[]) => [{ value: NONE, label: "Not set" }, ...options(list)];
  const pick = (value: string) => (value === NONE ? "" : value);
  const fromTemplate = (kind: ProductKind) => {
    setSteps(templateSteps(masters, kind).map((s) => ({ ...s, key: newId(), minutes: "" })));
    if (!name.trim()) setName(kind === "door" ? "Fire door" : "Rolling shutter");
  };

  const save = async () => {
    const id = await run(
      (d, ctx) =>
        saveRouting(
          d,
          masters,
          { name, productIds: products, steps: steps.map((s) => ({ id: s.id, name: s.name, workCentreId: s.workCentreId, departmentId: s.departmentId, machineId: s.machineId, minutes: s.minutes.trim() ? toNumber(s.minutes) : null, instructions: s.instructions })) },
          ctx,
          routing?.id,
        ),
      "Routing saved",
    );
    if (id) onClose();
  };

  return (
    <Drawer
      title={routing ? routing.name : "New routing"}
      description="The order here is the order on the shop floor. Quality inspection follows automatically."
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void save()}>Save routing</Button>
        </>
      }
    >
      <div className="rounded-xl border border-line/85 bg-canvas/40 p-3.5">
        <TextField label="Routing name" required value={name} onChange={setName} placeholder="e.g. Fire door production" />
      </div>

      <details className="group overflow-hidden rounded-xl border border-line/90 bg-white" open={!routing || undefined}>
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 bg-canvas/40 px-3.5 py-2.5 text-[13px] font-semibold text-charcoal hover:bg-canvas/75">
          <span>Products that use this routing ({products.length})</span>
          <ChevronDown className="size-4 text-muted transition-transform group-open:rotate-180" />
        </summary>
        <div className="grid max-h-48 grid-cols-1 gap-1.5 overflow-y-auto border-t border-line p-3 sm:grid-cols-2">
          {masters.products
            .filter((p) => p.status === "active" || products.includes(p.id))
            .map((p) => (
              <label key={p.id} className="flex min-h-8 cursor-pointer items-center gap-2 rounded-lg px-2 py-1 text-[13px] hover:bg-canvas/60">
                <input
                  type="checkbox"
                  className="size-4 accent-copper"
                  checked={products.includes(p.id)}
                  onChange={(e) => setProducts((all) => (e.target.checked ? [...all, p.id] : all.filter((x) => x !== p.id)))}
                />
                <span className="truncate">{p.name}</span>
              </label>
            ))}
        </div>
      </details>

      {steps.every((s) => !s.name.trim()) && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-copper/25 bg-copper/[0.04] px-3.5 py-2.5 text-xs font-medium text-charcoal">
          <span>Start from a template:</span>
          {(["door", "shutter"] as const).map((kind) => (
            <Button key={kind} variant="outline" size="sm" className="h-7 gap-1 bg-white text-xs" onClick={() => fromTemplate(kind)}>
              <Route className="size-3.5 text-copper-dark" /> {TEMPLATE_NAMES[kind]}
            </Button>
          ))}
        </div>
      )}

      <div className="flex items-center justify-between">
        <p className="text-[12.5px] font-bold uppercase tracking-wider text-steel">Shop-Floor Operations</p>
        <span className="rounded-full bg-canvas px-2 py-0.5 font-mono text-[10.5px] font-semibold text-charcoal ring-1 ring-line">
          {steps.length} {steps.length === 1 ? "stage" : "stages"}
        </span>
      </div>

      <ol className="space-y-2.5">
        {steps.map((step, i) => (
          <li
            key={step.key}
            className="overflow-hidden rounded-xl border border-line/90 bg-white shadow-[0_2px_8px_-5px_rgb(19_29_38_/_0.12)] transition-colors hover:border-copper-light/60"
          >
            {/* Mobile-proof header: step badge + input wraps safely on narrow phones */}
            <div className="flex flex-wrap items-center gap-2 border-b border-line/65 bg-canvas/40 px-3 py-2 sm:flex-nowrap">
              <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-charcoal text-xs font-bold text-copper-light">
                {i + 1}
              </span>
              <Input
                aria-label={`Operation name ${i + 1}`}
                className="h-8 min-w-[140px] flex-1 bg-white text-xs font-semibold sm:text-[13px]"
                placeholder="Operation name"
                value={step.name}
                onChange={(e) => change(step.key, { name: e.target.value })}
              />
              <div className="ml-auto flex shrink-0 items-center gap-0.5">
                <Button variant="ghost" size="icon" className="size-7 text-steel hover:bg-canvas" aria-label={`Move operation ${i + 1} up`} disabled={i === 0} onClick={() => move(i, -1)}>
                  <ArrowUp className="size-3.5" />
                </Button>
                <Button variant="ghost" size="icon" className="size-7 text-steel hover:bg-canvas" aria-label={`Move operation ${i + 1} down`} disabled={i === steps.length - 1} onClick={() => move(i, 1)}>
                  <ArrowDown className="size-3.5" />
                </Button>
                <Button variant="ghost" size="icon" className="size-7 text-muted hover:bg-critical/10 hover:text-critical-dark" aria-label={`Remove operation ${i + 1}`} onClick={() => setSteps((all) => all.filter((s) => s.key !== step.key))}>
                  <Trash2 className="size-3.5" />
                </Button>
              </div>
            </div>

            <div className="space-y-2.5 p-3">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <label className="text-[11px] font-medium text-muted">
                  Work centre
                  <Select label={`Work centre ${i + 1}`} className="mt-0.5 h-9 w-full" value={step.workCentreId || NONE} options={optional(centres)} onValueChange={(v) => change(step.key, { workCentreId: pick(v) })} />
                </label>
                <label className="text-[11px] font-medium text-muted">
                  Department
                  <Select label={`Department ${i + 1}`} className="mt-0.5 h-9 w-full" value={step.departmentId || NONE} options={optional(departments)} onValueChange={(v) => change(step.key, { departmentId: pick(v) })} />
                </label>
              </div>
              <details className="group rounded-lg bg-canvas/45 px-2.5 py-2">
                <summary className="flex cursor-pointer list-none items-center justify-between text-[11.5px] font-semibold text-copper-dark">
                  <span>Machine, duration &amp; instructions</span>
                  <ChevronDown className="size-3.5 transition-transform group-open:rotate-180" />
                </summary>
                <div className="mt-2.5 grid grid-cols-1 gap-2.5 border-t border-line/65 pt-2.5 sm:grid-cols-2">
                  <label className="text-[11px] font-medium text-muted">
                    Default machine
                    <Select label={`Machine ${i + 1}`} className="mt-0.5 h-8 w-full bg-white" value={step.machineId || NONE} options={optional(masters.machines.filter((m) => m.status === "active" || m.id === step.machineId))} onValueChange={(v) => change(step.key, { machineId: pick(v) })} />
                  </label>
                  <label className="text-[11px] font-medium text-muted">
                    Expected minutes per unit
                    <Cell label={`Minutes ${i + 1}`} className="mt-0.5 h-8 w-full bg-white" value={step.minutes} onChange={(v) => change(step.key, { minutes: v })} />
                  </label>
                  <label className="text-[11px] font-medium text-muted sm:col-span-2">
                    Work instructions
                    <Input aria-label={`Instructions ${i + 1}`} className="mt-0.5 h-8 bg-white text-xs" placeholder="Optional notes for the operator…" value={step.instructions} onChange={(e) => change(step.key, { instructions: e.target.value })} />
                  </label>
                </div>
              </details>
            </div>
          </li>
        ))}
      </ol>
      <Button
        type="button"
        variant="outline"
        className="w-full border-dashed border-copper/45 bg-copper/[0.03] py-2.5 text-xs font-semibold text-copper-dark hover:border-copper hover:bg-copper/[0.08]"
        onClick={() => setSteps((all) => [...all, blankStep()])}
      >
        <Plus className="size-4" /> Add another operation
      </Button>
    </Drawer>
  );
}

/* ====================== Page ====================== */

type View = "bom" | "routing";
/** `id` is empty for a new record. */
type Open = { kind: View; id: string; productId?: string };

function Page(erp: Erp) {
  const { data, masters } = erp;
  const params = useSearchParams();
  const router = useRouter();
  const tab: View = params.get("view") === "routing" ? "routing" : "bom";
  const listPath = (view: View) => (view === "routing" ? `${BASE}/bom?view=routing` : `${BASE}/bom`);
  // What a link asks to open: ?bom=<id>, or ?new=<product id> (which may be empty).
  const fromLink: Open | null = params.get("bom")
    ? { kind: "bom", id: params.get("bom")! }
    : params.get("new") !== null
      ? { kind: tab, id: "", productId: params.get("new") || undefined }
      : null;
  const [open, setOpen] = useState<Open | null>(null);
  const shown = open ?? fromLink;
  const close = () => {
    setOpen(null);
    // Clear the query, so the same link opens the editor again next time.
    if (fromLink) router.replace(listPath(tab), { scroll: false });
  };

  const activeBoms = data.boms.filter((b) => b.status === "active").length;
  const draftBoms = data.boms.filter((b) => b.status === "draft").length;
  const activeRoutings = data.routings.filter((r) => r.status === "active").length;
  const coveredProducts = new Set(data.boms.filter((b) => b.status === "active").map((b) => b.productId)).size;

  const stats = [
    { label: "Active BOMs", value: activeBoms, hint: "Ready for work orders", icon: CheckCircle2, bar: "from-success to-[#34d399]", wash: "from-success/[0.07]", iconClass: "bg-success/15 text-[#047857] ring-1 ring-success/25" },
    { label: "Draft BOMs", value: draftBoms, hint: "Pending activation", icon: Clock, bar: "from-amber to-[#fbbf24]", wash: "from-amber/[0.08]", iconClass: "bg-amber/18 text-[#a35a00] ring-1 ring-amber/25" },
    { label: "Active Routings", value: activeRoutings, hint: "Shop-floor templates", icon: Route, bar: "from-blue-700 to-sky-400", wash: "from-blue-600/[0.08]", iconClass: "bg-steel/15 text-steel ring-1 ring-steel/20" },
    { label: "Products Covered", value: coveredProducts, hint: `of ${masters.products.filter((p) => p.status === "active").length} active products`, icon: Layers, bar: "from-copper to-copper-light", wash: "from-copper/[0.07]", iconClass: "bg-copper/15 text-copper-dark ring-1 ring-copper/20" },
  ];

  return (
    <div className="space-y-4">
      <ManufacturingHeader
        tab="bom"
        description="What each product is made of, and the operations it passes through."
        actions={
          <Button className="shadow-copper" onClick={() => setOpen({ kind: tab, id: "" })}>
            <Plus /> {tab === "bom" ? "Create BOM" : "Create routing"}
          </Button>
        }
      />

      {/* Responsive 2×2 mobile / 4-across desktop summary cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => {
          const Icon = s.icon;
          return (
            <Card key={s.label} className={cn("relative animate-rise overflow-hidden bg-linear-to-br to-white px-3.5 py-3 sm:px-4 sm:py-3.5", s.wash)}>
              <span className={cn("absolute inset-x-0 top-0 h-[3px] bg-linear-to-r", s.bar)} />
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-[11px] font-medium text-muted sm:text-xs">{s.label}</p>
                  <p className="mt-1 text-xl font-bold tabular-nums text-charcoal sm:text-2xl">{s.value}</p>
                </div>
                <span className={cn("grid size-8 shrink-0 place-items-center rounded-xl sm:size-9", s.iconClass)}>
                  <Icon className="size-4" />
                </span>
              </div>
              <p className="mt-1 truncate text-[10.5px] text-muted sm:text-[11.5px]">{s.hint}</p>
            </Card>
          );
        })}
      </div>

      <SegmentedControl<View>
        label="BOM or routing"
        value={tab}
        onChange={(next) => router.replace(listPath(next), { scroll: false })}
        options={[
          { value: "bom", label: `Bills of Material (${data.boms.length})`, icon: <Layers /> },
          { value: "routing", label: `Routings (${data.routings.length})`, icon: <Route /> },
        ]}
      />

      {tab === "bom" ? (
        <DataTable<Bom>
          rows={data.boms}
          rowKey={(b) => b.id}
          empty="No bill of materials yet. Create one for a product."
          searchLabel="Search BOMs"
          initialSort={{ key: "number", descending: true }}
          filters={[
            { label: "Product", value: (b) => b.productId, options: options(masters.products) },
            { label: "Status", value: (b) => b.status, options: [{ value: "draft", label: "Draft" }, { value: "active", label: "Active" }, { value: "inactive", label: "Inactive" }] },
          ]}
          columns={[
            {
              key: "number",
              label: "BOM",
              value: (b) => b.number,
              render: (b) => (
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <span className="rounded-md bg-canvas px-2 py-0.5 font-mono text-[11.5px] font-bold text-charcoal ring-1 ring-line/80">
                    {b.number}
                  </span>
                  <SampleTag record={b} />
                </span>
              ),
            },
            {
              key: "product",
              label: "Product",
              value: (b) => b.productName,
              render: (b) => <span className="font-semibold text-charcoal">{b.productName}</span>,
            },
            {
              key: "variant",
              label: "Variant",
              value: (b) => b.variant || "Standard",
              render: (b) => (
                <span className="inline-flex rounded-full bg-steel/10 px-2 py-0.5 text-[11px] font-medium text-steel">
                  {b.variant || "Standard"}
                </span>
              ),
            },
            {
              key: "version",
              label: "Ver.",
              value: (b) => b.version,
              align: "right",
              render: (b) => <span className="font-mono text-xs font-semibold text-steel">v{b.version}</span>,
            },
            {
              key: "materials",
              label: "Materials",
              value: (b) => b.components.length,
              align: "right",
              render: (b) => (
                <span className="inline-flex rounded-md bg-copper/10 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-copper-dark">
                  {b.components.length} items
                </span>
              ),
            },
            { key: "date", label: "Effective", value: (b) => b.date, render: (b) => <span className="whitespace-nowrap text-muted">{formatDate(b.date)}</span> },
            { key: "status", label: "Status", value: (b) => b.status, render: (b) => <StatusPill status={b.status} /> },
          ]}
          actions={(b) => (
            <Button variant="outline" size="sm" className="h-7 px-2.5 text-xs" onClick={() => setOpen({ kind: "bom", id: b.id })}>
              {b.status === "draft" ? "Edit" : "View"}
            </Button>
          )}
        />
      ) : (
        <DataTable<Routing>
          rows={data.routings}
          rowKey={(r) => r.id}
          empty="No routing yet. Create one, or start from a template."
          searchLabel="Search routings"
          columns={[
            {
              key: "name",
              label: "Routing",
              value: (r) => r.name,
              render: (r) => (
                <div className="min-w-36">
                  <span className="font-semibold text-charcoal">{r.name}</span>{" "}
                  <SampleTag record={r} />
                  <p className="mt-0.5 text-[10.5px] font-medium text-steel">
                    {r.steps.length} {r.steps.length === 1 ? "stage" : "stages"}
                  </p>
                </div>
              ),
            },
            {
              key: "steps",
              label: "Operations Flow",
              value: (r) => r.steps.map((s) => s.name).join(" "),
              render: (r) => (
                <div className="flex max-w-xl flex-wrap items-center gap-1 py-0.5">
                  {r.steps.slice(0, 5).map((s, idx) => (
                    <span key={s.id} className="inline-flex items-center gap-1 text-[10.5px]">
                      <span className="rounded bg-canvas px-1.5 py-0.5 font-medium text-charcoal ring-1 ring-line/80">
                        {idx + 1}. {s.name}
                      </span>
                      {idx < Math.min(r.steps.length, 5) - 1 && <span className="text-muted">→</span>}
                    </span>
                  ))}
                  {r.steps.length > 5 && (
                    <span className="rounded-full bg-copper/10 px-2 py-0.5 text-[10px] font-semibold text-copper-dark">
                      +{r.steps.length - 5} more
                    </span>
                  )}
                </div>
              ),
            },
            {
              key: "products",
              label: "Products",
              value: (r) => r.productIds.map((id) => nameIn(masters.products, id)).join(", ") || "—",
              render: (r) => <span className="text-xs text-steel">{r.productIds.map((id) => nameIn(masters.products, id)).join(", ") || "—"}</span>,
            },
            { key: "status", label: "Status", value: (r) => r.status, render: (r) => <StatusPill status={r.status} /> },
          ]}
          actions={(r) => (
            <div className="flex justify-end gap-1.5">
              <Button variant="outline" size="sm" className="h-7 px-2.5 text-xs" onClick={() => setOpen({ kind: "routing", id: r.id })}>
                Edit
              </Button>
              <Button variant="ghost" size="sm" className="h-7 px-2.5 text-xs" onClick={() => void run((d, ctx) => routingAction(d, ctx, r.id, r.status === "active" ? "deactivate" : "activate"), `${r.name} ${r.status === "active" ? "deactivated" : "activated"}`)}>
                {r.status === "active" ? "Deactivate" : "Activate"}
              </Button>
            </div>
          )}
        />
      )}

      {shown?.kind === "bom" && (
        <BomDrawer key={shown.id} erp={erp} bom={data.boms.find((b) => b.id === shown.id)} productId={shown.productId} onClose={close} onSwitch={(id) => setOpen({ kind: "bom", id })} />
      )}
      {shown?.kind === "routing" && <RoutingDrawer key={shown.id} erp={erp} routing={data.routings.find((r) => r.id === shown.id)} productId={shown.productId} onClose={close} />}
    </div>
  );
}

export const BomAndRouting = () => <ErpGate>{(erp) => <Page {...erp} />}</ErpGate>;
