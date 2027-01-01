/*
 * Sales rules: enquiry → quotation → sales order → production requirement.
 * Orders never move stock. A production order is an ordinary work order, raised
 * through the manufacturing rules and linked to the order line.
 */
import { addDays, isIsoDate } from "@/lib/date";
import type { ProductSpecs } from "@/types/manufacturing";
import type { MasterData, CustomerAddress } from "@/types/masters";
import type { OperationsData, Priority } from "@/types/operations";
import type { Enquiry, Party, PricedLine, Quotation, Reservation, SalesLine, SalesOrder, SalesSpecs, Terms } from "@/types/sales";
import { check, checkQuantity, docBase, newId, put, qty, round, stamp, sum, unitOf, type Context, type Result } from "./core";
import { allocate, freeFor, orderFor, orderPosition, quotationStatus } from "./fulfilment";
import { saveWorkOrder } from "./manufacturing";

/* ====================== Inputs ====================== */

export type PartyInput = { customerId: string; addressId: string };
export type LineInput = { productId: string; quantity: number; specs: SalesSpecs };
export type PricedInput = LineInput & { unitPrice: number; discountPercent: number; gstRate: number };

export type EnquiryInput = PartyInput &
  Pick<Enquiry, "date" | "projectName" | "expectedDate" | "requirement" | "customerReference" | "drawingReference" | "remarks"> & { lines: LineInput[] };

export type QuotationInput = PartyInput &
  Terms &
  Pick<Quotation, "date" | "validUntil" | "enquiryId" | "projectName" | "customerReference" | "drawingReference"> & { lines: PricedInput[] };

export type OrderInput = PartyInput &
  Terms &
  Pick<SalesOrder, "date" | "requiredDate" | "quotationId" | "projectName" | "customerPo" | "drawingReference"> & { lines: PricedInput[] };

/* ====================== Shared checks ====================== */

export const addressText = (a?: CustomerAddress) => (a ? [a.address, a.city, a.state, a.pin].filter(Boolean).join(", ") : "");

export function addressesFor(masters: MasterData, customerId: string) {
  const list = masters.customers.find((c) => c.id === customerId)?.addresses ?? [];
  const billing = list.find((a) => a.isDefaultBilling) ?? list[0];
  const shipping = list.find((a) => a.isDefaultShipping) ?? billing;
  return { list, billing, shipping };
}

function party(masters: MasterData, input: PartyInput): Party {
  const customer = masters.customers.find((c) => c.id === input.customerId);
  check(customer, "Select a customer.");
  check(customer.status === "active", `${customer.name} is inactive and cannot be used in new transactions.`);
  const { list, billing, shipping } = addressesFor(masters, customer.id);
  const site = input.addressId ? list.find((a) => a.id === input.addressId) : shipping;
  check(!input.addressId || site, "That delivery location is no longer in the Customer Master.");
  return {
    customerId: customer.id,
    customerName: customer.name,
    contactPerson: customer.contactPerson,
    mobile: customer.mobile,
    gstin: customer.gstin ?? "",
    billingAddress: addressText(billing),
    addressId: site?.id ?? "",
    siteName: site?.label ?? "",
    siteAddress: addressText(site),
    siteState: site?.state ?? billing?.state ?? "",
  };
}

/** IGST when the delivery state differs from the configured company state. */
export const isInterStateSale = (data: OperationsData, state: string) =>
  Boolean(state.trim()) && state.trim().toLowerCase() !== data.settings.companyState.trim().toLowerCase();

function salesLine(masters: MasterData, input: LineInput, index: number): SalesLine {
  const product = masters.products.find((p) => p.id === input.productId);
  check(product, `Line ${index + 1}: select a product.`);
  check(product.status === "active", `${product.name} is inactive and cannot be used in new transactions.`);
  checkQuantity(input.quantity, masters, product.defaultUnitId, `${product.name} quantity`);
  const specs = input.specs;
  for (const [value, label] of [[specs.width, "width"], [specs.height, "height"], [specs.thickness, "thickness"]] as const) {
    check(value === null || (Number.isFinite(value) && value > 0), `${product.name}: ${label} must be greater than zero.`);
  }
  return {
    id: newId(),
    productId: product.id,
    productCode: product.code,
    productName: product.name,
    unit: unitOf(masters, product.defaultUnitId).symbol,
    quantity: input.quantity,
    specs: {
      width: specs.width,
      height: specs.height,
      thickness: specs.thickness,
      material: specs.material.trim(),
      fireRating: specs.fireRating.trim(),
      finish: specs.finish.trim(),
      hardware: specs.hardware.trim(),
      other: specs.other.trim(),
    },
  };
}

