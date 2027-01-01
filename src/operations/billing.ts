/*
 * Billing rules. An invoice is raised from confirmed dispatches and takes its
 * products, quantities and rates from them, so nothing is typed twice and stock
 * is never moved again. A draft holds its quantity, so the same goods cannot be
 * put on two invoices. A confirmed invoice is cancelled, never edited.
 */
import { addDays, daysBetween, isIsoDate } from "@/lib/date";
import type { PaymentMode, SalesInvoice, SalesInvoiceLine, Payment, SellerDetails, BankDetails } from "@/types/billing";
import type { Dispatch } from "@/types/dispatch";
import type { Activity, ActivityStatus, ActivityType } from "@/types/domain";
import type { MasterData } from "@/types/masters";
import type { OperationsData, OperationsSettings } from "@/types/operations";
import type { SalesOrder } from "@/types/sales";
import { invoiceTotals, nextSeriesNumber } from "./billing-tax";
import { check, checkQuantity, docBase, newId, nextNumber, qty, round, stamp, sum, type Context, type Result } from "./core";

export const PAYMENT_MODES: { value: PaymentMode; label: string }[] = [
  { value: "bank", label: "Bank Transfer" },
  { value: "upi", label: "UPI" },
  { value: "cheque", label: "Cheque" },
  { value: "cash", label: "Cash" },
  { value: "other", label: "Other" },
];

export const modeLabel = (mode: PaymentMode) => PAYMENT_MODES.find((m) => m.value === mode)?.label ?? mode;

/* ====================== Lookups ====================== */

export function findInvoice(data: OperationsData, id: string): SalesInvoice {
  const invoice = data.salesInvoices.find((i) => i.id === id);
  check(invoice, "This invoice no longer exists.");
  return invoice;
}

function replace<T extends { id: string }>(list: T[], record: T) {
  const index = list.findIndex((r) => r.id === record.id);
  return index === -1 ? [record, ...list] : list.with(index, record);
}

export const totalsOf = (invoice: Pick<SalesInvoice, "lines" | "otherCharges" | "interState" | "roundToRupee">) => invoiceTotals(invoice);

export const invoiceQuantity = (invoice: Pick<SalesInvoice, "lines">) => qty(sum(invoice.lines, (l) => l.quantity));

export const sellerFrom = (settings: OperationsSettings): SellerDetails => ({
  name: settings.companyName,
  legalName: settings.legalName,
  address: settings.companyAddress,
  city: settings.companyCity,
  pincode: settings.companyPincode,
  state: settings.companyState,
  gstin: settings.companyGstin,
});

export const bankFrom = (settings: OperationsSettings): BankDetails => ({
  bankName: settings.bankName,
  accountName: settings.bankAccountName,
  accountNumber: settings.bankAccountNumber,
  ifsc: settings.bankIfsc,
  branch: settings.bankBranch,
});

const fillBlanks = <T extends Record<string, string>>(kept: T, now: T) =>
  Object.fromEntries(Object.entries(kept).map(([key, value]) => [key, value || now[key]])) as T;

/**
 * An issued invoice is not changed. Details it was issued without, such as a
 * GSTIN or an HSN code entered later, are read from where they are now kept.
 */
export function withBlanksFilled(data: OperationsData, masters: MasterData, invoice: SalesInvoice): SalesInvoice {
  return {
    ...invoice,
    seller: fillBlanks(invoice.seller, sellerFrom(data.settings)),
    bank: fillBlanks(invoice.bank, bankFrom(data.settings)),
    lines: invoice.lines.map((l) => (l.hsnCode ? l : { ...l, hsnCode: masters.products.find((p) => p.id === l.productId)?.hsnCode ?? "" })),
  };
}

/** Details a GST tax invoice must carry that are still blank. */
export function missingDetails(invoice: Pick<SalesInvoice, "lines" | "seller">) {
  return [
    !invoice.seller.gstin && "company GSTIN",
    !invoice.seller.address && "company address",
    invoice.lines.some((l) => !l.hsnCode) && "HSN code",
  ].filter((v): v is string => Boolean(v));
}

/* ====================== What is left to invoice ====================== */

