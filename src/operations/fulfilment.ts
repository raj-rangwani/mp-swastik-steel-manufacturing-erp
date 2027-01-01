/*
 * Where confirmed sales orders stand: what has been dispatched, which finished
 * goods are held for them, what is in production and what still has to be made.
 * Nothing here is stored or changes stock; it is worked out from reservations,
 * dispatches, the finished goods ledger and work orders, so it follows
 * production, inspection and dispatch on its own.
 */
import { addDays, daysBetween } from "@/lib/date";
import type { Activity, ActivityStatus, ActivityType } from "@/types/domain";
import type { ProductSpecs, WorkOrder } from "@/types/manufacturing";
import type { OperationsData } from "@/types/operations";
import type { Enquiry, EnquiryStatus, FulfilmentStatus, PricedLine, Quotation, QuotationStatus, SalesLine, SalesOrder, SalesSpecs } from "@/types/sales";
import { qty, round, sum } from "./core";
import { finishedStock, type FinishedRow } from "./finished-goods";
import { materialPosition, qcPosition, workOrderStatus } from "./manufacturing";
import { orderTotals } from "./purchase";

/* ====================== Money ====================== */

/** Subtotal, discount and GST by the same rules as purchasing. Charges are added after GST. */
export const salesTotals = (doc: { lines: PricedLine[]; additionalCharges: number; deliveryCharges: number; interState: boolean }) =>
  orderTotals({ lines: doc.lines, otherCharges: round((doc.additionalCharges || 0) + (doc.deliveryCharges || 0)), interState: doc.interState });

/* ====================== Document status ====================== */

export function quotationStatus(quotation: Quotation, today: string): QuotationStatus {
  const open = quotation.status === "draft" || quotation.status === "sent";
  return open && quotation.validUntil < today ? "expired" : quotation.status;
}

/** The order made from a quotation, unless it was cancelled. */
export const orderFor = (data: OperationsData, quotationId: string) =>
  data.salesOrders.find((o) => o.quotationId === quotationId && o.status !== "cancelled");

export function enquiryStatus(data: OperationsData, enquiry: Enquiry): EnquiryStatus {
  if (data.salesOrders.some((o) => o.enquiryId === enquiry.id && o.status !== "cancelled")) return "converted";
  if (enquiry.stage === "closed") return "closed";
  if (data.quotations.some((q) => q.enquiryId === enquiry.id)) return "quotation_prepared";
  return enquiry.stage === "discussing" ? "under_discussion" : "new";
}

/* ====================== Dispatched ====================== */

/** Units of each order line that have left. Drafts and reversed dispatches do not count. */
export function dispatchedByLine(data: OperationsData): Map<string, number> {
  const sent = new Map<string, number>();
  for (const dispatch of data.dispatches) {
    if (dispatch.status !== "dispatched") continue;
    for (const line of dispatch.lines) sent.set(line.salesLineId, qty((sent.get(line.salesLineId) ?? 0) + line.quantity));
  }
  return sent;
}

/* ====================== Allocation ====================== */

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Whether stock made to `made` can be given against a line asking for `wanted`. */
export function specsMatch(wanted: SalesSpecs, made: ProductSpecs): boolean {
  const size = (a: number | null, b: number | null) => a === null || a === b;
  return (
    size(wanted.width, made.width) &&
    size(wanted.height, made.height) &&
    (wanted.thickness === null || made.thickness === null || wanted.thickness === made.thickness) &&
    // A fire rating is never assumed.
    (!wanted.fireRating.trim() || same(wanted.fireRating, made.fireRating)) &&
    (!wanted.material.trim() || !made.grade.trim() || same(wanted.material, made.grade)) &&
    (!wanted.finish.trim() || !made.finish?.trim() || same(wanted.finish, made.finish))
  );
}

export type Claim = { lot: FinishedRow; quantity: number; source: "reserved" | "production" };

export type Allocation = {
  /** Unclaimed quantity of each stock lot. */
  free: Map<string, number>;
  lots: FinishedRow[];
  claims: Map<string, Claim[]>;
  workOrders: Map<string, WorkOrder>;
};

/**
 * Shares finished stock between confirmed orders. A unit is claimed once:
 * first by reservations, then by the order whose work order made it.
 */
