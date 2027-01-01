import "server-only";
/*
 * Further starting transactions, so that every stage of the work has something
 * to show: an order delivered in two lots, one ready to leave, one waiting for
 * inspection, one still to be made, rework and rejection at quality check, a
 * work order short of material and a request raised for it.
 *
 * Customers, suppliers and transport details are fictional. Every record is
 * made by the ordinary business rules, in date order, like the rest of the seed.
 */
import { addDays } from "@/lib/date";
import { recordPayment, saveInvoice, totalsOf } from "@/operations/billing";
import { findDoc, type Context, type Result } from "@/operations/core";
import { confirmDispatch, saveDispatch } from "@/operations/dispatch";
import {
  bomAction,
  completeOperation,
  issuableStock,
  issueMaterials,
  materialPosition,
  saveBom,
  saveRouting,
  saveWorkOrder,
  shortageRequest,
} from "@/operations/manufacturing";
import { emptyComponent, templateSteps } from "@/operations/manufacturing-templates";
import { saveRequisition, submitRequisition } from "@/operations/purchase";
import { checklistFor, completeInspection, completeRework, startRework } from "@/operations/quality";
import {
  acceptQuotation,
  createOrderFromQuotation,
  createProductionOrder,
  saveQuotation,
  saveSalesOrder,
  sendQuotation,
} from "@/operations/sales";
import type { BomComponent, CalcMethod, ProductSpecs } from "@/types/manufacturing";
import type { MasterData, ProductMaster } from "@/types/masters";
import type { OperationsData } from "@/types/operations";
import type { SalesSpecs } from "@/types/sales";

const SUPERVISOR = "emp-1";
const STOREKEEPER = "emp-10";
const INSPECTOR = "emp-9";
const HSN = "73083000";

const ROUTING = "HMPS Door Standard";

