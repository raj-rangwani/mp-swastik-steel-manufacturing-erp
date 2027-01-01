/*
 * Manufacturing rules: bills of material, routings, work orders, material issue
 * and return, and shop-floor progress. Same shape as the other services: pure
 * functions that return new data or throw `RuleError`. Stock only ever changes
 * through `post`, and only for an issue or a return.
 */
import { isIsoDate } from "@/lib/date";
import type {
  Bom,
  BomComponent,
  MaterialDoc,
  MaterialDocLine,
  MaterialQuantity,
  ProductionEntry,
  ProductSpecs,
  Routing,
  RoutingStep,
  WorkOrder,
  WorkOrderMaterial,
  WorkOrderOperation,
} from "@/types/manufacturing";
import type { MasterData, MaterialMaster } from "@/types/masters";
import type { OperationsData, Priority, Requisition, RequisitionLine } from "@/types/operations";
import {
  activeMaterial,
  approver,
  check,
  checkQuantity,
  docBase,
  findDoc,
  newId,
  put,
  qty,
  round,
  stamp,
  sum,
  unitOf,
  type Context,
  type Result,
} from "./core";
import { balances, bucketKey, post, reservations } from "./stock";

/* ====================== Quantity rules ====================== */

export const SQFT_PER_SQM = 10.7639;

/** Whether a component has enough configured to calculate a quantity. */
export const componentReady = (c: Pick<BomComponent, "method" | "rate" | "widthFactor" | "heightFactor" | "extra">) =>
  Number(c.rate) > 0 && (c.method !== "formula" || c.widthFactor > 0 || c.heightFactor > 0 || c.extra > 0);

/** Quantity of one component for one product, in the consumption unit. */
export function quantityPerProduct(c: BomComponent, specs: Pick<ProductSpecs, "width" | "height">): number {
  check(componentReady(c), `Set the quantity rule for ${c.materialName} in the BOM.`);
  const rate = Number(c.rate);
  if (c.method === "fixed") return rate;
  const width = Number(specs.width) / 1000;
  const height = Number(specs.height) / 1000;
  const need = (ok: boolean, what: string) => check(ok, `Enter the ${what}: ${c.materialName} is calculated from the size.`);
  if (c.method === "per_sqm" || c.method === "per_sqft") {
    need(width > 0 && height > 0, "width and height");
    return rate * width * height * (c.method === "per_sqft" ? SQFT_PER_SQM : 1);
  }
  if (c.method === "per_metre") {
    const usesWidth = c.basis !== "height";
    const usesHeight = c.basis !== "width";
    need((!usesWidth || width > 0) && (!usesHeight || height > 0), usesWidth && usesHeight ? "width and height" : usesWidth ? "width" : "height");
    const length = { perimeter: 2 * (width + height), frame: width + 2 * height, width, height }[c.basis];
    return rate * length;
  }
  need((c.widthFactor === 0 || width > 0) && (c.heightFactor === 0 || height > 0), "width and height");
  return rate * (c.widthFactor * width + c.heightFactor * height + c.extra);
}

/** Smallest quantity the unit allows that covers `value`. */
function roundUp(value: number, precision: number) {
  const scale = 10 ** precision;
  return Math.ceil(value * scale - 1e-6) / scale;
}

const consumptionFactor = (material: MaterialMaster) => (material.consumptionUnitId === material.stockUnitId ? 1 : Number(material.consumptionFactor));

/** Material requirement of a BOM for a work order, in stock units. */
export function requirements(bom: Bom, masters: MasterData, specs: ProductSpecs, quantity: number): WorkOrderMaterial[] {
  return bom.components.map((c) => {
    const material = masters.materials.find((m) => m.id === c.materialId);
    check(material, `${c.materialName} is no longer in the Raw Material Master.`);
    const factor = consumptionFactor(material);
    check(factor > 0, `Set the consumption conversion for ${material.name} in the Raw Material Master.`);
    const { precision, symbol } = unitOf(masters, material.stockUnitId);
    const required = quantityPerProduct(c, specs) * quantity * factor;
    const wastage = (required * c.wastagePercent) / 100;
    return {
      materialId: material.id,
      materialCode: material.code,
      materialName: material.name,
      unit: symbol,
      required: qty(required),
      wastage: qty(wastage),
      planned: qty(roundUp(required + wastage, precision)),
    };
  });
}

/* ====================== BOM ====================== */

export type BomInput = Pick<Bom, "date" | "productId" | "variant" | "notes"> & {
  components: (Omit<BomComponent, "id" | "materialCode" | "materialName" | "unit"> & { id?: string })[];
};

const sameDesign = (a: Pick<Bom, "productId" | "variant">, b: Pick<Bom, "productId" | "variant">) =>
  a.productId === b.productId && a.variant.trim().toLowerCase() === b.variant.trim().toLowerCase();

