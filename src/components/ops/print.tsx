"use client";

/* Executive A4 printable documents using the shared PrintDocumentShell design system. */
import { useRouter, useSearchParams } from "next/navigation";
import { lineAmounts, orderTotals } from "@/operations/purchase";
import { ErpGate, nameIn, NotFound, num, placeName, rupees, type Erp } from "./kit";
import { PrintDocumentShell, formatPrintCurrency, formatPrintDate, formatPrintQty } from "./print-views";
import styles from "./print-views/print-views.module.css";

export type PrintKind = "requisitions" | "orders" | "receipts" | "returns";

function Sheet({ erp, kind }: { erp: Erp; kind: PrintKind }) {
  const router = useRouter();
  const id = useSearchParams().get("id");
  const { masters, data } = erp;
  const { settings } = data;
  const back = `/purchase/${kind}`;

  const company = {
    name: settings.companyName,
    address: settings.companyAddress || undefined,
    state: settings.companyState || undefined,
    gstin: settings.companyGstin || undefined,
  };

  const supplierInfo = (supplierId: string) => {
    const s = masters.suppliers.find((x) => x.id === supplierId);
    return {
      name: s?.name ?? "—",
      address: [s?.address1, s?.city, s?.state, s?.pin].filter(Boolean).join(", ") || undefined,
      gstin: s?.gstin || undefined,
      contact: [s?.contactPerson, s?.mobile].filter(Boolean).join(" · ") || undefined,
    };
  };

  if (kind === "requisitions") {
    const doc = data.requisitions.find((x) => x.id === id);
    if (!doc) return <NotFound back={back} label="Back to requests" />;
    return (
      <PrintDocumentShell
        company={company}
        eyebrow="Internal Procurement"
        title="Purchase Requisition"
        documentNumber={doc.number}
        dateLabel="Request Date"
        date={doc.date}
        status={doc.status}
        onBack={() => router.push(`${back}/view?id=${doc.id}`)}
        backLabel={`Back to ${doc.number}`}
        footerNote="Internal request document — not an order on any supplier."
        signatures={[{ role: "Requested By", name: nameIn(masters.employees, doc.requestedById) }, { role: "Authorised Signatory" }]}
      >
        <div className={styles.infoCard}>
          <p className={styles.infoCardTitle}>Request Details</p>
          <dl className={styles.infoGrid3}>
            <div className={styles.metaItem}>
              <dt className={styles.metaLabel}>Department</dt>
              <dd className={styles.metaValue}>{nameIn(masters.categories, doc.departmentId)}</dd>
            </div>
            <div className={styles.metaItem}>
              <dt className={styles.metaLabel}>Requested By</dt>
              <dd className={styles.metaValue}>{nameIn(masters.employees, doc.requestedById)}</dd>
            </div>
            <div className={styles.metaItem}>
              <dt className={styles.metaLabel}>Required By</dt>
              <dd className={styles.metaValue}>{formatPrintDate(doc.requiredDate)}</dd>
            </div>
          </dl>
        </div>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th className={styles.alignCenter} style={{ width: "32px" }}>#</th>
                <th style={{ width: "105px" }}>Code</th>
                <th>Material</th>
                <th className={styles.alignRight}>Quantity</th>
                <th>Warehouse</th>
                <th>Reason</th>
              </tr>
            </thead>
            <tbody>
              {doc.lines.map((l, i) => (
                <tr key={l.id}>
                  <td className={styles.alignCenter}>{i + 1}</td>
                  <td className={styles.mono}>{l.materialCode}</td>
                  <td className={styles.itemName}>{l.materialName}</td>
                  <td className={styles.alignRight}>
                    {formatPrintQty(l.quantity)} {l.unit}
                  </td>
                  <td>{nameIn(masters.warehouses, l.warehouseId)}</td>
                  <td>{l.reason || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {doc.remarks && (
          <div className={styles.remarksBox}>
            <p className={styles.remarksTitle}>Remarks</p>
            <p className={styles.remarksText}>{doc.remarks}</p>
          </div>
        )}
      </PrintDocumentShell>
    );
  }

  if (kind === "orders") {
    const doc = data.orders.find((x) => x.id === id);
    if (!doc) return <NotFound back={back} label="Back to purchase orders" />;
    const sup = supplierInfo(doc.supplierId);
    const totals = orderTotals(doc);
    const hasDiscount = doc.lines.some((l) => l.discountPercent > 0);
    const termsParts = [
      doc.paymentTerms ? `Payment: ${doc.paymentTerms}.` : "",
      doc.deliveryTerms ? `Delivery: ${doc.deliveryTerms}.` : "",
      "Please quote this Purchase Order number on the delivery challan and invoice.",
      "Material is subject to quality inspection upon receipt.",
    ].filter(Boolean);

    return (
      <PrintDocumentShell
        company={company}
        eyebrow="Commercial Document"
        title="Purchase Order"
        documentNumber={doc.number}
        dateLabel="PO Date"
        date={doc.date}
        status={doc.status}
        onBack={() => router.push(`${back}/view?id=${doc.id}`)}
        backLabel={`Back to ${doc.number}`}
        footerNote={`${settings.companyName} · Purchase Order`}
        signatures={[{ role: "Prepared By" }, { role: "Authorised Signatory" }]}
      >
        <section className={styles.infoGrid}>
          <div className={styles.infoCard}>
            <p className={styles.infoCardTitle}>Supplier</p>
            <dl className={styles.metaList}>
              <div className={`${styles.metaItem} ${styles.metaItemWide}`}>
                <dt className={styles.metaLabel}>Name</dt>
                <dd className={styles.metaValue} style={{ fontWeight: 700 }}>{sup.name}</dd>
              </div>
              {sup.address && (
                <div className={`${styles.metaItem} ${styles.metaItemWide}`}>
                  <dt className={styles.metaLabel}>Address</dt>
                  <dd className={styles.metaValue}>{sup.address}</dd>
                </div>
              )}
              {sup.contact && (
                <div className={styles.metaItem}>
                  <dt className={styles.metaLabel}>Contact</dt>
                  <dd className={styles.metaValue}>{sup.contact}</dd>
                </div>
              )}
              {sup.gstin && (
                <div className={styles.metaItem}>
                  <dt className={styles.metaLabel}>GSTIN</dt>
                  <dd className={`${styles.metaValue} ${styles.mono}`}>{sup.gstin}</dd>
                </div>
              )}
            </dl>
          </div>

          <div className={styles.infoCard}>
            <p className={styles.infoCardTitle}>Delivery & Order Info</p>
            <dl className={styles.metaList}>
              <div className={styles.metaItem}>
                <dt className={styles.metaLabel}>Deliver To</dt>
                <dd className={styles.metaValue} style={{ fontWeight: 700 }}>{nameIn(masters.warehouses, doc.warehouseId)}</dd>
              </div>
              <div className={styles.metaItem}>
                <dt className={styles.metaLabel}>Expected Delivery</dt>
                <dd className={styles.metaValue} style={{ fontWeight: 700 }}>{formatPrintDate(doc.expectedDate)}</dd>
              </div>
              {doc.billingAddress && (
                <div className={`${styles.metaItem} ${styles.metaItemWide}`}>
                  <dt className={styles.metaLabel}>Billing Address</dt>
                  <dd className={styles.metaValue}>{doc.billingAddress}</dd>
                </div>
              )}
              <div className={styles.metaItem}>
                <dt className={styles.metaLabel}>Tax Type</dt>
                <dd className={styles.metaValue}>{doc.interState ? "Inter-state (IGST)" : "Intra-state (CGST + SGST)"}</dd>
              </div>
              {doc.paymentTerms && (
                <div className={styles.metaItem}>
                  <dt className={styles.metaLabel}>Payment Terms</dt>
                  <dd className={styles.metaValue}>{doc.paymentTerms}</dd>
                </div>
              )}
            </dl>
          </div>
        </section>

        <section className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th className={styles.alignCenter} style={{ width: "30px" }}>#</th>
                <th>Material</th>
                <th className={styles.alignRight}>Qty</th>
                <th className={styles.alignRight}>Rate</th>
                {hasDiscount && <th className={styles.alignRight}>Disc.</th>}
                <th className={styles.alignRight}>Taxable</th>
                <th className={styles.alignRight}>GST</th>
                <th className={styles.alignRight}>Total</th>
              </tr>
            </thead>
            <tbody>
              {doc.lines.map((l, i) => {
                const a = lineAmounts(l);
                return (
                  <tr key={l.id}>
                    <td className={styles.alignCenter}>{i + 1}</td>
                    <td>
                      <span className={styles.itemName}>{l.materialName}</span>
                      <span className={`${styles.itemSub} ${styles.mono}`}>
                        {[l.materialCode, l.grade, l.thickness && `${l.thickness} mm`].filter(Boolean).join(" · ")}
                      </span>
                    </td>
                    <td className={styles.alignRight}>
                      {num(l.quantity)} {l.unit}
                    </td>
                    <td className={styles.alignRight}>{rupees(l.unitPrice)}</td>
                    {hasDiscount && <td className={styles.alignRight}>{l.discountPercent}%</td>}
                    <td className={styles.alignRight}>{rupees(a.taxable)}</td>
                    <td className={styles.alignRight}>
                      <span>{rupees(a.gst)}</span>
                      <span className={styles.itemSub}>{l.gstRate}%</span>
                    </td>
                    <td className={styles.alignRight}>
                      <strong>{rupees(a.total)}</strong>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>

        <section className={styles.bottomRow}>
          <div className={styles.remarksBox}>
            <p className={styles.remarksTitle}>Terms & Conditions</p>
            <p className={styles.remarksText}>{termsParts.join(" ")}</p>
            {doc.notes && (
              <>
                <p className={styles.remarksTitle} style={{ marginTop: "0.6rem" }}>Notes</p>
                <p className={styles.remarksText}>{doc.notes}</p>
              </>
            )}
          </div>

          <div className={styles.totalsCard}>
            <div className={styles.totalsRow}>
              <span className={styles.totalsLabel}>Subtotal</span>
              <span className={styles.totalsValue}>{formatPrintCurrency(totals.subtotal)}</span>
            </div>
            {totals.discount > 0 && (
              <>
                <div className={styles.totalsRow}>
                  <span className={styles.totalsLabel}>Discount</span>
                  <span className={styles.totalsValue}>−{formatPrintCurrency(totals.discount)}</span>
                </div>
                <div className={styles.totalsRow}>
                  <span className={styles.totalsLabel}>Taxable Value</span>
                  <span className={styles.totalsValue}>{formatPrintCurrency(totals.taxable)}</span>
                </div>
              </>
            )}
            {totals.igst > 0 ? (
              <div className={styles.totalsRow}>
                <span className={styles.totalsLabel}>IGST</span>
                <span className={styles.totalsValue}>{formatPrintCurrency(totals.igst)}</span>
              </div>
            ) : (
              <>
                <div className={styles.totalsRow}>
                  <span className={styles.totalsLabel}>CGST</span>
                  <span className={styles.totalsValue}>{formatPrintCurrency(totals.cgst)}</span>
                </div>
                <div className={styles.totalsRow}>
                  <span className={styles.totalsLabel}>SGST</span>
                  <span className={styles.totalsValue}>{formatPrintCurrency(totals.sgst)}</span>
                </div>
              </>
            )}
            {totals.otherCharges > 0 && (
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

  if (kind === "receipts") {
    const doc = data.receipts.find((x) => x.id === id);
    if (!doc) return <NotFound back={back} label="Back to goods receipts" />;
    const sup = supplierInfo(doc.supplierId);
    const po = data.orders.find((o) => o.id === doc.orderId);
    return (
      <PrintDocumentShell
        company={company}
        eyebrow="Material Inward"
        title="Goods Receipt Note"
        documentNumber={doc.number}
        dateLabel="Receipt Date"
        date={doc.date}
        status={doc.status}
        onBack={() => router.push(`${back}/view?id=${doc.id}`)}
        backLabel={`Back to ${doc.number}`}
        footerNote="Only accepted quantity is posted into inventory stock."
        signatures={[{ role: "Received By", name: nameIn(masters.employees, doc.receivedById) }, { role: "Authorised Signatory" }]}
      >
        <section className={styles.infoGrid}>
          <div className={styles.infoCard}>
            <p className={styles.infoCardTitle}>Supplier</p>
            <dl className={styles.metaList}>
              <div className={`${styles.metaItem} ${styles.metaItemWide}`}>
                <dt className={styles.metaLabel}>Name</dt>
                <dd className={styles.metaValue} style={{ fontWeight: 700 }}>{sup.name}</dd>
              </div>
              {sup.contact && (
                <div className={`${styles.metaItem} ${styles.metaItemWide}`}>
                  <dt className={styles.metaLabel}>Contact</dt>
                  <dd className={styles.metaValue}>{sup.contact}</dd>
                </div>
              )}
              {sup.gstin && (
                <div className={`${styles.metaItem} ${styles.metaItemWide}`}>
                  <dt className={styles.metaLabel}>GSTIN</dt>
                  <dd className={`${styles.metaValue} ${styles.mono}`}>{sup.gstin}</dd>
                </div>
              )}
            </dl>
          </div>
          <div className={styles.infoCard}>
            <p className={styles.infoCardTitle}>Receipt Details</p>
            <dl className={styles.metaList}>
              <div className={styles.metaItem}>
                <dt className={styles.metaLabel}>Purchase Order</dt>
                <dd className={`${styles.metaValue} ${styles.mono}`}>{po?.number ?? "—"}</dd>
              </div>
              <div className={styles.metaItem}>
                <dt className={styles.metaLabel}>Received By</dt>
                <dd className={styles.metaValue}>{nameIn(masters.employees, doc.receivedById)}</dd>
              </div>
              {doc.attachment && (
                <div className={`${styles.metaItem} ${styles.metaItemWide}`}>
                  <dt className={styles.metaLabel}>Challan / LR Ref.</dt>
                  <dd className={styles.metaValue}>{doc.attachment}</dd>
                </div>
              )}
            </dl>
          </div>
        </section>
        <section className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th className={styles.alignCenter} style={{ width: "30px" }}>#</th>
                <th>Material</th>
                <th className={styles.alignRight}>Received</th>
                <th className={styles.alignRight}>Accepted</th>
                <th className={styles.alignRight}>Rejected</th>
                <th>Location</th>
                <th>Batch</th>
              </tr>
            </thead>
            <tbody>
              {doc.lines.map((l, i) => (
                <tr key={l.id}>
                  <td className={styles.alignCenter}>{i + 1}</td>
                  <td>
                    <span className={styles.itemName}>{l.materialName}</span>
                    <span className={`${styles.itemSub} ${styles.mono}`}>{l.materialCode}</span>
                  </td>
                  <td className={styles.alignRight}>{num(l.received)} {l.unit}</td>
                  <td className={styles.alignRight}><strong>{num(l.accepted)}</strong></td>
                  <td className={styles.alignRight}>{num(l.rejected)}</td>
                  <td>{placeName(masters, l.warehouseId, l.locationId)}</td>
                  <td className={styles.mono}>{l.batchNumber || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        {doc.notes && (
          <div className={styles.remarksBox}>
            <p className={styles.remarksTitle}>Notes</p>
            <p className={styles.remarksText}>{doc.notes}</p>
          </div>
        )}
      </PrintDocumentShell>
    );
  }

  const doc = data.returns.find((x) => x.id === id);
  if (!doc) return <NotFound back={back} label="Back to returns" />;
  const sup = supplierInfo(doc.supplierId);
  return (
    <PrintDocumentShell
      company={company}
      eyebrow="Purchase Return"
      title="Return Note"
      documentNumber={doc.number}
      dateLabel="Return Date"
      date={doc.date}
      status={doc.status}
      onBack={() => router.push(`${back}/view?id=${doc.id}`)}
      backLabel={`Back to ${doc.number}`}
      footerNote="Please acknowledge receipt of returned material and issue the credit note."
      signatures={[{ role: "Prepared By" }, { role: "Authorised Signatory" }]}
    >
      <section className={styles.infoGrid}>
        <div className={styles.infoCard}>
          <p className={styles.infoCardTitle}>Supplier</p>
          <dl className={styles.metaList}>
            <div className={`${styles.metaItem} ${styles.metaItemWide}`}>
              <dt className={styles.metaLabel}>Name</dt>
              <dd className={styles.metaValue} style={{ fontWeight: 700 }}>{sup.name}</dd>
            </div>
            {sup.contact && (
              <div className={`${styles.metaItem} ${styles.metaItemWide}`}>
                <dt className={styles.metaLabel}>Contact</dt>
                <dd className={styles.metaValue}>{sup.contact}</dd>
              </div>
            )}
          </dl>
        </div>
        <div className={styles.infoCard}>
          <p className={styles.infoCardTitle}>Return Reference</p>
          <dl className={styles.metaList}>
            <div className={styles.metaItem}>
              <dt className={styles.metaLabel}>Original GRN</dt>
              <dd className={`${styles.metaValue} ${styles.mono}`}>{data.receipts.find((g) => g.id === doc.grnId)?.number ?? "—"}</dd>
            </div>
            <div className={styles.metaItem}>
              <dt className={styles.metaLabel}>Reason</dt>
              <dd className={styles.metaValue}>{doc.reason}</dd>
            </div>
            <div className={`${styles.metaItem} ${styles.metaItemWide}`}>
              <dt className={styles.metaLabel}>Returned From</dt>
              <dd className={styles.metaValue}>{placeName(masters, doc.warehouseId, doc.locationId)}</dd>
            </div>
          </dl>
        </div>
      </section>
      <section className={styles.tableWrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th className={styles.alignCenter} style={{ width: "30px" }}>#</th>
              <th>Code</th>
              <th>Material</th>
              <th className={styles.alignRight}>Return Quantity</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className={styles.alignCenter}>1</td>
              <td className={styles.mono}>{doc.materialCode}</td>
              <td className={styles.itemName}>{doc.materialName}</td>
              <td className={styles.alignRight}>
                <strong>{num(doc.quantity)} {doc.unit}</strong>
              </td>
            </tr>
          </tbody>
        </table>
      </section>
      {doc.remarks && (
        <div className={styles.remarksBox}>
          <p className={styles.remarksTitle}>Remarks</p>
          <p className={styles.remarksText}>{doc.remarks}</p>
        </div>
      )}
    </PrintDocumentShell>
  );
}

export const PrintDocument = ({ kind }: { kind: PrintKind }) => <ErpGate>{(erp) => <Sheet erp={erp} kind={kind} />}</ErpGate>;
