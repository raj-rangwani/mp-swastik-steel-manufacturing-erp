/* Requisitions, purchase orders, goods receipts, supplier invoices and returns. */
import { addDays, isIsoDate } from "@/lib/date";
import type { MasterData } from "@/types/masters";
import type {
  Batch,
  Grn,
  GrnLine,
  Invoice,
  InvoiceLine,
  OperationsData,
  OrderLine,
  PurchaseOrder,
  PurchaseReturn,
  Requisition,
  RequisitionLine,
} from "@/types/operations";
import {
  activeMaterial,
  activeSupplier,
  activeWarehouse,
  approver,
  check,
  checkQuantity,
  docBase,
  findDoc,
  itemRef,
  newId,
  put,
  qty,
  round,
  stamp,
  sum,
  type Context,
  type Result,
} from "./core";
import { freeQuantity, post } from "./stock";

const checkDate = (value: string, label: string) => check(isIsoDate(value), `${label} is required.`);

/* ====================== Requisitions ====================== */

export type RequisitionInput = Pick<
  Requisition,
  "date" | "departmentId" | "requestedById" | "requiredDate" | "priority" | "remarks" | "requesterUserId" | "requesterName" | "requesterRole" | "assignedToRole" | "workOrderId" | "workOrderNumber"
> & {
  lines: { id?: string; materialId: string; quantity: number; warehouseId: string; reason: string }[];
};

export function saveRequisition(data: OperationsData, masters: MasterData, input: RequisitionInput, ctx: Context, id?: string): Result {
  const existing = id ? findDoc(data, "requisitions", id) : undefined;
  check(!existing || existing.status === "draft", "Only a draft requisition can be edited.");
  checkDate(input.date, "Requisition date");
  checkDate(input.requiredDate, "Required delivery date");
  check(input.requiredDate >= input.date, "Required date cannot be before the requisition date.");
  check(masters.categories.some((c) => c.id === input.departmentId && c.categoryType === "department"), "Select the requesting department.");
  check(
    masters.employees.some((e) => e.id === input.requestedById && e.status === "active") || Boolean(input.requesterUserId),
    "Select who is requesting.",
  );
  check(input.lines.length > 0, "Add at least one material.");
  check(new Set(input.lines.map((l) => l.materialId)).size === input.lines.length, "Each material can appear only once.");

  const lines: RequisitionLine[] = input.lines.map((line) => {
    const material = activeMaterial(masters, line.materialId);
    checkQuantity(line.quantity, masters, material.purchaseUnitId, material.name);
    if (line.warehouseId) activeWarehouse(masters, line.warehouseId);
    return { ...itemRef(masters, material), id: line.id ?? newId(), quantity: line.quantity, warehouseId: line.warehouseId, reason: line.reason.trim() };
  });

  return put(data, "requisitions", {
    ...docBase(existing, data.requisitions, "PR", input.date, ctx, existing ? "Edited" : "Created"),
    departmentId: input.departmentId,
    requestedById: input.requestedById,
    requesterUserId: input.requesterUserId ?? existing?.requesterUserId,
    requesterName: input.requesterName ?? existing?.requesterName,
    requesterRole: input.requesterRole ?? existing?.requesterRole,
    assignedToRole: input.assignedToRole ?? existing?.assignedToRole ?? "Purchase & Stores",
    workOrderId: input.workOrderId ?? existing?.workOrderId,
    workOrderNumber: input.workOrderNumber ?? existing?.workOrderNumber,
    requiredDate: input.requiredDate,
    priority: input.priority,
    remarks: input.remarks.trim(),
    status: "draft",
    lines,
  });
}

/** Quantity of each requisition line already placed on live purchase orders. */
export function orderedByRequisitionLine(data: OperationsData, exceptOrderId?: string) {
  const result = new Map<string, number>();
  for (const order of data.orders) {
    if (order.id === exceptOrderId || order.status === "cancelled" || order.status === "rejected") continue;
    for (const line of order.lines) {
      if (!line.requisitionLineId) continue;
      // A short-closed order only holds what actually arrived.
      const quantity = order.status === "closed" ? (receivedByOrderLine(data).get(line.id)?.accepted ?? 0) : line.quantity;
      result.set(line.requisitionLineId, qty((result.get(line.requisitionLineId) ?? 0) + quantity));
    }
  }
  return result;
}

/** Accepted GRN quantity received against each requisition line (purely derived). */
export function receivedByRequisitionLine(data: OperationsData) {
  const received = receivedByOrderLine(data);
  const result = new Map<string, number>();
  for (const order of data.orders) {
    if (order.status === "cancelled" || order.status === "rejected") continue;
    for (const line of order.lines) {
      if (!line.requisitionLineId) continue;
      const accepted = received.get(line.id)?.accepted ?? 0;
      if (accepted > 0) result.set(line.requisitionLineId, qty((result.get(line.requisitionLineId) ?? 0) + accepted));
    }
  }
  return result;
}

export type RequestWorkflowStatus = "draft" | "pending" | "accepted" | "rejected" | "partially_fulfilled" | "fulfilled" | "cancelled";

/**
 * Simple 5-stage workflow status derived live from POs, stock allocations, and confirmed GRNs.
 * Stock never changes here — it only updates when a GRN is confirmed.
 */
