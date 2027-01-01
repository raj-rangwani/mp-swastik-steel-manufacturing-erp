import "server-only";
import type { Customer, Material, Product, Supplier } from "@/types/domain";

/* SAMPLE DATA. Every name, price and quantity here is fictional sample data. */

const sample = { isSample: true } as const;

export const products: Product[] = [
  { ...sample, code: "FRD-60", name: "Fire-Resistant Door 60 min", category: "Fire-Resistant Door", unitPrice: 15500 },
  { ...sample, code: "FRD-120", name: "Fire-Resistant Door 120 min", category: "Fire-Resistant Door", unitPrice: 19800 },
  { ...sample, code: "PHD-SS", name: "Pharmaceutical Clean Room Door", category: "Pharmaceutical Door", unitPrice: 17500 },
  { ...sample, code: "HMPS-S", name: "HMPS Single Leaf Door", category: "HMPS Door", unitPrice: 9200 },
  { ...sample, code: "HMPS-D", name: "HMPS Double Leaf Door", category: "HMPS Door", unitPrice: 14800 },
  { ...sample, code: "RS-GI", name: "GI Rolling Shutter", category: "Rolling Shutter", unitPrice: 18500 },
  { ...sample, code: "RS-FR", name: "Fire-Rated Rolling Shutter", category: "Rolling Shutter", unitPrice: 26000 },
];

export const customers: Customer[] = [
  "Example Pharma Labs",
  "Sample Infra Projects",
  "Example Logistics Park",
  "Sample Healthcare Trust",
  "Sample Tech Campus",
  "Example Foods Pvt Ltd",
  "Example Realty Developers",
  "Sample Engineering Works",
].map((name, index) => ({ ...sample, id: `C${index + 1}`, name }));

export const suppliers: Supplier[] = [
  "Sample Steel Traders",
  "Sample Metal Corporation",
  "Example Hardware Supply",
  "Example Insulation Products",
  "Sample Coatings Co",
].map((name, index) => ({ ...sample, id: `S${index + 1}`, name }));

type MaterialRow = [string, string, Material["category"], string, number, number, number];

/** code, name, category, unit, available, minimum, rate */
const materialRows: MaterialRow[] = [
  ["RM-CR-12", "CR Steel Sheet 1.2 mm", "Sheet", "kg", 2100, 5000, 68],
  ["RM-GI-12", "GI Steel Sheet 1.2 mm", "Sheet", "kg", 3400, 4500, 78],
  ["RM-MS-SQ40", "MS Square Pipe 40 × 40", "Section", "kg", 1150, 1500, 72],
  ["HW-HNG-SS", "Door Hinges SS 100 mm", "Hardware", "nos", 180, 600, 140],
  ["HW-LCK-MT", "Lock Sets (Mortise)", "Hardware", "set", 65, 100, 850],
  ["IN-MW-48", "Mineral Wool 48 kg/m³", "Insulation", "kg", 420, 900, 95],
  ["CT-PC-7035", "Powder Coating Material RAL 7035", "Coating", "kg", 260, 350, 320],
  ["RM-CR-16", "CR Steel Sheet 1.6 mm", "Sheet", "kg", 3800, 3000, 69],
  ["RM-GI-08", "GI Steel Sheet 0.8 mm", "Sheet", "kg", 2300, 2000, 80],
  ["RM-MS-ANG", "MS Angle 35 × 35", "Section", "kg", 1800, 1500, 62],
  ["RM-MS-FLT", "MS Flat 40 × 5", "Section", "kg", 1600, 800, 61],
  ["HW-HDL-SS", "Door Handles SS", "Hardware", "set", 340, 150, 380],
  ["HW-CLS-HD", "Door Closers Heavy Duty", "Hardware", "nos", 95, 50, 1150],
  ["HW-VP-FR", "Fire-Rated Vision Glass", "Hardware", "nos", 48, 20, 1900],
  ["IN-SEAL-INT", "Intumescent Fire Seal", "Insulation", "m", 1400, 600, 65],
  ["CT-PRM-RO", "Red Oxide Primer", "Coating", "L", 330, 200, 210],
];

export const materials: Material[] = materialRows.map(
  ([code, name, category, unit, availableStock, minimumStock, unitRate]) => ({
    ...sample,
    code,
    name,
    category,
    unit,
    availableStock,
    minimumStock,
    unitRate,
  }),
);
