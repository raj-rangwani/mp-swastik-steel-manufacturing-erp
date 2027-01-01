/*
 * Dispatch rules. A draft changes nothing. Confirming takes the goods out of the
 * finished goods ledger once, issues the delivery challan number and counts the
 * quantity against the sales order. A mistake is reversed, never deleted.
 * Raw material stock is not touched here.
 */
import { isIsoDate } from "@/lib/date";
import type { Activity } from "@/types/domain";
import type { MasterData } from "@/types/masters";
import type { OperationsData } from "@/types/operations";
import type { Dispatch, DispatchLine, DispatchLot, Transport } from "@/types/dispatch";
import type { SalesOrder } from "@/types/sales";
import { check, checkQuantity, docBase, newId, nextNumber, put, qty, stamp, sum, type Context, type Result } from "./core";
import { postFinished, type FinishedInput } from "./finished-goods";
import { allocate, freeFor, orderPosition } from "./fulfilment";
import { lineAmounts, orderTotals } from "./purchase";
import { addressesFor, addressText, isInterStateSale } from "./sales";

/* ====================== Inputs ====================== */

export type DispatchInput = {
  salesOrderId: string;
  date: string;
  /** Delivery location in the Customer Master; the order's site when unchanged. */
  addressId: string;
  lines: { salesLineId: string; quantity: number }[];
  transport: Transport;
  remarks: string;
};

export const TRANSPORT_FIELDS = [
  { key: "vehicleNumber", label: "Vehicle number" },
  { key: "driverName", label: "Driver name" },
  { key: "driverPhone", label: "Driver contact" },
  { key: "transporter", label: "Transporter name" },
  { key: "lrNumber", label: "LR / consignment number" },
] as const;

/** Company policy, as far as it applies to the way the goods travel. */
export function requiredTransport(data: OperationsData, mode: Transport["mode"]) {
  if (mode === "pickup") return [];
  return TRANSPORT_FIELDS.filter(
    (f) => data.settings.dispatchRequired.includes(f.key) && (mode === "transporter" || (f.key !== "transporter" && f.key !== "lrNumber")),
  );
}

/* ====================== Figures ====================== */

/** Value of the dispatched goods at the agreed rates. Order charges are not included. */
export const dispatchTotals = (dispatch: Pick<Dispatch, "lines" | "interState">) =>
  orderTotals({ lines: dispatch.lines, otherCharges: 0, interState: dispatch.interState });

export const dispatchQuantity = (dispatch: Pick<Dispatch, "lines">) => qty(sum(dispatch.lines, (l) => l.quantity));

export const lineValue = (line: DispatchLine) => lineAmounts(line).total;

export const dispatchesFor = (data: OperationsData, salesOrderId: string) =>
  data.dispatches.filter((d) => d.salesOrderId === salesOrderId).toSorted((a, b) => a.createdAt.localeCompare(b.createdAt));

/* ====================== Stock ====================== */

/**
 * The finished goods each line would take: what is held for the line first, then
 * free stock with matching specifications. Stock held for others is never taken.
 */
function planLots(data: OperationsData, order: SalesOrder, lines: { salesLineId: string; quantity: number }[]) {
  const allocation = allocate(data);
  const position = orderPosition(data, order, allocation);
  const pool = new Map(allocation.free);
  return lines.map(({ salesLineId, quantity }) => {
    const at = position.lines.find((l) => l.line.id === salesLineId);
    check(at, "That product is not on this order.");
    const name = at.line.productName;
    check(quantity <= at.remaining, `${name}: only ${at.remaining} ${at.line.unit} remain to be delivered.`);

    const lots: DispatchLot[] = [];
    let wanted = quantity;
    const take = (lot: (typeof allocation.lots)[number], most: number) => {
      const amount = qty(Math.min(wanted, most));
      if (amount <= 0) return 0;
      const found = lots.find((l) => l.stockKey === lot.key);
      if (found) found.quantity = qty(found.quantity + amount);
      else lots.push({ stockKey: lot.key, warehouseId: lot.warehouseId, locationId: lot.locationId, workOrderId: lot.workOrderId, workOrderNumber: lot.workOrderNumber, quantity: amount });
      wanted = qty(wanted - amount);
      return amount;
    };
    for (const claim of at.claims) take(claim.lot, claim.quantity);
    for (const { lot } of freeFor(allocation, at.line).matching) {
      const taken = take(lot, pool.get(lot.key) ?? 0);
      pool.set(lot.key, qty((pool.get(lot.key) ?? 0) - taken));
    }
    check(wanted <= 0, `${name}: only ${qty(quantity - wanted)} ${at.line.unit} can be dispatched from finished goods for this order.`);
    return lots;
  });
}