function pricedLine(data: OperationsData, masters: MasterData, input: PricedInput, index: number): PricedLine {
  const line = salesLine(masters, input, index);
  check(Number.isFinite(input.unitPrice) && input.unitPrice > 0, `${line.productName}: enter the rate.`);
  check(Number.isFinite(input.discountPercent) && input.discountPercent >= 0 && input.discountPercent <= 100, `${line.productName}: discount must be between 0 and 100%.`);
  check(data.settings.gstRates.includes(input.gstRate), `${line.productName}: choose the GST rate.`);
  return { ...line, unitPrice: round(input.unitPrice), discountPercent: input.discountPercent, gstRate: input.gstRate };
}

function lineList<T extends LineInput, L>(inputs: T[], build: (input: T, index: number) => L): L[] {
  check(inputs.length > 0, "Add at least one product.");
  return inputs.map(build);
}

function terms(input: Terms): Terms {
  for (const value of [input.additionalCharges, input.deliveryCharges]) check(Number.isFinite(value) && value >= 0, "Charges cannot be negative.");
  return {
    additionalCharges: round(input.additionalCharges),
    deliveryCharges: round(input.deliveryCharges),
    paymentTerms: input.paymentTerms.trim(),
    deliveryTerms: input.deliveryTerms.trim(),
    notes: input.notes.trim(),
  };
}

const dateCheck = (value: string, label: string) => check(isIsoDate(value), `${label} is required.`);

function find<T extends { id: string }>(list: T[], id: string): T {
  const record = list.find((item) => item.id === id);
  check(record, "This record no longer exists.");
  return record;
}

/* ====================== Enquiries ====================== */

export function saveEnquiry(data: OperationsData, masters: MasterData, input: EnquiryInput, ctx: Context, id?: string): Result {
  const existing = id ? find(data.enquiries, id) : undefined;
  check(!existing || !data.salesOrders.some((o) => o.enquiryId === existing.id && o.status !== "cancelled"), "An enquiry that became an order cannot be changed.");
  dateCheck(input.date, "Enquiry date");
  check(!input.expectedDate || (isIsoDate(input.expectedDate) && input.expectedDate >= input.date), "Expected delivery cannot be before the enquiry date.");
  const enquiry: Enquiry = {
    ...docBase(existing, data.enquiries, "ENQ", input.date, ctx, existing ? "Enquiry updated" : "Enquiry received"),
    date: input.date,
    ...party(masters, input),
    projectName: input.projectName.trim(),
    expectedDate: input.expectedDate,
    requirement: input.requirement.trim(),
    customerReference: input.customerReference.trim(),
    drawingReference: input.drawingReference.trim(),
    remarks: input.remarks.trim(),
    stage: existing?.stage ?? "new",
    lines: lineList(input.lines, (line, i) => salesLine(masters, line, i)),
  };
  return put(data, "enquiries", enquiry);
}

const STAGE_TEXT: Record<Enquiry["stage"], string> = { discussing: "Under discussion with customer", closed: "Enquiry closed", new: "Enquiry reopened" };

export function setEnquiryStage(data: OperationsData, id: string, stage: Enquiry["stage"], ctx: Context): Result {
  const enquiry = find(data.enquiries, id);
  check(enquiry.stage !== stage, "The enquiry already has that status.");
  return put(data, "enquiries", stamp({ ...enquiry, stage }, ctx, STAGE_TEXT[stage]));
}

/* ====================== Quotations ====================== */

export function saveQuotation(data: OperationsData, masters: MasterData, input: QuotationInput, ctx: Context, id?: string): Result {
  const existing = id ? find(data.quotations, id) : undefined;
  check(!existing || existing.status === "draft", "Only a draft quotation can be edited. Revise it instead.");
  dateCheck(input.date, "Quotation date");
  dateCheck(input.validUntil, "Valid until");
  check(input.validUntil >= input.date, "Valid until cannot be before the quotation date.");
  check(!input.enquiryId || data.enquiries.some((e) => e.id === input.enquiryId && e.customerId === input.customerId), "The enquiry belongs to a different customer.");
  const to = party(masters, input);
  const quotation: Quotation = {
    ...docBase(existing, data.quotations, "QT", input.date, ctx, existing ? "Quotation updated" : "Quotation created"),
    date: input.date,
    ...to,
    ...terms(input),
    enquiryId: input.enquiryId,
    validUntil: input.validUntil,
    projectName: input.projectName.trim(),
    customerReference: input.customerReference.trim(),
    drawingReference: input.drawingReference.trim(),
    interState: isInterStateSale(data, to.siteState),
    status: "draft",
    revision: existing?.revision ?? 1,
    previousId: existing?.previousId ?? "",
    rejectReason: "",
    lines: lineList(input.lines, (line, i) => pricedLine(data, masters, line, i)),
  };
  return put(data, "quotations", quotation);
}

