import { DoorClosed } from "lucide-react";
import type { FormValues, MasterData, ProductMaster, SpecProfile } from "@/types/masters";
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
  statusField,
  statusFilter,
  textColumn,
  unitSymbol,
} from "./shared";
import type { FieldDef, ModuleDef } from "./types";

const PRODUCT_TYPES = ["Standard", "Made to Order", "Project Specific"];

export function specProfile(values: FormValues, data: MasterData): SpecProfile | "" {
  return data.categories.find((category) => category.id === values.categoryId)?.specProfile ?? "";
}

/** Shows a field only for the given specification profiles. */
const forProfiles =
  (...profiles: SpecProfile[]) =>
  (values: FormValues, data: MasterData) => {
    const profile = specProfile(values, data);
    return profile !== "" && profiles.includes(profile);
  };

const isDoor = forProfiles("door", "fire_door");
const isShutter = forProfiles("shutter", "fire_shutter");
const isAny = forProfiles("door", "fire_door", "shutter", "fire_shutter");

const pick = (key: string, label: string, options: string[], visible: FieldDef["visible"]): FieldDef => ({
  key,
  label,
  type: "select",
  options,
  visible,
});

const measure = (key: string, label: string, visible: FieldDef["visible"]): FieldDef => ({
  key,
  label,
  type: "number",
  positive: true,
  visible,
});

export const productModule: ModuleDef = {
  key: "products",
  slug: "products",
  title: "Product Master",
  singular: "Product",
  description: "Manage all manufactured doors and shutter products.",
  icon: DoorClosed,
  codePrefix: "PRD",
  codeLabel: "Product Code",
  nameLabel: "Product Name",
  duplicable: true,
  defaults: (data) => {
    const nos = data.units.find((unit) => unit.code === "NOS")?.id ?? "";
    return { productType: "Made to Order", defaultUnitId: nos, sellingUnitId: nos };
  },
  sections: [
    {
      title: "Basic details",
      fields: [
        codeField("Product Code"),
        nameField("Product Name"),
        { key: "categoryId", label: "Category", type: "ref", ref: { master: "categories", categoryType: "product" }, required: true, hint: "The category decides which technical fields appear." },
        { key: "productType", label: "Product Type", type: "select", options: PRODUCT_TYPES, required: true },
        { key: "defaultUnitId", label: "Default Unit", type: "ref", ref: { master: "units" }, required: true },
        { key: "sellingUnitId", label: "Standard Selling Unit", type: "ref", ref: { master: "units" }, required: true },
        { key: "hsnCode", label: "HSN Code", type: "text", placeholder: "To be confirmed" },
        statusField(),
        { key: "description", label: "Description", type: "textarea", wide: true },
      ],
    },
    {
      title: "Technical specifications",
      description: "Confirm against approved drawings and test certificates.",
      fields: [
        pick("doorType", "Door Leaf Type", ["Single Leaf", "Double Leaf", "Leaf and Half", "Single Skin"], isDoor),
        { key: "materialType", label: (values, data) => (isShutter(values, data) ? "Shutter Material" : "Sheet Material"), type: "select", options: ["GI Steel", "CR Steel", "SS 304", "Galvalume", "Aluminium"], visible: isAny, required: true },
        measure("width", "Width (mm)", isAny),
        measure("height", "Height (mm)", isAny),
        measure("thickness", "Leaf Thickness (mm)", isDoor),
        pick("sheetGauge", "Sheet Gauge / Thickness", ["16 SWG (1.6 mm)", "18 SWG (1.2 mm)", "20 SWG (0.9 mm)", "22 SWG (0.7 mm)"], isDoor),
        { ...pick("fireRating", "Fire Rating", ["30 min", "60 min", "90 min", "120 min", "180 min", "240 min"], forProfiles("fire_door", "fire_shutter")), required: true },
        pick("infill", "Infill Material", ["Honeycomb Paper", "Mineral Wool", "PUF", "Ceramic Wool", "None"], isDoor),
        pick("frameType", "Frame Specification", ["Single Rebate", "Double Rebate", "Knock-down", "Welded"], isDoor),
        pick("slatProfile", "Slat Profile", ["Flat", "Curved", "Double Wall", "Perforated"], isShutter),
        pick("operation", "Operation", ["Manual", "Motorised", "Gear Operated"], isShutter),
        measure("slatThickness", "Slat Thickness (mm)", isShutter),
        { key: "motorSpec", label: "Motor Specification", type: "text", visible: (values, data) => isShutter(values, data) && values.operation === "Motorised" },
        pick("finish", "Finish", ["Powder Coated", "Primer Painted", "Galvanised", "Brushed", "Wood Grain"], isAny),
        { key: "colour", label: "Colour / RAL Shade", type: "text", visible: isAny },
        pick("lockType", "Lock Type", ["Mortise Lock", "Panic Bar", "Cylindrical Lock", "Electromagnetic", "Side Lock", "None"], isAny),
        pick("handleType", "Handle Type", ["SS Lever", "SS D-Handle", "Panic Push Bar", "Recessed", "None"], isDoor),
        { key: "hardware", label: "Hardware Specifications", type: "textarea", visible: isAny, wide: true },
      ],
    },
    {
      title: "Additional specifications",
      description: "Any further attribute, as name and value.",
      fields: [{ key: "specs", label: "Additional Specifications", type: "specList", wide: true }],
    },
  ],
  columns: [
    codeColumn("Product Code"),
    nameColumn("Product Name"),
    { key: "category", label: "Category", value: (record, data) => nameOf(data, "categories", record.categoryId) },
    textColumn("productType", "Product Type"),
    { key: "unit", label: "Default Unit", value: (record, data) => unitSymbol(data, record.defaultUnitId) },
    textColumn("materialType", "Material Type"),
  ],
  filters: [categoryFilter("product"), fieldFilter("productType", "Product Type", PRODUCT_TYPES), statusFilter()],
  summary: (data) => [
    ...countSummary("Products", data.products),
    { label: "Product Categories", value: distinct((data.products as ProductMaster[]).map((item) => item.categoryId)) },
  ],
};
