import "server-only";

/*
 * SAMPLE DATA. Hand-written figures that drive the dataset builder.
 * "Age" means days before today, so the sample never goes stale.
 */

/** customer index, product code, quantity, age */
export type OpenOrderSeed = [number, string, number, number];

export const newOrders: OpenOrderSeed[] = [
  [0, "PHD-SS", 6, 0],
  [2, "RS-GI", 4, 1],
  [4, "HMPS-S", 8, 2],
  [6, "FRD-60", 5, 3],
  [7, "HMPS-D", 4, 4],
];

export const confirmedOrders: OpenOrderSeed[] = [
  [1, "FRD-120", 6, 5],
  [3, "PHD-SS", 5, 6],
  [5, "HMPS-S", 10, 7],
  [6, "RS-FR", 3, 8],
  [0, "FRD-60", 7, 10],
  [2, "HMPS-D", 5, 11],
];

export const readyOrders: OpenOrderSeed[] = [
  [1, "FRD-60", 10, 61],
  [3, "PHD-SS", 12, 63],
  [5, "HMPS-S", 8, 65],
  [7, "HMPS-D", 9, 68],
  [0, "PHD-SS", 11, 71],
  [2, "RS-GI", 7, 74],
  [4, "FRD-120", 10, 77],
  [6, "HMPS-S", 9, 80],
];

/** customer index, product code, ordered, age, dispatched, dispatch age */
export const partialOrders: [number, string, number, number, number, number][] = [
  [1, "FRD-60", 16, 66, 8, 1],
  [3, "HMPS-D", 14, 72, 6, 4],
  [0, "PHD-SS", 20, 78, 10, 6],
  [4, "HMPS-S", 18, 86, 8, 9],
];

/**
 * Work order: units still in process, units past quality check, and how many of
 * the eight stages the in-process units have cleared (fractions allowed).
 */
export type WorkOrderSeed = [wip: number, passed: number, level: number];

export const productionSeeds: {
  customer: number;
  product: string;
  age: number;
  workOrders: WorkOrderSeed[];
}[] = [
  { customer: 0, product: "PHD-SS", age: 46, workOrders: [[12, 4, 7.4], [10, 0, 6.2]] },
  { customer: 1, product: "FRD-120", age: 43, workOrders: [[8, 3, 7.0], [9, 0, 5.6]] },
  { customer: 3, product: "FRD-60", age: 41, workOrders: [[6, 2, 6.8], [7, 0, 5.1]] },
  { customer: 5, product: "HMPS-S", age: 28, workOrders: [[8, 3, 6.4], [10, 0, 4.6]] },
  { customer: 2, product: "RS-GI", age: 36, workOrders: [[9, 0, 5.9], [6, 2, 6.6]] },
  { customer: 7, product: "HMPS-D", age: 34, workOrders: [[8, 0, 4.2], [7, 4, 7.2]] },
  { customer: 4, product: "PHD-SS", age: 32, workOrders: [[11, 0, 3.7], [5, 3, 6.9]] },
  { customer: 6, product: "FRD-60", age: 29, workOrders: [[9, 0, 3.3], [8, 0, 4.0]] },
  { customer: 1, product: "HMPS-S", age: 27, workOrders: [[6, 2, 5.4]] },
  { customer: 0, product: "FRD-120", age: 25, workOrders: [[7, 0, 2.8]] },
  { customer: 3, product: "HMPS-D", age: 23, workOrders: [[9, 3, 4.8]] },
  { customer: 5, product: "RS-FR", age: 21, workOrders: [[6, 0, 2.4]] },
  { customer: 2, product: "PHD-SS", age: 19, workOrders: [[8, 0, 1.9]] },
  { customer: 7, product: "FRD-60", age: 17, workOrders: [[5, 4, 3.0]] },
  { customer: 4, product: "HMPS-S", age: 15, workOrders: [[7, 0, 1.3]] },
  { customer: 6, product: "RS-GI", age: 14, workOrders: [[5, 0, 0.6]] },
];

/** Sales and purchase totals in lakhs per 30-day window, newest first. */
export const monthlyTargets: [sales: number, purchases: number][] = [
  [28.5, 12.8], [26.1, 13.4], [27.4, 12.1], [24.2, 11.6], [25.0, 12.9], [22.8, 10.8],
  [23.6, 11.4], [21.1, 10.2], [22.4, 11.9], [19.8, 9.6], [20.9, 10.1], [18.7, 9.2],
  [19.5, 9.8], [17.9, 8.9], [18.4, 9.4], [16.8, 8.1], [17.6, 8.8], [15.9, 7.9],
  [16.7, 8.3], [15.2, 7.6], [15.8, 8.0], [14.6, 7.2], [15.0, 7.5], [14.1, 7.0],
];

export const CUSTOMER_OUTSTANDING_TARGET = 620_000;
