"use client";

import { cn } from "@/lib/utils";
import {
  formatPrintCurrency,
  formatPrintDate,
  formatPrintQty,
  PrintDocumentShell,
} from "./PrintDocumentShell";
import styles from "./print-views.module.css";
import type { SupplierInvoicePrintData, SupplierInvoicePrintLine } from "./types";

export interface PrintableSupplierInvoiceProps {
  data: SupplierInvoicePrintData;
  onBack?: () => void;
  backLabel?: string;
  showToolbar?: boolean;
  onPrint?: () => void;
  className?: string;
}

function resolveLineAmounts(line: SupplierInvoicePrintLine) {
  const taxable = line.taxableAmount ?? Math.round(line.quantity * line.rate * 100) / 100;
  const gst =
    line.gstAmount ??
    (line.gstRate !== undefined ? Math.round(((taxable * line.gstRate) / 100) * 100) / 100 : 0);
  const total = line.totalAmount ?? Math.round((taxable + gst) * 100) / 100;
  return { taxable, gst, total };
}

/**
 * A4 printable view for an internally recorded supplier invoice.
 * Explicitly marked as an internal record — never presented as a supplier-issued tax invoice.
 */
export function PrintableSupplierInvoice({
  data,
  onBack,
  backLabel = "Back to invoice",
  showToolbar = true,
  onPrint,
  className,
}: PrintableSupplierInvoiceProps) {
  const { supplier, totals } = data;
  const supplierContact = [supplier.contactPerson, supplier.phone, supplier.email].filter(Boolean).join(" · ");
  const hasHsn = data.lines.some((line) => Boolean(line.hsnCode));
  const hasIgst = Boolean(totals.igst && totals.igst > 0);
  const hasCgstSgst = Boolean((totals.cgst && totals.cgst > 0) || (totals.sgst && totals.sgst > 0));
  const grnText = data.grnNumbers && data.grnNumbers.length > 0 ? data.grnNumbers.join(", ") : undefined;

  return (
    <PrintDocumentShell
      company={data.company}
      eyebrow="Internal Record · Not a Tax Invoice"
      title="Supplier Invoice Record"
      documentNumber={data.recordNumber}
      dateLabel="Invoice Date"
      date={data.invoiceDate}
      status={data.recordStatus}
      onBack={onBack}
      backLabel={backLabel}
      showToolbar={showToolbar}
      onPrint={onPrint}
      className={className}
      notice={
        data.internalNote ||
        "Internal Supplier Invoice Record maintained for verification, purchase matching, and accounting reference. This document is not a tax invoice issued by the supplier."
      }
      footerNote="Internal Supplier Invoice Record · Generated for reference only"
      signatures={[
        { role: "Received / Recorded By", name: data.recordedBy },
        { role: "Authorised Signature", name: data.authorisedBy },
      ]}
    >
      <section className={styles.infoGrid} aria-label="Document and supplier details">
        <div className={styles.infoCard}>
          <p className={styles.infoCardTitle}>Document Details</p>
          <dl className={styles.metaList}>
            <div className={styles.metaItem}>
              <dt className={styles.metaLabel}>Internal Record No.</dt>
              <dd className={cn(styles.metaValue, styles.mono)}>{data.recordNumber}</dd>
            </div>
            <div className={styles.metaItem}>
              <dt className={styles.metaLabel}>Supplier Invoice No.</dt>
              <dd className={cn(styles.metaValue, styles.mono)}>{data.supplierInvoiceNumber}</dd>
            </div>
            <div className={styles.metaItem}>
              <dt className={styles.metaLabel}>Invoice Date</dt>
              <dd className={styles.metaValue}>{formatPrintDate(data.invoiceDate)}</dd>
            </div>
            <div className={styles.metaItem}>
              <dt className={styles.metaLabel}>Due Date</dt>
              <dd className={styles.metaValue}>{data.dueDate ? formatPrintDate(data.dueDate) : "—"}</dd>
            </div>
            <div className={styles.metaItem}>
              <dt className={styles.metaLabel}>Purchase Order</dt>
              <dd className={cn(styles.metaValue, styles.mono)}>{data.purchaseOrderNumber || "—"}</dd>
            </div>
            <div className={styles.metaItem}>
              <dt className={styles.metaLabel}>Related GRN</dt>
              <dd className={cn(styles.metaValue, styles.mono)}>{grnText || "—"}</dd>
            </div>
            {data.paymentStatus && (
              <div className={styles.metaItem}>
                <dt className={styles.metaLabel}>Payment Status</dt>
                <dd className={styles.metaValue}>{data.paymentStatus}</dd>
              </div>
            )}
            {data.recordedDate && (
              <div className={styles.metaItem}>
                <dt className={styles.metaLabel}>Recorded On</dt>
                <dd className={styles.metaValue}>{formatPrintDate(data.recordedDate)}</dd>
              </div>
            )}
          </dl>
        </div>

        <div className={styles.infoCard}>
          <p className={styles.infoCardTitle}>Supplier Information</p>
          <dl className={styles.metaList}>
            <div className={cn(styles.metaItem, styles.metaItemWide)}>
              <dt className={styles.metaLabel}>Supplier Name</dt>
              <dd className={styles.metaValue}>{supplier.name}</dd>
            </div>
            {supplierContact && (
              <div className={cn(styles.metaItem, styles.metaItemWide)}>
                <dt className={styles.metaLabel}>Contact</dt>
                <dd className={styles.metaValue}>{supplierContact}</dd>
              </div>
            )}
            {supplier.address && (
              <div className={cn(styles.metaItem, styles.metaItemWide)}>
                <dt className={styles.metaLabel}>Address</dt>
                <dd className={styles.metaValue}>{supplier.address}</dd>
              </div>
            )}
            {supplier.gstin && (
              <div className={cn(styles.metaItem, styles.metaItemWide)}>
                <dt className={styles.metaLabel}>GSTIN</dt>
                <dd className={cn(styles.metaValue, styles.mono)}>{supplier.gstin}</dd>
              </div>
            )}
          </dl>
        </div>
      </section>

      <section className={styles.tableWrap} aria-label="Invoiced materials">
        <table className={styles.table}>
          <thead>
            <tr>
              <th className={styles.alignCenter} style={{ width: "32px" }}>
                #
              </th>
              <th>Material</th>
              {hasHsn && <th>HSN</th>}
              <th className={styles.alignRight}>Qty</th>
              <th>Unit</th>
              <th className={styles.alignRight}>Rate</th>
              <th className={styles.alignRight}>Taxable</th>
              <th className={styles.alignRight}>GST</th>
              <th className={styles.alignRight}>Total</th>
            </tr>
          </thead>
          <tbody>
            {data.lines.length === 0 ? (
              <tr>
                <td colSpan={hasHsn ? 9 : 8} className={styles.alignCenter}>
                  No material lines recorded.
                </td>
              </tr>
            ) : (
              data.lines.map((line, index) => {
                const amounts = resolveLineAmounts(line);
                return (
                  <tr key={`${line.materialCode ?? line.materialName}-${index}`}>
                    <td className={styles.alignCenter}>{index + 1}</td>
                    <td>
                      <span className={styles.itemName}>{line.materialName}</span>
                      {line.materialCode && (
                        <span className={cn(styles.itemSub, styles.mono)}>{line.materialCode}</span>
                      )}
                    </td>
                    {hasHsn && <td className={styles.mono}>{line.hsnCode || "—"}</td>}
                    <td className={styles.alignRight}>{formatPrintQty(line.quantity)}</td>
                    <td>{line.unit}</td>
                    <td className={styles.alignRight}>{formatPrintCurrency(line.rate)}</td>
                    <td className={styles.alignRight}>{formatPrintCurrency(amounts.taxable)}</td>
                    <td className={styles.alignRight}>
                      {line.gstRate !== undefined ? (
                        <>
                          <span>{formatPrintCurrency(amounts.gst)}</span>
                          <span className={styles.itemSub}>{line.gstRate}%</span>
                        </>
                      ) : (
                        formatPrintCurrency(amounts.gst)
                      )}
                    </td>
                    <td className={styles.alignRight}>
                      <strong>{formatPrintCurrency(amounts.total)}</strong>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </section>

      <section className={styles.bottomRow} aria-label="Remarks and totals">
        {data.remarks ? (
          <div className={styles.remarksBox}>
            <p className={styles.remarksTitle}>Remarks</p>
            <p className={styles.remarksText}>{data.remarks}</p>
          </div>
        ) : (
          <div />
        )}

        <div className={styles.totalsCard}>
          <div className={styles.totalsRow}>
            <span className={styles.totalsLabel}>Subtotal</span>
            <span className={styles.totalsValue}>{formatPrintCurrency(totals.subtotal)}</span>
          </div>
          {totals.discount !== undefined && totals.discount > 0 && (
            <div className={styles.totalsRow}>
              <span className={styles.totalsLabel}>Discount</span>
              <span className={styles.totalsValue}>−{formatPrintCurrency(totals.discount)}</span>
            </div>
          )}
          {totals.taxableAmount !== undefined && totals.taxableAmount !== totals.subtotal && (
            <div className={styles.totalsRow}>
              <span className={styles.totalsLabel}>Taxable Amount</span>
              <span className={styles.totalsValue}>{formatPrintCurrency(totals.taxableAmount)}</span>
            </div>
          )}
          {(hasCgstSgst || !hasIgst) && (
            <>
              <div className={styles.totalsRow}>
                <span className={styles.totalsLabel}>CGST</span>
                <span className={styles.totalsValue}>{formatPrintCurrency(totals.cgst ?? 0)}</span>
              </div>
              <div className={styles.totalsRow}>
                <span className={styles.totalsLabel}>SGST</span>
                <span className={styles.totalsValue}>{formatPrintCurrency(totals.sgst ?? 0)}</span>
              </div>
            </>
          )}
          {hasIgst && (
            <div className={styles.totalsRow}>
              <span className={styles.totalsLabel}>IGST</span>
              <span className={styles.totalsValue}>{formatPrintCurrency(totals.igst ?? 0)}</span>
            </div>
          )}
          {totals.otherCharges !== undefined && totals.otherCharges !== 0 && (
            <div className={styles.totalsRow}>
              <span className={styles.totalsLabel}>Other Charges</span>
              <span className={styles.totalsValue}>{formatPrintCurrency(totals.otherCharges)}</span>
            </div>
          )}
          <div className={styles.grandTotalRow}>
            <span>Grand Total</span>
            <span>{formatPrintCurrency(totals.grandTotal)}</span>
          </div>
        </div>
      </section>
    </PrintDocumentShell>
  );
}