export function allocate(data: OperationsData): Allocation {
  const lots = finishedStock(data).filter((l) => l.quantity > 0);
  const free = new Map(lots.map((l) => [l.key, l.quantity]));
  const workOrders = new Map(data.workOrders.map((w) => [w.id, w]));
  const claims = new Map<string, Claim[]>();
  const live = data.salesOrders.filter((o) => o.status === "confirmed").toSorted((a, b) => a.createdAt.localeCompare(b.createdAt));
  const claimed = (lineId: string) => sum(claims.get(lineId) ?? [], (c) => c.quantity);
  const sent = dispatchedByLine(data);
  const claim = (line: PricedLine, lot: FinishedRow, wanted: number, source: Claim["source"]) => {
    // Only what is still to be delivered can hold stock.
    const quantity = qty(Math.min(wanted, free.get(lot.key) ?? 0, line.quantity - (sent.get(line.id) ?? 0) - claimed(line.id)));
    if (quantity <= 0) return;
    free.set(lot.key, qty(free.get(lot.key)! - quantity));
    claims.set(line.id, [...(claims.get(line.id) ?? []), { lot, quantity, source }]);
  };

  for (const order of live) {
    for (const reservation of order.reservations) {
      const line = order.lines.find((l) => l.id === reservation.lineId);
      const lot = lots.find((l) => l.key === reservation.stockKey);
      if (line && lot) claim(line, lot, reservation.quantity, "reserved");
    }
  }
  for (const order of live) {
    for (const line of order.lines) {
      for (const lot of lots) {
        if (workOrders.get(lot.workOrderId)?.salesLineId === line.id && lot.productId === line.productId) claim(line, lot, line.quantity, "production");
      }
    }
  }
  return { free, lots, claims, workOrders };
}

/** Free stock of the line's product, split by whether its specifications fit. */
export function freeFor(allocation: Allocation, line: SalesLine) {
  const lots = allocation.lots
    .filter((l) => l.productId === line.productId && (allocation.free.get(l.key) ?? 0) > 0)
    .map((lot) => {
      const made = allocation.workOrders.get(lot.workOrderId);
      return { lot, quantity: allocation.free.get(lot.key)!, fits: Boolean(made) && specsMatch(line.specs, made!.specs) };
    });
  return {
    matching: lots.filter((l) => l.fits),
    matchingQuantity: qty(sum(lots.filter((l) => l.fits), (l) => l.quantity)),
    otherQuantity: qty(sum(lots.filter((l) => !l.fits), (l) => l.quantity)),
  };
}

/** Units a work order is still expected to deliver to finished goods. */
export function expectedOutput(data: OperationsData, order: WorkOrder): number {
  const status = workOrderStatus(data, order);
  if (status === "cancelled" || status === "completed" || status === "rejected") return 0;
  const qc = qcPosition(data, order);
  return Math.max(order.quantity - qc.accepted - qc.rejected - sum(order.operations, (o) => o.rejected), 0);
}

export const workOrdersFor = (data: OperationsData, salesOrderId: string) => data.workOrders.filter((w) => w.salesOrderId === salesOrderId);

export type LinePosition = {
  line: PricedLine;
  dispatched: number;
  /** Ordered less dispatched. */
  remaining: number;
  /** Can be dispatched now: held stock and free matching stock. */
  available: number;
  reserved: number;
  fromProduction: number;
  /** In stock and held for this line. */
  ready: number;
  inProduction: number;
  manufactured: number;
  /** Not in stock and not yet on a work order. */
  toProduce: number;
  freeMatching: number;
  freeOther: number;
  claims: Claim[];
  workOrders: WorkOrder[];
};

export function orderPosition(data: OperationsData, order: SalesOrder, allocation = allocate(data)) {
  const confirmed = order.status === "confirmed";
  const sent = dispatchedByLine(data);
  // Shared by the lines, so two rows of one product do not both count the same free unit.
  const pool = new Map(allocation.free);
  const lines: LinePosition[] = order.lines.map((line) => {
    const claims = allocation.claims.get(line.id) ?? [];
    const workOrders = data.workOrders.filter((w) => w.salesLineId === line.id && w.productId === line.productId && !w.cancelled);
    const reserved = qty(sum(claims.filter((c) => c.source === "reserved"), (c) => c.quantity));
    const fromProduction = qty(sum(claims.filter((c) => c.source === "production"), (c) => c.quantity));
    const ready = qty(reserved + fromProduction);
    const inProduction = sum(workOrders, (w) => expectedOutput(data, w));
    const free = freeFor(allocation, line);
    const dispatched = sent.get(line.id) ?? 0;
    const remaining = Math.max(qty(line.quantity - dispatched), 0);
    let extra = 0;
    for (const { lot } of free.matching) {
      const take = qty(Math.min(pool.get(lot.key) ?? 0, remaining - ready - extra));
      if (!confirmed || take <= 0) continue;
      pool.set(lot.key, qty(pool.get(lot.key)! - take));
      extra = qty(extra + take);
    }
    return {
      line,
      dispatched,
      remaining,
      available: confirmed ? qty(Math.min(ready, remaining) + extra) : 0,
      reserved,
      fromProduction,
      ready,
      inProduction,
      manufactured: sum(workOrders, (w) => qcPosition(data, w).manufactured),
      toProduce: confirmed ? Math.max(qty(remaining - ready - inProduction), 0) : 0,
      freeMatching: free.matchingQuantity,
      freeOther: free.otherQuantity,
      claims,
      workOrders,
    };
  });
  const total = (of: (l: LinePosition) => number) => qty(sum(lines, of));
  const linked = lines.flatMap((l) => l.workOrders);
  // Work has begun on the order and some of it is still to come, even if the work order
  // that began it is finished and the next one has not started.
  const started =
    lines.some((l) => l.inProduction > 0) &&
    linked.some((w) => {
      const status = workOrderStatus(data, w);
      return status !== "planned" && status !== "cancelled";
    });
  const ordered = total((l) => l.line.quantity);
  const ready = total((l) => l.ready);
  const dispatched = total((l) => l.dispatched);
  const remaining = total((l) => l.remaining);
  let status: FulfilmentStatus;
  if (order.status !== "confirmed") status = order.status;
  else if (remaining === 0) status = "fully_dispatched";
  else if (dispatched > 0) status = "partially_dispatched";
  else if (lines.every((l) => l.ready >= l.remaining)) status = "ready_for_dispatch";
  else if (ready > 0) status = "partially_ready";
  else status = started ? "in_production" : "awaiting_production";

  return {
    order,
    lines,
    status,
    started,
    ordered,
    dispatched,
    remaining,
    available: total((l) => l.available),
    ready,
    reserved: total((l) => l.reserved),
    inProduction: total((l) => l.inProduction),
    manufactured: total((l) => l.manufactured),
    toProduce: total((l) => l.toProduce),
    workOrders: linked,
  };
}

