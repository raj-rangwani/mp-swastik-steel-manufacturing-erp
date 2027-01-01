"use client";

/* Pieces shared by the sales screens. */
import { useId, useState } from "react";
import { Check, ChevronsUpDown, ClipboardList, FileText, Handshake, LayoutDashboard, MapPinPlus, MessageSquare, UserPlus } from "lucide-react";
import { PageHeader } from "@/components/masters/page-header";
import { blankAddress } from "@/components/masters/editors";
import { Field, FormGrid, rupees, SelectField, TextField } from "@/components/ops/kit";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { CUSTOMER_TYPES } from "@/masters/config/parties";
import { STATES, toOptions } from "@/masters/config/shared";
import { nextCode } from "@/masters/service";
import { save } from "@/masters/store";
import { toBusinessDate } from "@/lib/date";
import { cn } from "@/lib/utils";
import { salesTotals } from "@/operations/fulfilment";
import { addressesFor, addressText } from "@/operations/sales";
import type { CustomerAddress, CustomerMaster, MasterData } from "@/types/masters";
import type { SalesSpecs } from "@/types/sales";

export const BASE = "/sales";
export const paths = {
  enquiry: (id: string) => `${BASE}/enquiries?id=${id}`,
  newEnquiry: `${BASE}/enquiries?new=1`,
  quotation: (id: string) => `${BASE}/quotations/view?id=${id}`,
  newQuotation: (enquiryId?: string) => `${BASE}/quotations/edit${enquiryId ? `?enquiry=${enquiryId}` : ""}`,
  editQuotation: (id: string) => `${BASE}/quotations/edit?id=${id}`,
  order: (id: string) => `${BASE}/orders/view?id=${id}`,
  newOrder: `${BASE}/orders/edit`,
  editOrder: (id: string) => `${BASE}/orders/edit?id=${id}`,
  print: (type: "quotation" | "order", id: string) => `${BASE}/print?type=${type}&id=${id}`,
};

export const todayDate = () => toBusinessDate(new Date());

export const specText = (specs: SalesSpecs) =>
  [
    specs.width && specs.height ? `${specs.width} × ${specs.height} mm` : specs.width ? `${specs.width} mm wide` : specs.height ? `${specs.height} mm high` : null,
    specs.thickness ? `${specs.thickness} mm thick` : null,
    specs.material,
    specs.fireRating && `Fire ${specs.fireRating}`,
    specs.finish,
    specs.hardware && `Hardware: ${specs.hardware}`,
    specs.other,
  ]
    .filter(Boolean)
    .join(" · ");

/* ====================== Workspace header ====================== */

const TABS = [
  { id: "overview", label: "Overview", href: BASE, icon: LayoutDashboard },
  { id: "enquiries", label: "Enquiries", href: `${BASE}/enquiries`, icon: MessageSquare },
  { id: "quotations", label: "Quotations", href: `${BASE}/quotations`, icon: FileText },
  { id: "orders", label: "Sales Orders", href: `${BASE}/orders`, icon: ClipboardList },
] as const;

export type SalesTab = (typeof TABS)[number]["id"];

export function SalesHeader({ tab, description, actions }: { tab: SalesTab; description: string; actions?: React.ReactNode }) {
  return (
    <PageHeader
      icon={Handshake}
      eyebrow="Sales & Orders"
      title={TABS.find((t) => t.id === tab)!.label}
      description={description}
      actions={actions}
    />
  );
}

/* ====================== Searchable selector ====================== */