/** The business rules applied one after another to one growing data set. */
function session(start: OperationsData, masters: MasterData, today: string) {
  let data = start;
  const at = (days: number): Context => {
    const date = addDays(today, -days);
    return { today: date, now: `${date}T05:30:00.000Z`, sample: true };
  };
  const apply = (result: Result) => {
    data = result.data;
    return result.id;
  };
  const product = (code: string) => masters.products.find((p) => p.code === code && p.status === "active");

    const specsOf = (item: ProductMaster, hardware: string): SalesSpecs => ({
    width: item.width ?? null,
    height: item.height ?? null,
    thickness: item.thickness ?? null,
    material: item.materialType ?? "",
    fireRating: item.fireRating ?? "",
    finish: item.finish ?? "",
    hardware,
    other: "",
  });
  const site = (customerId: string) => masters.customers.find((c) => c.id === customerId)?.addresses.find((a) => a.isDefaultShipping)?.id ?? "";
  const charges = { additionalCharges: 0, paymentTerms: "30 days credit", deliveryTerms: "Delivered to site" };

  const order = (days: number, customerId: string, item: ProductMaster, quantity: number, unitPrice: number, project: string, customerPo: string, dueIn: number) =>
    apply(
      saveSalesOrder(
        data,
        masters,
        {
          ...charges,
          customerId,
          addressId: site(customerId),
          date: at(days).today,
          requiredDate: addDays(today, dueIn),
          quotationId: "",
          projectName: project,
          customerPo,
          drawingReference: "",
          deliveryCharges: 0,
          notes: "",
          lines: [{ productId: item.id, quantity, specs: specsOf(item, "Mortise lock, SS hinges and handle"), unitPrice, discountPercent: 0, gstRate: 18 }],
        },
        at(days),
        undefined,
        true,
      ),
    );

  const produceFor = (days: number, salesOrderId: string, quantity: number, dueIn: number, bomId: string, routingId: string) =>
    apply(
      createProductionOrder(
        data,
        masters,
        salesOrderId,
        findDoc(data, "salesOrders", salesOrderId).lines[0].id,
        { quantity, dueDate: addDays(today, dueIn), priority: "normal", bomId, routingId },
        at(days),
      ),
    );

  const issue = (days: number, workOrderId: string) => {
    const lines = materialPosition(data, findDoc(data, "workOrders", workOrderId)).flatMap((m) => {
      const best = masters.warehouses
        .map((w) => ({ id: w.id, free: issuableStock(data, m.materialId, w.id).reduce((total, b) => total + b.quantity, 0) }))
        .sort((a, b) => b.free - a.free)[0];
      const quantity = Math.min(m.remaining, best?.free ?? 0);
      return quantity > 0 ? [{ materialId: m.materialId, warehouseId: best.id, quantity }] : [];
    });
    if (lines.length) apply(issueMaterials(data, masters, workOrderId, { byId: STOREKEEPER, remarks: "Issued for production", lines }, at(days)));
  };

  /** Passes every unit through every operation, one day apart. */
  const manufacture = (from: number, until: number, workOrderId: string) => {
    const { operations } = findDoc(data, "workOrders", workOrderId);
    operations.forEach((operation, i) => {
      apply(completeOperation(data, masters, workOrderId, operation.id, SUPERVISOR, at(Math.max(until, from - i))));
    });
  };

  const inspect = (days: number, workOrderId: string, accepted: number, rework = 0, rejected = 0, reason = "") => {
    const made = findDoc(data, "workOrders", workOrderId);
    const item = masters.products.find((p) => p.id === made.productId)!;
    const items = checklistFor(data, masters, item.categoryId).items;
    const failed = rework + rejected > 0;
    return apply(
      completeInspection(
        data,
        masters,
        workOrderId,
        {
          inspectorId: INSPECTOR,
          inspected: accepted + rework + rejected,
          accepted,
          rework,
          rejected,
          checks: items.map((c, i) => ({ id: c.id, result: failed && i === 0 ? ("fail" as const) : ("pass" as const), remarks: failed && i === 0 ? reason : "" })),
          reworkReason: rework ? reason : "",
          rejectReason: rejected ? reason : "",
          remarks: failed ? reason : "Cleared for finished goods.",
          warehouseId: "wh-5",
          locationId: "loc-5-1",
          reworkOperationId: rework ? made.operations.at(-1)!.id : "",
        },
        at(days),
      ),
    );
  };

  const dispatch = (days: number, salesOrderId: string, quantity: number, vehicleNumber: string, driverName: string) => {
    const sales = findDoc(data, "salesOrders", salesOrderId);
    const id = apply(
      saveDispatch(
        data,
        masters,
        {
          salesOrderId,
          date: at(days).today,
          addressId: sales.addressId,
          lines: [{ salesLineId: sales.lines[0].id, quantity }],
          transport: { mode: "transporter", vehicleNumber, transporter: "Navkar Roadlines", driverName, driverPhone: "98200 00000", lrNumber: "", remarks: "" },
          remarks: "Packed with corner guards.",
        },
        at(days),
      ),
    );
    apply(confirmDispatch(data, id, at(days)));
    return id;
  };

  const invoice = (days: number, dispatchId: string, terms: string) => {
    const line = findDoc(data, "dispatches", dispatchId).lines[0];
    return apply(
      saveInvoice(
        data,
        masters,
        {
          date: at(days).today,
          dueDate: addDays(at(days).today, 30),
          lines: [{ dispatchId, dispatchLineId: line.id, quantity: line.quantity, hsnCode: line.hsnCode || HSN }],
          otherCharges: 0,
          reverseCharge: false,
          paymentTerms: "30 days credit",
          terms,
          notes: "",
        },
        at(days),
        undefined,
        true,
      ),
    );
  };

  const pay = (days: number, requestId: string, invoiceId: string, amount: number, reference: string) =>
    apply(recordPayment(data, { requestId, invoiceId, date: at(days).today, amount, mode: "bank", reference, remarks: "" }, at(days)));

  return { at, apply, product, site, charges, specsOf, order, produceFor, issue, manufacture, inspect, dispatch, invoice, pay, current: () => data };
}

/**
 * The older story, run before the recent sales so that order, challan and invoice
 * numbers follow their dates: an order quoted, made, delivered in two lots and billed.
 */
