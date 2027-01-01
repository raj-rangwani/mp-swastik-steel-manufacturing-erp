import { Ruler, Tags } from "lucide-react";
import type { CategoryType } from "@/types/masters";
import {
  codeColumn,
  codeField,
  countSummary,
  distinct,
  fieldFilter,
  nameColumn,
  nameField,
  statusField,
  statusFilter,
  textColumn,
} from "./shared";
import type { ModuleDef } from "./types";

export const CATEGORY_TYPES: { value: CategoryType; label: string }[] = [
  { value: "product", label: "Product" },
  { value: "material", label: "Raw Material" },
  { value: "component", label: "Component" },
  { value: "supplier", label: "Supplier" },
  { value: "customer", label: "Customer" },
  { value: "machine", label: "Machine" },
  { value: "department", label: "Department" },
  { value: "work_centre", label: "Work Centre" },
];

export const SPEC_PROFILES = [
  { value: "door", label: "Door" },
  { value: "fire_door", label: "Fire rated door" },
  { value: "shutter", label: "Rolling shutter" },
  { value: "fire_shutter", label: "Fire rated shutter" },
];

const typeLabel = (value: unknown) => CATEGORY_TYPES.find((type) => type.value === value)?.label ?? "—";
const UNIT_CATEGORIES = ["Weight", "Length", "Area", "Volume", "Quantity", "Other"];

export const categoryModule: ModuleDef = {
  key: "categories",
  slug: "categories",
  title: "Category Master",
  singular: "Category",
  description: "Shared categories, departments and work centres used by the other masters.",
  icon: Tags,
  codePrefix: "CAT",
  codeLabel: "Category Code",
  nameLabel: "Category Name",
  deletable: true,
  defaults: () => ({ categoryType: "product" }),
  sections: [
    {
      title: "Category details",
      fields: [
        codeField("Category Code"),
        nameField("Category Name"),
        { key: "categoryType", label: "Category Type", type: "select", options: CATEGORY_TYPES, required: true, lockedOnEdit: true },
        { key: "specProfile", label: "Specification Set", type: "select", options: SPEC_PROFILES, required: true, visible: (values) => values.categoryType === "product", hint: "Technical fields shown for products in this category." },
        statusField(),
        { key: "description", label: "Description", type: "textarea", wide: true },
      ],
    },
  ],
  columns: [
    codeColumn("Category Code"),
    nameColumn("Category Name"),
    { key: "categoryType", label: "Category Type", value: (record) => typeLabel(record.categoryType) },
    textColumn("description", "Description"),
  ],
  filters: [
    {
      key: "categoryType",
      label: "Category Type",
      value: (record) => String(record.categoryType),
      options: () => CATEGORY_TYPES,
    },
    statusFilter(),
  ],
  summary: (data) => [
    ...countSummary("Categories", data.categories),
    { label: "Category Types", value: distinct(data.categories.map((item) => item.categoryType)) },
  ],
};

export const unitModule: ModuleDef = {
  key: "units",
  slug: "units",
  title: "Unit of Measurement",
  singular: "Unit",
  description: "Units referenced by products and materials. Conversions are set per material.",
  icon: Ruler,
  codePrefix: "UOM",
  codeLabel: "Unit Code",
  nameLabel: "Unit Name",
  deletable: true,
  defaults: () => ({ precision: 0, unitCategory: "Quantity" }),
  sections: [
    {
      title: "Unit details",
      fields: [
        { ...codeField("Unit Code"), hint: "For example KG or SQ.FT. Fixed once saved." },
        nameField("Unit Name"),
        { key: "symbol", label: "Symbol", type: "text", required: true },
        { key: "unitCategory", label: "Unit Category", type: "select", options: UNIT_CATEGORIES, required: true },
        { key: "precision", label: "Decimal Precision", type: "number", min: 0, max: 4, integer: true, required: true },
        statusField(),
      ],
    },
  ],
  columns: [
    codeColumn("Unit Code"),
    nameColumn("Unit Name"),
    textColumn("symbol", "Symbol"),
    textColumn("unitCategory", "Unit Category"),
    { key: "precision", label: "Decimals", value: (record) => Number(record.precision), align: "right" },
  ],
  filters: [fieldFilter("unitCategory", "Unit Category", UNIT_CATEGORIES), statusFilter()],
  summary: (data) => [
    ...countSummary("Units", data.units),
    { label: "Unit Categories", value: distinct(data.units.map((item) => item.unitCategory)) },
  ],
};
