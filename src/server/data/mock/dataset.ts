import "server-only";
import { addDays, toBusinessDate } from "@/lib/date";
import { PRODUCTION_STAGES } from "@/types/domain";
import type {
  Activity,
  Customer,
  Dispatch,
  FinishedGoodsLot,
  Invoice,
  Material,
  Payment,
  ProductionOrder,
  ProductionStageId,
  PurchaseOrder,
  SalesOrder,
  SalesOrderStatus,
  Supplier,
} from "@/types/domain";
import { customers, materials, products, suppliers } from "./catalog";
import {
  CUSTOMER_OUTSTANDING_TARGET,
  confirmedOrders,
  monthlyTargets,
  newOrders,
  partialOrders,
  productionSeeds,
  readyOrders,
  type OpenOrderSeed,
  type WorkOrderSeed,
} from "./seed";

/* SAMPLE DATA. Builds one consistent, deterministic set of linked sample records. */

export interface MockDataset {
  customers: Customer[];
  suppliers: Supplier[];
  materials: Material[];
  salesOrders: SalesOrder[];
  purchaseOrders: PurchaseOrder[];
  productionOrders: ProductionOrder[];
  finishedGoods: FinishedGoodsLot[];
  dispatches: Dispatch[];
  invoices: Invoice[];
  payments: Payment[];
  activities: Activity[];
}

const sample = { isSample: true } as const;
const LAKH = 100_000;

