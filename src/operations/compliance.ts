/*
 * E-invoice and e-way bill preparation. This checks applicability and data and
 * builds the request an authorised GST service would take. It never produces an
 * IRN, acknowledgement or e-way bill number: those are stored only when the
 * configured service returns them.
 *
 * Thresholds come from Settings, since they are set by notification and differ
 * by state. Exempt goods and other special cases are not judged here.
 */
import type { ComplianceRecord, ComplianceResponse, EwayDetails, SalesInvoice } from "@/types/billing";
import type { Dispatch } from "@/types/dispatch";
import type { CustomerAddress, MasterData } from "@/types/masters";
import type { OperationsData, OperationsSettings } from "@/types/operations";
import { complianceNumber, findInvoice, sellerFrom, totalsOf, withBlanksFilled } from "./billing";
import { stateCode } from "./billing-tax";
import { check, docBase, round, stamp, type Context, type Result } from "./core";
import { dispatchTotals } from "./dispatch";
import { addressesFor } from "./sales";

export const GSTIN_PATTERN = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

const pinIn = (address: CustomerAddress | undefined, text: string) => address?.pin?.trim() || (text.match(/\b\d{6}\b/g)?.at(-1) ?? "");

function places(masters: MasterData, record: { customerId: string; addressId: string; billingAddress: string; siteAddress: string }) {
  const { list, billing } = addressesFor(masters, record.customerId);
  const site = list.find((a) => a.id === record.addressId);
  return {
    billing: { line: billing?.address ?? record.billingAddress, city: billing?.city ?? "", state: billing?.state ?? "", pin: pinIn(billing, record.billingAddress) },
    site: { line: site?.address ?? record.siteAddress, city: site?.city ?? "", pin: pinIn(site, record.siteAddress) },
  };
}

const slashDate = (date: string) => date.split("-").reverse().join("/");
const unitCode = (unit: string) => ({ nos: "NOS", set: "SET", m: "MTR", sqm: "SQM", kg: "KGS" })[unit.toLowerCase()] ?? "OTH";

/* ====================== E-invoice ====================== */

export type Applicability = { state: "required" | "not_required" | "unknown"; reason: string };

export function einvoiceApplicability(settings: OperationsSettings, invoice: SalesInvoice): Applicability {
  if (settings.eInvoiceApplies === "no") return { state: "not_required", reason: "Settings say e-invoicing does not apply to the company." };
  if (!invoice.gstin) return { state: "not_required", reason: "The buyer has no GSTIN. E-invoicing covers supplies to registered businesses and exports." };
  if (settings.eInvoiceApplies === "unknown") return { state: "unknown", reason: "Say in Settings whether the company's turnover requires e-invoicing." };
  return { state: "required", reason: "A supply to a registered business, and Settings say e-invoicing applies." };
}

export function einvoiceIssues(masters: MasterData, invoice: SalesInvoice) {
  const { seller } = invoice;
  const at = places(masters, invoice);
  return [
    invoice.status !== "confirmed" && "Confirm the invoice first.",
    !GSTIN_PATTERN.test(seller.gstin) && "Company GSTIN is missing or not 15 characters in the GSTIN format (Settings).",
    !seller.address && "Company address is missing (Settings).",
    !seller.city && "Company city is missing (Settings).",
    !/^\d{6}$/.test(seller.pincode) && "Company PIN code is missing (Settings).",
    !stateCode(seller.state) && "Company state is not a recognised state name (Settings).",
    !GSTIN_PATTERN.test(invoice.gstin) && "Customer GSTIN is missing or not in the GSTIN format (Customer Master).",
    !at.billing.pin && "Customer billing PIN code is missing (Customer Master).",
    !at.site.pin && "Delivery PIN code is missing (Customer Master).",
    !stateCode(invoice.siteState) && "Delivery state is not a recognised state name (Customer Master).",
    invoice.lines.some((l) => !l.hsnCode) && "Every product needs an HSN code (Product Master).",
  ].filter((v): v is string => Boolean(v));
}