const nextVersion = (boms: Bom[], design: Pick<Bom, "productId" | "variant">) =>
  boms.reduce((max, b) => (sameDesign(b, design) ? Math.max(max, b.version) : max), 0) + 1;

export function saveBom(data: OperationsData, masters: MasterData, input: BomInput, ctx: Context, id?: string): Result {
  const existing = id ? findDoc(data, "boms", id) : undefined;
  check(!existing || existing.status === "draft", "An activated BOM cannot be edited. Create a new version of it.");
  check(isIsoDate(input.date), "Effective date is required.");
  const product = masters.products.find((p) => p.id === input.productId);
  check(product, "Select a product from the Product Master.");
  check(product.status === "active", `${product.name} is inactive.`);
  check(input.components.length > 0, "Add at least one material.");
  check(new Set(input.components.map((c) => c.materialId)).size === input.components.length, "Each material can appear only once.");

  const components: BomComponent[] = input.components.map((line) => {
    const material = activeMaterial(masters, line.materialId);
    check(line.rate === null || (Number.isFinite(line.rate) && line.rate >= 0), `${material.name}: enter a valid quantity.`);
    check(line.wastagePercent >= 0 && line.wastagePercent <= 100, `${material.name}: wastage must be between 0 and 100%.`);
    for (const factor of [line.widthFactor, line.heightFactor, line.extra]) {
      check(Number.isFinite(factor) && factor >= 0, `${material.name}: formula values cannot be negative.`);
    }
    return {
      ...line,
      id: line.id ?? newId(),
      materialCode: material.code,
      materialName: material.name,
      unit: unitOf(masters, material.consumptionUnitId).symbol,
      notes: line.notes.trim(),
    };
  });

  const design = { productId: product.id, variant: input.variant.trim() };
  return put(data, "boms", {
    ...docBase(existing, data.boms, "BOM", input.date, ctx, existing ? "Edited" : "Created"),
    ...design,
    productCode: product.code,
    productName: product.name,
    version: existing && sameDesign(existing, design) ? existing.version : nextVersion(data.boms, design),
    status: "draft",
    notes: input.notes.trim(),
    components,
  });
}

export function bomAction(data: OperationsData, ctx: Context, id: string, action: "activate" | "deactivate" | "new_version"): Result {
  const bom = findDoc(data, "boms", id);
  if (action === "new_version") {
    const version = nextVersion(data.boms, bom);
    const draft: Bom = {
      ...bom,
      ...docBase(undefined, data.boms, "BOM", ctx.today, ctx, `Created from ${bom.number} (version ${bom.version})`),
      version,
      status: "draft",
      components: bom.components.map((c) => ({ ...c, id: newId() })),
    };
    return put(data, "boms", draft);
  }
  if (action === "deactivate") {
    check(bom.status === "active", "Only the active BOM can be deactivated.");
    return put(data, "boms", stamp({ ...bom, status: "inactive" }, ctx, "Deactivated"));
  }
  check(bom.status !== "active", "This BOM is already active.");
  const unset = bom.components.filter((c) => !componentReady(c));
  check(unset.length === 0, `Set the quantity rule for ${unset.map((c) => c.materialName).join(", ")} before activating.`);
  // One active version per product and variant.
  const boms = data.boms.map((other) => (other.id !== bom.id && other.status === "active" && sameDesign(other, bom) ? stamp({ ...other, status: "inactive" as const }, ctx, `Replaced by ${bom.number}`) : other));
  return put({ ...data, boms }, "boms", stamp({ ...bom, status: "active" }, ctx, "Activated"));
}

/* ====================== Routing ====================== */

export type RoutingInput = Pick<Routing, "name" | "productIds"> & { steps: (Omit<RoutingStep, "id"> & { id?: string })[] };

export function saveRouting(data: OperationsData, masters: MasterData, input: RoutingInput, ctx: Context, id?: string): Result {
  const existing = id ? findDoc(data, "routings", id) : undefined;
  const name = input.name.trim();
  check(name, "Give the routing a name.");
  check(!data.routings.some((r) => r.id !== id && r.name.toLowerCase() === name.toLowerCase()), `A routing called "${name}" already exists.`);
  check(input.steps.length > 0, "Add at least one operation.");
  const names = input.steps.map((s) => s.name.trim().toLowerCase());
  check(names.every(Boolean), "Every operation needs a name.");
  check(new Set(names).size === names.length, "Each operation name can appear only once.");
  check(input.steps.every((s) => s.minutes === null || (Number.isFinite(s.minutes) && s.minutes >= 0)), "Expected duration cannot be negative.");
  check(input.productIds.every((p) => masters.products.some((product) => product.id === p)), "One of the products no longer exists.");

  const routing: Routing = {
    ...docBase(existing, data.routings, "RTG", existing?.date ?? ctx.today, ctx, existing ? "Edited" : "Created"),
    name,
    productIds: [...new Set(input.productIds)],
    status: existing?.status ?? "active",
    steps: input.steps.map((s) => ({ ...s, id: s.id ?? newId(), name: s.name.trim(), instructions: s.instructions.trim() })),
  };
  // A product has one default routing: assigning it here removes it elsewhere.
  const routings = data.routings.map((other) =>
    other.id === routing.id ? other : { ...other, productIds: other.productIds.filter((p) => !routing.productIds.includes(p)) },
  );
  return put({ ...data, routings }, "routings", routing);
}