export function requestFulfilment(data: OperationsData, requisition: Requisition) {
  const ordered = orderedByRequisitionLine(data);
  const received = receivedByRequisitionLine(data);
  const stockMap = requisition.stockFulfilledQty ?? {};
  const linkedOrders = data.orders.filter((o) => o.requisitionId === requisition.id && o.status !== "cancelled");

  const lines = requisition.lines.map((line) => {
    const stockQty = Math.max(0, stockMap[line.id] ?? 0);
    const orderedQty = ordered.get(line.id) ?? 0;
    const receivedQty = received.get(line.id) ?? 0;
    const fulfilledQty = qty(Math.min(line.quantity, stockQty + receivedQty));
    const remainingToOrder = Math.max(0, qty(line.quantity - stockQty - orderedQty));
    return { line, stockQty, orderedQty, receivedQty, fulfilledQty, remainingToOrder };
  });

  const totalReq = qty(sum(lines, (l) => l.line.quantity));
  const totalStock = qty(sum(lines, (l) => l.stockQty));
  const totalOrdered = qty(sum(lines, (l) => l.orderedQty));
  const totalReceived = qty(sum(lines, (l) => l.receivedQty));
  const totalFulfilled = qty(sum(lines, (l) => l.fulfilledQty));
  const remainingToOrder = qty(sum(lines, (l) => l.remainingToOrder));

  let status: RequestWorkflowStatus;
  if (requisition.status === "draft") status = "draft";
  else if (requisition.status === "submitted") status = "pending";
  else if (requisition.status === "rejected") status = "rejected";
  else if (requisition.status === "closed") status = totalFulfilled >= totalReq && totalReq > 0 ? "fulfilled" : "cancelled";
  else if (totalReq > 0 && (totalFulfilled >= totalReq || (requisition.stockAccepted && linkedOrders.length === 0))) status = "fulfilled";
  else if (totalFulfilled > 0) status = "partially_fulfilled";
  else status = "accepted";

  return { status, lines, linkedOrders, totalReq, totalStock, totalOrdered, totalReceived, totalFulfilled, remainingToOrder };
}

export type RequisitionState = Requisition["status"] | "partially_ordered" | "ordered";

export function requisitionState(data: OperationsData, requisition: Requisition): RequisitionState {
  if (requisition.status !== "approved") return requisition.status;
  const ordered = orderedByRequisitionLine(data);
  const stockMap = requisition.stockFulfilledQty ?? {};
  if (requisition.lines.every((l) => (ordered.get(l.id) ?? 0) + (stockMap[l.id] ?? 0) >= l.quantity)) return "ordered";
  return requisition.lines.some((l) => (ordered.get(l.id) ?? 0) + (stockMap[l.id] ?? 0) > 0) ? "partially_ordered" : "approved";
}

export function submitRequisition(data: OperationsData, ctx: Context, id: string): Result {
  const doc = findDoc(data, "requisitions", id);
  check(doc.status === "draft", "Only a draft can be submitted.");
  return put(
    data,
    "requisitions",
    stamp({ ...doc, status: "submitted", assignedToRole: doc.assignedToRole ?? "Purchase & Stores" }, ctx, "Submitted to Purchase & Stores"),
  );
}

export function decideRequisition(
  data: OperationsData,
  masters: MasterData,
  ctx: Context,
  id: string,
  approve: boolean,
  approverId: string,
): Result {
  const doc = findDoc(data, "requisitions", id);
  check(doc.status === "submitted", "Only a submitted requisition can be approved or rejected.");
  const by = approver(masters, approverId);
  return put(data, "requisitions", stamp({ ...doc, status: approve ? "approved" : "rejected" }, ctx, approve ? "Approved" : "Rejected", by));
}

/** Purchase Manager / Owner decision with optional remarks and stock-only acceptance. */
export function decideMaterialRequest(
  data: OperationsData,
  ctx: Context,
  id: string,
  decision: { approve: boolean; remarks?: string; stockAccepted?: boolean; stockFulfilledQty?: Record<string, number>; byName?: string },
): Result {
  const doc = findDoc(data, "requisitions", id);
  check(doc.status === "submitted", "Only a pending request can be accepted or rejected.");
  const note = (decision.remarks ?? "").trim();
  const action = decision.approve
    ? decision.stockAccepted
      ? "Accepted from available stock"
      : "Accepted"
    : "Rejected";
  return put(
    data,
    "requisitions",
    stamp(
      {
        ...doc,
        status: decision.approve ? "approved" : "rejected",
        handlerRemarks: note || doc.handlerRemarks,
        stockAccepted: decision.approve ? Boolean(decision.stockAccepted) : false,
        stockFulfilledQty: decision.approve && decision.stockFulfilledQty ? decision.stockFulfilledQty : doc.stockFulfilledQty,
      },
      ctx,
      note ? `${action}: ${note}` : action,
      decision.byName,
    ),
  );
}

