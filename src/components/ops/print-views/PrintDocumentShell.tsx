"use client";

import { ArrowLeft, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import styles from "./print-views.module.css";
import type { CompanyDocumentDetails, PrintSignatureField } from "./types";

const moneyFormatter = new Intl.NumberFormat("en-IN", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const qtyFormatter = new Intl.NumberFormat("en-IN", {
  maximumFractionDigits: 3,
});

/** Formats exact currency amounts (e.g. ₹1,25,400.00) safely. */
export function formatPrintCurrency(value: number): string {
  return `₹${moneyFormatter.format(Number.isFinite(value) ? value : 0)}`;
}

/** Formats quantities up to 3 decimal places cleanly. */
export function formatPrintQty(value: number): string {
  return qtyFormatter.format(Number.isFinite(value) ? value : 0);
}

/** Formats `YYYY-MM-DD` business dates using the project formatter, guarding invalid/empty values. */
export function formatPrintDate(date?: string): string {
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return "—";
  try {
    return formatDate(date);
  } catch {
    return date;
  }
}

function DefaultDoorMark() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <rect x="4" y="3" width="16" height="18" rx="0.5" />
      <path d="M8 3v18M12 12h.01" strokeLinecap="round" />
    </svg>
  );
}

export interface PrintDocumentShellProps {
  company: CompanyDocumentDetails;
  eyebrow: string;
  title: string;
  documentNumber: string;
  dateLabel?: string;
  date?: string;
  status?: string;
  /** Optional restrained disclaimer/notice displayed below the document header. */
  notice?: React.ReactNode;
  signatures: readonly PrintSignatureField[];
  /** Optional footer note rendered centered beneath the ruled bill frame. */
  footerNote?: string;
  /** Optional custom back action shown only in the on-screen preview toolbar. */
  onBack?: () => void;
  backLabel?: string;
  /** Set false to hide the preview toolbar when embedding inside another print layout. */
  showToolbar?: boolean;
  /** Optional custom print handler; defaults to `window.print()`. */
  onPrint?: () => void;
  className?: string;
  children: React.ReactNode;
}

/** Shared pure monochrome ruled A4 commercial document frame used across the entire ERP. */
export function PrintDocumentShell({
  company,
  eyebrow,
  title,
  documentNumber,
  dateLabel = "Date",
  date,
  status,
  notice,
  signatures,
  footerNote,
  onBack,
  backLabel = "Back",
  showToolbar = true,
  onPrint,
  className,
  children,
}: PrintDocumentShellProps) {
  const contactLine = [company.phone, company.email].filter(Boolean).join(" · ");
  const addressLine = [company.address, company.state].filter(Boolean).join(", ");

  return (
    <div className={cn(styles.wrapper, className)}>
      {showToolbar && (
        <div className={cn(styles.toolbar, styles.noPrint, "print:hidden")}>
          <div className={styles.toolbarLeft}>
            {onBack && (
              <Button variant="outline" size="sm" onClick={onBack}>
                <ArrowLeft className="size-3.5" /> {backLabel}
              </Button>
            )}
            <span className="hidden rounded border border-line bg-canvas px-2 py-0.5 font-mono text-xs font-semibold text-charcoal sm:inline">
              {documentNumber}
            </span>
          </div>
          <div className={styles.toolbarRight}>
            <p className={styles.toolbarHint}>
              Choose &ldquo;Save as PDF&rdquo; in print dialog to download.
            </p>
            <Button onClick={() => (onPrint ? onPrint() : window.print())} size="sm" className="gap-1.5">
              <Printer className="size-4" /> Print / Save PDF
            </Button>
          </div>
        </div>
      )}

      <div className={styles.previewScroll}>
        <article className={styles.sheet} aria-label={`${title} ${documentNumber}`}>
          {/* Top Document Title Bar (identical to Billing Tax Invoice) */}
          <div className={styles.titleBar}>
            <h1 className={styles.docTitle}>{title}</h1>
            <div className={styles.titleMeta}>
              {status && <span className={styles.statusStamp}>{status.replaceAll("_", " ")}</span>}
              <span className={styles.docEyebrow}>{eyebrow}</span>
            </div>
          </div>

          {/* Single Continuous Ruled Border Frame — Zero Blue Boxes, Zero Rounded Cards */}
          <div className={styles.frame}>
            {notice && <div className={styles.noticeBar}>{notice}</div>}

            <header className={styles.header}>
              <div className={styles.brandBlock}>
                <div className={styles.logoBox}>
                  {company.logoUrl ? (
                    // Native img keeps print rendering deterministic without Next optimizer constraints.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={company.logoUrl} alt={`${company.name} logo`} className={styles.logoImg} />
                  ) : (
                    <DefaultDoorMark />
                  )}
                </div>
                <div className="min-w-0">
                  <p className={styles.companyName}>{company.name}</p>
                  <p className={styles.companyTagline}>Steel Doors &amp; Rolling Shutters Manufacturer</p>
                  {addressLine && <p className={styles.companyMeta}>{addressLine}</p>}
                  {contactLine && <p className={styles.companyMeta}>{contactLine}</p>}
                  {company.gstin && <p className={styles.companyGstin}>GSTIN/UIN: {company.gstin}</p>}
                </div>
              </div>

              <div className={styles.docMetaWrap}>
                <table className={styles.docMetaTable}>
                  <tbody>
                    <tr>
                      <th>Document No.</th>
                      <td className={styles.docMetaNum}>{documentNumber}</td>
                    </tr>
                    {date && (
                      <tr>
                        <th>{dateLabel}</th>
                        <td>{formatPrintDate(date)}</td>
                      </tr>
                    )}
                    {status && (
                      <tr>
                        <th>Status</th>
                        <td style={{ textTransform: "capitalize" }}>{status.replaceAll("_", " ")}</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </header>

            <div className={styles.body}>{children}</div>

            <footer className={styles.footerArea}>
              <div
                className={styles.signatureGrid}
                style={{ gridTemplateColumns: `repeat(${Math.min(Math.max(signatures.length, 1), 4)}, minmax(0, 1fr))` }}
              >
                {signatures.map((sig, i) => (
                  <div
                    key={sig.role}
                    className={cn(
                      styles.signatureBox,
                      i === signatures.length - 1 && signatures.length > 1 && styles.signatureBoxLast,
                    )}
                  >
                    {sig.subtitle ? (
                      <p className={styles.signatureHeading}>{sig.subtitle}</p>
                    ) : (
                      <p className={styles.signatureRoleTop}>{sig.role}</p>
                    )}
                    <div className={styles.signatureSpace} />
                    <div className={styles.signatureLine}>
                      {sig.subtitle ? (
                        <span className={styles.signatureLabel}>{sig.role}</span>
                      ) : (
                        <>
                          <span className={styles.signatureName}>{sig.name || ""}</span>
                          <span className={styles.signatureLabel}>{sig.role}</span>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </footer>
          </div>

          <p className={styles.sheetFooter}>
            {footerNote || `This is a computer-generated ${title.toLowerCase()}.`}
          </p>
        </article>
      </div>
    </div>
  );
}