export function routingAction(data: OperationsData, ctx: Context, id: string, action: "activate" | "deactivate"): Result {
  const routing = findDoc(data, "routings", id);
  const status = action === "activate" ? "active" : "inactive";
  return put(data, "routings", stamp({ ...routing, status }, ctx, action === "activate" ? "Activated" : "Deactivated"));
}

/* ====================== Work order position ====================== */

/** Units handed to operation `index` by the one before it. */
export const released = (order: WorkOrder, index: number) => (index === 0 ? order.quantity : order.operations[index - 1].completed);

/** Whether nothing more can happen at operations up to and including `index`. */
export function isClosed(order: WorkOrder, index: number): boolean {
  for (let i = 0; i <= index; i++) {
    const op = order.operations[i];
    if (op.rework > 0 || op.completed + op.rejected < released(order, i)) return false;
  }
  return true;
}

export const currentIndex = (order: WorkOrder) => order.operations.findIndex((_, i) => !isClosed(order, i));

export const finishedUnits = (order: WorkOrder) => order.operations.at(-1)?.completed ?? 0;

/**
 * Where the manufactured units stand with quality inspection. `awaiting`
 * includes reworked units that are ready to be inspected again.
 */
export function qcPosition(data: OperationsData, order: WorkOrder) {
  const inspections = data.inspections.filter((i) => i.workOrderId === order.id);
  const manufactured = currentIndex(order) === -1 && !order.cancelled ? finishedUnits(order) : 0;
  const accepted = sum(inspections, (i) => i.accepted);
  const rejected = sum(inspections, (i) => i.rejected);
  const reworkPending = sum(inspections, (i) => i.rework - sum(i.reworkLog, (r) => r.quantity));
  return { inspections, manufactured, accepted, rejected, reworkPending, awaiting: Math.max(manufactured - accepted - rejected - reworkPending, 0) };
}

/** `rejected`: every unit was lost. `completed`: inspected, with units accepted. */
export type WorkOrderStatus = "planned" | "in_progress" | "on_hold" | "ready_for_qc" | "rework" | "completed" | "rejected" | "cancelled";

export function workOrderStatus(data: OperationsData, order: WorkOrder): WorkOrderStatus {
  if (order.cancelled) return "cancelled";
  const current = currentIndex(order);
  if (current === -1) {
    const qc = qcPosition(data, order);
    if (qc.awaiting > 0) return "ready_for_qc";
    if (qc.reworkPending > 0) return "rework";
    return qc.accepted > 0 ? "completed" : "rejected";
  }
  if (order.operations[current].status === "on_hold") return "on_hold";
  const started = order.operations.some((o) => o.status !== "pending") || data.materialIssues.some((i) => i.workOrderId === order.id);
  return started ? "in_progress" : "planned";
}

/** Still needing material or work. */
export const isOpen = (status: WorkOrderStatus) => status === "planned" || status === "in_progress" || status === "on_hold";

const linesFor = (docs: MaterialDoc[], orderId: string) => docs.filter((d) => d.workOrderId === orderId).flatMap((d) => d.lines);

export type MaterialState = "issued" | "available" | "partly_available" | "shortage";

export interface MaterialPosition extends WorkOrderMaterial {
  issued: number;
  returned: number;
  used: number;
  scrap: number;
  /** Issued and not yet returned, used or scrapped. */
  onFloor: number;
  /** Still to be issued. */
  remaining: number;
  /** Free stock in all warehouses. */
  available: number;
  shortage: number;
  state: MaterialState;
}

/** Stock on hand, less what submitted transfers have reserved. */
export function freeStock(data: OperationsData) {
  const result = new Map<string, number>();
  for (const b of balances(data.movements).values()) result.set(b.materialId, qty((result.get(b.materialId) ?? 0) + b.quantity));
  for (const [key, quantity] of reservations(data)) {
    const materialId = key.split("|")[0];
    result.set(materialId, qty((result.get(materialId) ?? 0) - quantity));
  }
  return result;
}

