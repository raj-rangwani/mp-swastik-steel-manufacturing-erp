"use client";

/*
 * Quality Inspection Report and Finished Goods Receipt Note, laid out with the
 * shared A4 print frame.
 */
import { useRouter, useSearchParams } from "next/navigation";
import { ErpGate, nameIn, NotFound, placeName, type Erp } from "@/components/ops/kit";
import { formatPrintDate, formatPrintQty, PrintDocumentShell } from "@/components/ops/print-views";
import styles from "@/components/ops/print-views/print-views.module.css";
import type { Inspection } from "@/types/quality";
import { BASE, workOrderPath, specSummary } from "./common";

const Meta = ({ title, items }: { title: string; items: [string, string][] }) => (
  <div className={styles.infoCard}>
    <p className={styles.infoCardTitle}>{title}</p>
    <dl className={styles.infoGrid3}>
      {items.map(([label, value]) => (
        <div key={label} className={styles.metaItem}>
          <dt className={styles.metaLabel}>{label}</dt>
          <dd className={styles.metaValue}>{value || "—"}</dd>
        </div>
      ))}
    </dl>
  </div>
);

const Remarks = ({ title, text }: { title: string; text: string }) =>
  text ? (
    <div className={styles.remarksBox}>
      <p className={styles.remarksTitle}>{title}</p>
      <p className={styles.remarksText}>{text}</p>
    </div>
  ) : null;

function Sheet({ erp: { data, masters } }: { erp: Erp }) {
  const router = useRouter();
  const params = useSearchParams();
  const receipt = params.get("type") === "receipt";
  const doc: Inspection | undefined = data.inspections.find((i) => i.id === params.get("id"));
  if (!doc || (receipt && !doc.receiptNumber)) return <NotFound back={`${BASE}/finished-goods`} label="Back to finished goods" />;

  const { settings } = data;
  const inspector = nameIn(masters.employees, doc.inspectorId);
  const unit = doc.unit;
  const amount = (value: number) => `${formatPrintQty(value)} ${unit}`;
  const shared = {
    company: {
      name: settings.companyName,
      address: settings.companyAddress || undefined,
      state: settings.companyState || undefined,
      gstin: settings.companyGstin || undefined,
    },
    eyebrow: "Manufacturing",
    date: doc.date,
    onBack: () => router.push(workOrderPath(doc.workOrderId, "quality")),
    backLabel: `Back to ${doc.workOrderNumber}`,
  };
  const product: [string, string][] = [
    ["Product", doc.productName],
    ["Product Code", doc.productCode],
    ["Work Order", doc.workOrderNumber],
    ["Specifications", specSummary(doc.specs)],
  ];

  if (receipt) {
    return (
      <PrintDocumentShell
        {...shared}
        title="Finished Goods Receipt Note"
        documentNumber={doc.receiptNumber}
        dateLabel="Receipt Date"
        signatures={[{ role: "Quality Inspector", name: inspector }, { role: "Received By (Store)" }, { role: "Authorised Signatory" }]}
        footerNote={`Accepted against inspection ${doc.number}.`}
      >
        <Meta title="Receipt Details" items={[...product, ["Inspection", doc.number], ["Received Into", placeName(masters, doc.warehouseId, doc.locationId)]]} />
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Product</th>
                <th>Work Order</th>
                <th className={styles.alignRight}>Inspected</th>
                <th className={styles.alignRight}>Accepted into Stock</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className={styles.itemName}>{doc.productName}</td>
                <td className={styles.mono}>{doc.workOrderNumber}</td>
                <td className={styles.alignRight}>{amount(doc.inspected)}</td>
                <td className={styles.alignRight}>{amount(doc.accepted)}</td>
              </tr>
            </tbody>
          </table>
        </div>
        {doc.remarks && <Remarks title="Remarks" text={doc.remarks} />}
      </PrintDocumentShell>
    );
  }

  return (
    <PrintDocumentShell
      {...shared}
      title="Quality Inspection Report"
      documentNumber={doc.number}
      dateLabel="Inspection Date"
      signatures={[{ role: "Quality Inspector", name: inspector }, { role: "Production Supervisor" }, { role: "Authorised Signatory" }]}
    >
      <Meta title="Inspection Details" items={[...product, ["Inspector", inspector], ["Inspection", doc.round > 1 ? `Reinspection (${doc.round})` : "First inspection"]]} />
      <Meta
        title="Quantity"
        items={[
          ["Inspected", amount(doc.inspected)],
          ["Accepted", amount(doc.accepted)],
          ["Rework", amount(doc.rework)],
          ["Rejected", amount(doc.rejected)],
          ["Receipt Note", doc.receiptNumber],
          ["Inspection Date", formatPrintDate(doc.date)],
        ]}
      />
      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th className={styles.alignCenter} style={{ width: "32px" }}>#</th>
              <th>Quality Check</th>
              <th style={{ width: "80px" }}>Result</th>
              <th>Remarks</th>
            </tr>
          </thead>
          <tbody>
            {doc.checks.map((c, i) => (
              <tr key={c.id}>
                <td className={styles.alignCenter}>{i + 1}</td>
                <td className={styles.itemName}>{c.label}</td>
                <td>{c.result === "pass" ? "Pass" : "FAIL"}</td>
                <td>{c.remarks || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {(doc.reworkReason || doc.rejectReason || doc.remarks) && (
        <div className={styles.bottomRow}>
          <Remarks title={`Rework at ${doc.reworkOperationName}`} text={doc.reworkReason} />
          <Remarks title="Reason for Rejection" text={doc.rejectReason} />
          <Remarks title="Remarks" text={doc.remarks} />
        </div>
      )}
    </PrintDocumentShell>
  );
}

export const QualityDocument = () => <ErpGate>{(erp) => <Sheet erp={erp} />}</ErpGate>;