/** Small seeded generator (mulberry32) so every request yields the same figures. */
function createRandom(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/** Splits `total` into `parts` uneven whole amounts that add up exactly. */
function split(total: number, parts: number, random: () => number): number[] {
  const weights = Array.from({ length: parts }, () => 0.6 + random());
  const weightSum = weights.reduce((sum, weight) => sum + weight, 0);
  const amounts = weights.map((weight) => Math.round((total * weight) / weightSum / 100) * 100);
  amounts[parts - 1] = total - amounts.slice(0, -1).reduce((sum, amount) => sum + amount, 0);
  return amounts;
}

function priceOf(productCode: string): number {
  const product = products.find((item) => item.code === productCode);
  if (!product) throw new Error(`Unknown product ${productCode}`);
  return product.unitPrice;
}

function stageProgress([wip, passed, level]: WorkOrderSeed): Record<ProductionStageId, number> {
  return Object.fromEntries(
    PRODUCTION_STAGES.map((stage, index) => {
      // Nothing still in process has passed the final quality check.
      const cleared = stage.id === "quality_check" ? 0 : Math.min(Math.max(level - index, 0), 1);
      return [stage.id, passed + Math.round(wip * cleared)];
    }),
  ) as Record<ProductionStageId, number>;
}

export function buildMockDataset(now: Date): MockDataset {
  const today = toBusinessDate(now);
  const daysAgo = (days: number) => addDays(today, -days);
  const random = createRandom(20260101);

  const salesOrders: SalesOrder[] = [];
  const productionOrders: ProductionOrder[] = [];
  const finishedGoods: FinishedGoodsLot[] = [];
  const dispatches: Dispatch[] = [];
  const invoices: Invoice[] = [];
  const payments: Payment[] = [];

  let orderSequence = 2600;
  const addSalesOrder = (
    customer: number,
    productCode: string,
    quantity: number,
    age: number,
    status: SalesOrderStatus,
    value = quantity * priceOf(productCode),
  ): SalesOrder => {
    const order: SalesOrder = {
      ...sample,
      orderNo: `SO-${++orderSequence}`,
      customerId: customers[customer].id,
      productCode,
      quantity,
      value,
      orderDate: daysAgo(age),
      status,
    };
    salesOrders.push(order);
    return order;
  };

  const addLot = (order: SalesOrder, produced: number, dispatched: number) => {
    finishedGoods.push({
      ...sample,
      lotNo: `FG-${3101 + finishedGoods.length}`,
      salesOrderNo: order.orderNo,
      productCode: order.productCode,
      producedQuantity: produced,
      dispatchedQuantity: dispatched,
    });
  };

  const addOpen = (seeds: OpenOrderSeed[], status: SalesOrderStatus) =>
    seeds.map(([customer, product, quantity, age]) =>
      addSalesOrder(customer, product, quantity, age, status),
    );

  addOpen(newOrders, "new");
  addOpen(confirmedOrders, "confirmed");
  addOpen(readyOrders, "ready_for_dispatch").forEach((order) => addLot(order, order.quantity, 0));

  for (const seed of productionSeeds) {
    const quantity = seed.workOrders.reduce((sum, [wip, passed]) => sum + wip + passed, 0);
    const order = addSalesOrder(seed.customer, seed.product, quantity, seed.age, "in_production");
    for (const workOrder of seed.workOrders) {
      const [wip, passed] = workOrder;
      productionOrders.push({
        ...sample,
        workOrderNo: `WO-${4101 + productionOrders.length}`,
        salesOrderNo: order.orderNo,
        productCode: seed.product,
        quantity: wip + passed,
        status: "active",
        stageCompleted: stageProgress(workOrder),
      });
      if (passed > 0) addLot(order, passed, 0);
    }
  }

  const addInvoice = (order: SalesOrder, amount: number, age: number, paid: number) => {
    const invoiceNo = `INV-${5101 + invoices.length}`;
    invoices.push({ ...sample, invoiceNo, salesOrderNo: order.orderNo, invoiceDate: daysAgo(age), amount });
    if (paid > 0) {
      payments.push({
        ...sample,
        receiptNo: `RCPT-${6101 + payments.length}`,
        invoiceNo,
        paymentDate: daysAgo(Math.max(age - 1, 0)),
        amount: paid,
      });
    }
  };

  let outstandingLeft = CUSTOMER_OUTSTANDING_TARGET;
  for (const [customer, product, ordered, age, dispatched, dispatchAge] of partialOrders) {
    const order = addSalesOrder(customer, product, ordered, age, "partially_dispatched");
    addLot(order, ordered, dispatched);
    dispatches.push({
      ...sample,
      dispatchNo: `DC-${7101 + dispatches.length}`,
      salesOrderNo: order.orderNo,
      dispatchDate: daysAgo(dispatchAge),
      quantity: dispatched,
    });
    const amount = dispatched * priceOf(product);
    const paid = Math.round((amount * 0.4) / 1000) * 1000;
    addInvoice(order, amount, dispatchAge, paid);
    outstandingLeft -= amount - paid;
  }

  // Recent purchases referenced by the activity feed; counted within the newest window.
  const purchaseOrders: PurchaseOrder[] = [];
  const addPurchase = (
    supplier: number,
    materialCode: string,
    value: number,
    age: number,
    status: PurchaseOrder["status"],
  ) => {
    const order: PurchaseOrder = {
      ...sample,
      poNo: `PO-${8101 + purchaseOrders.length}`,
      supplierId: suppliers[supplier].id,
      materialCode,
      value,
      orderDate: daysAgo(age),
      status,
    };
    purchaseOrders.push(order);
    return order;
  };
  const latestPurchase = addPurchase(0, "RM-CR-12", 204_000, 0, "open");
  const receivedPurchase = addPurchase(2, "HW-HNG-SS", 84_000, 5, "received");

  const completedByWindow: SalesOrder[][] = [];
  monthlyTargets.forEach(([salesLakhs, purchaseLakhs], window) => {
    const from = daysAgo(window * 30 + 29);
    const to = daysAgo(window * 30);
    const booked = (records: { orderDate: string; value: number }[]) =>
      records
        .filter((record) => record.orderDate >= from && record.orderDate <= to)
        .reduce((sum, record) => sum + record.value, 0);
    const randomAge = () => window * 30 + Math.floor(random() * 30);

    const salesRemaining = Math.max(Math.round(salesLakhs * LAKH) - booked(salesOrders), 4 * LAKH);
    completedByWindow[window] = split(salesRemaining, 5, random).map((value, index) => {
      const product = products[(window + index * 2) % products.length];
      const quantity = Math.max(1, Math.round(value / product.unitPrice));
      const customer = (window * 3 + index) % customers.length;
      return addSalesOrder(customer, product.code, quantity, randomAge(), "completed", value);
    });

    const purchaseRemaining = Math.round(purchaseLakhs * LAKH) - booked(purchaseOrders);
    split(purchaseRemaining, 5, random).forEach((value, index) => {
      const material = materials[(window + index * 3) % materials.length];
      addPurchase((window + index) % suppliers.length, material.code, value, randomAge(), "received");
    });
  });

  // Unpaid balances on recently completed orders make up the rest of the receivables.
  for (const order of [...completedByWindow[1], ...completedByWindow[2]]) {
    if (outstandingLeft <= 0) break;
    const balance = Math.min(outstandingLeft, Math.round((order.value * 0.6) / 1000) * 1000);
    addInvoice(order, order.value, 20, order.value - balance);
    outstandingLeft -= balance;
  }

  const activities = buildActivities(now, {
    latestPurchase,
    receivedPurchase,
    productionOrders,
    finishedGoods,
    dispatches,
    payments,
  });

  return {
    customers,
    suppliers,
    materials,
    salesOrders,
    purchaseOrders,
    productionOrders,
    finishedGoods,
    dispatches,
    invoices,
    payments,
    activities,
  };
}

interface ActivitySources {
  latestPurchase: PurchaseOrder;
  receivedPurchase: PurchaseOrder;
  productionOrders: ProductionOrder[];
  finishedGoods: FinishedGoodsLot[];
  dispatches: Dispatch[];
  payments: Payment[];
}

function buildActivities(now: Date, sources: ActivitySources): Activity[] {
  const { latestPurchase, receivedPurchase, productionOrders, finishedGoods, dispatches, payments } = sources;
  const supplierName = (id: string) => suppliers.find((supplier) => supplier.id === id)?.name ?? id;
  const issued = productionOrders[productionOrders.length - 1];
  const welded = productionOrders[1];
  const inspected = productionOrders[0];
  const lot = finishedGoods.find((item) => item.salesOrderNo === inspected.salesOrderNo) ?? finishedGoods[0];
  const dispatch = dispatches[0];
  const payment = payments[0];

  const entries: [number, Omit<Activity, "id" | "occurredAt" | "isSample">][] = [
    [1, {
      type: "purchase_order",
      description: `Purchase order created for CR steel sheet, ${supplierName(latestPurchase.supplierId)}`,
      reference: latestPurchase.poNo,
      status: "Created",
    }],
    [3, {
      type: "goods_receipt",
      description: `GRN received for door hinges from ${supplierName(receivedPurchase.supplierId)}`,
      reference: `GRN-9101 / ${receivedPurchase.poNo}`,
      status: "Received",
    }],
    [5, {
      type: "material_issue",
      description: "Material issued for production",
      reference: issued.workOrderNo,
      status: "Issued",
    }],
    [8, {
      type: "production_stage",
      description: `Welding completed for ${welded.stageCompleted.welding} units`,
      reference: welded.workOrderNo,
      status: "Completed",
    }],
    [22, {
      type: "quality_inspection",
      description: `Quality inspection completed, ${lot.producedQuantity} units passed`,
      reference: inspected.workOrderNo,
      status: "Passed",
    }],
    [23, {
      type: "finished_goods",
      description: `${lot.producedQuantity} finished doors added to stock`,
      reference: lot.lotNo,
      status: "Created",
    }],
    [27, {
      type: "dispatch",
      description: `Customer dispatch completed, ${dispatch.quantity} units`,
      reference: `${dispatch.dispatchNo} / ${dispatch.salesOrderNo}`,
      status: "Completed",
    }],
    [12, {
      type: "payment",
      description: `Payment received against ${payment.invoiceNo}`,
      reference: payment.receiptNo,
      status: "Received",
    }],
  ];

  return entries.map(([hoursAgo, entry], index) => ({
    ...sample,
    ...entry,
    id: `ACT-${index + 1}`,
    occurredAt: new Date(now.getTime() - hoursAgo * 3_600_000).toISOString(),
  }));
}