export function materialPosition(data: OperationsData, order: WorkOrder): MaterialPosition[] {
  const free = freeStock(data);
  const issues = linesFor(data.materialIssues, order.id);
  const returns = linesFor(data.materialReturns, order.id);
  const open = isOpen(workOrderStatus(data, order));
  return order.materials.map((m) => {
    const of = (list: { materialId: string; quantity: number }[]) => qty(sum(list.filter((l) => l.materialId === m.materialId), (l) => l.quantity));
    const issued = of(issues);
    const returned = of(returns);
    const used = of(order.entries.flatMap((e) => e.used));
    const scrap = of(order.entries.flatMap((e) => e.scrap));
    const remaining = open ? Math.max(qty(m.planned - (issued - returned)), 0) : 0;
    const available = Math.max(free.get(m.materialId) ?? 0, 0);
    const shortage = qty(Math.max(remaining - available, 0));
    const state: MaterialState = remaining === 0 ? "issued" : shortage === 0 ? "available" : available > 0 ? "partly_available" : "shortage";
    return { ...m, issued, returned, used, scrap, onFloor: qty(issued - returned - used - scrap), remaining, available, shortage, state };
  });
}

/** What to ask Purchase for: each shortage, rounded up to a whole purchase quantity. */
export function shortageRequest(data: OperationsData, masters: MasterData, order: WorkOrder) {
  return materialPosition(data, order)
    .filter((m) => m.shortage > 0)
    .flatMap((m) => {
      const material = masters.materials.find((x) => x.id === m.materialId);
      if (!material) return [];
      const factor = material.purchaseUnitId === material.stockUnitId ? 1 : Number(material.purchaseFactor) || 1;
      const { precision } = unitOf(masters, material.purchaseUnitId);
      return [{ materialId: m.materialId, quantity: roundUp(m.shortage / factor, precision), reason: `Short by ${m.shortage} ${m.unit} for ${order.number}` }];
    });
}

/**
 * How much of a requested material stock cannot cover, in the request's unit.
 * A request raised from a work order has usually left the stock out already, so
 * stock the work order is counting on is not taken off a second time.
 */
export function requestShortage(data: OperationsData, requisition: Requisition, line: RequisitionLine, availableStock: number) {
  const factor = line.factor || 1;
  const order = data.workOrders.find((w) => w.id === requisition.workOrderId);
  const position = order && materialPosition(data, order).find((m) => m.materialId === line.materialId);
  const countedOn = position ? Math.max(position.remaining / factor - line.quantity, 0) : 0;
  const usable = Math.max(Math.max(availableStock, 0) / factor - countedOn, 0);
  return qty(Math.max(line.quantity - usable, 0));
}

/** One indicator for the whole order. */
export function availability(positions: MaterialPosition[]): MaterialState {
  if (positions.every((p) => p.state === "issued")) return "issued";
  if (positions.every((p) => p.shortage === 0)) return "available";
  return positions.some((p) => p.remaining > 0 && p.available > 0) ? "partly_available" : "shortage";
}

/* ====================== Work orders ====================== */

export type WorkOrderInput = Pick<WorkOrder, "productId" | "specs" | "quantity" | "dueDate" | "priority" | "reference" | "instructions" | "bomId" | "routingId"> &
  Partial<Pick<WorkOrder, "salesOrderId" | "salesOrderNumber" | "salesLineId">>;

export function saveWorkOrder(data: OperationsData, masters: MasterData, input: WorkOrderInput, ctx: Context, id?: string): Result {
  const existing = id ? findDoc(data, "workOrders", id) : undefined;
  check(!existing || workOrderStatus(data, existing) === "planned", "A work order cannot be edited once material is issued or work has started.");
  const product = masters.products.find((p) => p.id === input.productId);
  check(product, "Select a product from the Product Master.");
  check(product.status === "active", `${product.name} is inactive.`);
  checkQuantity(input.quantity, masters, product.defaultUnitId, "Planned quantity");
  check(isIsoDate(input.dueDate), "Expected completion date is required.");
  check(input.dueDate >= (existing?.date ?? ctx.today), "Expected completion date cannot be in the past.");
  for (const [value, label] of [[input.specs.width, "Width"], [input.specs.height, "Height"], [input.specs.thickness, "Thickness"]] as const) {
    check(value === null || (Number.isFinite(value) && value > 0), `${label} must be greater than zero.`);
  }
  // An order being edited keeps its own BOM version even if that is no longer the active one.
  const bom = data.boms.find((b) => b.id === input.bomId);
  check(bom && bom.productId === product.id, "Choose a BOM for this product. Create one under BOM & Routing.");
  check(bom.status === "active" || bom.id === existing?.bomId, "That BOM is not active.");
  const routing = data.routings.find((r) => r.id === input.routingId);
  check(routing && (routing.status === "active" || routing.id === existing?.routingId), "Choose an active routing.");

  const order: WorkOrder = {
    ...docBase(existing, data.workOrders, "WO", existing?.date ?? ctx.today, ctx, existing ? "Work order edited" : "Work order created"),
    productId: product.id,
    productCode: product.code,
    productName: product.name,
    specs: input.specs,
    quantity: input.quantity,
    dueDate: input.dueDate,
    priority: input.priority as Priority,
    reference: input.reference.trim(),
    instructions: input.instructions.trim(),
    bomId: bom.id,
    bomNumber: bom.number,
    bomVersion: bom.version,
    routingId: routing.id,
    routingName: routing.name,
    materials: requirements(bom, masters, input.specs, input.quantity),
    operations: routing.steps.map((step) => ({ ...step, id: newId(), status: "pending", completed: 0, rejected: 0, rework: 0, workerId: "", holdReason: "" })),
    entries: [],
    cancelled: false,
    // Editing keeps the link to the sales order.
    salesOrderId: input.salesOrderId ?? existing?.salesOrderId,
    salesOrderNumber: input.salesOrderNumber ?? existing?.salesOrderNumber,
    salesLineId: input.salesLineId ?? existing?.salesLineId,
  };
  return put(data, "workOrders", order);
}

