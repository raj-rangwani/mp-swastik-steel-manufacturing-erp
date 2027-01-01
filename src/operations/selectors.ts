/*
 * Summaries derived from the stored records, shared by the dashboards, the
 * notification list and reports. Nothing here keeps its own figures, so a saved
 * transaction shows everywhere at once. A database repository would feed the
 * same functions.
 */
import { isWithin, recentMonths, toBusinessDate } from "@/lib/date";
import type { Activity, ActivityStatus, ActivityType } from "@/types/domain";
import type { MasterData } from "@/types/masters";
import type { OperationsData } from "@/types/operations";
import { billingSummary } from "./billing";
import { round, sum } from "./core";
import { salesSummary } from "./fulfilment";
import { qcPosition } from "./manufacturing";
import { shortages } from "./manufacturing-selectors";
import { orderTotals, receivableOrders, uninvoicedReceipts } from "./purchase";
import { openRework } from "./quality";
import { stockRows } from "./stock";

/** Orders that count as purchases: approved, including those since closed. */
export const placedOrders = (data: OperationsData) => data.orders.filter((o) => o.status === "approved" || o.status === "closed");

/** Value of orders dated in the period, including GST. */
export const purchasedBetween = (data: OperationsData, from: string, to: string) =>
  round(
    sum(
      placedOrders(data).filter((o) => isWithin(o.date, from, to)),
      (o) => orderTotals(o).grandTotal,
    ),
  );

export function monthlyPurchases(data: OperationsData, today: string, months = 6) {
  const orders = placedOrders(data);
  return recentMonths(today, months).map((month) => ({
    month,
    value: round(
      sum(
        orders.filter((o) => o.date.startsWith(month)),
        (o) => orderTotals(o).grandTotal,
      ),
    ),
  }));
}

/** Work that is waiting on someone. */
export function pendingWork(data: OperationsData, masters: MasterData) {
  const sales = salesSummary(data, toBusinessDate(new Date()));
  const billing = billingSummary(data, toBusinessDate(new Date()));
  return {
    dispatchesToInvoice: billing.toInvoice,
    customerOverdue: billing.overdue,
    customerPending: billing.pending,
    quotationsWaiting: sales.awaitingResponse,
    ordersToPlan: sales.needProduction,
    deliveriesDue: sales.upcoming,
    lateDeliveries: sales.upcoming.filter((p) => p.days < 0),
    readyToDispatch: sales.positions.filter((p) => p.order.status === "confirmed" && p.available > 0),
    dispatchDrafts: data.dispatches.filter((d) => d.status === "draft"),
    lowStock: stockRows(data, masters).filter((r) => r.material.status === "active" && r.status !== "in"),
    awaiting: receivableOrders(data),
    pendingRequests: data.requisitions.filter((r) => r.status === "submitted"),
    receipts: data.receipts.filter((g) => g.status === "draft" || g.status === "pending_inspection"),
    approvals: data.orders.filter((o) => o.status === "pending_approval"),
    uninvoiced: uninvoicedReceipts(data),
    unpaid: data.invoices.filter((i) => i.status !== "cancelled" && i.paymentStatus === "unpaid"),
    transfers: data.transfers.filter((t) => t.status === "draft" || t.status === "submitted"),
    shortOrders: [...new Set(shortages(data).map((s) => s.order))],
    inspections: data.workOrders.filter((o) => qcPosition(data, o).awaiting > 0),
    rework: openRework(data),
  };
}

export type PendingWork = ReturnType<typeof pendingWork>;

/** The latest transactions, newest first. */
export function recentActivity(data: OperationsData, masters: MasterData, limit = 8, purchaseOnly = false): Activity[] {
  const material = (id: string) => masters.materials.find((m) => m.id === id)?.name ?? "material";
  const entry = (
    id: string,
    type: ActivityType,
    description: string,
    reference: string,
    status: ActivityStatus,
    occurredAt: string,
    isSample: boolean,
  ): Activity => ({ id, type, description, reference, status, occurredAt, isSample });

  const entries: Activity[] = [
    ...data.orders
      .filter((o) => o.status !== "cancelled" && o.status !== "rejected")
      .map((o) => entry(o.id, "purchase_order", `Order on ${o.supplierName}`, o.number, "Created", o.createdAt, o.isSample)),
    ...data.receipts
      .filter((g) => g.status === "confirmed")
      .map((g) => entry(g.id, "goods_receipt", `Material received from ${g.supplierName}`, g.number, "Received", g.updatedAt, g.isSample)),
    ...data.invoices
      .filter((i) => i.status !== "cancelled")
      .map((i) => entry(i.id, "supplier_invoice", `Invoice from ${i.supplierName}`, i.supplierInvoiceNumber, "Created", i.createdAt, i.isSample)),
    ...data.returns
      .filter((r) => r.status === "confirmed")
      .map((r) => entry(r.id, "purchase_return", `Returned ${r.materialName}`, r.number, "Completed", r.updatedAt, r.isSample)),
  ];
  if (!purchaseOnly) {
    entries.push(
      ...data.adjustments
        .filter((a) => a.status === "confirmed")
        .map((a) => entry(a.id, "stock_adjustment", `Stock adjusted: ${material(a.materialId)}`, a.number, "Completed", a.updatedAt, a.isSample)),
      ...data.transfers
        .filter((t) => t.status === "confirmed")
        .map((t) => entry(t.id, "stock_transfer", `Stock transferred (${t.lines.length} item${t.lines.length === 1 ? "" : "s"})`, t.number, "Completed", t.updatedAt, t.isSample)),
    );
  }
  return entries.toSorted((a, b) => b.occurredAt.localeCompare(a.occurredAt)).slice(0, limit);
}