export function Combobox({
  id,
  label,
  value,
  onChange,
  options,
  placeholder = "Search and select…",
  disabled,
}: {
  id?: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string; hint?: string }[];
  placeholder?: string;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const listId = useId();
  const selected = options.find((o) => o.value === value);
  const term = query.trim().toLowerCase();
  const shown = options.filter((o) => `${o.label} ${o.hint ?? ""}`.toLowerCase().includes(term));
  const pick = (next: string) => {
    onChange(next);
    setOpen(false);
  };
  return (
    <Popover
      modal
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setQuery("");
        setActive(0);
      }}
    >
      <PopoverTrigger
        id={id}
        aria-label={label}
        disabled={disabled}
        className="flex h-9 w-full items-center gap-2 rounded-lg border border-line bg-white px-3 text-left text-sm font-medium shadow-card transition-colors hover:border-steel/40 disabled:cursor-not-allowed disabled:bg-canvas disabled:text-muted"
      >
        <span className={cn("min-w-0 flex-1 truncate", !selected && "font-normal text-muted")}>{selected?.label ?? placeholder}</span>
        <ChevronsUpDown className="size-4 shrink-0 text-muted" />
      </PopoverTrigger>
      <PopoverContent align="start" className="z-60 w-(--radix-popover-trigger-width) min-w-72 p-1.5">
        <Input
          autoFocus
          aria-label={`Search ${label}`}
          aria-controls={listId}
          className="h-8"
          placeholder="Type to search…"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setActive(0);
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              setActive((i) => Math.min(Math.max(i + (event.key === "ArrowDown" ? 1 : -1), 0), shown.length - 1));
            } else if (event.key === "Enter" && shown[active]) {
              event.preventDefault();
              pick(shown[active].value);
            }
          }}
        />
        <ul id={listId} role="listbox" aria-label={label} className="mt-1 max-h-64 overflow-y-auto">
          {shown.map((o, i) => (
            <li
              key={o.value}
              role="option"
              aria-selected={o.value === value}
              onClick={() => pick(o.value)}
              onMouseEnter={() => setActive(i)}
              className={cn("flex cursor-pointer items-center justify-between gap-3 rounded-lg px-2.5 py-1.5 text-[13px]", i === active && "bg-canvas")}
            >
              <span className="min-w-0">
                <span className={cn("block truncate", o.value === value && "font-semibold")}>{o.label}</span>
                {o.hint && <span className="block truncate text-[11px] text-muted">{o.hint}</span>}
              </span>
              {o.value === value && <Check className="size-4 shrink-0 text-copper" />}
            </li>
          ))}
          {shown.length === 0 && <li className="px-2.5 py-3 text-center text-xs text-muted">Nothing matches.</li>}
        </ul>
      </PopoverContent>
    </Popover>
  );
}

/* ====================== Customer and delivery site ====================== */

export type PartyValue = { customerId: string; addressId: string };

const blankContact = { name: "", customerType: "Company", contactPerson: "", mobile: "", gstin: "" };
const blankPlace = { label: "", address: "", city: "", state: "Maharashtra", pin: "" };