export function cancelWorkOrder(data: OperationsData, ctx: Context, id: string): Result {
  const order = findDoc(data, "workOrders", id);
  check(!order.cancelled, "This work order is already cancelled.");
  check(order.operations.every((o) => o.completed === 0 && o.rejected === 0 && o.rework === 0), "Production has been recorded, so this order cannot be cancelled.");
  check(materialPosition(data, order).every((m) => m.onFloor === 0), "Return the issued material to the store before cancelling.");
  return put(data, "workOrders", stamp({ ...order, cancelled: true }, ctx, "Work order cancelled"));
}

/* ====================== Material issue and return ====================== */

export type IssueInput = {
  byId: string;
  remarks: string;
  /** Without a batch, the oldest stock in the warehouse is taken first. */
  lines: { materialId: string; warehouseId: string; quantity: number; batchId?: string; locationId?: string }[];
};

const activeEmployee = (masters: MasterData, id: string, label: string) => {
  const employee = masters.employees.find((e) => e.id === id && e.status === "active");
  check(employee, `Select ${label}.`);
  return employee;
};

/** Stock in one warehouse that can be issued, oldest batch first. */
export function issuableStock(data: OperationsData, materialId: string, warehouseId: string) {
  const reserved = reservations(data);
  const age = (batchId: string) => {
    const batch = data.batches.find((b) => b.id === batchId);
    return `${batch?.receivedDate ?? ""}|${batch?.number ?? ""}`;
  };
  return [...balances(data.movements).values()]
    .filter((b) => b.materialId === materialId && b.warehouseId === warehouseId)
    .map((b) => ({ ...b, quantity: qty(b.quantity - (reserved.get(bucketKey(b)) ?? 0)) }))
    .filter((b) => b.quantity > 0)
    .sort((a, b) => age(a.batchId).localeCompare(age(b.batchId)));
}

export function issueMaterials(data: OperationsData, masters: MasterData, orderId: string, input: IssueInput, ctx: Context): Result {
  const order = findDoc(data, "workOrders", orderId);
  const status = workOrderStatus(data, order);
  // Rework can need more material; the reason for it is asked for below.
  check(isOpen(status) || status === "rework", "Material can only be issued to an open work order.");
  const by = activeEmployee(masters, input.byId, "who is issuing the material");
  check(input.lines.length > 0, "Enter a quantity to issue for at least one material.");
  check(new Set(input.lines.map((l) => l.materialId)).size === input.lines.length, "Each material can appear only once in an issue.");

  const position = materialPosition(data, order);
  const lines: MaterialDocLine[] = input.lines.flatMap((line) => {
    const material = activeMaterial(masters, line.materialId);
    const planned = position.find((p) => p.materialId === material.id);
    check(planned, `${material.name} is not part of this work order.`);
    checkQuantity(line.quantity, masters, material.stockUnitId, material.name);
    check(line.quantity <= planned.remaining || input.remarks.trim(), `${material.name}: this is more than the ${planned.remaining} ${planned.unit} still required. Say why in the remarks.`);

    let wanted = line.quantity;
    const taken: MaterialDocLine[] = [];
    const stock = issuableStock(data, material.id, line.warehouseId).filter(
      (b) => (!line.batchId || b.batchId === line.batchId) && (line.locationId === undefined || b.locationId === line.locationId),
    );
    for (const bucket of stock) {
      if (wanted <= 0) break;
      const quantity = qty(Math.min(bucket.quantity, wanted));
      wanted = qty(wanted - quantity);
      taken.push({
        id: newId(), materialId: material.id, materialCode: material.code, materialName: material.name, unit: planned.unit,
        warehouseId: bucket.warehouseId, locationId: bucket.locationId, batchId: bucket.batchId, quantity,
      });
    }
    check(wanted <= 0, `${material.name}: only ${qty(line.quantity - wanted)} ${planned.unit} is available ${line.batchId ? "in that batch" : "in that warehouse"}.`);
    return taken;
  });

  const doc: MaterialDoc = {
    ...docBase(undefined, data.materialIssues, "MI", ctx.today, ctx, "Issued"),
    workOrderId: order.id,
    workOrderNumber: order.number,
    byId: by.id,
    remarks: input.remarks.trim(),
    lines,
  };
  const posted = post(
    data,
    lines.map((l) => ({
      type: "material_issue" as const, materialId: l.materialId, warehouseId: l.warehouseId, locationId: l.locationId, batchId: l.batchId,
      quantity: -l.quantity, unit: l.unit, remarks: `Issued to ${order.number}`,
    })),
    { type: "material_issue", id: doc.id, number: doc.number },
    ctx,
  );
  const withDoc = put(posted, "materialIssues", doc).data;
  return { data: put(withDoc, "workOrders", stamp(order, ctx, `Materials issued (${doc.number})`, by.name)).data, id: doc.id };
}

