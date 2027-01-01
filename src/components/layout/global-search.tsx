"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { Search } from "lucide-react";
import { usePermissions } from "@/auth/use-permissions";
import { useMasters } from "@/masters/store";
import { useOperations } from "@/operations/store";
import { allNavItems } from "@/lib/navigation";
import { cn } from "@/lib/utils";

interface Result {
  group: string;
  label: string;
  hint: string;
  href: string;
}

const PER_GROUP = 5;

/** Pages, masters and transactions, found by name or number. */
export function GlobalSearch() {
  const router = useRouter();
  const { canAccessPath } = usePermissions();
  const masters = useMasters();
  const operations = useOperations();
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [highlighted, setHighlighted] = useState(0);

  const term = query.trim().toLowerCase();
  const records: Result[] = [];
  if (term && masters.status === "ready") {
    for (const m of masters.data.materials) records.push({ group: "Materials", label: m.name, hint: m.code, href: `/inventory/stock/view?id=${m.id}` });
    for (const s of masters.data.suppliers) records.push({ group: "Suppliers", label: s.name, hint: s.code, href: `/masters/suppliers/record?id=${s.id}` });
  }
  if (term && masters.status === "ready") {
    for (const c of masters.data.customers) records.push({ group: "Customers", label: c.name, hint: c.code, href: `/masters/customers/record?id=${c.id}` });
  }
  if (term && operations.status === "ready") {
    const data = operations.data;
    for (const d of data.dispatches) records.push({ group: "Dispatches", label: d.challanNumber ? `${d.number} · ${d.challanNumber}` : d.number, hint: d.customerName, href: `/dispatch/view?id=${d.id}` });
    for (const i of data.salesInvoices) records.push({ group: "Sales invoices", label: i.invoiceNumber || i.number, hint: i.customerName, href: `/billing/invoices/view?id=${i.id}` });
    for (const p of data.payments) records.push({ group: "Receipts", label: p.number, hint: p.customerName, href: `/billing/receipts/print?id=${p.id}` });
    for (const e of data.enquiries) records.push({ group: "Enquiries", label: e.number, hint: e.customerName, href: `/sales/enquiries?id=${e.id}` });
    for (const q of data.quotations) records.push({ group: "Quotations", label: q.number, hint: q.customerName, href: `/sales/quotations/view?id=${q.id}` });
    for (const o of data.salesOrders) records.push({ group: "Sales orders", label: o.number, hint: o.customerName, href: `/sales/orders/view?id=${o.id}` });
    for (const i of data.inspections) records.push({ group: "Inspections", label: i.number, hint: [i.receiptNumber, i.workOrderNumber].filter(Boolean).join(" · "), href: `/manufacturing/work-orders/view?id=${i.workOrderId}&tab=quality` });
    for (const w of data.workOrders) records.push({ group: "Work orders", label: w.number, hint: w.productName, href: `/manufacturing/work-orders/view?id=${w.id}` });
    for (const o of data.orders) records.push({ group: "Purchases", label: o.number, hint: o.supplierName, href: `/purchase/orders/view?id=${o.id}` });
    for (const g of data.receipts) records.push({ group: "Goods receipts", label: g.number, hint: g.supplierName, href: `/purchase/receipts/view?id=${g.id}` });
    for (const i of data.invoices) records.push({ group: "Supplier invoices", label: i.supplierInvoiceNumber, hint: `${i.number} · ${i.supplierName}`, href: `/purchase/invoices/view?id=${i.id}` });
    for (const a of data.adjustments) records.push({ group: "Stock references", label: a.number, hint: a.materialName, href: `/inventory/adjustments/view?id=${a.id}` });
    for (const t of data.transfers) records.push({ group: "Stock references", label: t.number, hint: "Stock transfer", href: `/inventory/transfers/view?id=${t.id}` });
    for (const r of data.returns) records.push({ group: "Stock references", label: r.number, hint: `Return · ${r.materialName}`, href: `/purchase/returns/view?id=${r.id}` });
  }

  const pages: Result[] = allNavItems
    .filter((item) => !term || item.label.toLowerCase().includes(term))
    .map((item) => ({ group: "Pages", label: item.label, hint: "", href: item.href }));
  const counts: Record<string, number> = {};
  // Results the role cannot open are not offered, and their names are not shown.
  const matches = [...records.filter((r) => `${r.label} ${r.hint}`.toLowerCase().includes(term)), ...pages]
    .filter((r) => canAccessPath(r.href.split("?")[0]))
    .filter((r) => !term || (counts[r.group] = (counts[r.group] ?? 0) + 1) <= PER_GROUP);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const go = (result: Result) => {
    setOpen(false);
    setQuery("");
    inputRef.current?.blur();
    router.push(result.href);
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "Escape") {
      setOpen(false);
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      const step = event.key === "ArrowDown" ? 1 : -1;
      setHighlighted((index) => (matches.length ? (index + step + matches.length) % matches.length : 0));
    } else if (event.key === "Enter" && open && matches[highlighted]) {
      go(matches[highlighted]);
    }
  };

  return (
    <div className="relative hidden w-full max-w-xs md:block">
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-steel" />
      <input
        ref={inputRef}
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setHighlighted(0);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open && matches[highlighted] ? `${listId}-${highlighted}` : undefined}
        aria-label="Search"
        placeholder="Search…  (Ctrl K)"
        className="h-9 w-full rounded-lg border border-line bg-canvas pl-9 pr-3 text-sm placeholder:text-steel focus:border-steel focus:bg-white"
      />
      {open && (
        <ul id={listId} role="listbox" className="absolute right-0 top-11 z-30 max-h-96 w-full min-w-80 overflow-y-auto rounded-lg border border-line bg-white p-1 shadow-lg">
          {matches.map((item, index) => (
            <li key={`${item.group}:${item.href}`} role="presentation">
              {matches[index - 1]?.group !== item.group && <p className="eyebrow px-2.5 pb-1 pt-2 text-muted">{item.group}</p>}
              <div
                id={`${listId}-${index}`}
                role="option"
                aria-selected={index === highlighted}
                // Keep input focus so the click lands before blur closes the list.
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => go(item)}
                onMouseEnter={() => setHighlighted(index)}
                className={cn("flex cursor-pointer items-baseline gap-3 rounded-md px-2.5 py-1.5 text-sm", index === highlighted && "bg-canvas")}
              >
                <span className="min-w-0 flex-1 truncate">{item.label}</span>
                <span className="max-w-40 truncate text-[11px] text-steel">{item.hint}</span>
              </div>
            </li>
          ))}
          {matches.length === 0 && <li className="px-2.5 py-2 text-sm text-steel">Nothing found.</li>}
        </ul>
      )}
    </div>
  );
}