export function sendQuotation(data: OperationsData, id: string, ctx: Context): Result {
  const quotation = find(data.quotations, id);
  check(quotation.status === "draft", "Only a draft quotation can be marked as sent.");
  check(quotationStatus(quotation, ctx.today) !== "expired", "The validity date has passed. Edit the quotation first.");
  return put(data, "quotations", stamp({ ...quotation, status: "sent" }, ctx, "Marked as sent"));
}

/** Removes an unsent draft quotation. Sent, accepted or converted offers are kept. */
export function deleteQuotation(data: OperationsData, id: string): Result {
  const quotation = find(data.quotations, id);
  check(quotation.status === "draft", "Only a draft quotation can be deleted.");
  check(!orderFor(data, quotation.id), "A sales order was created from this quotation, so it cannot be deleted.");
  return { data: { ...data, quotations: data.quotations.filter((q) => q.id !== id) }, id };
}

export function acceptQuotation(data: OperationsData, id: string, ctx: Context): Result {
  const quotation = find(data.quotations, id);
  check(quotation.status === "sent", "Only a sent quotation can be accepted.");
  check(quotationStatus(quotation, ctx.today) !== "expired", "This quotation has expired. Revise it first.");
  return put(data, "quotations", stamp({ ...quotation, status: "accepted" }, ctx, "Accepted by customer"));
}

export function rejectQuotation(data: OperationsData, id: string, reason: string, ctx: Context): Result {
  const quotation = find(data.quotations, id);
  check(quotation.status === "sent", "Only a sent quotation can be rejected.");
  const text = reason.trim();
  return put(data, "quotations", stamp({ ...quotation, status: "rejected", rejectReason: text }, ctx, `Rejected by customer${text ? `: ${text}` : ""}`));
}

/** Days a revised quotation stays valid when the earlier date has passed. */
export const VALIDITY_DAYS = 15;

/** Keeps the earlier version and opens a new draft copied from it. */
export function reviseQuotation(data: OperationsData, id: string, ctx: Context): Result {
  const old = find(data.quotations, id);
  check(old.status !== "revised", "A newer version of this quotation already exists.");
  check(old.status !== "draft" || old.validUntil < ctx.today, "A draft can simply be edited.");
  check(!orderFor(data, old.id), "A sales order was made from this quotation, so it cannot be revised.");
  const revision = old.revision + 1;
  const number = `${old.number.replace(/-R\d+$/, "")}-R${revision}`;
  const next: Quotation = {
    ...old,
    id: newId(),
    number,
    date: ctx.today,
    createdAt: ctx.now,
    updatedAt: ctx.now,
    validUntil: old.validUntil >= ctx.today ? old.validUntil : addDays(ctx.today, VALIDITY_DAYS),
    status: "draft",
    revision,
    previousId: old.id,
    rejectReason: "",
    history: [{ at: ctx.now, action: `Revision ${revision} created from ${old.number}` }],
    lines: old.lines.map((line) => ({ ...line, id: newId() })),
  };
  const retired = put(data, "quotations", stamp({ ...old, status: "revised" }, ctx, `Revised as ${number}`)).data;
  return put(retired, "quotations", next);
}

/* ====================== Sales orders ====================== */

/** Holds free stock that fits, line by line, until each line is covered. */
function reserve(data: OperationsData, order: SalesOrder): { order: SalesOrder; added: number } {
  const reservations: Reservation[] = [...order.reservations];
  let next = order;
  let added = 0;
  for (const line of order.lines) {
    const current = { ...data, salesOrders: data.salesOrders.map((o) => (o.id === order.id ? next : o)) };
    const allocation = allocate(current);
    let wanted = qty(line.quantity - sum(allocation.claims.get(line.id) ?? [], (c) => c.quantity));
    for (const { lot, quantity } of freeFor(allocation, line).matching) {
      if (wanted <= 0) break;
      const take = qty(Math.min(wanted, quantity));
      const held = reservations.findIndex((r) => r.lineId === line.id && r.stockKey === lot.key);
      if (held === -1) reservations.push({ lineId: line.id, stockKey: lot.key, quantity: take });
      else reservations[held] = { ...reservations[held], quantity: qty(reservations[held].quantity + take) };
      wanted = qty(wanted - take);
      added = qty(added + take);
      next = { ...order, reservations: [...reservations] };
    }
  }
  return { order: next, added };
}