export function addHistory(start: OperationsData, masters: MasterData, today: string): OperationsData {
  const s = session(start, masters, today);
  const { at, apply, site, charges, specsOf, produceFor, issue, manufacture, inspect, dispatch, invoice, pay } = s;
  const hmps = s.product("HMPS-S");
  // The masters these records are built on may have been changed.
  if (!hmps) return start;

  /* ---------- A second door design: HMPS industrial steel door ---------- */

  const rules: [code: string, method: CalcMethod, rate: number, wastage: number, basis?: BomComponent["basis"]][] = [
    ["RM-GI-12", "fixed", 2, 0],
    ["RM-DFS", "per_metre", 1, 3, "frame"],
    ["IN-HC-40", "per_sqm", 2.4, 5],
    ["HW-HNG-SS", "fixed", 3, 0],
    ["HW-LCK-MT", "fixed", 1, 0],
    ["HW-HDL-SS", "fixed", 1, 0],
    ["CT-PC-7035", "per_sqm", 0.4, 10],
  ];
  const components = rules.flatMap(([code, method, rate, wastagePercent, basis]) => {
    const material = masters.materials.find((m) => m.code === code && m.status === "active");
    return material ? [{ ...emptyComponent(material.id), method, rate, wastagePercent, basis: basis ?? ("frame" as const) }] : [];
  });
  const bomId = apply(saveBom(s.current(), masters, { date: at(80).today, productId: hmps.id, variant: "Standard", notes: "Standard industrial door recipe.", components }, at(80)));
  apply(bomAction(s.current(), at(80), bomId, "activate"));
  const routingId = apply(saveRouting(s.current(), masters, { name: ROUTING, productIds: [hmps.id], steps: templateSteps(masters, "door") }, at(80)));

  /* ---------- Delivered in two lots: one invoice paid, one overdue and part paid ---------- */

  const quoteId = apply(
    saveQuotation(
      s.current(),
      masters,
      {
        ...charges,
        customerId: "cus-3",
        addressId: site("cus-3"),
        date: at(78).today,
        validUntil: addDays(at(78).today, 30),
        enquiryId: "",
        projectName: "Warehouse Block C",
        customerReference: "WLP/ENQ-57",
        drawingReference: "",
        deliveryCharges: 0,
        notes: "",
        lines: [{ productId: hmps.id, quantity: 8, specs: specsOf(hmps, "Mortise lock, SS hinges and handle"), unitPrice: 9200, discountPercent: 2, gstRate: 18 }],
      },
      at(78),
    ),
  );
  apply(sendQuotation(s.current(), quoteId, at(77)));
  apply(acceptQuotation(s.current(), quoteId, at(74)));
  const delivered = apply(
    createOrderFromQuotation(s.current(), masters, quoteId, { date: at(72).today, requiredDate: at(38).today, customerPo: "WLP/PO/114", confirm: true }, at(72)),
  );
  const deliveredWork = produceFor(70, delivered, 8, -52, bomId, routingId);
  issue(68, deliveredWork);
  manufacture(67, 58, deliveredWork);
  const first = inspect(57, deliveredWork, 7, 1, 0, "Powder coating patchy on one door");
  apply(startRework(s.current(), masters, first, SUPERVISOR, at(56)));
  apply(completeRework(s.current(), masters, first, { quantity: 1, workerId: SUPERVISOR, remarks: "Recoated and cured" }, at(56)));
  inspect(55, deliveredWork, 1);
  const lotOne = invoice(54, dispatch(54, delivered, 5, "MH-04-AB-1201", "Ravi Kadam"), "Lot 1 of 2.");
  pay(40, "seed-pay-2", lotOne, invoiceTotal(s.current(), lotOne), "NEFT-WLP-0114A");
  const lotTwo = invoice(45, dispatch(45, delivered, 3, "MH-04-AB-1201", "Ravi Kadam"), "Lot 2 of 2.");
  pay(20, "seed-pay-3", lotTwo, 10000, "NEFT-WLP-0114B");

  return s.current();
}

