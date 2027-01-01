"use client";

import { ArrowRight } from "lucide-react";
import { formatPrintQty, PrintDocumentShell } from "./PrintDocumentShell";
import styles from "./print-views.module.css";
import type { StockTransferPrintData } from "./types";

export interface PrintableStockTransferProps {
  data: StockTransferPrintData;
  onBack?: () => void;
  backLabel?: string;
  showToolbar?: boolean;
  onPrint?: () => void;
  className?: string;
}

/** A4 printable Material Transfer Note for inter-warehouse / location stock movement. */
export function PrintableStockTransfer({
  data,
  onBack,
  backLabel = "Back to transfer",
  showToolbar = true,
  onPrint,
  className,
}: PrintableStockTransferProps) {
  const uniqueUnits = new Set(data.lines.map((line) => line.unit));
  const sharedUnit = uniqueUnits.size === 1 ? data.lines[0]?.unit : null;
  const totalQuantity = sharedUnit
    ? data.lines.reduce((sum, line) => sum + line.quantity, 0)
    : null;

  return (
    <PrintDocumentShell
      company={data.company}
      eyebrow="Inventory Movement"
      title="Material Transfer Note"
      documentNumber={data.transferNumber}
      dateLabel="Transfer Date"
      date={data.date}
      status={data.status}
      onBack={onBack}
      backLabel={backLabel}
      showToolbar={showToolbar}
      onPrint={onPrint}
      className={className}
      footerNote="Internal stock movement voucher · Company-wide stock quantity remains unchanged"
      signatures={[
        { role: "Prepared By", name: data.preparedBy },
        { role: "Issued By", name: data.issuedBy },
        { role: "Received By", name: data.receivedBy },
        { role: "Authorised Signature", name: data.authorisedBy },
      ]}
    >
      <section className={styles.routeStrip} aria-label="Source and destination warehouses">
        <div className={styles.infoCard}>
          <p className={styles.routeLabel}>From · Source</p>
          <p className={styles.routeWarehouse}>{data.sourceWarehouse}</p>
          {data.sourceLocation && <p className={styles.routeLocation}>Location: {data.sourceLocation}</p>}
        </div>

        <div className={styles.routeArrow} aria-hidden="true">
          <ArrowRight className="size-5" />
        </div>

        <div className={styles.infoCard}>
          <p className={styles.routeLabel}>To · Destination</p>
          <p className={styles.routeWarehouse}>{data.destinationWarehouse}</p>
          {data.destinationLocation && (
            <p className={styles.routeLocation}>Location: {data.destinationLocation}</p>
          )}
        </div>
      </section>

      <section className={styles.tableWrap} aria-label="Transferred materials">
        <table className={styles.table}>
          <thead>
            <tr>
              <th className={styles.alignCenter} style={{ width: "32px" }}>
                #
              </th>
              <th style={{ width: "110px" }}>Code</th>
              <th>Material Name</th>
              <th style={{ width: "120px" }}>Batch No.</th>
              <th className={styles.alignRight} style={{ width: "88px" }}>
                Quantity
              </th>
              <th style={{ width: "60px" }}>Unit</th>
              <th style={{ width: "145px" }}>Remarks</th>
            </tr>
          </thead>
          <tbody>
            {data.lines.length === 0 ? (
              <tr>
                <td colSpan={7} className={styles.alignCenter}>
                  No materials listed on this transfer.
                </td>
              </tr>
            ) : (
              data.lines.map((line, index) => (
                <tr key={`${line.materialCode}-${line.batchNumber ?? ""}-${index}`}>
                  <td className={styles.alignCenter}>{index + 1}</td>
                  <td className={styles.mono}>{line.materialCode}</td>
                  <td className={styles.itemName}>{line.materialName}</td>
                  <td className={styles.mono}>{line.batchNumber || "—"}</td>
                  <td className={styles.alignRight}>
                    <strong>{formatPrintQty(line.quantity)}</strong>
                  </td>
                  <td>{line.unit}</td>
                  <td>{line.remarks || "—"}</td>
                </tr>
              ))
            )}
          </tbody>
          {data.lines.length > 0 && (
            <tfoot>
              <tr className={styles.tableFooterRow}>
                <td colSpan={4}>
                  Total Line Items: {data.lines.length}
                </td>
                <td className={styles.alignRight}>
                  {totalQuantity !== null ? formatPrintQty(totalQuantity) : "Mixed"}
                </td>
                <td>{sharedUnit ?? "—"}</td>
                <td />
              </tr>
            </tfoot>
          )}
        </table>
      </section>

      {data.remarks && (
        <section className={styles.remarksBox} aria-label="Transfer remarks">
          <p className={styles.remarksTitle}>Remarks</p>
          <p className={styles.remarksText}>{data.remarks}</p>
        </section>
      )}
    </PrintDocumentShell>
  );
}
