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
    <svg viewBox="0 0 32 32" width="32" height="32" aria-hidden="true">
      <rect width="32" height="32" rx="6" fill="#1d2934" />
      <path d="M9 26V7a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v19" fill="none" stroke="#ffffff" strokeWidth="2" />
      <path d="M13 10h6v6h-6z" fill="none" stroke="#e2a77c" strokeWidth="1.5" />
      <circle cx="19.5" cy="19.5" r="1.4" fill="#e2a77c" />
      <path d="M6 26h20" stroke="#ffffff" strokeWidth="2" />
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
  /** Optional left-side footer note (e.g., internal reference label). */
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

/** Shared A4 portrait document frame providing consistent industrial ERP print styling. */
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
                <ArrowLeft /> {backLabel}
              </Button>
            )}
            <span className="hidden rounded-md border border-line bg-white px-2.5 py-1 font-mono text-xs font-semibold text-charcoal sm:inline-flex">
              {documentNumber}
            </span>
          </div>
          <div className={styles.toolbarRight}>
            <p className={styles.toolbarHint}>
              To download a PDF, choose &ldquo;Save as PDF&rdquo; in the print dialog.
            </p>
            <Button onClick={() => (onPrint ? onPrint() : window.print())}>
              <Printer /> Print / Save as PDF
            </Button>
          </div>
        </div>
      )}

      <div className={styles.previewScroll}>
        <article className={styles.sheet} aria-label={`${title} ${documentNumber}`}>
          <span aria-hidden="true" className={styles.accentRule} />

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
                {addressLine && <p className={styles.companyMeta}>{addressLine}</p>}
                {contactLine && <p className={styles.companyMeta}>{contactLine}</p>}
                {company.gstin && <p className={styles.companyGstin}>GSTIN: {company.gstin}</p>}
              </div>
            </div>

            <div className={styles.docBlock}>
              <p className={styles.docEyebrow}>{eyebrow}</p>
              <h1 className={styles.docTitle}>{title}</h1>
              <p className={styles.docNumber}>{documentNumber}</p>
              {date && (
                <p className={styles.docDate}>
                  {dateLabel}: {formatPrintDate(date)}
                </p>
              )}
              {status && <span className={styles.statusPill}>{status.replaceAll("_", " ")}</span>}
            </div>
          </header>

          {notice && <div className={styles.noticeBar}>{notice}</div>}

          {children}

          <footer className={styles.footerArea}>
            <div
              className={styles.signatureGrid}
              style={{ gridTemplateColumns: `repeat(${Math.min(Math.max(signatures.length, 1), 4)}, minmax(0, 1fr))` }}
            >
              {signatures.map((sig) => (
                <div key={sig.role} className={styles.signatureBox}>
                  <div className={styles.signatureLine}>
                    <p className={styles.signatureRole}>{sig.role}</p>
                    {sig.name && <p className={styles.signatureName}>{sig.name}</p>}
                    {sig.subtitle && <p className={styles.signatureName}>{sig.subtitle}</p>}
                  </div>
                </div>
              ))}
            </div>

            <div className={styles.sheetFooter}>
              <span>{footerNote || `${company.name} · ${title}`}</span>
              <span className={styles.mono}>{documentNumber}</span>
            </div>
          </footer>
        </article>
      </div>
    </div>
  );
}