/** Where things stand today, added after the recent sales. */
export function addScenarios(start: OperationsData, masters: MasterData, today: string): OperationsData {
  const s = session(start, masters, today);
  const { at, apply, site, charges, specsOf, order, produceFor, issue, manufacture, inspect, dispatch, invoice } = s;
  const hmps = s.product("HMPS-S");
  const frd = s.product("FRD-60");
  const shutter = s.product("RS-GI");
  const bomId = start.boms.find((b) => b.productId === hmps?.id && b.status === "active")?.id;
  const routingId = start.routings.find((r) => r.name === ROUTING)?.id;
  const frdBom = start.boms.find((b) => b.productId === frd?.id && b.status === "active");
  const frdRouting = start.routings.find((r) => frd && r.productIds.includes(frd.id));
  const shutterOrder = start.workOrders.find((o) => o.productId === shutter?.id);
  if (!hmps || !frd || !shutter || !bomId || !routingId || !frdBom || !frdRouting || !shutterOrder) return start;

  /* ---------- Made, partly delivered, the rest ready to leave ---------- */

  const ready = order(12, "cus-5", hmps, 6, 9400, "Server Room Block", "CTC/PO/88", 6);
  const readyWork = produceFor(11, ready, 6, 5, bomId, routingId);
  issue(10, readyWork);
  manufacture(9, 4, readyWork);
  inspect(3, readyWork, 6);
  invoice(1, dispatch(1, ready, 2, "MH-43-CD-7788", "Imran Shaikh"), "Lot 1.");

  /* ---------- Made and waiting for quality inspection ---------- */

  const waiting = order(8, "cus-6", hmps, 6, 9300, "Cold Storage Annexe", "KFPL/PO/31", 9);
  const waitingWork = produceFor(8, waiting, 6, 5, bomId, routingId);
  issue(6, waitingWork);
  manufacture(5, 2, waitingWork);

  /* ---------- A stock run with one rejected door ---------- */

  const stockRun = apply(
    saveWorkOrder(
      s.current(),
      masters,
      {
        productId: frd.id,
        specs: { ...productSpecs(frd) },
        quantity: 2,
        dueDate: addDays(today, -6),
        priority: "normal",
        reference: "Display and spare stock",
        instructions: "",
        bomId: frdBom.id,
        routingId: frdRouting.id,
      },
      at(15),
    ),
  );
  issue(14, stockRun);
  manufacture(13, 9, stockRun);
  inspect(8, stockRun, 1, 0, 1, "Door leaf warped beyond tolerance");

  // That door is ordered and held, ready to dispatch.
  order(3, "cus-8", frd, 1, 15500, "Plant Office", "NEW/PO/12", 4);

  /* ---------- Still to be manufactured ---------- */

  order(2, "cus-7", frd, 3, 15600, "Tower C Fire Exits", "SRD/PO/205", 24);

  /* ---------- Accepted by the customer, waiting to become an order ---------- */

  const open = apply(
    saveQuotation(
      s.current(),
      masters,
      {
        ...charges,
        customerId: "cus-1",
        addressId: site("cus-1"),
        date: at(4).today,
        validUntil: addDays(today, 20),
        enquiryId: "",
        projectName: "Utility Corridor",
        customerReference: "APL/RFQ/51",
        drawingReference: "",
        deliveryCharges: 2000,
        notes: "",
        lines: [{ productId: hmps.id, quantity: 4, specs: specsOf(hmps, "Mortise lock, SS hinges and handle"), unitPrice: 9500, discountPercent: 0, gstRate: 18 }],
      },
      at(4),
    ),
  );
  apply(sendQuotation(s.current(), open, at(3)));
  apply(acceptQuotation(s.current(), open, at(1)));

  /* ---------- Short of material, with the request Production raised for it ---------- */

  const short = apply(
    saveWorkOrder(
      s.current(),
      masters,
      {
        productId: shutterOrder.productId,
        specs: shutterOrder.specs,
        quantity: 6,
        dueDate: addDays(today, 18),
        priority: "high",
        reference: "Loading bay shutters",
        instructions: "",
        bomId: shutterOrder.bomId,
        routingId: shutterOrder.routingId,
      },
      at(1),
    ),
  );
  const needed = shortageRequest(s.current(), masters, findDoc(s.current(), "workOrders", short));
  const department = masters.categories.find((c) => c.categoryType === "department" && c.name === "Assembly");
  if (needed.length && department) {
    const workOrder = findDoc(s.current(), "workOrders", short);
    const request = apply(
      saveRequisition(
        s.current(),
        masters,
        {
          date: at(0).today,
          departmentId: department.id,
          requestedById: SUPERVISOR,
          requiredDate: addDays(today, 7),
          priority: "high",
          remarks: `Material needed for ${workOrder.number}`,
          requesterUserId: "usr-production",
          requesterName: "Production Manager",
          requesterRole: "Production Manager",
          workOrderId: workOrder.id,
          workOrderNumber: workOrder.number,
          lines: needed.map((line) => ({ ...line, warehouseId: masters.materials.find((m) => m.id === line.materialId)?.warehouseId ?? "" })),
        },
        at(0),
      ),
    );
    apply(submitRequisition(s.current(), at(0), request));
  }

  return s.current();
}

const productSpecs = (item: ProductMaster): ProductSpecs => ({
  width: item.width ?? null,
  height: item.height ?? null,
  thickness: item.thickness ?? null,
  grade: item.materialType ?? "",
  fireRating: item.fireRating ?? "",
  leafType: item.doorType ?? "",
  other: "",
});

function invoiceTotal(data: OperationsData, invoiceId: string) {
  const found = data.salesInvoices.find((i) => i.id === invoiceId)!;
  return totalsOf(found).grandTotal;
}
