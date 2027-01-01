import type { MasterKey } from "@/types/masters";
import { materialModule } from "./materials";
import { employeeModule, machineModule, warehouseModule } from "./operations";
import { customerModule, supplierModule } from "./parties";
import { productModule } from "./products";
import { categoryModule, unitModule } from "./reference";
import type { ModuleDef } from "./types";

/** In navigation order. */
export const masterModules: ModuleDef[] = [
  productModule,
  materialModule,
  supplierModule,
  customerModule,
  employeeModule,
  machineModule,
  warehouseModule,
  categoryModule,
  unitModule,
];

export const moduleByKey = Object.fromEntries(masterModules.map((module) => [module.key, module])) as Record<
  MasterKey,
  ModuleDef
>;

export const moduleBySlug = (slug: string) => masterModules.find((module) => module.slug === slug);

export const masterPath = (module: ModuleDef) => `/masters/${module.slug}`;
export const recordPath = (module: ModuleDef, id: string) => `${masterPath(module)}/record?id=${encodeURIComponent(id)}`;