/* ====================== Draft ====================== */

function find(data: OperationsData, id: string): Dispatch {
  const dispatch = data.dispatches.find((d) => d.id === id);
  check(dispatch, "This dispatch no longer exists.");
  return dispatch;
}

function openOrder(data: OperationsData, id: string): SalesOrder {
  const order = data.salesOrders.find((o) => o.id === id);
  check(order, "Choose a sales order.");
  check(order.status === "confirmed", `${order.number} is not a confirmed order, so nothing can be dispatched on it.`);
  return order;
}

const cleanTransport = (t: Transport): Transport => ({
  mode: t.mode,
  vehicleNumber: t.mode === "pickup" || t.vehicleNumber ? t.vehicleNumber.trim().toUpperCase() : "",
  transporter: t.mode === "transporter" ? t.transporter.trim() : "",
  driverName: t.driverName.trim(),
  driverPhone: t.driverPhone.trim(),
  lrNumber: t.mode === "transporter" ? t.lrNumber.trim() : "",
  remarks: t.remarks.trim(),
});

export function saveDispatch(data: OperationsData, masters: MasterData, input: DispatchInput, ctx: Context, id?: string, confirmNow = false): Result {
  const existing = id ? find(data, id) : undefined;
  check(!existing || existing.status === "draft", "A confirmed dispatch cannot be edited. Reverse it instead.");
  const order = openOrder(data, existing?.salesOrderId ?? input.salesOrderId);
  check(isIsoDate(input.date), "Dispatch date is required.");
  check(input.date >= order.date, "The dispatch date cannot be before the order date.");

  const wanted = input.lines.filter((l) => l.quantity !== 0 && !Number.isNaN(l.quantity));
  check(wanted.length > 0, "Enter the quantity to dispatch.");
  for (const { salesLineId, quantity } of wanted) {
    const line = order.lines.find((l) => l.id === salesLineId);
    check(line, "That product is not on this order.");
    const product = masters.products.find((p) => p.id === line.productId);
    if (product) checkQuantity(quantity, masters, product.defaultUnitId, `${line.productName} quantity`);
    else check(Number.isFinite(quantity) && quantity > 0, `${line.productName}: enter a quantity greater than zero.`);
  }
  check(new Set(wanted.map((l) => l.salesLineId)).size === wanted.length, "Each product line can appear once.");
  planLots(data, order, wanted);

  const phone = input.transport.driverPhone.trim();
  check(!phone || /^[0-9+ -]{6,16}$/.test(phone), "Enter the driver contact as a phone number.");

  // The site may be changed to another of the customer's locations; otherwise the order's copy stands.
  const changed = input.addressId && input.addressId !== order.addressId;
  const site = changed ? addressesFor(masters, order.customerId).list.find((a) => a.id === input.addressId) : undefined;
  check(!changed || site, "That delivery location is no longer in the Customer Master.");
  const siteState = site ? (site.state ?? order.siteState) : order.siteState;

  const lines: DispatchLine[] = wanted.map(({ salesLineId, quantity }) => {
    const line = order.lines.find((l) => l.id === salesLineId)!;
    const product = masters.products.find((p) => p.id === line.productId);
    return {
      id: newId(),
      salesLineId,
      productId: line.productId,
      productCode: line.productCode,
      productName: line.productName,
      description: product?.description ?? "",
      hsnCode: product?.hsnCode ?? "",
      unit: line.unit,
      specs: line.specs,
      quantity,
      unitPrice: line.unitPrice,
      discountPercent: line.discountPercent,
      gstRate: line.gstRate,
      lots: [],
    };
  });

  const action = existing ? "Draft updated" : site ? `Draft created, delivery site changed to ${site.label}` : "Draft created";
  const dispatch: Dispatch = {
    ...docBase(existing, data.dispatches, "DSP", input.date, ctx, action),
    date: input.date,
    customerId: order.customerId,
    customerName: order.customerName,
    contactPerson: order.contactPerson,
    mobile: order.mobile,
    gstin: order.gstin,
    billingAddress: order.billingAddress,
    addressId: site?.id ?? order.addressId,
    siteName: site?.label ?? order.siteName,
    siteAddress: site ? addressText(site) : order.siteAddress,
    siteState,
    salesOrderId: order.id,
    salesOrderNumber: order.number,
    customerPo: order.customerPo,
    projectName: order.projectName,
    interState: site ? isInterStateSale(data, siteState) : order.interState,
    status: "draft",
    challanNumber: "",
    dispatchedAt: "",
    lines,
    transport: cleanTransport(input.transport),
    remarks: input.remarks.trim(),
    billingStatus: "not_ready",
    reversedAt: "",
    reversalReason: "",
  };
  const saved = put(data, "dispatches", dispatch);
  return confirmNow ? confirmDispatch(saved.data, dispatch.id, ctx) : saved;
}