/** Records stock allocation against an accepted request without changing inventory ledger. */
export function allocateRequestStock(
  data: OperationsData,
  ctx: Context,
  id: string,
  stockFulfilledQty: Record<string, number>,
  remarks?: string,
): Result {
  const doc = findDoc(data, "requisitions", id);
  check(doc.status === "approved", "Only an accepted request can record stock allocation.");
  const ordered = orderedByRequisitionLine(data);
  const clean: Record<string, number> = {};
  for (const line of doc.lines) {
    const val = Math.max(0, qty(stockFulfilledQty[line.id] ?? 0));
    const maxAllowed = Math.max(0, qty(line.quantity - (ordered.get(line.id) ?? 0)));
    check(val <= maxAllowed, `${line.materialName}: at most ${maxAllowed} ${line.unit} can be allocated from stock.`);
    if (val > 0) clean[line.id] = val;
  }
  const note = (remarks ?? "").trim();
  return put(
    data,
    "requisitions",
    stamp(
      { ...doc, stockFulfilledQty: clean, handlerRemarks: note || doc.handlerRemarks },
      ctx,
      note ? `Stock allocation updated: ${note}` : "Stock allocation updated",
    ),
  );
}

/** Cancels a draft/pending request; non-handlers may only cancel their own. */
export function cancelMaterialRequest(
  data: OperationsData,
  ctx: Context,
  id: string,
  userId: string,
  canManageAll: boolean,
): Result {
  const doc = findDoc(data, "requisitions", id);
  check(doc.status === "draft" || doc.status === "submitted", "Only a draft or pending request can be cancelled.");
  check(canManageAll || doc.requesterUserId === userId, "You can only cancel your own requests.");
  return put(data, "requisitions", stamp({ ...doc, status: "closed" }, ctx, "Cancelled"));
}

export function closeRequisition(data: OperationsData, ctx: Context, id: string): Result {
  const doc = findDoc(data, "requisitions", id);
  check(doc.status === "approved", "Only an approved requisition can be closed.");
  return put(data, "requisitions", stamp({ ...doc, status: "closed" }, ctx, "Closed"));
}

/* ====================== Purchase orders ====================== */

export type OrderLineInput = Pick<OrderLine, "materialId" | "quantity" | "unitPrice" | "discountPercent" | "gstRate" | "description"> & {
  id?: string;
  requisitionLineId?: string;
};

export type OrderInput = Pick<
  PurchaseOrder,
  "date" | "supplierId" | "billingAddress" | "warehouseId" | "expectedDate" | "paymentTerms" | "deliveryTerms" | "requisitionId" | "notes" | "otherCharges"
> & { lines: OrderLineInput[] };

export function lineAmounts(line: { quantity: number; unitPrice: number; discountPercent?: number; gstRate: number }) {
  const gross = round(line.quantity * line.unitPrice);
  const discount = round((gross * (line.discountPercent || 0)) / 100);
  const taxable = round(gross - discount);
  const gst = round((taxable * line.gstRate) / 100);
  return { gross, discount, taxable, gst, total: round(taxable + gst) };
}

export function orderTotals(order: { lines: { quantity: number; unitPrice: number; discountPercent?: number; gstRate: number }[]; otherCharges: number; interState: boolean }) {
  const amounts = order.lines.map(lineAmounts);
  const gst = round(sum(amounts, (a) => a.gst));
  const taxable = round(sum(amounts, (a) => a.taxable));
  const half = order.interState ? 0 : round(gst / 2);
  return {
    subtotal: round(sum(amounts, (a) => a.gross)),
    discount: round(sum(amounts, (a) => a.discount)),
    taxable,
    cgst: half,
    sgst: order.interState ? 0 : round(gst - half),
    igst: order.interState ? gst : 0,
    gst,
    otherCharges: order.otherCharges || 0,
    grandTotal: round(taxable + gst + (order.otherCharges || 0)),
  };
}

/** Inter-state when the supplier's state differs from the configured company state. */
export function isInterState(data: OperationsData, masters: MasterData, supplierId: string) {
  const state = masters.suppliers.find((s) => s.id === supplierId)?.state?.trim().toLowerCase();
  return Boolean(state) && state !== data.settings.companyState.trim().toLowerCase();
}