function confirm(data: OperationsData, order: SalesOrder, ctx: Context): SalesOrder {
  check(order.status === "draft", "This order is already confirmed.");
  check(order.requiredDate >= ctx.today, "The required delivery date has passed. Change it before confirming.");
  const confirmed = stamp({ ...order, status: "confirmed" as const }, ctx, "Order confirmed");
  const withOrder = { ...data, salesOrders: data.salesOrders.map((o) => (o.id === order.id ? confirmed : o)) };
  const { order: held, added } = reserve(withOrder, confirmed);
  return added ? stamp(held, ctx, `${added} reserved from finished goods`) : held;
}

export function saveSalesOrder(data: OperationsData, masters: MasterData, input: OrderInput, ctx: Context, id?: string, confirmNow = false): Result {
  const existing = id ? find(data.salesOrders, id) : undefined;
  check(!existing || existing.status === "draft", "A confirmed order cannot be edited. Cancel it and raise a new one.");
  dateCheck(input.date, "Order date");
  dateCheck(input.requiredDate, "Required delivery date");
  check(input.requiredDate >= input.date, "Required delivery cannot be before the order date.");

  const quotationId = existing?.quotationId || input.quotationId;
  const quotation = quotationId ? find(data.quotations, quotationId) : undefined;
  if (quotation) {
    check(quotation.status === "accepted", "Only an accepted quotation can become a sales order.");
    const other = orderFor(data, quotation.id);
    check(!other || other.id === existing?.id, `${other?.number} was already made from ${quotation.number}.`);
    check(quotation.customerId === input.customerId, "The customer must match the quotation.");
  }
  const to = party(masters, input);
  const order: SalesOrder = {
    ...docBase(existing, data.salesOrders, "SO", input.date, ctx, existing ? "Order updated" : quotation ? `Order created from ${quotation.number}` : "Order created"),
    date: input.date,
    ...to,
    ...terms(input),
    quotationId: quotation?.id ?? "",
    quotationNumber: quotation?.number ?? "",
    enquiryId: quotation?.enquiryId ?? existing?.enquiryId ?? "",
    requiredDate: input.requiredDate,
    customerPo: input.customerPo.trim(),
    projectName: input.projectName.trim(),
    drawingReference: input.drawingReference.trim(),
    // An order made from a quotation keeps the tax the customer agreed to.
    interState: quotation && quotation.addressId === to.addressId ? quotation.interState : isInterStateSale(data, to.siteState),
    status: "draft",
    lines: lineList(input.lines, (line, i) => pricedLine(data, masters, line, i)),
    reservations: [],
  };
  const saved = put(data, "salesOrders", order);
  return confirmNow ? put(saved.data, "salesOrders", confirm(saved.data, order, ctx)) : saved;
}

/** Copies an accepted quotation, so nothing has to be typed again. */
export function createOrderFromQuotation(
  data: OperationsData,
  masters: MasterData,
  quotationId: string,
  input: { date: string; requiredDate: string; customerPo: string; confirm: boolean },
  ctx: Context,
): Result {
  const q = find(data.quotations, quotationId);
  return saveSalesOrder(
    data,
    masters,
    {
      customerId: q.customerId,
      addressId: q.addressId,
      date: input.date,
      requiredDate: input.requiredDate,
      customerPo: input.customerPo,
      quotationId: q.id,
      projectName: q.projectName,
      drawingReference: q.drawingReference,
      additionalCharges: q.additionalCharges,
      deliveryCharges: q.deliveryCharges,
      paymentTerms: q.paymentTerms,
      deliveryTerms: q.deliveryTerms,
      notes: q.notes,
      lines: q.lines,
    },
    ctx,
    undefined,
    input.confirm,
  );
}

export function confirmSalesOrder(data: OperationsData, id: string, ctx: Context): Result {
  return put(data, "salesOrders", confirm(data, find(data.salesOrders, id), ctx));
}