/** Quantity of each dispatch line already on invoices with the given statuses. */
function billedByLine(data: OperationsData, statuses: SalesInvoice["status"][], exceptId?: string) {
  const billed = new Map<string, number>();
  for (const invoice of data.salesInvoices) {
    if (invoice.id === exceptId || !statuses.includes(invoice.status)) continue;
    for (const line of invoice.lines) billed.set(line.dispatchLineId, qty((billed.get(line.dispatchLineId) ?? 0) + line.quantity));
  }
  return billed;
}

/** Per dispatch line: how much no other invoice, draft or confirmed, has taken. */
export function billableLines(data: OperationsData, dispatch: Dispatch, exceptInvoiceId?: string) {
  const held = billedByLine(data, ["draft", "confirmed"], exceptInvoiceId);
  return dispatch.lines.map((line) => {
    const billed = held.get(line.id) ?? 0;
    return { line, billed, open: dispatch.status === "dispatched" ? qty(Math.max(line.quantity - billed, 0)) : 0 };
  });
}

export type InvoicingState = "not_invoiced" | "partially_invoiced" | "fully_invoiced";

const stateOf = (invoiced: number, of: number): InvoicingState => (invoiced <= 0 ? "not_invoiced" : invoiced < of ? "partially_invoiced" : "fully_invoiced");

export function dispatchBilling(data: OperationsData, dispatch: Dispatch) {
  const confirmed = billedByLine(data, ["confirmed"]);
  const total = qty(sum(dispatch.lines, (l) => l.quantity));
  const invoiced = qty(sum(dispatch.lines, (l) => confirmed.get(l.id) ?? 0));
  return {
    state: stateOf(invoiced, total),
    total,
    invoiced,
    open: qty(sum(billableLines(data, dispatch), (l) => l.open)),
    invoices: data.salesInvoices.filter((i) => i.status !== "cancelled" && i.refs.some((r) => r.dispatchId === dispatch.id)),
  };
}

export function orderBilling(data: OperationsData, order: SalesOrder) {
  const dispatches = data.dispatches.filter((d) => d.salesOrderId === order.id && d.status === "dispatched");
  const confirmed = billedByLine(data, ["confirmed"]);
  const dispatched = qty(sum(dispatches, (d) => sum(d.lines, (l) => l.quantity)));
  const invoiced = qty(sum(dispatches, (d) => sum(d.lines, (l) => confirmed.get(l.id) ?? 0)));
  // A closed order will not be delivered further, so what left is all there is to bill.
  const toBill = order.status === "closed" ? dispatched : qty(sum(order.lines, (l) => l.quantity));
  return {
    state: stateOf(invoiced, toBill),
    dispatched,
    invoiced,
    open: qty(sum(dispatches, (d) => sum(billableLines(data, d), (l) => l.open))),
    invoices: data.salesInvoices.filter((i) => i.status !== "cancelled" && i.refs.some((r) => r.salesOrderId === order.id)),
  };
}

/** Confirmed dispatches with goods not yet on any invoice. */
export const awaitingInvoice = (data: OperationsData) =>
  data.dispatches
    .filter((d) => d.status === "dispatched")
    .map((dispatch) => ({ dispatch, open: qty(sum(billableLines(data, dispatch), (l) => l.open)) }))
    .filter((d) => d.open > 0);

/** Other dispatches that may share an invoice with this one: same order, same delivery site. */
export const combinableWith = (data: OperationsData, dispatch: Dispatch) =>
  awaitingInvoice(data)
    .map((d) => d.dispatch)
    .filter((d) => d.id !== dispatch.id && d.salesOrderId === dispatch.salesOrderId && d.addressId === dispatch.addressId && d.interState === dispatch.interState);

/** Order charges that no earlier invoice has billed. */
export function unbilledCharges(data: OperationsData, orderId: string, exceptInvoiceId?: string) {
  const order = data.salesOrders.find((o) => o.id === orderId);
  if (!order) return 0;
  const billed = sum(
    data.salesInvoices.filter((i) => i.id !== exceptInvoiceId && i.status !== "cancelled" && i.refs.some((r) => r.salesOrderId === orderId)),
    (i) => i.otherCharges,
  );
  return round(Math.max(order.deliveryCharges + order.additionalCharges - billed, 0));
}