export function saveOrder(data: OperationsData, masters: MasterData, input: OrderInput, ctx: Context, id?: string): Result {
  const existing = id ? findDoc(data, "orders", id) : undefined;
  check(!existing || existing.status === "draft", "Only a draft purchase order can be edited.");
  checkDate(input.date, "PO date");
  checkDate(input.expectedDate, "Expected delivery date");
  check(input.expectedDate >= input.date, "Expected delivery cannot be before the PO date.");
  const supplier = activeSupplier(masters, input.supplierId);
  check(supplier.state, `Add a state to ${supplier.name} in the Supplier Master so GST can be worked out.`);
  check(data.settings.companyState, "Set the company state in Settings so GST can be worked out.");
  activeWarehouse(masters, input.warehouseId);
  check(input.lines.length > 0, "Add at least one material.");
  check(new Set(input.lines.map((l) => l.materialId)).size === input.lines.length, "Each material can appear only once.");
  check(input.otherCharges >= 0, "Other charges cannot be negative.");

  const requisition = input.requisitionId ? findDoc(data, "requisitions", input.requisitionId) : undefined;
  if (requisition) check(requisition.status === "approved", `${requisition.number} is ${requisition.status}; only an approved requisition can be ordered.`);
  const alreadyOrdered = orderedByRequisitionLine(data, existing?.id);

  const lines: OrderLine[] = input.lines.map((line) => {
    const material = activeMaterial(masters, line.materialId);
    checkQuantity(line.quantity, masters, material.purchaseUnitId, material.name);
    check(line.unitPrice > 0, `${material.name}: enter a unit price.`);
    check(line.discountPercent >= 0 && line.discountPercent < 100, `${material.name}: discount must be from 0 to under 100%.`);
    check(data.settings.gstRates.includes(line.gstRate), `${material.name}: choose a configured GST rate.`);
    let requisitionLineId = line.requisitionLineId;
    if (requisitionLineId) {
      const source = requisition?.lines.find((l) => l.id === requisitionLineId);
      if (!source || source.materialId !== material.id) requisitionLineId = undefined;
      else {
        const allocated = requisition?.stockFulfilledQty?.[source.id] ?? 0;
        const open = qty(source.quantity - allocated - (alreadyOrdered.get(source.id) ?? 0));
        check(line.quantity <= open, `${material.name}: only ${open} ${source.unit} of ${requisition!.number} is still to be ordered.`);
      }
    }
    return {
      ...itemRef(masters, material),
      id: line.id ?? newId(),
      requisitionLineId,
      description: line.description.trim(),
      grade: material.grade ?? "",
      thickness: material.thickness ?? null,
      quantity: line.quantity,
      unitPrice: line.unitPrice,
      discountPercent: line.discountPercent,
      gstRate: line.gstRate,
    };
  });

  return put(data, "orders", {
    ...docBase(existing, data.orders, "PO", input.date, ctx, existing ? "Edited" : "Created"),
    supplierId: supplier.id,
    supplierName: supplier.name,
    contact: [supplier.contactPerson, supplier.mobile, supplier.email].filter(Boolean).join(" · "),
    billingAddress: input.billingAddress.trim(),
    warehouseId: input.warehouseId,
    expectedDate: input.expectedDate,
    paymentTerms: input.paymentTerms.trim(),
    deliveryTerms: input.deliveryTerms.trim(),
    requisitionId: lines.some((l) => l.requisitionLineId) ? requisition?.id : undefined,
    notes: input.notes.trim(),
    otherCharges: input.otherCharges,
    interState: isInterState(data, masters, supplier.id),
    status: "draft",
    lines,
  });
}

export type OrderAction = "submit" | "approve" | "reject" | "cancel" | "close";

export function orderAction(data: OperationsData, masters: MasterData, ctx: Context, id: string, action: OrderAction, approverId = ""): Result {
  const doc = findDoc(data, "orders", id);
  const received = data.receipts.some((g) => g.orderId === id && g.status === "confirmed");
  switch (action) {
    case "submit":
      check(doc.status === "draft", "Only a draft can be submitted.");
      activeSupplier(masters, doc.supplierId);
      return put(data, "orders", stamp({ ...doc, status: "approved" }, ctx, "Placed and ready to receive"));
    case "approve":
    case "reject": {
      check(doc.status === "pending_approval", "Only an order pending approval can be decided.");
      const by = approver(masters, approverId);
      if (action === "approve") activeSupplier(masters, doc.supplierId);
      return put(data, "orders", stamp({ ...doc, status: action === "approve" ? "approved" : "rejected" }, ctx, action === "approve" ? "Approved" : "Rejected", by));
    }
    case "cancel":
      check(["draft", "pending_approval", "approved"].includes(doc.status), "This order can no longer be cancelled.");
      check(!received, "Material has been received against this order. Close it instead.");
      return put(data, "orders", stamp({ ...doc, status: "cancelled" }, ctx, "Cancelled"));
    case "close":
      check(doc.status === "approved" && received, "Only a partly or fully received order can be closed.");
      return put(data, "orders", stamp({ ...doc, status: "closed" }, ctx, "Closed"));
  }
}

/** Received and accepted totals per order line, from confirmed receipts only. */
export function receivedByOrderLine(data: OperationsData, exceptGrnId?: string) {
  const result = new Map<string, { received: number; accepted: number; rejected: number }>();
  for (const grn of data.receipts) {
    if (grn.status !== "confirmed" || grn.id === exceptGrnId) continue;
    for (const line of grn.lines) {
      const current = result.get(line.orderLineId) ?? { received: 0, accepted: 0, rejected: 0 };
      result.set(line.orderLineId, {
        received: qty(current.received + line.received),
        accepted: qty(current.accepted + line.accepted),
        rejected: qty(current.rejected + line.rejected),
      });
    }
  }
  return result;
}

export type OrderState = PurchaseOrder["status"] | "partially_received" | "fully_received";

export function orderState(data: OperationsData, order: PurchaseOrder): OrderState {
  if (order.status !== "approved") return order.status;
  const received = receivedByOrderLine(data);
  if (order.lines.every((l) => (received.get(l.id)?.received ?? 0) >= l.quantity)) return "fully_received";
  return order.lines.some((l) => (received.get(l.id)?.received ?? 0) > 0) ? "partially_received" : "approved";
}

/** Approved orders that still expect material. */
export const receivableOrders = (data: OperationsData) =>
  data.orders.filter((order) => ["approved", "partially_received"].includes(orderState(data, order)));

/* ====================== Goods receipts ====================== */

export type GrnLineInput = Pick<
  GrnLine,
  "orderLineId" | "received" | "accepted" | "rejected" | "warehouseId" | "locationId" | "batchNumber" | "condition" | "remarks"
> & { id?: string };

export type GrnInput = Pick<Grn, "date" | "orderId" | "receivedById" | "attachment" | "notes"> & { lines: GrnLineInput[] };

