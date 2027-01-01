/*
 * Starting points for BOMs and routings. They name usual operations and
 * components only: quantities are left for the administrator, and every name can
 * be edited. They are not verified factory procedures.
 */
import { addDays } from "@/lib/date";
import type { BomComponent, CalcMethod, RoutingStep } from "@/types/manufacturing";
import type { MasterData, ProductMaster } from "@/types/masters";
import type { OperationsData } from "@/types/operations";
import { check, type Context, type Result } from "./core";
import { bomAction, saveBom, saveRouting, saveWorkOrder, type BomInput } from "./manufacturing";

export type ProductKind = "door" | "shutter";

export const productKind = (masters: MasterData, product: ProductMaster | undefined): ProductKind =>
  masters.categories.find((c) => c.id === product?.categoryId)?.specProfile?.includes("shutter") ? "shutter" : "door";

/** Operation name, work centre, department. */
const STEPS: Record<ProductKind, [string, string, string][]> = {
  door: [
    ["Raw Material Preparation", "", "Stores"],
    ["Sheet Cutting", "Sheet Cutting", "Cutting"],
    ["Punching / Trimming", "Punching", "Punching"],
    ["Bending / Forming", "Press Brake / Bending", "Bending"],
    ["Welding", "Welding", "Welding"],
    ["Grinding", "Grinding", "Grinding"],
    ["Infill Installation", "Assembly", "Assembly"],
    ["Surface Treatment", "Surface Treatment", "Painting"],
    ["Painting / Powder Coating", "Powder Coating", "Painting"],
    ["Hardware Fitting", "Assembly", "Assembly"],
    ["Assembly", "Assembly", "Assembly"],
  ],
  shutter: [
    ["Raw Material Preparation", "", "Stores"],
    ["Sheet / Coil Processing", "Sheet Cutting", "Cutting"],
    ["Slat Forming", "Press Brake / Bending", "Bending"],
    ["Slat Cutting", "Sheet Cutting", "Cutting"],
    ["Curtain Assembly", "Assembly", "Assembly"],
    ["Guide Channel Preparation", "Press Brake / Bending", "Bending"],
    ["Shaft / Spring Assembly", "Assembly", "Assembly"],
    ["Motor Fitting", "Assembly", "Assembly"],
    ["Surface Finishing", "Powder Coating", "Painting"],
  ],
};

export const TEMPLATE_NAMES: Record<ProductKind, string> = { door: "Fire door operations", shutter: "Rolling shutter operations" };

export function templateSteps(masters: MasterData, kind: ProductKind): Omit<RoutingStep, "id">[] {
  const category = (type: string, name: string) => masters.categories.find((c) => c.categoryType === type && c.name === name && c.status === "active")?.id ?? "";
  return STEPS[kind].map(([name, centre, department]) => ({
    name,
    workCentreId: category("work_centre", centre),
    departmentId: category("department", department),
    machineId: "",
    minutes: null,
    instructions: "",
  }));
}

/** Material codes usually found in each kind of product. */
const COMPONENTS: Record<ProductKind, string[]> = {
  door: ["RM-GI-12", "RM-DFS", "RM-STF", "IN-MW-48", "HW-HNG-SS", "HW-LCK-MT", "HW-HDL-SS", "HW-CLS-HD", "IN-SEAL-INT", "CT-PC-7035"],
  shutter: ["RM-GV-COIL", "SH-SLAT", "SH-GUIDE", "SH-SHAFT", "SH-SPRBKT", "SH-MOTOR", "FS-SCRW", "CT-PC-7035"],
};

export const emptyComponent = (materialId = ""): BomInput["components"][number] => ({
  materialId,
  method: "fixed",
  rate: null,
  basis: "frame",
  widthFactor: 0,
  heightFactor: 0,
  extra: 0,
  wastagePercent: 0,
  notes: "",
});

/** The usual materials for a product kind, with no quantities filled in. */
export function templateComponents(masters: MasterData, kind: ProductKind) {
  return COMPONENTS[kind].flatMap((code) => {
    const material = masters.materials.find((m) => m.code === code && m.status === "active");
    return material ? [emptyComponent(material.id)] : [];
  });
}

/* ---------- Example records ---------- */

type Rule = [code: string, method: CalcMethod, rate: number, wastage: number, basis?: BomComponent["basis"]];

/** Illustrative quantities only, so the screens can be tried out. */
const EXAMPLES: { product: string; routing: string; kind: ProductKind; quantity: number; days: number; rules: Rule[] }[] = [
  {
    product: "FRD-60", routing: "Fire Door Standard", kind: "door", quantity: 5, days: 14,
    rules: [
      ["RM-GI-12", "fixed", 2, 5], ["RM-DFS", "per_metre", 1, 3, "frame"], ["RM-STF", "fixed", 4, 3], ["IN-MW-48", "per_sqm", 2.4, 5],
      ["HW-HNG-SS", "fixed", 3, 0], ["HW-LCK-MT", "fixed", 1, 0], ["HW-CLS-HD", "fixed", 1, 0], ["CT-PC-7035", "per_sqm", 0.4, 10],
    ],
  },
  {
    product: "RS-GI", routing: "Rolling Shutter Standard", kind: "shutter", quantity: 2, days: 21,
    rules: [
      ["SH-SLAT", "per_sqm", 12, 4], ["SH-GUIDE", "per_metre", 2, 3, "height"], ["SH-SHAFT", "fixed", 1, 0],
      ["SH-SPRBKT", "fixed", 2, 0], ["SH-MOTOR", "fixed", 1, 0], ["FS-SCRW", "fixed", 60, 5],
    ],
  },
];

/** Adds standard BOMs, routings and planned work orders. Stock is not touched. */
export function addExampleRecords(data: OperationsData, masters: MasterData, ctx: Context): Result {
  const sample = { ...ctx, sample: true };
  let next = data;
  let last = "";
  for (const example of EXAMPLES) {
    const product = masters.products.find((p) => p.code === example.product && p.status === "active");
    if (!product || next.routings.some((r) => r.name === example.routing)) continue;
    const components = example.rules.flatMap(([code, method, rate, wastagePercent, basis]) => {
      const material = masters.materials.find((m) => m.code === code && m.status === "active");
      return material ? [{ ...emptyComponent(material.id), method, rate, wastagePercent, basis: basis ?? ("frame" as const) }] : [];
    });
    if (components.length === 0) continue;
    const bom = saveBom(next, masters, { date: ctx.today, productId: product.id, variant: "Standard", notes: "Standard production recipe.", components }, sample);
    const active = bomAction(bom.data, sample, bom.id, "activate");
    const routing = saveRouting(active.data, masters, { name: example.routing, productIds: [product.id], steps: templateSteps(masters, example.kind) }, sample);
    const order = saveWorkOrder(
      routing.data,
      masters,
      {
        productId: product.id,
        specs: {
          width: product.width ?? null, height: product.height ?? null, thickness: product.thickness ?? null,
          grade: product.materialType ?? "", fireRating: product.fireRating ?? "", leafType: product.doorType ?? product.slatProfile ?? "", other: "",
        },
        quantity: example.quantity,
        dueDate: addDays(ctx.today, example.days),
        priority: "normal",
        reference: "Commercial Tower Phase 2",
        instructions: "",
        bomId: bom.id,
        routingId: routing.id,
      },
      sample,
    );
    next = order.data;
    last = order.id;
  }
  check(last, "The standard setup has already been loaded, or its products and materials are not in the masters.");
  return { data: next, id: last };
}
