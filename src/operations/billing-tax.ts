/*
 * GST arithmetic for sales invoices, kept apart from the screens. Rates come
 * from the sales order; nothing here assumes a rate or an HSN code.
 *
 * Tax is worked out per line. Within a state CGST and SGST are each half the
 * rate, so the two are always equal, as the e-invoice schema expects. Delivery
 * and other charges form part of the value of supply and are taxed at the rate
 * of the principal supply (the line with the highest value).
 */
import { round, sum } from "./core";
import { lineAmounts } from "./purchase";

export type TaxableLine = { quantity: number; unitPrice: number; discountPercent: number; gstRate: number; hsnCode: string };

export type LineTax = { gross: number; discount: number; taxable: number; cgst: number; sgst: number; igst: number; gst: number; total: number };

export function taxOn(taxable: number, rate: number, interState: boolean) {
  const igst = interState ? round((taxable * rate) / 100) : 0;
  const half = interState ? 0 : round((taxable * rate) / 200);
  const gst = round(igst + half * 2);
  return { cgst: half, sgst: half, igst, gst, total: round(taxable + gst) };
}

export function lineTax(line: TaxableLine, interState: boolean): LineTax {
  const { gross, discount, taxable } = lineAmounts(line);
  return { gross, discount, taxable, ...taxOn(taxable, line.gstRate, interState) };
}

export type HsnRow = { hsnCode: string; rate: number; taxable: number; cgst: number; sgst: number; igst: number; gst: number };

export function invoiceTotals(invoice: { lines: TaxableLine[]; otherCharges: number; interState: boolean; roundToRupee: boolean }) {
  const rows = invoice.lines.map((line) => lineTax(line, invoice.interState));
  const principal = rows.reduce((best, row, i) => (row.taxable > (rows[best]?.taxable ?? -1) ? i : best), 0);
  const otherCharges = round(invoice.otherCharges || 0);
  const chargesRate = otherCharges ? (invoice.lines[principal]?.gstRate ?? 0) : 0;
  const charges = { taxable: otherCharges, ...taxOn(otherCharges, chargesRate, invoice.interState) };

  const all = [...rows, charges];
  const taxable = round(sum(all, (r) => r.taxable));
  const cgst = round(sum(all, (r) => r.cgst));
  const sgst = round(sum(all, (r) => r.sgst));
  const igst = round(sum(all, (r) => r.igst));
  const gst = round(cgst + sgst + igst);
  const exact = round(taxable + gst);
  const grandTotal = invoice.roundToRupee ? Math.round(exact) : exact;

  const hsn = new Map<string, HsnRow>();
  const add = (hsnCode: string, rate: number, row: { taxable: number; cgst: number; sgst: number; igst: number; gst: number }) => {
    const key = `${hsnCode}|${rate}`;
    const at = hsn.get(key) ?? { hsnCode, rate, taxable: 0, cgst: 0, sgst: 0, igst: 0, gst: 0 };
    hsn.set(key, {
      ...at,
      taxable: round(at.taxable + row.taxable),
      cgst: round(at.cgst + row.cgst),
      sgst: round(at.sgst + row.sgst),
      igst: round(at.igst + row.igst),
      gst: round(at.gst + row.gst),
    });
  };
  invoice.lines.forEach((line, i) => add(line.hsnCode, line.gstRate, rows[i]));
  if (otherCharges) add(invoice.lines[principal]?.hsnCode ?? "", chargesRate, charges);

  return {
    rows,
    principalLine: principal,
    subtotal: round(sum(rows, (r) => r.gross)),
    discount: round(sum(rows, (r) => r.discount)),
    linesTaxable: round(sum(rows, (r) => r.taxable)),
    otherCharges,
    chargesRate,
    charges,
    taxable,
    cgst,
    sgst,
    igst,
    gst,
    roundOff: round(grandTotal - exact),
    grandTotal,
    hsnSummary: [...hsn.values()],
  };
}

export type InvoiceTotals = ReturnType<typeof invoiceTotals>;

/* ---------- Amount in words, Indian grouping ---------- */

const ONES = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

const belowHundred = (n: number) => (n < 20 ? ONES[n] : [TENS[Math.floor(n / 10)], ONES[n % 10]].filter(Boolean).join(" "));
const belowThousand = (n: number) => [n >= 100 ? `${ONES[Math.floor(n / 100)]} Hundred` : "", belowHundred(n % 100)].filter(Boolean).join(" ");

function words(n: number): string {
  if (n === 0) return "Zero";
  const crore = Math.floor(n / 1_00_00_000);
  const lakh = Math.floor(n / 1_00_000) % 100;
  const thousand = Math.floor(n / 1000) % 100;
  return [
    crore ? `${words(crore)} Crore` : "",
    lakh ? `${belowHundred(lakh)} Lakh` : "",
    thousand ? `${belowHundred(thousand)} Thousand` : "",
    belowThousand(n % 1000),
  ]
    .filter(Boolean)
    .join(" ");
}

export function amountInWords(amount: number) {
  const paise = Math.round(Math.abs(amount) * 100);
  const rupees = Math.floor(paise / 100);
  const rest = paise % 100;
  return `Rupees ${words(rupees)}${rest ? ` and ${words(rest)} Paise` : ""} Only`;
}

/* ---------- States and document numbering ---------- */

/** GST state codes, which are also the first two digits of a GSTIN. */
const STATE_CODES: Record<string, string> = {
  "jammu and kashmir": "01", "himachal pradesh": "02", punjab: "03", chandigarh: "04", uttarakhand: "05", haryana: "06", delhi: "07",
  rajasthan: "08", "uttar pradesh": "09", bihar: "10", sikkim: "11", "arunachal pradesh": "12", nagaland: "13", manipur: "14", mizoram: "15",
  tripura: "16", meghalaya: "17", assam: "18", "west bengal": "19", jharkhand: "20", odisha: "21", chhattisgarh: "22", "madhya pradesh": "23",
  gujarat: "24", "dadra and nagar haveli and daman and diu": "26", maharashtra: "27", karnataka: "29", goa: "30", lakshadweep: "31",
  kerala: "32", "tamil nadu": "33", puducherry: "34", "andaman and nicobar islands": "35", telangana: "36", "andhra pradesh": "37", ladakh: "38",
};

export const stateCode = (state: string) => STATE_CODES[state.trim().toLowerCase().replaceAll("&", "and").replace(/\s+/g, " ")] ?? "";

export const stateWithCode = (state: string) => (stateCode(state) ? `${state} (${stateCode(state)})` : state);

/** The Indian financial year of a date, April to March: `26-27`. */
export function financialYear(date: string) {
  const year = Number(date.slice(0, 4));
  const start = Number(date.slice(5, 7)) >= 4 ? year : year - 1;
  return `${String(start).slice(2)}-${String(start + 1).slice(2)}`;
}

/** The next number of a series that restarts each financial year, at most 16 characters as GST requires. */
export function nextSeriesNumber(used: string[], prefix: string, date: string) {
  const stem = `${prefix}/${financialYear(date)}/`;
  const highest = used.reduce((max, n) => (n.startsWith(stem) ? Math.max(max, Number(n.slice(stem.length)) || 0) : max), 0);
  return `${stem}${String(highest + 1).padStart(4, "0")}`;
}