/** From the days named in the order's terms, else the customer's credit period. Empty when neither says. */
export function dueDateOf(masters: MasterData, customerId: string, terms: string, date: string) {
  if (!isIsoDate(date)) return "";
  const named = terms.match(/(\d+)\s*days/i)?.[1];
  const immediate = /against delivery|on delivery|immediate|^advance|advance$/i.test(terms.trim());
  const days = named !== undefined ? Number(named) : immediate ? 0 : masters.customers.find((c) => c.id === customerId)?.creditDays;
  return days === undefined || days === null || !Number.isFinite(Number(days)) ? "" : addDays(date, Number(days));
}

/* ====================== Invoice ====================== */

export type InvoiceInput = {
  date: string;
  dueDate: string;
  lines: { dispatchId: string; dispatchLineId: string; quantity: number; hsnCode: string }[];
  otherCharges: number;
  reverseCharge: boolean;
  paymentTerms: string;
  terms: string;
  notes: string;
};

/** Validates the input against the dispatches and builds the invoice lines from them. */
function buildLines(data: OperationsData, masters: MasterData, input: InvoiceInput, exceptId?: string) {
  const wanted = input.lines.filter((l) => l.quantity !== 0 && !Number.isNaN(l.quantity));
  check(wanted.length > 0, "Enter the quantity to invoice.");
  check(new Set(wanted.map((l) => l.dispatchLineId)).size === wanted.length, "Each dispatched product can appear once.");

  const ids = [...new Set(wanted.map((l) => l.dispatchId))];
  const dispatches = ids.map((id) => {
    const dispatch = data.dispatches.find((d) => d.id === id);
    check(dispatch, "That dispatch no longer exists.");
    check(dispatch.status === "dispatched", `${dispatch.number} is not a confirmed dispatch, so it cannot be invoiced.`);
    return dispatch;
  });
  const [first] = dispatches;
  if (dispatches.length > 1) {
    check(data.settings.combineDispatches, "Billing several dispatches on one invoice is switched off in Settings.");
    check(
      dispatches.every((d) => d.salesOrderId === first.salesOrderId && d.addressId === first.addressId && d.interState === first.interState),
      "Only dispatches of the same order to the same delivery site can share an invoice.",
    );
  }

  const lines: SalesInvoiceLine[] = dispatches.flatMap((dispatch) =>
    billableLines(data, dispatch, exceptId).flatMap(({ line, open }) => {
      const entry = wanted.find((l) => l.dispatchId === dispatch.id && l.dispatchLineId === line.id);
      if (!entry) return [];
      const name = `${line.productName} (${dispatch.challanNumber})`;
      check(open > 0, `${name} is already fully invoiced.`);
      const product = masters.products.find((p) => p.id === line.productId);
      if (product) checkQuantity(entry.quantity, masters, product.defaultUnitId, name);
      else check(entry.quantity > 0, `${name}: enter a quantity greater than zero.`);
      check(entry.quantity <= open, `${name}: only ${open} ${line.unit} are left to invoice.`);
      const hsnCode = entry.hsnCode.trim() || line.hsnCode || product?.hsnCode || "";
      check(!hsnCode || /^\d{4,8}$/.test(hsnCode), `${name}: an HSN code is 4 to 8 digits.`);
      return [
        {
          id: newId(),
          dispatchId: dispatch.id,
          dispatchLineId: line.id,
          salesLineId: line.salesLineId,
          productId: line.productId,
          productCode: line.productCode,
          productName: line.productName,
          description: line.description,
          hsnCode,
          unit: line.unit,
          specs: line.specs,
          quantity: entry.quantity,
          unitPrice: line.unitPrice,
          discountPercent: line.discountPercent,
          gstRate: line.gstRate,
        },
      ];
    }),
  );
  check(lines.length === wanted.length, "A product on this invoice is not on the dispatch.");
  return { lines, dispatches };
}

