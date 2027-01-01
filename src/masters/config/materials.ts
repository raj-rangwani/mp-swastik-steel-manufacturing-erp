import { Layers } from "lucide-react";
import type { FormValues, MasterData } from "@/types/masters";
import {
  categoryFilter,
  codeColumn,
  codeField,
  countSummary,
  distinct,
  fieldFilter,
  GST_RATES,
  nameColumn,
  nameField,
  nameOf,
  statusField,
  statusFilter,
  textColumn,
  unitSymbol,
} from "./shared";
import type { FieldDef, ModuleDef } from "./types";

const FORMS = ["Sheet", "Coil", "Bar", "Pipe", "Component", "Liquid", "Other"];
const GRADES = ["IS 513 CR1", "IS 277 Z120", "SS 304", "IS 2062 E250", "AZ150", "Standard", "Fire Rated"];

const differs = (field: string) => (values: FormValues) =>
  Boolean(values[field] && values.stockUnitId && values[field] !== values.stockUnitId);

/** Spells out a conversion, e.g. "1 SHEET = 23.5 KG". */
export function conversionText(values: FormValues, data: MasterData, unitField: string, factorField: string) {
  const factor = Number(values[factorField]);
  if (!(factor > 0)) return "Enter the quantity for this material; it is never assumed.";
  return `1 ${unitSymbol(data, values[unitField])} = ${factor} ${unitSymbol(data, values.stockUnitId)}`;
}

function factorField(key: string, unitField: string, label: string): FieldDef {
  return {
    key,
    label: (values, data) => `${label}: ${unitSymbol(data, values.stockUnitId)} per ${unitSymbol(data, values[unitField])}`,
    type: "number",
    positive: true,
    required: true,
    visible: differs(unitField),
    hint: (values, data) => conversionText(values, data, unitField, key),
  };
}

const unitField = (key: string, label: string, resets: string[]): FieldDef => ({
  key,
  resets,
  label,
  type: "ref",
  ref: { master: "units" },
  required: true,
});

const size = (key: string, label: string, visible?: FieldDef["visible"]): FieldDef => ({
  key,
  label,
  type: "number",
  positive: true,
  visible,
});

export const materialModule: ModuleDef = {
  key: "materials",
  slug: "raw-materials",
  title: "Raw Material Master",
  singular: "Raw Material",
  description: "Sheets, sections, hardware and consumables used in manufacturing.",
  icon: Layers,
  codePrefix: "RM",
  codeLabel: "Material Code",
  nameLabel: "Material Name",
  defaults: () => ({ materialForm: "Sheet", gstRate: "18" }),
  sections: [
    {
      title: "Basic details",
      fields: [
        codeField("Material Code"),
        nameField("Material Name"),
        { key: "categoryId", label: "Category", type: "ref", ref: { master: "categories", categoryType: "material" }, required: true },
        { key: "grade", label: "Material Grade", type: "select", options: GRADES },
        { key: "brand", label: "Manufacturer / Brand", type: "text" },
        { key: "preferredSupplierId", label: "Default Supplier", type: "ref", ref: { master: "suppliers" }, hint: "The material is added to this supplier's supply list." },
        statusField(),
        { key: "description", label: "Description", type: "textarea", wide: true },
      ],
    },
    {
      title: "Technical specifications",
      fields: [
        { key: "materialForm", label: "Material Form", type: "select", options: FORMS, required: true },
        size("thickness", "Thickness / Gauge (mm)", (values) => ["Sheet", "Coil", "Bar", "Pipe"].includes(String(values.materialForm))),
        size("width", "Width (mm)", (values) => ["Sheet", "Coil", "Bar"].includes(String(values.materialForm))),
        size("length", "Length (mm)", (values) => ["Sheet", "Bar", "Pipe"].includes(String(values.materialForm))),
        size("diameter", "Diameter (mm)", (values) => ["Pipe", "Component"].includes(String(values.materialForm))),
        { key: "standard", label: "Standard", type: "text", placeholder: "e.g. IS 513" },
        { key: "finish", label: "Finish", type: "text" },
      ],
    },
    {
      title: "Units and conversion",
      description: "Conversions are specific to this material. A sheet's weight depends on its size and thickness.",
      fields: [
        unitField("stockUnitId", "Default / Stock Unit", ["purchaseFactor", "consumptionFactor"]),
        unitField("purchaseUnitId", "Purchase Unit", ["purchaseFactor"]),
        unitField("consumptionUnitId", "Consumption Unit", ["consumptionFactor"]),
        factorField("purchaseFactor", "purchaseUnitId", "Purchase conversion"),
        factorField("consumptionFactor", "consumptionUnitId", "Consumption conversion"),
      ],
    },
    {
      title: "Inventory settings",
      description: "Stock rules for this material.",
      fields: [
        { key: "minimumStock", label: "Minimum Stock", type: "number", min: 0 },
        {
          key: "reorderLevel",
          label: "Reorder Level",
          type: "number",
          min: 0,
          validate: (value, values) =>
            value !== "" && value != null && values.minimumStock !== "" && values.minimumStock != null && Number(value) < Number(values.minimumStock)
              ? "Reorder level cannot be below minimum stock."
              : undefined,
        },
        { key: "warehouseId", label: "Preferred Warehouse", type: "ref", ref: { master: "warehouses" } },
        { key: "purchaseRate", label: "Default Purchase Rate (₹ per purchase unit)", type: "number", min: 0 },
        { key: "gstRate", label: "GST Rate", type: "select", options: GST_RATES },
        { key: "hsnCode", label: "HSN Code", type: "text", placeholder: "To be confirmed" },
      ],
    },
  ],
  columns: [
    codeColumn("Material Code"),
    nameColumn("Material Name"),
    { key: "category", label: "Category", value: (record, data) => nameOf(data, "categories", record.categoryId) },
    textColumn("grade", "Material Grade"),
    { key: "thickness", label: "Thickness", value: (record) => (record.thickness ? Number(record.thickness) : ""), format: (value) => (value === "" ? "—" : `${value} mm`), align: "right" },
    { key: "unit", label: "Default Unit", value: (record, data) => unitSymbol(data, record.stockUnitId) },
    { key: "minimumStock", label: "Minimum Stock", value: (record) => Number(record.minimumStock ?? 0), format: (value) => Number(value).toLocaleString("en-IN"), align: "right" },
  ],
  filters: [
    categoryFilter("material"),
    fieldFilter("grade", "Grade", GRADES),
    {
      key: "stockUnitId",
      label: "Unit",
      value: (record) => String(record.stockUnitId),
      options: (data) => data.units.map((unit) => ({ value: unit.id, label: unit.symbol })),
    },
    statusFilter(),
  ],
  summary: (data) => [
    ...countSummary("Materials", data.materials),
    { label: "Material Categories", value: distinct(data.materials.map((item) => item.categoryId)) },
  ],
};