/** The request in the field layout of the e-invoice schema (INV-01, version 1.1). */
export function einvoicePayload(masters: MasterData, invoice: SalesInvoice) {
  const { seller } = invoice;
  const totals = totalsOf(invoice);
  const at = places(masters, invoice);
  return {
    Version: "1.1",
    TranDtls: { TaxSch: "GST", SupTyp: "B2B", RegRev: invoice.reverseCharge ? "Y" : "N", IgstOnIntra: "N" },
    DocDtls: { Typ: "INV", No: invoice.invoiceNumber, Dt: slashDate(invoice.date) },
    SellerDtls: { Gstin: seller.gstin, LglNm: seller.legalName || seller.name, TrdNm: seller.name, Addr1: seller.address, Loc: seller.city, Pin: Number(seller.pincode), Stcd: stateCode(seller.state) },
    BuyerDtls: {
      Gstin: invoice.gstin,
      LglNm: invoice.customerName,
      Pos: stateCode(invoice.siteState),
      Addr1: at.billing.line,
      Loc: at.billing.city,
      Pin: Number(at.billing.pin),
      Stcd: invoice.gstin.slice(0, 2),
    },
    ShipDtls: { LglNm: invoice.customerName, Addr1: at.site.line, Loc: at.site.city, Pin: Number(at.site.pin), Stcd: stateCode(invoice.siteState) },
    ItemList: invoice.lines.map((line, i) => {
      const row = totals.rows[i];
      // Delivery and other charges are part of the principal supply's value.
      const extra = i === totals.principalLine ? totals.charges : { taxable: 0, cgst: 0, sgst: 0, igst: 0, total: 0 };
      return {
        SlNo: String(i + 1),
        PrdDesc: line.productName,
        IsServc: "N",
        HsnCd: line.hsnCode,
        Qty: line.quantity,
        Unit: unitCode(line.unit),
        UnitPrice: line.unitPrice,
        TotAmt: round(row.gross + extra.taxable),
        Discount: row.discount,
        AssAmt: round(row.taxable + extra.taxable),
        GstRt: line.gstRate,
        IgstAmt: round(row.igst + extra.igst),
        CgstAmt: round(row.cgst + extra.cgst),
        SgstAmt: round(row.sgst + extra.sgst),
        TotItemVal: round(row.total + extra.total),
      };
    }),
    ValDtls: { AssVal: totals.taxable, CgstVal: totals.cgst, SgstVal: totals.sgst, IgstVal: totals.igst, RndOffAmt: totals.roundOff, TotInvVal: totals.grandTotal },
  };
}

export const einvoiceRecord = (data: OperationsData, invoiceId: string) => data.compliance.find((c) => c.kind === "einvoice" && c.invoiceId === invoiceId);

export function prepareEinvoice(data: OperationsData, masters: MasterData, invoiceId: string, ctx: Context): Result {
  const invoice = withBlanksFilled(data, masters, findInvoice(data, invoiceId));
  check(einvoiceApplicability(data.settings, invoice).state !== "not_required", "E-invoicing does not apply to this invoice.");
  const issues = einvoiceIssues(masters, invoice);
  check(issues.length === 0, issues[0]);
  const existing = einvoiceRecord(data, invoiceId);
  check(existing?.status !== "generated", "An IRN already exists for this invoice.");
  const action = `E-invoice data prepared for ${invoice.invoiceNumber}`;
  const record: ComplianceRecord = existing
    ? stamp(existing, ctx, action)
    : {
        ...docBase(undefined, [], "GSTC", ctx.today, ctx, action),
        number: complianceNumber(data, ctx.today),
        kind: "einvoice",
        invoiceId,
        dispatchId: invoice.refs[0].dispatchId,
        status: "prepared",
      };
  return { data: put(data, record), id: record.id };
}

const put = (data: OperationsData, record: ComplianceRecord): OperationsData => ({
  ...data,
  compliance: data.compliance.some((c) => c.id === record.id) ? data.compliance.map((c) => (c.id === record.id ? record : c)) : [record, ...data.compliance],
});

/* ====================== E-way bill ====================== */

/** One e-way bill covers one document: the invoice, or before it exists the dispatch. */
export function ewayRecord(data: OperationsData, invoiceId: string, dispatchId: string) {
  return data.compliance.find((c) => c.kind === "eway" && (invoiceId ? c.invoiceId === invoiceId : !c.invoiceId && c.dispatchId === dispatchId));
}

