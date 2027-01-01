/*
 * Manufacturing figures, all derived from the work orders. The overview, board,
 * reports, main dashboard and notifications read from here.
 */
import type { Activity, ActivityStatus, ActivityType } from "@/types/domain";
import type { WorkOrder } from "@/types/manufacturing";
import type { OperationsData } from "@/types/operations";
import { qty, sum } from "./core";
import {
  currentIndex,
  finishedUnits,
  isOpen,
  materialPosition,
  accountedAt, pendingAt,
  progressPercent,
  qcPosition,
  workOrderStatus,
  type MaterialPosition,
  type WorkOrderStatus,
} from "./manufacturing";

export const READY_STAGE = "Quality Check";
export const DONE_STAGE = "Finished Goods";

export interface OrderView {
  order: WorkOrder;
  status: WorkOrderStatus;
  current: number;
  /** Name of the operation the order is at, or what it is waiting for. */
  stage: string;
  finished: number;
  percent: number;
  delayed: boolean;
}

export function orderViews(data: OperationsData, today: string): OrderView[] {
  return data.workOrders.map((order) => {
    const status = workOrderStatus(data, order);
    const current = currentIndex(order);
    // Rework waits at the operation it was sent back to.
    const rework = status === "rework" ? data.inspections.find((i) => i.workOrderId === order.id && i.rework > sum(i.reworkLog, (r) => r.quantity)) : undefined;
    let stage = current === -1 ? READY_STAGE : order.operations[current].name;
    if (rework) stage = rework.reworkOperationName;
    else if (status === "completed") stage = DONE_STAGE;
    else if (status === "cancelled" || status === "rejected") stage = "—";
    return {
      order,
      status,
      current,
      stage,
      finished: finishedUnits(order),
      percent: progressPercent(order),
      delayed: isOpen(status) && order.dueDate < today,
    };
  });
}

/** Open orders that cannot be fully issued from stock. */
export function shortages(data: OperationsData): { order: WorkOrder; material: MaterialPosition }[] {
  return data.workOrders
    .filter((order) => isOpen(workOrderStatus(data, order)))
    .flatMap((order) => materialPosition(data, order).filter((m) => m.shortage > 0).map((material) => ({ order, material })));
}

export function manufacturingSummary(data: OperationsData, today: string) {
  const views = orderViews(data, today);
  const open = views.filter((v) => isOpen(v.status));
  const ready = views.filter((v) => v.status === "ready_for_qc");
  const quality = data.workOrders.map((order) => qcPosition(data, order));
  return {
    active: open.length,
    unitsInProduction: sum(
      open.filter((v) => v.status !== "planned"),
      (v) => Math.max(v.order.quantity - v.finished - sum(v.order.operations, (o) => o.rejected), 0),
    ),
    shortOrders: new Set(shortages(data).map((s) => s.order.id)).size,
    pendingOperations: sum(open, (v) => v.order.operations.filter((o) => o.status !== "completed").length),
    readyForQc: ready.length,
    completedUnits: sum(views.filter((v) => v.current === -1 && v.status !== "cancelled"), (v) => v.finished),
    awaitingUnits: sum(quality, (q) => q.awaiting),
    reworkUnits: sum(quality, (q) => q.reworkPending),
    rejectedAtQc: sum(quality, (q) => q.rejected),
    delayed: open.filter((v) => v.delayed).length,
  };
}

export interface Stage {
  name: string;
  /** Orders whose current operation this is. */
  orders: OrderView[];
  /** Units across all open orders that pass through this stage. */
  completed: number;
  pending: number;
  total: number;
  percent: number;
  delayed: number;
}

/**
 * Stages come from the operations of open work orders and active routings, in
 * the order those put them, followed by the hand-over to quality inspection.
 */