/** Saves a draft. Stock is not touched until the receipt is confirmed. */
export function saveGrn(data: OperationsData, masters: MasterData, input: GrnInput, ctx: Context, id?: string): Result {
  const existing = id ? findDoc(data, "receipts", id) : undefined;
  check(!existing || existing.status === "draft" || existing.status === "pending_inspection", "A confirmed or cancelled receipt cannot be changed.");
  checkDate(input.date, "GRN date");
  check(input.date <= ctx.today, "GRN date cannot be in the future.");
  const order = findDoc(data, "orders", input.orderId);
  check(order.status === "approved", `${order.number} is not open for receipts.`);
  check(input.date >= order.date, "GRN date cannot be before the PO date.");
  check(masters.employees.some((e) => e.id === input.receivedById && e.status === "active"), "Select who received the material.");

  const received = receivedByOrderLine(data, existing?.id);
  const lines: GrnLine[] = input.lines
    .filter((line) => line.received > 0)
    .map((line) => {
      const source = order.lines.find((l) => l.id === line.orderLineId);
      check(source, "That material is not on the purchase order.");
      const material = activeMaterial(masters, source.materialId);
      const unit = material.purchaseUnitId;
      checkQuantity(line.received, masters, unit, `${source.materialName} received`);
      check(!(line.rejected > line.received), `${source.materialName}: rejected cannot be more than received.`);
      checkQuantity(line.accepted, masters, unit, `${source.materialName} accepted`, true);
      checkQuantity(line.rejected, masters, unit, `${source.materialName} rejected`, true);
      check(qty(line.accepted + line.rejected) <= line.received, `${source.materialName}: accepted plus rejected is more than received.`);

      const outstanding = qty(source.quantity - (received.get(source.id)?.received ?? 0));
      const tolerance = data.settings.allowOverReceipt ? (source.quantity * data.settings.overReceiptPercent) / 100 : 0;
      check(
        line.received <= qty(outstanding + tolerance),
        `${source.materialName}: ${line.received} ${source.unit} is more than the outstanding ${Math.max(outstanding, 0)} ${source.unit}.`,
      );
      if (line.warehouseId) activeWarehouse(masters, line.warehouseId, line.locationId);
      const { materialId, materialCode, materialName, unit: symbol, stockUnit, factor } = source;
      return {
        materialId,
        materialCode,
        materialName,
        unit: symbol,
        stockUnit,
        factor,
        id: line.id ?? newId(),
        orderLineId: source.id,
        received: line.received,
        accepted: line.accepted,
        rejected: line.rejected,
        warehouseId: line.warehouseId,
        locationId: line.locationId,
        batchNumber: line.batchNumber.trim().toUpperCase(),
        condition: line.condition,
        remarks: line.remarks.trim(),
      };
    });
  check(lines.length > 0, "Enter a received quantity for at least one material.");

  return put(data, "receipts", {
    ...docBase(existing, data.receipts, "GRN", input.date, ctx, existing ? "Edited" : "Created"),
    orderId: order.id,
    supplierId: order.supplierId,
    supplierName: order.supplierName,
    receivedById: input.receivedById,
    attachment: input.attachment,
    notes: input.notes.trim(),
    status: existing?.status ?? "draft",
    lines,
  });
}

export function sendForInspection(data: OperationsData, ctx: Context, id: string): Result {
  const doc = findDoc(data, "receipts", id);
  check(doc.status === "draft", "Only a draft receipt can be sent for inspection.");
  return put(data, "receipts", stamp({ ...doc, status: "pending_inspection" }, ctx, "Sent for inspection"));
}

export function cancelGrn(data: OperationsData, ctx: Context, id: string): Result {
  const doc = findDoc(data, "receipts", id);
  check(doc.status !== "confirmed", "A posted receipt cannot be cancelled. Use a purchase return or stock adjustment.");
  check(doc.status !== "cancelled", "Already cancelled.");
  return put(data, "receipts", stamp({ ...doc, status: "cancelled" }, ctx, "Cancelled"));
}

/** `B261230-RM-CR-12`, with a suffix when that number already holds other material. */
export function nextBatchNumber(date: string, materialCode: string, taken: (number: string) => boolean) {
  const stem = `B${date.slice(2).replaceAll("-", "")}-${materialCode}`;
  let number = stem;
  for (let n = 2; taken(number); n++) number = `${stem}-${n}`;
  return number;
}

/** The usual receiver: a storekeeper, else any active employee when there is only one. */
export function defaultReceiver(masters: MasterData) {
  const active = masters.employees.filter((e) => e.status === "active");
  return (active.find((e) => e.employeeType === "Storekeeper") ?? (active.length === 1 ? active[0] : undefined))?.id ?? "";
}

export const firstLocation = (masters: MasterData, warehouseId: string) =>
  masters.warehouses.find((w) => w.id === warehouseId)?.locations?.find((p) => p.active)?.id ?? "";

/** Due date from the supplier's credit period, else the days named in the payment terms, else the invoice date plus 30. */
export function dueDateFor(masters: MasterData, supplierId: string, invoiceDate: string, terms = "") {
  const supplier = masters.suppliers.find((s) => s.id === supplierId);
  const wording = terms || supplier?.paymentTerms || "";
  const named = wording.match(/(\d+)\s*days/i)?.[1] ?? (/advance$|^advance|against delivery/i.test(wording.trim()) ? "0" : undefined);
  const days = Number(supplier?.creditDays ?? named ?? 30);
  return isIsoDate(invoiceDate) ? addDays(invoiceDate, Number.isFinite(days) ? days : 30) : "";
}