export function cancelDispatch(data: OperationsData, id: string, ctx: Context): Result {
  const dispatch = find(data, id);
  check(dispatch.status === "draft", "Only a draft can be cancelled. Reverse a confirmed dispatch instead.");
  return put(data, "dispatches", stamp({ ...dispatch, status: "cancelled" }, ctx, "Draft cancelled. No stock was moved."));
}

/* ====================== Confirm and reverse ====================== */

const stockInputs = (lines: DispatchLine[], sign: 1 | -1): FinishedInput[] =>
  lines.flatMap((line) =>
    line.lots.map((lot) => ({
      type: "dispatch" as const,
      productId: line.productId,
      productCode: line.productCode,
      productName: line.productName,
      unit: line.unit,
      warehouseId: lot.warehouseId,
      locationId: lot.locationId,
      workOrderId: lot.workOrderId,
      workOrderNumber: lot.workOrderNumber,
      quantity: sign * lot.quantity,
    })),
  );

export function confirmDispatch(data: OperationsData, id: string, ctx: Context): Result {
  const draft = find(data, id);
  check(draft.status !== "dispatched", `${draft.number} is already dispatched. Stock was not reduced again.`);
  check(draft.status === "draft", "Only a draft dispatch can be confirmed.");
  const order = openOrder(data, draft.salesOrderId);
  check(draft.date <= ctx.today, "A dispatch dated in the future cannot be confirmed yet.");
  const missing = requiredTransport(data, draft.transport.mode).filter((f) => !draft.transport[f.key]);
  check(missing.length === 0, `Company policy needs: ${missing.map((f) => f.label.toLowerCase()).join(", ")}.`);

  const lots = planLots(data, order, draft.lines);
  const challanNumber = nextNumber(data.dispatches.map((d) => ({ number: d.challanNumber })), "DC", draft.date);
  const lines = draft.lines.map((line, i) => ({ ...line, lots: lots[i] }));
  const posted = postFinished(data, stockInputs(lines, -1), { type: "dispatch", id, number: challanNumber }, ctx);

  // Reservations that have now been shipped are used up.
  const shipped = new Map(lines.flatMap((l) => l.lots.map((lot) => [`${l.salesLineId}|${lot.stockKey}`, lot.quantity] as const)));
  const reservations = order.reservations
    .map((r) => ({ ...r, quantity: qty(r.quantity - (shipped.get(`${r.lineId}|${r.stockKey}`) ?? 0)) }))
    .filter((r) => r.quantity > 0);
  const total = dispatchQuantity(draft);
  const stampedOrder = stamp({ ...order, reservations }, ctx, `${total} dispatched on ${challanNumber}`);

  const dispatched: Dispatch = {
    ...stamp(draft, ctx, `Dispatched. Delivery challan ${challanNumber} issued`),
    status: "dispatched",
    challanNumber,
    dispatchedAt: ctx.now,
    lines,
    billingStatus: "ready_to_bill",
  };
  return put(put(posted, "salesOrders", stampedOrder).data, "dispatches", dispatched);
}

