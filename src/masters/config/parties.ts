import { Building2, Handshake } from "lucide-react";
import type { AnyRecord, CustomerAddress, CustomerMaster } from "@/types/masters";
import {
  categoryFilter,
  codeColumn,
  codeField,
  countSummary,
  distinct,
  fieldFilter,
  nameColumn,
  nameField,
  nameOf,
  PAYMENT_TERMS,
  STATES,
  statusField,
  statusFilter,
  textColumn,
} from "./shared";
import type { FieldDef, ModuleDef } from "./types";

const SUPPLIER_TYPES = ["Manufacturer", "Distributor", "Trader", "Service Provider"];
export const CUSTOMER_TYPES = [
  "Individual",
  "Company",
  "Contractor",
  "Builder",
  "Dealer",
  "Government / Institutional",
  "Project Customer",
];
export const ADDRESS_KINDS = ["Billing", "Delivery", "Project Site"];

const phone = (key: string, label: string, required = false): FieldDef => ({
  key,
  label,
  type: "text",
  format: "phone",
  required,
});

const gstin: FieldDef = { key: "gstin", label: "GSTIN", type: "text", format: "gstin", placeholder: "27ABCDE1234F1Z5" };
const pan: FieldDef = { key: "pan", label: "PAN", type: "text", format: "pan", placeholder: "Optional" };
const terms: FieldDef = { key: "paymentTerms", label: "Payment Terms", type: "select", options: PAYMENT_TERMS };
const creditDays: FieldDef = { key: "creditDays", label: "Credit Period (days)", type: "number", min: 0, max: 365, integer: true };

export const supplierModule: ModuleDef = {
  key: "suppliers",
  slug: "suppliers",
  title: "Supplier Master",
  singular: "Supplier",
  description: "Vendors of steel, sections, hardware and consumables.",
  icon: Handshake,
  codePrefix: "SUP",
  codeLabel: "Supplier Code",
  nameLabel: "Supplier Name",
  defaults: () => ({ country: "India", state: "Maharashtra", supplierType: "Distributor", taxRegistration: "Regular" }),
  sections: [
    {
      title: "Company information",
      fields: [
        codeField("Supplier Code"),
        nameField("Supplier Name"),
        { key: "supplierType", label: "Supplier Type", type: "select", options: SUPPLIER_TYPES, required: true },
        { key: "contactPerson", label: "Contact Person", type: "text", required: true },
        { key: "email", label: "Email", type: "text", format: "email" },
        phone("mobile", "Mobile Number", true),
        phone("alternateNumber", "Alternate Number"),
        { key: "website", label: "Website", type: "text", format: "url" },
        statusField(),
      ],
    },
    {
      title: "Address",
      fields: [
        { key: "address1", label: "Address Line 1", type: "text", wide: true },
        { key: "address2", label: "Address Line 2", type: "text", wide: true },
        { key: "city", label: "City", type: "text", required: true },
        { key: "state", label: "State", type: "select", options: STATES },
        { key: "pin", label: "PIN Code", type: "text", format: "pin" },
        { key: "country", label: "Country", type: "text" },
      ],
    },
    {
      title: "Tax information",
      fields: [gstin, pan, { key: "taxRegistration", label: "Tax Registration Type", type: "select", options: ["Regular", "Composition", "Unregistered"] }],
    },
    {
      title: "Business information",
      fields: [
        { key: "categoryId", label: "Supplier Category", type: "ref", ref: { master: "categories", categoryType: "supplier" }, required: true },
        terms,
        creditDays,
        { key: "openingBalance", label: "Opening Balance (₹)", type: "number", min: 0, hint: "Reference only. No accounting entries are made." },
        { key: "materialIds", label: "Supplied Materials", type: "multiref", ref: { master: "materials" }, wide: true },
        { key: "notes", label: "Notes", type: "textarea", wide: true },
      ],
    },
  ],
  columns: [
    codeColumn("Supplier Code"),
    nameColumn("Supplier Name"),
    textColumn("contactPerson", "Contact Person"),
    textColumn("mobile", "Phone"),
    textColumn("city", "City"),
    { ...textColumn("gstin", "GSTIN"), mono: true },
    { key: "category", label: "Supplier Category", value: (record, data) => nameOf(data, "categories", record.categoryId) },
  ],
  filters: [categoryFilter("supplier"), fieldFilter("supplierType", "Type", SUPPLIER_TYPES), statusFilter()],
  summary: (data) => [
    ...countSummary("Suppliers", data.suppliers),
    { label: "Materials Covered", value: distinct(data.suppliers.flatMap((item) => item.materialIds ?? [])) },
  ],
};

const addressesOf = (record: AnyRecord) => (record as unknown as CustomerMaster).addresses ?? [];
export const billingAddress = (record: AnyRecord): CustomerAddress | undefined =>
  addressesOf(record).find((address) => address.isDefaultBilling);

export const customerModule: ModuleDef = {
  key: "customers",
  slug: "customers",
  title: "Customer Master",
  singular: "Customer",
  description: "Industrial, trade and project customers with their delivery sites.",
  icon: Building2,
  codePrefix: "CUS",
  codeLabel: "Customer Code",
  nameLabel: "Customer Name",
  defaults: () => ({ customerType: "Company" }),
  searchText: (record) => addressesOf(record).map((address) => `${address.label} ${address.city}`).join(" "),
  sections: [
    {
      title: "Basic information",
      fields: [
        codeField("Customer Code"),
        nameField("Customer Name"),
        { key: "customerType", label: "Customer Type", type: "select", options: CUSTOMER_TYPES, required: true },
        { key: "categoryId", label: "Customer Category", type: "ref", ref: { master: "categories", categoryType: "customer" } },
        { key: "contactPerson", label: "Contact Person", type: "text", required: true },
        { key: "email", label: "Email", type: "text", format: "email" },
        phone("mobile", "Mobile", true),
        phone("alternateContact", "Alternate Contact"),
        gstin,
        pan,
      ],
    },
    {
      title: "Addresses and delivery sites",
      description: "Add every billing address, delivery location and project site. Mark one default for billing and one for shipping.",
      fields: [{ key: "addresses", label: "Addresses", type: "addresses", wide: true, required: true }],
    },
    {
      title: "Business information",
      fields: [terms, creditDays, statusField(), { key: "notes", label: "Customer Notes", type: "textarea", wide: true }],
    },
  ],
  columns: [
    codeColumn("Customer Code"),
    nameColumn("Customer Name"),
    textColumn("customerType", "Customer Type"),
    textColumn("contactPerson", "Contact Person"),
    textColumn("mobile", "Phone"),
    { key: "city", label: "City", value: (record) => billingAddress(record)?.city ?? "—" },
    { ...textColumn("gstin", "GSTIN"), mono: true },
  ],
  filters: [fieldFilter("customerType", "Type", CUSTOMER_TYPES), statusFilter()],
  summary: (data) => [
    ...countSummary("Customers", data.customers),
    {
      label: "Delivery Sites",
      value: data.customers.reduce((sum, item) => sum + item.addresses.filter((address) => address.kind !== "Billing").length, 0),
    },
  ],
};