function checkDates(input: { date: string; dueDate: string }, dispatches: Dispatch[], ctx: Context) {
  check(isIsoDate(input.date), "Invoice date is required.");
  check(input.date <= ctx.today, "The invoice date cannot be in the future.");
  const latest = dispatches.map((d) => d.date).sort().at(-1)!;
  check(input.date >= latest, "The invoice date cannot be before the goods were dispatched.");
  check(!input.dueDate || (isIsoDate(input.dueDate) && input.dueDate >= input.date), "The due date cannot be before the invoice date.");
}

export function saveInvoice(data: OperationsData, masters: MasterData, input: InvoiceInput, ctx: Context, id?: string, confirmNow = false): Result {
  const existing = id ? findInvoice(data, id) : undefined;
  check(!existing || existing.status === "draft", "A confirmed invoice cannot be edited. Cancel it and raise a new one.");
  const { lines, dispatches } = buildLines(data, masters, input, existing?.id);
  checkDates(input, dispatches, ctx);
  check(Number.isFinite(input.otherCharges) && input.otherCharges >= 0, "Other charges cannot be negative.");

  const [first] = dispatches;
  const order = data.salesOrders.find((o) => o.id === first.salesOrderId);
  const customer = masters.customers.find((c) => c.id === first.customerId);
  const invoice: SalesInvoice = {
    ...docBase(existing, data.salesInvoices, "SI", input.date, ctx, existing ? "Draft updated" : "Draft created"),
    invoiceNumber: "",
    status: "draft",
    customerId: first.customerId,
    customerName: first.customerName,
    contactPerson: first.contactPerson,
    mobile: first.mobile,
    gstin: (first.gstin || customer?.gstin || "").trim().toUpperCase(),
    billingAddress: first.billingAddress,
    addressId: first.addressId,
    siteName: first.siteName,
    siteAddress: first.siteAddress,
    siteState: first.siteState,
    dueDate: input.dueDate,
    refs: dispatches.map((d) => ({
      dispatchId: d.id,
      dispatchNumber: d.number,
      challanNumber: d.challanNumber,
      date: d.date,
      salesOrderId: d.salesOrderId,
      salesOrderNumber: d.salesOrderNumber,
    })),
    customerPo: first.customerPo,
    projectName: first.projectName,
    paymentTerms: input.paymentTerms.trim() || order?.paymentTerms || "",
    interState: first.interState,
    reverseCharge: input.reverseCharge,
    lines,
    otherCharges: round(input.otherCharges),
    roundToRupee: data.settings.roundInvoice,
    seller: sellerFrom(data.settings),
    bank: bankFrom(data.settings),
    terms: input.terms.trim(),
    notes: input.notes.trim(),
    cancelledAt: "",
    cancelReason: "",
  };
  const saved = { ...data, salesInvoices: replace(data.salesInvoices, invoice) };
  return confirmNow ? confirmInvoice(saved, invoice.id, ctx) : { data: saved, id: invoice.id };
}

/** Keeps the billing status on each dispatch in step with its invoices. */
function markDispatches(data: OperationsData, dispatchIds: string[]): OperationsData {
  return {
    ...data,
    dispatches: data.dispatches.map((d) =>
      dispatchIds.includes(d.id) && d.status === "dispatched" ? { ...d, billingStatus: dispatchBilling(data, d).state === "fully_invoiced" ? "billed" : "ready_to_bill" } : d,
    ),
  };
}