/** Returns the goods to the places they came from and, for an open order, holds them for it again. */
export function reverseDispatch(data: OperationsData, id: string, reason: string, ctx: Context): Result {
  const dispatch = find(data, id);
  check(dispatch.status === "dispatched", "Only a confirmed dispatch can be reversed, and only once.");
  const invoice = data.salesInvoices.find((i) => i.status !== "cancelled" && i.refs.some((r) => r.dispatchId === id));
  check(!invoice, `${invoice?.invoiceNumber || invoice?.number} includes this dispatch. Cancel that invoice first.`);
  const text = reason.trim();
  check(text, "Say why the dispatch is being reversed.");

  let next = postFinished(data, stockInputs(dispatch.lines, 1), { type: "dispatch_reversal", id, number: `${dispatch.challanNumber} reversed` }, ctx);
  const order = next.salesOrders.find((o) => o.id === dispatch.salesOrderId);
  if (order) {
    const reservations = [...order.reservations];
    if (order.status === "confirmed") {
      for (const line of dispatch.lines) {
        for (const lot of line.lots) {
          const index = reservations.findIndex((r) => r.lineId === line.salesLineId && r.stockKey === lot.stockKey);
          if (index === -1) reservations.push({ lineId: line.salesLineId, stockKey: lot.stockKey, quantity: lot.quantity });
          else reservations[index] = { ...reservations[index], quantity: qty(reservations[index].quantity + lot.quantity) };
        }
      }
    }
    next = put(next, "salesOrders", stamp({ ...order, reservations }, ctx, `${dispatch.challanNumber} reversed: ${text}`)).data;
  }
  return put(next, "dispatches", {
    ...stamp(dispatch, ctx, `Reversed: ${text}. Goods returned to finished stock`),
    status: "reversed",
    billingStatus: "not_ready",
    reversedAt: ctx.now,
    reversalReason: text,
  });
}

/* ====================== Summaries ====================== */

/** Recent vehicles and transporters, newest first, to save typing. */
export function transportHistory(data: OperationsData) {
  const past = data.dispatches
    .filter((d) => d.status !== "cancelled")
    .toSorted((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((d) => d.transport);
  const distinct = (of: (t: Transport) => string) => [...new Set(past.map(of).filter(Boolean))].slice(0, 8);
  return {
    past,
    vehicles: distinct((t) => t.vehicleNumber),
    transporters: distinct((t) => t.transporter),
    drivers: distinct((t) => t.driverName),
  };
}

export function dispatchSummary(data: OperationsData, today: string) {
  const done = data.dispatches.filter((d) => d.status === "dispatched");
  const month = done.filter((d) => d.date.startsWith(today.slice(0, 7)));
  return {
    drafts: data.dispatches.filter((d) => d.status === "draft"),
    completedThisMonth: month.length,
    unitsThisMonth: qty(sum(month, dispatchQuantity)),
    recent: done.toSorted((a, b) => b.dispatchedAt.localeCompare(a.dispatchedAt)),
  };
}

export function dispatchActivity(data: OperationsData, limit = 8): Activity[] {
  return data.dispatches
    .flatMap((d) =>
      d.history.map((h, i): Activity => ({
        id: `${d.id}-${i}`,
        type: "dispatch",
        description: `${h.action} · ${d.customerName}`,
        reference: d.number,
        status: /^Dispatched/.test(h.action) ? "Dispatched" : /^Draft created/.test(h.action) ? "Created" : "Updated",
        occurredAt: h.at,
        isSample: d.isSample,
      })),
    )
    .toSorted((a, b) => b.occurredAt.localeCompare(a.occurredAt))
    .slice(0, limit);
}