export type OrderPosition = ReturnType<typeof orderPosition>;

/** Positions of every order, sharing one allocation. */
export function orderPositions(data: OperationsData): OrderPosition[] {
  const allocation = allocate(data);
  return data.salesOrders.map((order) => orderPosition(data, order, allocation));
}

/* ====================== Summaries ====================== */

/** How far ahead a delivery date counts as upcoming. */
export const UPCOMING_DAYS = 7;

export function salesSummary(data: OperationsData, today: string) {
  const positions = orderPositions(data);
  // Orders still owing goods; a fully dispatched one is finished.
  const confirmed = positions.filter((p) => p.order.status === "confirmed" && p.remaining > 0);
  const quotations = data.quotations.map((q) => ({ quotation: q, status: quotationStatus(q, today) }));
  const upcoming = confirmed
    .filter((p) => p.order.requiredDate <= addDays(today, UPCOMING_DAYS))
    .toSorted((a, b) => a.order.requiredDate.localeCompare(b.order.requiredDate))
    .map((p) => ({ ...p, days: daysBetween(today, p.order.requiredDate) }));
  return {
    hasRecords: data.enquiries.length + data.quotations.length + data.salesOrders.length > 0,
    totalEnquiries: data.enquiries.length,
    newEnquiries: data.enquiries.filter((e) => enquiryStatus(data, e) === "new").length,
    pendingQuotations: quotations.filter((q) => q.status === "draft" || q.status === "sent").length,
    awaitingResponse: quotations.filter((q) => q.status === "sent").map((q) => q.quotation),
    confirmedOrders: confirmed.length,
    inProduction: confirmed.filter((p) => p.started && p.status !== "ready_for_dispatch").length,
    /** Orders with goods that can go now, in full or in part. */
    readyForDispatch: confirmed.filter((p) => p.available > 0).length,
    readyInFull: confirmed.filter((p) => p.available >= p.remaining).length,
    pendingQuantity: qty(sum(confirmed, (p) => p.remaining)),
    fullyDispatched: positions.filter((p) => p.order.status !== "cancelled" && p.status !== "draft" && p.dispatched > 0 && p.remaining === 0).length,
    needProduction: confirmed.filter((p) => p.toProduce > 0),
    materialShort: confirmed.filter((p) =>
      p.workOrders.some((w) => expectedOutput(data, w) > 0 && materialPosition(data, w).some((m) => m.shortage > 0)),
    ),
    upcoming,
    positions,
  };
}

export type SalesSummary = ReturnType<typeof salesSummary>;

/** Value of confirmed and closed orders dated in the period, including GST. Not invoiced revenue. */
export const orderValueBetween = (data: OperationsData, from: string, to: string) =>
  round(
    sum(
      data.salesOrders.filter((o) => (o.status === "confirmed" || o.status === "closed") && o.date >= from && o.date <= to),
      (o) => salesTotals(o).grandTotal,
    ),
  );

export function salesActivity(data: OperationsData, limit = 8): Activity[] {
  const badge = (text: string): ActivityStatus =>
    /^Marked as sent/.test(text) ? "Sent"
    : /^Accepted/.test(text) ? "Accepted"
    : /^Order confirmed/.test(text) ? "Confirmed"
    : /created|received/i.test(text) ? "Created"
    : "Updated";
  const entries = <T extends Enquiry | Quotation | SalesOrder>(docs: T[], type: ActivityType) =>
    docs.flatMap((doc) =>
      doc.history.map((h, i): Activity => ({
        id: `${doc.id}-${i}`,
        type,
        description: `${h.action} · ${doc.customerName}`,
        reference: doc.number,
        status: badge(h.action),
        occurredAt: h.at,
        isSample: doc.isSample,
      })),
    );
  return [...entries(data.enquiries, "enquiry"), ...entries(data.quotations, "quotation"), ...entries(data.salesOrders, "sales_order")]
    .toSorted((a, b) => b.occurredAt.localeCompare(a.occurredAt))
    .slice(0, limit);
}
