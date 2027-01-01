"use client";

import { cn } from "@/lib/utils";
import { formatPrintQty, PrintDocumentShell } from "./PrintDocumentShell";
import styles from "./print-views.module.css";
import type { StockAdjustmentPrintData, StockAdjustmentPrintItem } from "./types";

export interface PrintableStockAdjustmentProps {
  data: StockAdjustmentPrintData;
  onBack?: () => void;
  backLabel?: string;
  showToolbar?: boolean;
  onPrint?: () => void;
  className?: string;
}

function getDifference(item: StockAdjustmentPrintItem): number {
  const raw = item.difference ?? item.physicalQuantity - item.systemQuantity;
  return Math.round(raw * 1000) / 1000;
}

function getDirection(diff: number): "Increase" | "Decrease" | "No Change" {
  if (diff > 0) return "Increase";
  if (diff < 0) return "Decrease";
  return "No Change";
}

function formatSigned(diff: number): string {
  if (diff > 0) return `+${formatPrintQty(diff)}`;
  if (diff < 0) return `−${formatPrintQty(Math.abs(diff))}`;
  return formatPrintQty(0);
}

/** A4 printable Stock Adjustment Note reconciling physical count against system stock. */
export function PrintableStockAdjustment({
  data,
  onBack,
  backLabel = "Back to adjustment",
  showToolbar = true,
  onPrint,
  className,
}: PrintableStockAdjustmentProps) {
  const computed = data.items.map((item) => {
    const diff = getDifference(item);
    return { item, diff, direction: getDirection(diff) };
  });

  const single = computed.length === 1 ? computed[0] : null;
  const increases = computed.filter((entry) => entry.diff > 0).length;
  const decreases = computed.filter((entry) => entry.diff < 0).length;
  const hasBatch = data.items.some((item) => Boolean(item.batchNumber));

  return (
    <PrintDocumentShell
      company={data.company}
      eyebrow="Inventory Control"
      title="Stock Adjustment Note"
      documentNumber={data.adjustmentNumber}
      dateLabel="Adjustment Date"
      date={data.date}
      status={data.status}
      onBack={onBack}
      backLabel={backLabel}
      showToolbar={showToolbar}
      onPrint={onPrint}
      className={className}
      footerNote="Internal stock reconciliation record · Signed approval required before ledger posting"
      signatures={[
        { role: "Adjusted By", name: data.adjustedBy },
        { role: "Authorised By", name: data.authorisedBy },
        { role: "Signature" },
      ]}
    >
      <section className={styles.infoCard} aria-label="Adjustment location and reference">
        <p className={styles.infoCardTitle}>Adjustment Location</p>
        <dl className={styles.infoGrid3}>
          <div className={styles.metaItem}>
            <dt className={styles.metaLabel}>Adjustment No.</dt>
            <dd className={cn(styles.metaValue, styles.mono)}>{data.adjustmentNumber}</dd>
          </div>
          <div className={styles.metaItem}>
            <dt className={styles.metaLabel}>Warehouse</dt>
            <dd className={styles.metaValue}>{data.warehouse}</dd>
          </div>
          <div className={styles.metaItem}>
            <dt className={styles.metaLabel}>Storage Location</dt>
            <dd className={styles.metaValue}>{data.storageLocation || "—"}</dd>
          </div>
        </dl>
      </section>

      {single ? (
        <section className={styles.summaryStrip} aria-label="Quantity reconciliation summary">
          <div className={styles.summaryTile}>
            <p className={styles.summaryLabel}>System Quantity</p>
            <p className={styles.summaryValue}>
              {formatPrintQty(single.item.systemQuantity)} {single.item.unit}
            </p>
          </div>
          <div className={styles.summaryTile}>
            <p className={styles.summaryLabel}>Physical Quantity</p>
            <p className={styles.summaryValue}>
              {formatPrintQty(single.item.physicalQuantity)} {single.item.unit}
            </p>
          </div>
          <div className={styles.summaryTile}>
            <p className={styles.summaryLabel}>Adjustment ({single.direction})</p>
            <p className={styles.summaryValue}>
              <span
                className={
                  single.diff > 0
                    ? styles.diffPositive
                    : single.diff < 0
                      ? styles.diffNegative
                      : styles.diffNeutral
                }
              >
                {formatSigned(single.diff)} {single.item.unit}
              </span>
            </p>
          </div>
        </section>
      ) : (
        <section className={styles.summaryStrip} aria-label="Adjustment summary">
          <div className={styles.summaryTile}>
            <p className={styles.summaryLabel}>Adjusted Materials</p>
            <p className={styles.summaryValue}>{computed.length}</p>
          </div>
          <div className={styles.summaryTile}>
            <p className={styles.summaryLabel}>Increases</p>
            <p className={styles.summaryValue}>
              <span className={increases > 0 ? styles.diffPositive : styles.diffNeutral}>
                {increases}
              </span>
            </p>
          </div>
          <div className={styles.summaryTile}>
            <p className={styles.summaryLabel}>Decreases</p>
            <p className={styles.summaryValue}>
              <span className={decreases > 0 ? styles.diffNegative : styles.diffNeutral}>
                {decreases}
              </span>
            </p>
          </div>
        </section>
      )}

      <section className={styles.tableWrap} aria-label="Stock adjustment details">
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Code</th>
              <th>Material</th>
              {hasBatch && <th>Batch</th>}
              <th className={styles.alignRight}>System</th>
              <th className={styles.alignRight}>Physical</th>
              <th className={styles.alignRight}>Difference</th>
              <th>Unit</th>
              <th>Direction</th>
              <th>Reason</th>
            </tr>
          </thead>
          <tbody>
            {computed.length === 0 ? (
              <tr>
                <td colSpan={hasBatch ? 9 : 8} className={styles.alignCenter}>
                  No adjustment entries recorded.
                </td>
              </tr>
            ) : (
              computed.map(({ item, diff, direction }, index) => (
                <tr key={`${item.materialCode}-${item.batchNumber ?? ""}-${index}`}>
                  <td className={styles.mono}>{item.materialCode}</td>
                  <td>
                    <span className={styles.itemName}>{item.materialName}</span>
                    {item.remarks && <span className={styles.itemSub}>{item.remarks}</span>}
                  </td>
                  {hasBatch && <td className={styles.mono}>{item.batchNumber || "—"}</td>}
                  <td className={styles.alignRight}>{formatPrintQty(item.systemQuantity)}</td>
                  <td className={styles.alignRight}>{formatPrintQty(item.physicalQuantity)}</td>
                  <td className={styles.alignRight}>
                    <span
                      className={
                        diff > 0
                          ? styles.diffPositive
                          : diff < 0
                            ? styles.diffNegative
                            : styles.diffNeutral
                      }
                    >
                      {formatSigned(diff)}
                    </span>
                  </td>
                  <td>{item.unit}</td>
                  <td>{direction}</td>
                  <td>{item.reason}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>

      {data.remarks && (
        <section className={styles.remarksBox} aria-label="Adjustment remarks">
          <p className={styles.remarksTitle}>Remarks</p>
          <p className={styles.remarksText}>{data.remarks}</p>
        </section>
      )}
    </PrintDocumentShell>
  );
}