/** Posts accepted quantities to stock, once. */
export function confirmGrn(data: OperationsData, masters: MasterData, ctx: Context, id: string): Result {
  const doc = findDoc(data, "receipts", id);
  check(doc.status !== "confirmed", `${doc.number} has already been confirmed and posted.`);
  check(doc.status !== "cancelled", "A cancelled receipt cannot be confirmed.");
  // Re-run every rule: the order, other receipts or masters may have changed since the draft.
  const validated = saveGrn(data, masters, doc, ctx, id).data;
  const grn = findDoc(validated, "receipts", id);
  const order = findDoc(validated, "orders", grn.orderId);
  const batches: Batch[] = [...data.batches];

  const lines = grn.lines.map((entered) => {
    let line = entered;
    check(qty(line.accepted + line.rejected) === line.received, `${line.materialName}: record every received unit as accepted or rejected.`);
    check(line.rejected === 0 || line.remarks, `${line.materialName}: give an inspection remark for the rejected quantity.`);
    if (line.accepted === 0) return line;
    activeWarehouse(masters, line.warehouseId, line.locationId);
    const hasPlaces = masters.warehouses.find((w) => w.id === line.warehouseId)?.locations?.some((p) => p.active);
    check(!hasPlaces || line.locationId, `${line.materialName}: choose a storage location.`);

    const material = activeMaterial(masters, line.materialId);
    const grade = material.grade ?? "";
    const thickness = material.thickness ?? null;
    const holding = (number: string) => batches.find((b) => b.materialId === line.materialId && b.number === number);
    const sameSource = (b: Batch) => b.supplierId === grn.supplierId && b.grade === grade && b.thickness === thickness;
    if (!line.batchNumber) line = { ...line, batchNumber: nextBatchNumber(grn.date, line.materialCode, (n) => Boolean(holding(n) && !sameSource(holding(n)!))) };
    let batch = holding(line.batchNumber);
    if (batch) {
      check(sameSource(batch), `Batch ${line.batchNumber} already holds material from a different supplier or specification. Use another batch number.`);
    } else {
      batch = {
        id: newId(),
        number: line.batchNumber,
        materialId: line.materialId,
        supplierId: grn.supplierId,
        supplierName: grn.supplierName,
        grnId: grn.id,
        grnNumber: grn.number,
        receivedDate: grn.date,
        unit: line.stockUnit,
        grade,
        thickness,
      };
      batches.push(batch);
    }
    return { ...line, batchId: batch.id };
  });

  const posted = post(
    { ...data, batches },
    lines
      .filter((line) => line.accepted > 0)
      .map((line) => {
        const source = order.lines.find((l) => l.id === line.orderLineId)!;
        return {
          type: "grn" as const,
          materialId: line.materialId,
          warehouseId: line.warehouseId,
          locationId: line.locationId,
          batchId: line.batchId!,
          quantity: qty(line.accepted * line.factor),
          unit: line.stockUnit,
          // Cost per stock unit: discounted price without GST or other charges.
          unitCost: (source.unitPrice * (1 - source.discountPercent / 100)) / line.factor,
          remarks: `Received on ${order.number}`,
        };
      }),
    { type: "grn", id: grn.id, number: grn.number },
    ctx,
  );
  return put(posted, "receipts", stamp({ ...grn, lines, status: "confirmed" }, ctx, "Confirmed and posted to stock"));
}

export type GrnState = "draft" | "pending_inspection" | "accepted" | "partially_accepted" | "rejected" | "cancelled";

export function grnState(grn: Grn): GrnState {
  if (grn.status !== "confirmed") return grn.status;
  if (grn.lines.every((l) => l.accepted === 0)) return "rejected";
  return grn.lines.some((l) => l.rejected > 0) ? "partially_accepted" : "accepted";
}

/* ====================== Supplier invoices ====================== */

export type InvoiceInput = Pick<
  Invoice,
  "supplierInvoiceNumber" | "invoiceDate" | "orderId" | "grnIds" | "lines" | "taxable" | "cgst" | "sgst" | "igst" | "otherCharges" | "total" | "dueDate" | "notes"
>;

/** Accepted quantity of one material on the chosen receipts, less what other invoices already bill. */
export function billable(data: OperationsData, grnIds: string[], materialId: string, exceptInvoiceId?: string) {
  const accepted = sum(
    data.receipts.filter((g) => grnIds.includes(g.id) && g.status === "confirmed"),
    (g) => sum(g.lines.filter((l) => l.materialId === materialId), (l) => l.accepted),
  );
  const billed = sum(
    data.invoices.filter((i) => i.id !== exceptInvoiceId && i.status !== "cancelled" && i.grnIds.some((g) => grnIds.includes(g))),
    (i) => sum(i.lines.filter((l) => l.materialId === materialId), (l) => l.quantity),
  );
  return qty(Math.max(accepted - billed, 0));
}

