import type { ComponentType } from "react";
import {
  AdjustmentForm,
  AdjustmentList,
  AdjustmentView,
  TransferForm,
  TransferList,
  TransferView,
} from "./movements";
import { InvoiceForm, InvoiceList, InvoiceView } from "./invoices";
import { OrderForm, OrderList, OrderView } from "./orders";
import { ReceiptForm, ReceiptList, ReceiptView } from "./receipts";
import { RequisitionForm, RequisitionList, RequisitionView } from "./requisitions";
import { ReturnForm, ReturnList, ReturnView } from "./returns";
import {
  BatchDetail,
  Batches,
  LowStock,
  MaterialStock,
  MaterialStockView,
  StockLedger,
  Valuation,
  Warehouses,
} from "./stock-pages";

/** URL section → its screens. */
export type Screens = Record<string, { list: ComponentType; view?: ComponentType; form?: ComponentType }>;

export const PURCHASE: Screens = {
  requisitions: { list: RequisitionList, view: RequisitionView, form: RequisitionForm },
  orders: { list: OrderList, view: OrderView, form: OrderForm },
  receipts: { list: ReceiptList, view: ReceiptView, form: ReceiptForm },
  invoices: { list: InvoiceList, view: InvoiceView, form: InvoiceForm },
  returns: { list: ReturnList, view: ReturnView, form: ReturnForm },
};

export const INVENTORY: Screens = {
  stock: { list: MaterialStock, view: MaterialStockView },
  ledger: { list: StockLedger },
  warehouses: { list: Warehouses },
  transfers: { list: TransferList, view: TransferView, form: TransferForm },
  adjustments: { list: AdjustmentList, view: AdjustmentView, form: AdjustmentForm },
  batches: { list: Batches, view: BatchDetail },
  "low-stock": { list: LowStock },
  valuation: { list: Valuation },
};
