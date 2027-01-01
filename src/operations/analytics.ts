/*
 * Dashboard figures, all derived from the transaction records.
 * Purchase value is the grand total of orders that were approved.
 */
import { recentMonths } from "@/lib/date";
import type { MasterData } from "@/types/masters";
import type { OperationsData } from "@/types/operations";
import { round, sum } from "./core";
import { orderState, orderTotals, lineAmounts, receivableOrders, uninvoicedReceipts } from "./purchase";
import { balances, stockRows } from "./stock";

export type Slice = { name: string; value: number };

const top = (totals: Map<string, number>): Slice[] => [...totals].map(([name, value]) => ({ name, value: round(value) })).sort((a, b) => b.value - a.value);

function add(totals: Map<string, number>, key: string, value: number) {
  totals.set(key, (totals.get(key) ?? 0) + value);
}

const placed = (data: OperationsData) => data.orders.filter((o) => o.status === "approved" || o.status === "closed");

export function purchaseAnalytics(data: OperationsData, masters: MasterData, today: string) {
  const orders = placed(data);
  const states = data.orders.map((o) => orderState(data, o));
  const months = recentMonths(today, 6).map((month) => ({
    month,
    value: round(sum(orders.filter((o) => o.date.startsWith(month)), (o) => orderTotals(o).grandTotal)),
  }));

  const supplier = new Map<string, number>();
  const category = new Map<string, number>();
  const status = new Map<string, number>();
  const material = new Map<string, { name: string; orders: number; value: number }>();
  for (const order of orders) {
    add(supplier, order.supplierName, orderTotals(order).grandTotal);
    for (const line of order.lines) {
      const value = lineAmounts(line).total;
      const master = masters.materials.find((m) => m.id === line.materialId);
      add(category, masters.categories.find((c) => c.id === master?.categoryId)?.name ?? "Uncategorised", value);
      const current = material.get(line.materialId) ?? { name: line.materialName, orders: 0, value: 0 };
      material.set(line.materialId, { name: current.name, orders: current.orders + 1, value: current.value + value });
    }
  }
  for (const state of states) add(status, state, 1);

  const count = (...wanted: string[]) => states.filter((s) => wanted.includes(s)).length;
  return {
    kpis: {
      orders: data.orders.length,
      pending: count("draft", "pending_approval", "approved"),
      partial: count("partially_received"),
      full: count("fully_received"),
      pendingGrns: data.receipts.filter((g) => g.status === "draft" || g.status === "pending_inspection").length,
      value: round(sum(orders, (o) => orderTotals(o).grandTotal)),
      pendingInvoices: uninvoicedReceipts(data).length,
      returns: data.returns.filter((r) => r.status === "confirmed").length,
    },
    months,
    suppliers: top(supplier),
    categories: top(category),
    statuses: [...status].map(([name, value]) => ({ name, value })),
    materials: [...material.values()].sort((a, b) => b.orders - a.orders || b.value - a.value).slice(0, 6),
    awaiting: receivableOrders(data),
    supplierSummary: top(supplier).map((s) => {
      const mine = orders.filter((o) => o.supplierName === s.name);
      return { ...s, orders: mine.length, open: mine.filter((o) => ["approved", "partially_received"].includes(orderState(data, o))).length };
    }),
  };
}

export function inventoryAnalytics(data: OperationsData, masters: MasterData, today: string) {
  const rows = stockRows(data, masters);
  const active = rows.filter((r) => r.material.status === "active");
  const cost = new Map(rows.map((r) => [r.material.id, r.averageCost]));

  const category = new Map<string, number>();
  for (const row of rows) {
    if (row.value > 0) add(category, masters.categories.find((c) => c.id === row.material.categoryId)?.name ?? "Uncategorised", row.value);
  }
  const warehouse = new Map<string, number>();
  for (const bucket of balances(data.movements).values()) {
    if (bucket.quantity > 0) {
      add(warehouse, masters.warehouses.find((w) => w.id === bucket.warehouseId)?.name ?? "Unknown", bucket.quantity * (cost.get(bucket.materialId) ?? 0));
    }
  }
  // By value, since quantities are in different units. Transfers cancel out and are left out.
  const months = recentMonths(today, 6).map((month) => {
    const entries = data.movements.filter((m) => m.date.startsWith(month) && m.type !== "transfer_in" && m.type !== "transfer_out");
    return {
      month,
      in: round(sum(entries.filter((m) => m.value > 0), (m) => m.value)),
      out: round(-sum(entries.filter((m) => m.value < 0), (m) => m.value)),
    };
  });

  const units = new Map<string, number>();
  for (const row of rows) {
    if (row.total > 0) add(units, masters.units.find((u) => u.id === row.material.stockUnitId)?.symbol ?? "?", row.total);
  }

  const count = (status: string) => active.filter((r) => r.status === status).length;
  return {
    kpis: {
      materials: active.length,
      value: round(sum(rows, (r) => r.value)),
      quantities: top(units),
      low: count("low"),
      critical: count("critical"),
      out: count("out"),
      warehouses: masters.warehouses.filter((w) => w.status === "active").length,
      pendingTransfers: data.transfers.filter((t) => t.status === "draft" || t.status === "submitted").length,
    },
    categories: top(category),
    warehouses: top(warehouse),
    months,
    topMaterials: rows.toSorted((a, b) => b.value - a.value).slice(0, 10).filter((r) => r.value > 0).map((r) => ({ name: r.material.name, value: r.value, id: r.material.id })),
    alerts: active.filter((r) => r.status === "out" || r.status === "critical"),
    replenish: active.filter((r) => r.status !== "in").sort((a, b) => b.shortage - a.shortage),
    received: data.movements.filter((m) => m.type === "grn").slice(-6).reverse(),
    recent: data.movements.slice(-8).reverse(),
  };
}