export function stages(data: OperationsData, today: string): Stage[] {
  const views = orderViews(data, today).filter((v) => isOpen(v.status) || v.status === "ready_for_qc" || v.status === "rework");
  const sequences = [
    ...views.filter((v) => isOpen(v.status) || v.status === "rework").map((v) => v.order.operations.map((o) => o.name)),
    ...data.routings.filter((r) => r.status === "active").map((r) => r.steps.map((s) => s.name)),
  ];
  // A stage sits at its average relative position in the sequences that use it.
  const positions = new Map<string, number[]>();
  for (const sequence of sequences) {
    sequence.forEach((name, i) => positions.set(name, [...(positions.get(name) ?? []), (i + 0.5) / sequence.length]));
  }
  const names = [...positions].map(([name, list]) => ({ name, at: sum(list, (n) => n) / list.length })).sort((a, b) => a.at - b.at);

  const result = names.map(({ name }) => {
    let completed = 0;
    let total = 0;
    let pending = 0;
    let accounted = 0;
    for (const view of views.filter((v) => isOpen(v.status))) {
      view.order.operations.forEach((op, i) => {
        if (op.name !== name) return;
        completed += op.completed;
        pending += pendingAt(view.order, i);
        accounted += accountedAt(view.order, i);
        total += view.order.quantity;
      });
    }
    const here = views.filter((v) => (isOpen(v.status) || v.status === "rework") && v.stage === name);
    pending += sum(here.filter((v) => v.status === "rework"), (v) => qcPosition(data, v.order).reworkPending);
    return { name, orders: here, completed, pending, total, percent: total ? Math.round((accounted / total) * 100) : 0, delayed: here.filter((v) => v.delayed).length };
  });
  const waiting = views.filter((v) => v.status === "ready_for_qc");
  const units = sum(waiting, (v) => qcPosition(data, v.order).awaiting);
  return [...result, { name: READY_STAGE, orders: waiting, completed: 0, pending: units, total: units, percent: 0, delayed: 0 }];
}

/** Events of all work orders, newest first. */
export function manufacturingActivity(data: OperationsData, limit = 8): Activity[] {
  const type = (text: string): ActivityType => {
    if (text.startsWith("Materials issued") || text.startsWith("Unused material")) return "material_issue";
    if (text.includes("added to finished goods")) return "finished_goods";
    return /^(Re)?[Ii]nspection /.test(text) ? "quality_inspection" : "production_stage";
  };
  const status = (text: string): ActivityStatus => {
    if (text.startsWith("Materials issued")) return "Issued";
    if (text.startsWith("Unused material") || text.includes("added to finished goods")) return "Received";
    if (/^(Re)?[Ii]nspection /.test(text)) return "Completed";
    if (text === "Work order created") return "Created";
    return / completed$|^Ready for/.test(text) ? "Completed" : "Updated";
  };
  return data.workOrders
    .flatMap((order) =>
      order.history.flatMap((entry, i): Activity[] => {
        // "Welding: 9 completed" says nothing more than the "Welding completed" saved with it.
        const only = /^(.+): \d+ completed$/.exec(entry.action);
        if (only && order.history.some((other) => other.at === entry.at && other.action === `${only[1]} completed`)) return [];
        return [{ id: `${order.id}-${i}`, type: type(entry.action), description: entry.action, reference: order.number, status: status(entry.action), occurredAt: entry.at, isSample: order.isSample }];
      }),
    )
    .toSorted((a, b) => b.occurredAt.localeCompare(a.occurredAt))
    .slice(0, limit);
}

/** Planned against issued and consumed, one row per work order and material. */
export function materialReport(data: OperationsData) {
  return data.workOrders
    .filter((order) => !order.cancelled)
    .flatMap((order) =>
      materialPosition(data, order).map((m) => ({
        order,
        material: m,
        net: qty(m.issued - m.returned),
        /** Consumed or lost beyond the plan; negative while under it. */
        variance: qty(m.used + m.scrap - m.planned),
      })),
    );
}