export function saveInvoice(data: OperationsData, masters: MasterData, input: InvoiceInput, ctx: Context): Result {
  const order = findDoc(data, "orders", input.orderId);
  const supplier = masters.suppliers.find((s) => s.id === order.supplierId);
  check(supplier, "The supplier on this order no longer exists.");
  const number = input.supplierInvoiceNumber.trim();
  check(number, "Enter the supplier's invoice number.");
  check(
    !data.invoices.some((i) => i.status !== "cancelled" && i.supplierId === order.supplierId && i.supplierInvoiceNumber.toLowerCase() === number.toLowerCase()),
    `Invoice ${number} from ${order.supplierName} is already recorded.`,
  );
  checkDate(input.invoiceDate, "Invoice date");
  check(input.invoiceDate <= ctx.today, "Invoice date cannot be in the future.");
  checkDate(input.dueDate, "Due date");
  check(input.dueDate >= input.invoiceDate, "Due date cannot be before the invoice date.");
  check(input.grnIds.length > 0, "Select at least one goods receipt.");
  for (const grnId of input.grnIds) {
    const grn = findDoc(data, "receipts", grnId);
    check(grn.orderId === order.id && grn.status === "confirmed", `${grn.number} is not a confirmed receipt of ${order.number}.`);
  }
  const lines = input.lines.filter((l) => l.quantity > 0);
  check(lines.length > 0, "Enter at least one billed quantity.");
  for (const line of lines) check(line.unitPrice >= 0 && line.gstRate >= 0, `${line.materialName}: rate and GST cannot be negative.`);
  for (const value of [input.taxable, input.cgst, input.sgst, input.igst, input.otherCharges]) {
    check(Number.isFinite(value) && value >= 0, "Invoice amounts cannot be negative.");
  }
  check(input.total > 0, "Enter the invoice total.");

  return put(data, "invoices", {
    ...docBase(undefined, data.invoices, "PINV", ctx.today, ctx, "Recorded"),
    ...input,
    supplierId: order.supplierId,
    supplierName: order.supplierName,
    supplierInvoiceNumber: number,
    notes: input.notes.trim(),
    lines,
    paymentStatus: "unpaid",
    status: "recorded",
  });
}

export type MatchStatus = "matched" | "partial" | "mismatch";

/** Differences under ₹1 are treated as rounding. */
const TOLERANCE = 1;

export interface MatchRow extends InvoiceLine {
  orderedQuantity: number;
  acceptedQuantity: number;
  billableQuantity: number;
  orderRate: number;
  orderGst: number;
  issues: string[];
}

export function matchInvoice(data: OperationsData, invoice: Omit<InvoiceInput, "notes" | "dueDate" | "invoiceDate" | "supplierInvoiceNumber">, invoiceId?: string) {
  const order = data.orders.find((o) => o.id === invoice.orderId);
  let short = false;
  const rows: MatchRow[] = invoice.lines.map((line) => {
    const source = order?.lines.find((l) => l.materialId === line.materialId);
    // Compare against what earlier invoices left unbilled.
    const earlier = invoiceId ? data.invoices.slice(data.invoices.findIndex((i) => i.id === invoiceId)) : data.invoices;
    const available = billable({ ...data, invoices: earlier }, invoice.grnIds, line.materialId, invoiceId);
    const orderRate = source ? round(source.unitPrice * (1 - source.discountPercent / 100)) : 0;
    const issues: string[] = [];
    if (!source) issues.push("Not on the purchase order");
    else {
      if (line.quantity > available) issues.push(`Billed ${qty(line.quantity - available)} ${line.unit} more than accepted`);
      if (Math.abs(line.unitPrice - orderRate) * line.quantity >= TOLERANCE) issues.push("Rate differs from PO");
      if (line.gstRate !== source.gstRate) issues.push("GST rate differs from PO");
    }
    if (line.quantity < available) short = true;
    return {
      ...line,
      orderedQuantity: source?.quantity ?? 0,
      acceptedQuantity: sum(
        data.receipts.filter((g) => invoice.grnIds.includes(g.id)),
        (g) => sum(g.lines.filter((l) => l.materialId === line.materialId), (l) => l.accepted),
      ),
      billableQuantity: available,
      orderRate,
      orderGst: source?.gstRate ?? 0,
      issues,
    };
  });

  const expected = orderTotals({
    lines: invoice.lines.map((l) => {
      const row = rows.find((r) => r.materialId === l.materialId)!;
      return { quantity: l.quantity, unitPrice: row.orderRate, gstRate: row.orderGst };
    }),
    otherCharges: invoice.otherCharges,
    interState: order?.interState ?? false,
  });
  const differences: string[] = [];
  const compare = (label: string, actual: number, wanted: number) => {
    if (Math.abs(actual - wanted) >= TOLERANCE) differences.push(`${label}: invoice ₹${actual.toFixed(2)}, expected ₹${wanted.toFixed(2)}`);
  };
  compare("Taxable amount", invoice.taxable, expected.taxable);
  compare("CGST", invoice.cgst, expected.cgst);
  compare("SGST", invoice.sgst, expected.sgst);
  compare("IGST", invoice.igst, expected.igst);
  compare("Invoice total", invoice.total, round(invoice.taxable + invoice.cgst + invoice.sgst + invoice.igst + invoice.otherCharges));

  const status: MatchStatus = differences.length || rows.some((r) => r.issues.length) ? "mismatch" : short ? "partial" : "matched";
  return { rows, differences, expected, status };
}