export const consignmentValue = (invoice: SalesInvoice | undefined, dispatch: Dispatch) =>
  invoice ? totalsOf(invoice).grandTotal : dispatchTotals(dispatch).grandTotal;

export function ewayApplicability(settings: OperationsSettings, interState: boolean, value: number) {
  const limit = interState ? settings.ewayInterLimit : settings.ewayIntraLimit;
  return { required: value > limit, limit, value };
}

/** What the dispatch already knows, so only the rest has to be typed. */
export function ewayDefaults(data: OperationsData, invoiceId: string, dispatch: Dispatch): EwayDetails {
  const saved = ewayRecord(data, invoiceId, dispatch.id)?.details ?? ewayRecord(data, "", dispatch.id)?.details;
  return (
    saved ?? {
      transportMode: "road",
      transporterId: "",
      transporterName: dispatch.transport.transporter,
      vehicleNumber: dispatch.transport.vehicleNumber,
      distanceKm: 0,
      lrNumber: dispatch.transport.lrNumber,
      dispatchDate: dispatch.date,
    }
  );
}

export function ewayIssues(masters: MasterData, settings: OperationsSettings, invoice: SalesInvoice | undefined, dispatch: Dispatch, details: EwayDetails) {
  const seller = invoice?.seller ?? sellerFrom(settings);
  const record = invoice ?? dispatch;
  const at = places(masters, record);
  return [
    invoice?.status !== "confirmed" && "Raise and confirm the tax invoice: an e-way bill for a sale is made against it.",
    !GSTIN_PATTERN.test(seller.gstin) && "Company GSTIN is missing or not in the GSTIN format (Settings).",
    !/^\d{6}$/.test(seller.pincode) && "Company PIN code is missing (Settings).",
    !seller.address && "Dispatch-from address is missing (Settings).",
    !at.site.pin && "Delivery PIN code is missing (Customer Master).",
    !stateCode(record.siteState) && "Delivery state is not a recognised state name (Customer Master).",
    record.lines.some((l) => !l.hsnCode) && "Every product needs an HSN code (Product Master).",
    !(Number.isInteger(details.distanceKm) && details.distanceKm >= 1 && details.distanceKm <= 4000) && "Enter the distance in whole kilometres, 1 to 4000.",
    details.transportMode === "road" && !details.vehicleNumber && !details.transporterId && "Enter the vehicle number, or the transporter ID if the transporter will add it.",
    details.transportMode !== "road" && !details.lrNumber && "Enter the transport document number (RR, AWB or bill of lading).",
    details.transporterId && !GSTIN_PATTERN.test(details.transporterId) && "A transporter ID is 15 characters, in the GSTIN format.",
    !details.dispatchDate && "Enter the dispatch date.",
  ].filter((v): v is string => Boolean(v));
}

export function ewayPayload(masters: MasterData, invoice: SalesInvoice, details: EwayDetails) {
  const { seller } = invoice;
  const totals = totalsOf(invoice);
  const at = places(masters, invoice);
  const mode = { road: "1", rail: "2", air: "3", ship: "4" }[details.transportMode];
  return {
    supplyType: "O",
    subSupplyType: "1",
    docType: "INV",
    docNo: invoice.invoiceNumber,
    docDate: slashDate(invoice.date),
    fromGstin: seller.gstin,
    fromTrdName: seller.name,
    fromAddr1: seller.address,
    fromPlace: seller.city,
    fromPincode: Number(seller.pincode),
    fromStateCode: Number(stateCode(seller.state)),
    toGstin: invoice.gstin || "URP",
    toTrdName: invoice.customerName,
    toAddr1: at.site.line,
    toPlace: at.site.city,
    toPincode: Number(at.site.pin),
    toStateCode: Number(stateCode(invoice.siteState)),
    totalValue: totals.taxable,
    cgstValue: totals.cgst,
    sgstValue: totals.sgst,
    igstValue: totals.igst,
    totInvValue: totals.grandTotal,
    transporterId: details.transporterId,
    transporterName: details.transporterName,
    transMode: mode,
    transDistance: String(details.distanceKm),
    transDocNo: details.lrNumber,
    vehicleNo: details.vehicleNumber.replace(/[\s-]/g, ""),
    vehicleType: "R",
    itemList: invoice.lines.map((line, i) => ({
      productName: line.productName,
      hsnCode: line.hsnCode,
      quantity: line.quantity,
      qtyUnit: unitCode(line.unit),
      cgstRate: invoice.interState ? 0 : line.gstRate / 2,
      sgstRate: invoice.interState ? 0 : line.gstRate / 2,
      igstRate: invoice.interState ? line.gstRate : 0,
      taxableAmount: round(totals.rows[i].taxable + (i === totals.principalLine ? totals.otherCharges : 0)),
    })),
  };
}