export function cancelSalesOrder(data: OperationsData, id: string, ctx: Context): Result {
  const order = find(data.salesOrders, id);
  check(order.status === "draft" || order.status === "confirmed", "This order can no longer be cancelled.");
  check(!data.dispatches.some((d) => d.salesOrderId === id && d.status === "dispatched"), "Goods have been dispatched on this order. Close it instead, or reverse the dispatch.");
  return put(data, "salesOrders", stamp({ ...order, status: "cancelled", reservations: [] }, ctx, "Order cancelled"));
}

/** Ends an order, delivered in full or not. Stock still held for it is released. */
export function closeSalesOrder(data: OperationsData, id: string, ctx: Context): Result {
  const order = find(data.salesOrders, id);
  check(order.status === "confirmed", "Only a confirmed order can be closed.");
  return put(data, "salesOrders", stamp({ ...order, status: "closed", reservations: [] }, ctx, "Order closed"));
}

export function changeDeliveryDate(data: OperationsData, id: string, requiredDate: string, ctx: Context): Result {
  const order = find(data.salesOrders, id);
  check(order.status === "draft" || order.status === "confirmed", "This order is finished.");
  dateCheck(requiredDate, "Required delivery date");
  check(requiredDate >= order.date, "Required delivery cannot be before the order date.");
  return put(data, "salesOrders", stamp({ ...order, requiredDate }, ctx, "Delivery date changed"));
}

export function reserveStock(data: OperationsData, id: string, ctx: Context): Result {
  const order = find(data.salesOrders, id);
  check(order.status === "confirmed", "Stock is reserved for confirmed orders only.");
  const { order: held, added } = reserve(data, order);
  check(added > 0, "No free stock with matching specifications is available.");
  return put(data, "salesOrders", stamp(held, ctx, `${added} reserved from finished goods`));
}

/** Frees reserved stock for a more urgent order. Stock made for this order stays with it. */
export function releaseReservations(data: OperationsData, id: string, ctx: Context): Result {
  const order = find(data.salesOrders, id);
  check(order.reservations.length > 0, "This order has no reserved stock to release.");
  return put(data, "salesOrders", stamp({ ...order, reservations: [] }, ctx, "Reserved stock released"));
}

/* ====================== Production ====================== */

export type ProductionInput = { quantity: number; dueDate: string; priority: Priority; bomId: string; routingId: string };

export function workOrderSpecs(masters: MasterData, productId: string, specs: SalesSpecs): ProductSpecs {
  const product = masters.products.find((p) => p.id === productId);
  return {
    width: specs.width,
    height: specs.height,
    thickness: specs.thickness,
    grade: specs.material,
    fireRating: specs.fireRating,
    finish: specs.finish,
    leafType: product?.doorType ?? product?.slatProfile ?? "",
    other: [specs.finish, specs.hardware && `Hardware: ${specs.hardware}`, specs.other].filter(Boolean).join(", "),
  };
}

export function createProductionOrder(
  data: OperationsData,
  masters: MasterData,
  orderId: string,
  lineId: string,
  input: ProductionInput,
  ctx: Context,
): Result {
  const order = find(data.salesOrders, orderId);
  check(order.status === "confirmed", "Production is planned for confirmed orders only.");
  const position = orderPosition(data, order).lines.find((l) => l.line.id === lineId);
  check(position, "That product is not on this order.");
  check(position.toProduce > 0, `Nothing more needs to be produced for ${position.line.productName}.`);
  check(input.quantity <= position.toProduce, `Only ${position.toProduce} more are needed for this order.`);

  const { line } = position;
  const saved = saveWorkOrder(
    data,
    masters,
    {
      productId: line.productId,
      specs: workOrderSpecs(masters, line.productId, line.specs),
      quantity: input.quantity,
      dueDate: input.dueDate,
      priority: input.priority,
      reference: `${order.number} · ${order.customerName}`,
      instructions: [order.projectName, order.drawingReference && `Drawing: ${order.drawingReference}`].filter(Boolean).join(" · "),
      bomId: input.bomId,
      routingId: input.routingId,
      salesOrderId: order.id,
      salesOrderNumber: order.number,
      salesLineId: line.id,
    },
    ctx,
  );
  const workOrder = saved.data.workOrders.find((w) => w.id === saved.id)!;
  const stamped = stamp(order, ctx, `Work order ${workOrder.number} raised for ${input.quantity} ${line.unit}`);
  return { data: put(saved.data, "salesOrders", stamped).data, id: saved.id };
}