export type ReturnInput = {
  byId: string;
  remarks: string;
  lines: { materialId: string; warehouseId: string; locationId: string; batchId: string; quantity: number }[];
};

/** What can still come back, per batch and place it was issued from. */
export function returnable(data: OperationsData, order: WorkOrder) {
  const floor = new Map(materialPosition(data, order).map((m) => [m.materialId, m.onFloor]));
  const held = new Map<string, MaterialDocLine>();
  for (const [docs, sign] of [[data.materialIssues, 1], [data.materialReturns, -1]] as const) {
    for (const line of linesFor(docs, order.id)) {
      const key = bucketKey(line);
      held.set(key, { ...(held.get(key) ?? line), quantity: qty((held.get(key)?.quantity ?? 0) + sign * line.quantity) });
    }
  }
  return [...held.values()]
    .map((line) => ({ ...line, quantity: Math.min(line.quantity, floor.get(line.materialId) ?? 0) }))
    .filter((line) => line.quantity > 0);
}

export function returnMaterials(data: OperationsData, masters: MasterData, orderId: string, input: ReturnInput, ctx: Context): Result {
  const order = findDoc(data, "workOrders", orderId);
  check(!order.cancelled, "This work order is cancelled.");
  const by = activeEmployee(masters, input.byId, "who is returning the material");
  check(input.lines.length > 0, "Enter a quantity to return for at least one batch.");

  const open = returnable(data, order);
  const floor = new Map(materialPosition(data, order).map((m) => [m.materialId, m.onFloor]));
  const costs = new Map<string, number>();
  const lines: MaterialDocLine[] = input.lines.map((line) => {
    const source = open.find((o) => bucketKey(o) === bucketKey(line));
    check(source, "That batch has nothing left to return from this work order.");
    checkQuantity(line.quantity, masters, masters.materials.find((m) => m.id === line.materialId)?.stockUnitId ?? "", source.materialName);
    check(line.quantity <= source.quantity, `${source.materialName}: only ${source.quantity} ${source.unit} of this batch can be returned.`);
    const left = floor.get(line.materialId) ?? 0;
    check(line.quantity <= left, `${source.materialName}: only ${left} ${source.unit} is unused.`);
    floor.set(line.materialId, qty(left - line.quantity));
    // Comes back at the cost it left at.
    const issued = new Set(data.materialIssues.filter((i) => i.workOrderId === order.id).map((i) => i.id));
    const out = data.movements.filter((m) => m.sourceType === "material_issue" && issued.has(m.sourceId) && bucketKey(m) === bucketKey(line));
    const quantity = -sum(out, (m) => m.quantity);
    costs.set(bucketKey(line), quantity > 0 ? -sum(out, (m) => m.value) / quantity : 0);
    return { ...source, id: newId(), quantity: line.quantity };
  });

  const doc: MaterialDoc = {
    ...docBase(undefined, data.materialReturns, "MR", ctx.today, ctx, "Returned"),
    workOrderId: order.id,
    workOrderNumber: order.number,
    byId: by.id,
    remarks: input.remarks.trim(),
    lines,
  };
  const posted = post(
    data,
    lines.map((l) => ({
      type: "material_return" as const, materialId: l.materialId, warehouseId: l.warehouseId, locationId: l.locationId, batchId: l.batchId,
      quantity: l.quantity, unit: l.unit, unitCost: costs.get(bucketKey(l)), remarks: `Returned from ${order.number}`,
    })),
    { type: "material_return", id: doc.id, number: doc.number },
    ctx,
  );
  const withDoc = put(posted, "materialReturns", doc).data;
  return { data: put(withDoc, "workOrders", stamp(order, ctx, `Unused material returned (${doc.number})`, by.name)).data, id: doc.id };
}