export function invoiceAction(
  data: OperationsData,
  masters: MasterData,
  ctx: Context,
  id: string,
  action: "approve" | "cancel" | "paid" | "unpaid",
  approverId = "",
  reason = "",
): Result {
  const doc = findDoc(data, "invoices", id);
  check(doc.status !== "cancelled", "This invoice record is cancelled.");
  if (action === "approve") {
    check(doc.status === "recorded", "Already approved.");
    const by = approver(masters, approverId);
    const { status } = matchInvoice(data, doc, doc.id);
    check(status === "matched" || reason.trim(), "This invoice does not fully match. Give a reason to approve it.");
    return put(data, "invoices", stamp({ ...doc, status: "approved", approvalNote: reason.trim() }, ctx, "Approved", by));
  }
  if (action === "cancel") {
    check(doc.paymentStatus === "unpaid", "An invoice marked paid cannot be cancelled.");
    return put(data, "invoices", stamp({ ...doc, status: "cancelled" }, ctx, "Cancelled"));
  }
  check(doc.status === "approved", "Approve the invoice before marking it paid.");
  return put(data, "invoices", stamp({ ...doc, paymentStatus: action }, ctx, `Marked ${action}`));
}

/** Confirmed receipts with accepted material that no invoice covers yet. */
export const uninvoicedReceipts = (data: OperationsData) =>
  data.receipts.filter((g) => g.status === "confirmed" && g.lines.some((l) => billable(data, [g.id], l.materialId) > 0));

/* ====================== Purchase returns ====================== */

export type ReturnInput = Pick<PurchaseReturn, "date" | "grnId" | "grnLineId" | "warehouseId" | "locationId" | "quantity" | "reason" | "remarks">;

/** Accepted on the receipt line, less confirmed returns. */
export function returnable(data: OperationsData, grnId: string, grnLineId: string, exceptId?: string) {
  const line = data.receipts.find((g) => g.id === grnId)?.lines.find((l) => l.id === grnLineId);
  const returned = sum(
    data.returns.filter((r) => r.grnLineId === grnLineId && r.status === "confirmed" && r.id !== exceptId),
    (r) => r.quantity,
  );
  return { accepted: line?.accepted ?? 0, returned: qty(returned), eligible: qty((line?.accepted ?? 0) - returned) };
}

export function saveReturn(data: OperationsData, masters: MasterData, input: ReturnInput, ctx: Context, id?: string): Result {
  const existing = id ? findDoc(data, "returns", id) : undefined;
  check(!existing || existing.status === "draft", "Only a draft return can be edited.");
  checkDate(input.date, "Return date");
  check(input.date <= ctx.today, "Return date cannot be in the future.");
  const grn = findDoc(data, "receipts", input.grnId);
  check(grn.status === "confirmed", "Returns can only be raised against a confirmed receipt.");
  const line = grn.lines.find((l) => l.id === input.grnLineId);
  check(line?.batchId, "Select an accepted material from the receipt.");
  const material = masters.materials.find((m) => m.id === line.materialId);
  check(material, "The material no longer exists.");
  checkQuantity(input.quantity, masters, material.purchaseUnitId, "Return quantity");
  const { eligible } = returnable(data, grn.id, line.id, existing?.id);
  check(input.quantity <= eligible, `Only ${eligible} ${line.unit} of this receipt can still be returned.`);
  check(input.reason, "Choose a reason.");
  const free = freeQuantity(data, { materialId: line.materialId, warehouseId: input.warehouseId, locationId: input.locationId, batchId: line.batchId });
  check(qty(input.quantity * line.factor) <= free, `Only ${free} ${line.stockUnit} of this batch is free in that location.`);

  const { materialId, materialCode, materialName, unit, stockUnit, factor } = line;
  return put(data, "returns", {
    ...docBase(existing, data.returns, "PRT", input.date, ctx, existing ? "Edited" : "Created"),
    materialId,
    materialCode,
    materialName,
    unit,
    stockUnit,
    factor,
    supplierId: grn.supplierId,
    supplierName: grn.supplierName,
    grnId: grn.id,
    grnLineId: line.id,
    warehouseId: input.warehouseId,
    locationId: input.locationId,
    batchId: line.batchId,
    quantity: input.quantity,
    reason: input.reason,
    remarks: input.remarks.trim(),
    status: "draft",
  });
}

export function returnAction(data: OperationsData, masters: MasterData, ctx: Context, id: string, action: "confirm" | "cancel"): Result {
  const doc = findDoc(data, "returns", id);
  check(doc.status === "draft", doc.status === "confirmed" ? `${doc.number} has already been posted.` : "This return is cancelled.");
  if (action === "cancel") return put(data, "returns", stamp({ ...doc, status: "cancelled" }, ctx, "Cancelled"));
  saveReturn(data, masters, doc, ctx, id); // re-validate against current stock
  const posted = post(
    data,
    [
      {
        type: "purchase_return",
        materialId: doc.materialId,
        warehouseId: doc.warehouseId,
        locationId: doc.locationId,
        batchId: doc.batchId,
        quantity: -qty(doc.quantity * doc.factor),
        unit: doc.stockUnit,
        remarks: doc.reason,
      },
    ],
    { type: "return", id: doc.id, number: doc.number },
    ctx,
  );
  return put(posted, "returns", stamp({ ...doc, status: "confirmed" }, ctx, "Confirmed and posted to stock"));
}