/** Saves the transport details and, once nothing is missing, marks the data prepared. */
export function prepareEway(data: OperationsData, masters: MasterData, input: { invoiceId: string; dispatchId: string; details: EwayDetails }, ctx: Context): Result {
  const invoice = input.invoiceId ? withBlanksFilled(data, masters, findInvoice(data, input.invoiceId)) : undefined;
  const dispatch = data.dispatches.find((d) => d.id === input.dispatchId);
  check(dispatch?.status === "dispatched", "An e-way bill is prepared for a confirmed dispatch.");
  const details: EwayDetails = {
    ...input.details,
    transporterId: input.details.transporterId.trim().toUpperCase(),
    transporterName: input.details.transporterName.trim(),
    vehicleNumber: input.details.vehicleNumber.trim().toUpperCase(),
    lrNumber: input.details.lrNumber.trim(),
  };
  // Without the invoice the transport details are kept, to be checked again against it.
  const issues = ewayIssues(masters, data.settings, invoice, dispatch, details).filter((i) => invoice || !i.startsWith("Raise and confirm"));
  check(issues.length === 0, issues[0]);
  const existing = ewayRecord(data, input.invoiceId, input.dispatchId);
  check(existing?.status !== "generated", "An e-way bill already exists for this consignment.");
  const reference = invoice?.invoiceNumber ?? dispatch.challanNumber;
  const action = invoice ? `E-way bill data prepared for ${reference}` : `E-way transport details saved for ${reference}`;
  const record: ComplianceRecord = existing
    ? { ...stamp(existing, ctx, action), details }
    : {
        ...docBase(undefined, [], "GSTC", ctx.today, ctx, action),
        number: complianceNumber(data, ctx.today),
        kind: "eway",
        invoiceId: input.invoiceId,
        dispatchId: input.dispatchId,
        status: "prepared",
        details,
      };
  return { data: put(data, record), id: record.id };
}

/** Stores what the authorised service returned. Called only with a successful response from it. */
export function recordComplianceResponse(data: OperationsData, recordId: string, response: ComplianceResponse, ctx: Context): Result {
  const record = data.compliance.find((c) => c.id === recordId);
  check(record, "This record no longer exists.");
  check(record.status !== "generated", "A response is already stored for this record.");
  check(record.kind === "einvoice" ? response.irn && response.ackNumber : response.ewayBillNumber, "The service response is incomplete.");
  const action = record.kind === "einvoice" ? "IRN received from the GST service" : "E-way bill received from the GST service";
  return { data: put(data, { ...stamp(record, ctx, action), status: "generated", response }), id: recordId };
}

/** Confirmed invoices still waiting for an IRN or an e-way bill that applies to them. */
export function pendingCompliance(data: OperationsData) {
  return data.salesInvoices
    .filter((i) => i.status === "confirmed")
    .flatMap((invoice) => {
      const value = totalsOf(invoice).grandTotal;
      const needsIrn = einvoiceApplicability(data.settings, invoice).state === "required" && einvoiceRecord(data, invoice.id)?.status !== "generated";
      const needsEway =
        ewayApplicability(data.settings, invoice.interState, value).required && ewayRecord(data, invoice.id, invoice.refs[0].dispatchId)?.status !== "generated";
      return needsIrn || needsEway ? [{ invoice, needsIrn, needsEway }] : [];
    });
}