export function confirmInvoice(data: OperationsData, id: string, ctx: Context): Result {
  const draft = findInvoice(data, id);
  check(draft.status !== "confirmed", `${draft.invoiceNumber} is already confirmed.`);
  check(draft.status === "draft", "A cancelled invoice cannot be confirmed.");
  const dispatches = draft.refs.map((ref) => {
    const dispatch = data.dispatches.find((d) => d.id === ref.dispatchId);
    check(dispatch?.status === "dispatched", `${ref.dispatchNumber} is no longer a confirmed dispatch.`);
    for (const { line, open } of billableLines(data, dispatch, id)) {
      const wanted = sum(draft.lines.filter((l) => l.dispatchLineId === line.id), (l) => l.quantity);
      check(wanted <= open, `${line.productName}: only ${open} ${line.unit} are left to invoice.`);
    }
    return dispatch;
  });
  checkDates(draft, dispatches, ctx);

  const invoiceNumber = nextSeriesNumber(data.salesInvoices.map((i) => i.invoiceNumber), "INV", draft.date);
  const confirmed: SalesInvoice = {
    ...stamp(draft, ctx, `Confirmed as tax invoice ${invoiceNumber}`),
    invoiceNumber,
    status: "confirmed",
    seller: sellerFrom(data.settings),
    bank: bankFrom(data.settings),
  };
  const total = invoiceQuantity(confirmed);
  const next: OperationsData = {
    ...data,
    salesInvoices: replace(data.salesInvoices, confirmed),
    salesOrders: data.salesOrders.map((o) => (confirmed.refs.some((r) => r.salesOrderId === o.id) ? stamp(o, ctx, `${total} invoiced on ${invoiceNumber}`) : o)),
  };
  return { data: markDispatches(next, dispatches.map((d) => d.id)), id };
}

export function cancelInvoice(data: OperationsData, id: string, reason: string, ctx: Context): Result {
  const invoice = findInvoice(data, id);
  check(invoice.status !== "cancelled", "This invoice is already cancelled.");
  const text = reason.trim();
  if (invoice.status === "confirmed") {
    check(!data.payments.some((p) => p.invoiceId === id && p.status === "recorded"), "Payments are recorded against this invoice. Reverse them first.");
    check(
      !data.compliance.some((c) => c.invoiceId === id && c.status === "generated"),
      "An IRN or e-way bill exists for this invoice. Cancel it with the GST service first.",
    );
    check(text, "Say why the invoice is being cancelled.");
  }
  const cancelled: SalesInvoice = {
    ...stamp(invoice, ctx, invoice.status === "draft" ? "Draft cancelled" : `Cancelled: ${text}`),
    status: "cancelled",
    cancelledAt: ctx.now,
    cancelReason: text,
  };
  const next = { ...data, salesInvoices: replace(data.salesInvoices, cancelled) };
  return { data: markDispatches(next, invoice.refs.map((r) => r.dispatchId)), id };
}

export function markInvoicePrinted(data: OperationsData, id: string, ctx: Context): Result {
  const invoice = findInvoice(data, id);
  return { data: { ...data, salesInvoices: replace(data.salesInvoices, stamp(invoice, ctx, "Printed")) }, id };
}

/* ====================== Payments ====================== */

export function receivedFor(data: OperationsData, invoiceId: string) {
  return round(sum(data.payments.filter((p) => p.invoiceId === invoiceId && p.status === "recorded"), (p) => p.amount));
}

export type PaymentState = "unpaid" | "partially_paid" | "paid";

export function invoiceBalance(data: OperationsData, invoice: SalesInvoice, today: string) {
  const total = totalsOf(invoice).grandTotal;
  const received = receivedFor(data, invoice.id);
  const outstanding = invoice.status === "confirmed" ? round(Math.max(total - received, 0)) : 0;
  const state: PaymentState = invoice.status !== "confirmed" ? "unpaid" : outstanding === 0 ? "paid" : received > 0 ? "partially_paid" : "unpaid";
  const daysOverdue = outstanding > 0 && invoice.dueDate && invoice.dueDate < today ? daysBetween(invoice.dueDate, today) : 0;
  return { total, received, outstanding, state, daysOverdue, overdue: daysOverdue > 0 };
}

export type PaymentInput = {
  requestId: string;
  invoiceId: string;
  date: string;
  amount: number;
  mode: PaymentMode;
  reference: string;
  remarks: string;
};