/* ====================== Shop floor ====================== */

function findOperation(data: OperationsData, order: WorkOrder, operationId: string) {
  check(!order.cancelled, "This work order is cancelled.");
  check(currentIndex(order) !== -1, "All operations are complete for this work order.");
  const index = order.operations.findIndex((o) => o.id === operationId);
  check(index !== -1, "That operation is not part of this work order.");
  check(!isClosed(order, index), `${order.operations[index].name} is already complete.`);
  return index;
}

function checkCanStart(data: OperationsData, order: WorkOrder, index: number) {
  if (index === 0) {
    check(data.materialIssues.some((i) => i.workOrderId === order.id), "Issue material to this work order before starting production.");
  } else {
    check(released(order, index) > 0, `Nothing has reached ${order.operations[index].name} yet.`);
  }
}

/** Keeps each operation's status in step with its quantities. */
function settle(order: WorkOrder, ctx: Context): WorkOrder {
  const operations = order.operations.map((op, i): WorkOrderOperation => {
    if (isClosed(order, i)) return op.status === "completed" ? op : { ...op, status: "completed", holdReason: "", completedAt: ctx.now };
    return op.status === "completed" ? { ...op, status: "in_progress", completedAt: undefined } : op;
  });
  return { ...order, operations };
}

export function operationAction(
  data: OperationsData,
  masters: MasterData,
  orderId: string,
  operationId: string,
  action: "start" | "hold" | "resume",
  details: { workerId?: string; reason?: string },
  ctx: Context,
): Result {
  const order = findDoc(data, "workOrders", orderId);
  const index = findOperation(data, order, operationId);
  const op = order.operations[index];
  let next: WorkOrderOperation;
  let text: string;
  if (action === "start") {
    check(op.status === "pending", `${op.name} has already been started.`);
    checkCanStart(data, order, index);
    const worker = activeEmployee(masters, details.workerId ?? "", "the worker or supervisor");
    next = { ...op, status: "in_progress", workerId: worker.id, startedAt: ctx.now };
    text = `${op.name} started`;
  } else if (action === "hold") {
    check(op.status === "in_progress", "Only an operation in progress can be put on hold.");
    const reason = details.reason?.trim();
    check(reason, "Say why the operation is on hold.");
    next = { ...op, status: "on_hold", holdReason: reason };
    text = `${op.name} put on hold: ${reason}`;
  } else {
    check(op.status === "on_hold", "This operation is not on hold.");
    next = { ...op, status: "in_progress", holdReason: "" };
    text = `${op.name} resumed`;
  }
  return put(data, "workOrders", stamp({ ...order, operations: order.operations.with(index, next) }, ctx, text));
}

export type ProgressInput = {
  operationId: string;
  completed: number;
  rejected: number;
  rework: number;
  reworkDone: number;
  workerId: string;
  machineId: string;
  remarks: string;
  used: MaterialQuantity[];
  scrap: MaterialQuantity[];
  /** Permits units beyond what the previous operation has passed on. */
  exception?: { approverId: string; reason: string };
};