/** Adds a customer, or a delivery site to one, through the Customer Master rules. */
function QuickCustomerDialog({
  masters,
  customer,
  onClose,
  onSaved,
}: {
  masters: MasterData;
  /** Set to add a site to this customer. */
  customer?: CustomerMaster;
  onClose: () => void;
  onSaved: (value: PartyValue) => void;
}) {
  const [contact, setContact] = useState(blankContact);
  const [place, setPlace] = useState({ ...blankPlace, label: customer ? "" : "Head Office" });
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const setC = (key: keyof typeof blankContact) => (value: string) => setContact((c) => ({ ...c, [key]: value }));
  const setP = (key: keyof typeof blankPlace) => (value: string) => setPlace((p) => ({ ...p, [key]: value }));

  const submit = async () => {
    setBusy(true);
    const address: CustomerAddress = {
      ...blankAddress(!customer),
      ...place,
      kind: customer ? "Project Site" : "Billing",
      isDefaultBilling: !customer,
      isDefaultShipping: !customer,
    };
    const values = customer
      ? { ...customer, addresses: [...customer.addresses, address] }
      : { code: nextCode(masters, "customers"), status: "active", ...contact, addresses: [address] };
    const result = await save("customers", values, customer?.id);
    setBusy(false);
    if (!result.ok) {
      const errors = "errors" in result ? Object.values(result.errors ?? {}) : [];
      setProblem(errors.length ? errors.join(" ") : result.message);
      return;
    }
    onSaved({ customerId: result.record.id, addressId: address.id });
    onClose();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto">
        <DialogTitle className="pr-6 text-base font-semibold">{customer ? `Add a delivery site for ${customer.name}` : "New customer"}</DialogTitle>
        <DialogDescription className="mt-1 text-[13px] text-muted">
          Saved to the Customer Master. What you have typed in the form behind stays as it is.
        </DialogDescription>
        <div className="mt-4 space-y-4">
          {!customer && (
            <FormGrid>
              <TextField label="Customer name" required value={contact.name} onChange={setC("name")} />
              <SelectField label="Customer type" required value={contact.customerType} onChange={setC("customerType")} options={toOptions(CUSTOMER_TYPES)} />
              <TextField label="Contact person" required value={contact.contactPerson} onChange={setC("contactPerson")} />
              <TextField label="Mobile" required value={contact.mobile} onChange={setC("mobile")} />
              <TextField label="GSTIN" value={contact.gstin} onChange={(v) => setC("gstin")(v.toUpperCase())} placeholder="Optional" />
            </FormGrid>
          )}
          <FormGrid>
            <TextField label="Site name" required value={place.label} onChange={setP("label")} placeholder="e.g. Plant 2" />
            <TextField label="Address" required wide value={place.address} onChange={setP("address")} />
            <TextField label="City" required value={place.city} onChange={setP("city")} />
            <SelectField label="State" value={place.state} onChange={setP("state")} options={toOptions(STATES)} />
            <TextField label="PIN code" value={place.pin} onChange={setP("pin")} />
          </FormGrid>
          {problem && (
            <p role="alert" className="rounded-lg border border-critical/40 bg-critical/10 px-3 py-2 text-[13px] text-critical-dark">
              {problem}
            </p>
          )}
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={busy} onClick={() => void submit()}>
            {customer ? "Add site" : "Add customer"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function PartyFields({
  masters,
  value,
  onChange,
  lockCustomer,
}: {
  masters: MasterData;
  value: PartyValue;
  onChange: (value: PartyValue) => void;
  lockCustomer?: boolean;
}) {
  const [adding, setAdding] = useState<"" | "customer" | "site">("");
  const customer = masters.customers.find((c) => c.id === value.customerId);
  const { list, billing, shipping } = addressesFor(masters, value.customerId);
  const site = list.find((a) => a.id === value.addressId) ?? shipping;
  return (
    <div className="space-y-3">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Customer" required>
          {(id) => (
            <div className="flex gap-1.5">
              <div className="min-w-0 flex-1">
                <Combobox
                  id={id}
                  label="Customer"
                  disabled={lockCustomer}
                  value={value.customerId}
                  onChange={(customerId) => onChange({ customerId, addressId: addressesFor(masters, customerId).shipping?.id ?? "" })}
                  options={masters.customers
                    .filter((c) => c.status === "active" || c.id === value.customerId)
                    .map((c) => ({ value: c.id, label: c.name, hint: `${c.code} · ${c.contactPerson} · ${c.mobile}` }))}
                />
              </div>
              {!lockCustomer && (
                <Button type="button" variant="outline" size="icon" aria-label="New customer" title="New customer" onClick={() => setAdding("customer")}>
                  <UserPlus />
                </Button>
              )}
            </div>
          )}
        </Field>
        <Field label="Delivery site">
          {(id) => (
            <div className="flex gap-1.5">
              <div className="min-w-0 flex-1">
                <Combobox
                  id={id}
                  label="Delivery site"
                  disabled={!customer}
                  placeholder={customer ? "Select a site" : "Choose the customer first"}
                  value={site?.id ?? ""}
                  onChange={(addressId) => onChange({ ...value, addressId })}
                  options={list.map((a) => ({ value: a.id, label: `${a.label} (${a.city})`, hint: addressText(a) }))}
                />
              </div>
              {customer && (
                <Button type="button" variant="outline" size="icon" aria-label="Add delivery site" title="Add delivery site" onClick={() => setAdding("site")}>
                  <MapPinPlus />
                </Button>
              )}
            </div>
          )}
        </Field>
      </div>
      {customer && (
        <dl className="grid gap-x-5 gap-y-2 rounded-xl bg-canvas px-3 py-2.5 text-[12.5px] sm:grid-cols-3">
          <div>
            <dt className="text-[10.5px] font-semibold uppercase tracking-wide text-muted">Contact</dt>
            <dd>
              {customer.contactPerson} · {customer.mobile}
              {customer.gstin && <span className="block font-mono text-[11px] text-steel">{customer.gstin}</span>}
            </dd>
          </div>
          <div>
            <dt className="text-[10.5px] font-semibold uppercase tracking-wide text-muted">Billing address</dt>
            <dd>{addressText(billing) || "—"}</dd>
          </div>
          <div>
            <dt className="text-[10.5px] font-semibold uppercase tracking-wide text-muted">Delivery address</dt>
            <dd>{addressText(site) || "—"}</dd>
          </div>
        </dl>
      )}
      {adding && (
        <QuickCustomerDialog
          masters={masters}
          customer={adding === "site" ? customer : undefined}
          onClose={() => setAdding("")}
          onSaved={onChange}
        />
      )}
    </div>
  );
}

/* ====================== Totals ====================== */

export function SalesTotals({ totals, className }: { totals: ReturnType<typeof salesTotals>; className?: string }) {
  const rows: [string, number, boolean?][] = [
    ["Subtotal", totals.subtotal],
    ["Discount", -totals.discount, totals.discount === 0],
    ["Taxable amount", totals.taxable],
    ["CGST", totals.cgst, totals.igst > 0],
    ["SGST", totals.sgst, totals.igst > 0],
    ["IGST", totals.igst, totals.igst === 0],
    ["Additional and delivery charges", totals.otherCharges, totals.otherCharges === 0],
  ];
  return (
    <dl className={cn("w-full max-w-xs space-y-1 text-[13px]", className)}>
      {rows
        .filter(([, , hidden]) => !hidden)
        .map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4">
            <dt className="text-muted">{label}</dt>
            <dd className="tabular-nums">{value < 0 ? `− ${rupees(-value)}` : rupees(value)}</dd>
          </div>
        ))}
      <div className="flex justify-between gap-4 border-t border-line pt-1.5 text-base font-semibold">
        <dt>Grand total</dt>
        <dd className="tabular-nums">{rupees(totals.grandTotal)}</dd>
      </div>
    </dl>
  );
}