export function recordPayment(data: OperationsData, input: PaymentInput, ctx: Context): Result {
  const invoice = findInvoice(data, input.invoiceId);
  check(invoice.status === "confirmed", "Payments are recorded against confirmed invoices only.");
  check(input.requestId && !data.payments.some((p) => p.requestId === input.requestId), "This payment has already been saved.");
  check(isIsoDate(input.date), "Payment date is required.");
  check(input.date <= ctx.today, "The payment date cannot be in the future.");
  check(input.date >= invoice.date, "The payment date cannot be before the invoice date. Advance receipts are not handled yet.");
  check(Number.isFinite(input.amount) && input.amount > 0, "Enter an amount greater than zero.");
  check(Math.abs(input.amount - round(input.amount)) < 1e-9, "Amounts go to two decimal places at most.");
  const { outstanding } = invoiceBalance(data, invoice, ctx.today);
  check(outstanding > 0, `${invoice.invoiceNumber} is already fully paid.`);
  check(input.amount <= outstanding, `Only ₹${outstanding.toFixed(2)} is outstanding on ${invoice.invoiceNumber}.`);
  const reference = input.reference.trim();
  check(
    !data.payments.some(
      (p) =>
        p.status === "recorded" && p.invoiceId === invoice.id && p.amount === input.amount && p.date === input.date && p.mode === input.mode &&
        p.reference.toLowerCase() === reference.toLowerCase(),
    ),
    "The same payment is already recorded. If it is a second one, give it a different reference.",
  );

  const payment: Payment = {
    ...docBase(undefined, [], "RCT", input.date, ctx, "Payment received"),
    number: nextSeriesNumber(data.payments.map((p) => p.number), "RCT", input.date),
    requestId: input.requestId,
    customerId: invoice.customerId,
    customerName: invoice.customerName,
    invoiceId: invoice.id,
    invoiceNumber: invoice.invoiceNumber,
    amount: input.amount,
    mode: input.mode,
    reference,
    remarks: input.remarks.trim(),
    status: "recorded",
    reversedAt: "",
    reversalReason: "",
  };
  const stamped = stamp(invoice, ctx, `₹${input.amount.toFixed(2)} received on ${payment.number}`);
  return { data: { ...data, payments: [payment, ...data.payments], salesInvoices: replace(data.salesInvoices, stamped) }, id: payment.id };
}

export function reversePayment(data: OperationsData, id: string, reason: string, ctx: Context): Result {
  const payment = data.payments.find((p) => p.id === id);
  check(payment, "This receipt no longer exists.");
  check(payment.status === "recorded", "This receipt is already reversed.");
  const text = reason.trim();
  check(text, "Say why the receipt is being reversed.");
  const reversed: Payment = { ...stamp(payment, ctx, `Reversed: ${text}`), status: "reversed", reversedAt: ctx.now, reversalReason: text };
  return {
    data: {
      ...data,
      payments: replace(data.payments, reversed),
      salesInvoices: data.salesInvoices.map((i) => (i.id === payment.invoiceId ? stamp(i, ctx, `${payment.number} reversed: ${text}`) : i)),
    },
    id,
  };
}

/* ====================== Outstanding ====================== */

export const AGE_BUCKETS = [
  { key: "current", label: "Current" },
  { key: "d30", label: "1–30 days" },
  { key: "d60", label: "31–60 days" },
  { key: "d90", label: "61–90 days" },
  { key: "over", label: "Above 90 days" },
  { key: "undated", label: "No due date" },
] as const;

export type AgeKey = (typeof AGE_BUCKETS)[number]["key"];

const ageKey = (dueDate: string, daysOverdue: number): AgeKey =>
  !dueDate ? "undated" : daysOverdue <= 0 ? "current" : daysOverdue <= 30 ? "d30" : daysOverdue <= 60 ? "d60" : daysOverdue <= 90 ? "d90" : "over";

export function invoiceRows(data: OperationsData, today: string) {
  return data.salesInvoices.map((invoice) => ({ invoice, ...invoiceBalance(data, invoice, today) }));
}

export type InvoiceRow = ReturnType<typeof invoiceRows>[number];