export function recordProgress(data: OperationsData, masters: MasterData, orderId: string, input: ProgressInput, ctx: Context): Result {
  const order = findDoc(data, "workOrders", orderId);
  const index = findOperation(data, order, input.operationId);
  const op = order.operations[index];
  check(op.status !== "on_hold", `${op.name} is on hold. Resume it first.`);
  const worker = activeEmployee(masters, input.workerId, "the worker or supervisor");

  const counts = [["Completed", input.completed], ["Rejected", input.rejected], ["Rework", input.rework], ["Reworked", input.reworkDone]] as const;
  for (const [label, value] of counts) check(Number.isInteger(value) && value >= 0, `${label} quantity must be a whole number of zero or more.`);
  const used = input.used.filter((u) => u.quantity !== 0);
  const scrap = input.scrap.filter((u) => u.quantity !== 0);
  check(counts.some(([, v]) => v > 0) || used.length > 0 || scrap.length > 0, "Enter what was done.");
  check(input.reworkDone <= op.rework, `Only ${op.rework} units are waiting for rework.`);

  // Units that are not yet accounted for here can only be the ones awaiting rework.
  let reworkDone = input.reworkDone;
  const limit = released(order, index);
  const total = () => op.completed + input.completed + op.rejected + input.rejected + (op.rework - reworkDone + input.rework);
  if (total() > limit) reworkDone += Math.max(Math.min(total() - limit, op.rework - reworkDone, input.completed - reworkDone), 0);
  check(reworkDone <= input.completed, "Reworked units are part of the completed quantity.");

  let exception = "";
  if (total() > limit) {
    const free = Math.max(limit - op.completed - op.rejected - op.rework, 0);
    check(input.exception, index === 0 ? `Only ${free} units remain at ${op.name}.` : `Only ${free} units have reached ${op.name}.`);
    const reason = input.exception.reason.trim();
    check(reason, "Give a reason for working ahead of the previous operation.");
    exception = `${approver(masters, input.exception.approverId)}: ${reason}`;
  }
  check(total() <= order.quantity, `That is more than the ${order.quantity} units planned.`);
  // Rejected units upstream never arrive, so they cannot be made here either.
  const lost = sum(order.operations.slice(0, index), (o) => o.rejected);
  check(total() <= order.quantity - lost, `Only ${order.quantity - lost} good units can reach ${op.name}.`);

  const position = materialPosition(data, order);
  for (const materialId of new Set([...used, ...scrap].map((u) => u.materialId))) {
    const material = position.find((p) => p.materialId === materialId);
    check(material, "That material is not part of this work order.");
    const mine = [...used, ...scrap].filter((u) => u.materialId === materialId);
    for (const u of mine) checkQuantity(u.quantity, masters, masters.materials.find((m) => m.id === materialId)?.stockUnitId ?? "", material.materialName);
    check(qty(sum(mine, (u) => u.quantity)) <= material.onFloor, `${material.materialName}: only ${material.onFloor} ${material.unit} of issued material is unaccounted for.`);
  }
  if (op.status === "pending") checkCanStart(data, order, index);

  const completed = op.completed + input.completed;
  const entry: ProductionEntry = {
    id: newId(), at: ctx.now, date: ctx.today, operationId: op.id, operationName: op.name,
    completed: input.completed, rejected: input.rejected, rework: input.rework, reworkDone,
    workerId: worker.id, machineId: input.machineId, remarks: input.remarks.trim(), exception, used, scrap,
  };
  const updated: WorkOrderOperation = {
    ...op,
    status: "in_progress",
    startedAt: op.startedAt ?? ctx.now,
    workerId: worker.id,
    machineId: input.machineId || op.machineId,
    completed,
    rejected: op.rejected + input.rejected,
    rework: op.rework - reworkDone + input.rework,
  };
  const next = settle({ ...order, operations: order.operations.with(index, updated), entries: [...order.entries, entry] }, ctx);

  const parts = [
    input.completed && `${input.completed} completed`,
    input.rejected && `${input.rejected} rejected`,
    input.rework && `${input.rework} for rework`,
    scrap.length && "scrap recorded",
    used.length && "material usage recorded",
  ].filter(Boolean);
  let saved = stamp(next, ctx, `${op.name}: ${parts.join(", ") || "updated"}`, worker.name);
  if (exception) saved = stamp(saved, ctx, `${op.name}: ran ahead of the previous operation (${exception})`);
  if (next.operations[index].status === "completed") saved = stamp(saved, ctx, `${op.name} completed`);
  if (currentIndex(next) === -1) {
    saved = stamp(saved, ctx, finishedUnits(next) > 0 ? `Ready for quality inspection: ${finishedUnits(next)} units` : "All units were rejected");
  }
  return put(data, "workOrders", saved);
}

/** Good units still to be done at an operation, including any awaiting rework. */
export const pendingAt = (order: WorkOrder, index: number) =>
  Math.max(released(order, index) - order.operations[index].completed - order.operations[index].rejected, 0);

/** Records everything that is waiting at an operation as completed. */
export function completeOperation(data: OperationsData, masters: MasterData, orderId: string, operationId: string, workerId: string, ctx: Context): Result {
  const order = findDoc(data, "workOrders", orderId);
  const index = findOperation(data, order, operationId);
  const waiting = pendingAt(order, index);
  check(waiting > 0, `Nothing is waiting at ${order.operations[index].name}.`);
  return recordProgress(
    data,
    masters,
    orderId,
    { operationId, completed: waiting, rejected: 0, rework: 0, reworkDone: order.operations[index].rework, workerId, machineId: "", remarks: "", used: [], scrap: [] },
    ctx,
  );
}

/** Units an operation has no more work on, including those lost before reaching it. */
export const accountedAt = (order: WorkOrder, index: number) =>
  order.operations[index].completed + order.operations[index].rejected + sum(order.operations.slice(0, index), (o) => o.rejected);

export const progressPercent = (order: WorkOrder) => {
  if (order.operations.length === 0 || order.quantity === 0) return 0;
  const done = sum(order.operations.map((_, i) => accountedAt(order, i)), (n) => n);
  return Math.min(round((done / (order.quantity * order.operations.length)) * 100, 0), 100);
};