export function customerAccounts(data: OperationsData, today: string) {
  const confirmed = invoiceRows(data, today).filter((r) => r.invoice.status === "confirmed");
  const ids = [...new Set(confirmed.map((r) => r.invoice.customerId))];
  return ids.map((customerId) => {
    const rows = confirmed.filter((r) => r.invoice.customerId === customerId).toSorted((a, b) => a.invoice.date.localeCompare(b.invoice.date));
    const pending = rows.filter((r) => r.outstanding > 0);
    const ages = Object.fromEntries(AGE_BUCKETS.map((b) => [b.key, round(sum(pending.filter((r) => ageKey(r.invoice.dueDate, r.daysOverdue) === b.key), (r) => r.outstanding))])) as Record<AgeKey, number>;
    return {
      customerId,
      customerName: rows.at(-1)!.invoice.customerName,
      invoiced: round(sum(rows, (r) => r.total)),
      received: round(sum(rows, (r) => r.received)),
      outstanding: round(sum(rows, (r) => r.outstanding)),
      overdue: round(sum(pending.filter((r) => r.overdue), (r) => r.outstanding)),
      oldest: pending[0],
      ages,
      rows,
    };
  });
}

export type CustomerAccount = ReturnType<typeof customerAccounts>[number];

/** Unpaid supplier invoices, read from the purchase records. Purchase only records paid or unpaid. */
export function supplierPayables(data: OperationsData, today: string) {
  return data.invoices
    .filter((i) => i.status !== "cancelled")
    .map((invoice) => {
      const paid = invoice.paymentStatus === "paid" ? invoice.total : 0;
      const outstanding = round(invoice.total - paid);
      return { invoice, paid, outstanding, overdue: outstanding > 0 && Boolean(invoice.dueDate) && invoice.dueDate < today };
    });
}

export function billingSummary(data: OperationsData, today: string) {
  const rows = invoiceRows(data, today);
  const confirmed = rows.filter((r) => r.invoice.status === "confirmed");
  const month = today.slice(0, 7);
  const pending = confirmed.filter((r) => r.outstanding > 0).toSorted((a, b) => (a.invoice.dueDate || "9999").localeCompare(b.invoice.dueDate || "9999"));
  const overdue = pending.filter((r) => r.overdue);
  return {
    invoicedThisMonth: round(sum(confirmed.filter((r) => r.invoice.date.startsWith(month)), (r) => r.total)),
    receivedThisMonth: round(sum(data.payments.filter((p) => p.status === "recorded" && p.date.startsWith(month)), (p) => p.amount)),
    outstanding: round(sum(pending, (r) => r.outstanding)),
    pending,
    overdue,
    overdueAmount: round(sum(overdue, (r) => r.outstanding)),
    confirmedCount: confirmed.length,
    drafts: rows.filter((r) => r.invoice.status === "draft"),
    toInvoice: awaitingInvoice(data),
  };
}

/* ====================== Activity ====================== */

export function billingActivity(data: OperationsData, limit = 8): Activity[] {
  const badge = (action: string): ActivityStatus =>
    /received/i.test(action) ? "Received" : /^Confirmed/.test(action) ? "Confirmed" : /created/i.test(action) ? "Created" : "Updated";
  const entry = (id: string, type: ActivityType, description: string, reference: string, action: string, occurredAt: string, isSample: boolean): Activity => ({
    id, type, description, reference, status: badge(action), occurredAt, isSample,
  });
  return [
    // Receipts are listed from the payment records, so their note on the invoice is skipped.
    ...data.salesInvoices.flatMap((i) =>
      i.history.flatMap((h, n) => (/ received on /.test(h.action) ? [] : [entry(`${i.id}-${n}`, "sales_invoice", `${h.action} · ${i.customerName}`, i.invoiceNumber || i.number, h.action, h.at, i.isSample)])),
    ),
    ...data.payments.flatMap((p) => p.history.map((h, n) => entry(`${p.id}-${n}`, "payment", `${h.action} · ${p.customerName}`, p.number, h.action, h.at, p.isSample))),
    ...data.compliance.flatMap((c) => c.history.map((h, n) => entry(`${c.id}-${n}`, "sales_invoice", h.action, c.number, h.action, h.at, c.isSample))),
  ]
    .toSorted((a, b) => b.occurredAt.localeCompare(a.occurredAt))
    .slice(0, limit);
}

/** Internal numbering for compliance records. */
export const complianceNumber = (data: OperationsData, date: string) => nextNumber(data.compliance, "GSTC", date);
