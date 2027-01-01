"use client";

/*
 * Connects the quick-add dialogs to the master records, so they follow the same
 * rules as the master forms. The dialogs ask for less than a master record
 * needs; what they leave out is filled here and can be edited in the master.
 */
import { QuickAddMaterialDialog, QuickAddSupplierDialog, type QuickAddMaterialFormData, type QuickAddSaveResult, type QuickAddSupplierFormData } from "@/components/ops/quick-add";
import { moduleByKey } from "@/masters/config";
import { nextCode, type ServiceResult } from "@/masters/service";
import { save } from "@/masters/store";
import { toast } from "@/lib/toast";
import type { AnyRecord, FormValues, MasterData, MasterKey, MaterialMaster, SupplierMaster } from "@/types/masters";

/** Every field of the master, empty, with the module's usual starting values. */
function blank(key: MasterKey, masters: MasterData): FormValues {
  const moduleDef = moduleByKey[key];
  const fields = moduleDef.sections.flatMap((section) => section.fields);
  return {
    ...Object.fromEntries(fields.map((field) => [field.key, field.type === "multiref" ? [] : ""])),
    ...moduleDef.defaults?.(masters),
    status: "active",
  };
}

/** A refusal, with the reasons for fields the dialog does not show written into the message. */
function refusal(result: ServiceResult & { ok: false }, shown: string[]): QuickAddSaveResult {
  const errors = result.errors ?? {};
  const hidden = Object.entries(errors).filter(([key]) => !shown.includes(key));
  return {
    ok: false,
    message: hidden.length ? hidden.map(([, text]) => text).join(" ") : result.message,
    fieldErrors: errors,
  };
}

/** The first two digits of a GSTIN identify the state of registration. */
const GSTIN_STATES: Record<string, string> = {
  "07": "Delhi", "08": "Rajasthan", "09": "Uttar Pradesh", "19": "West Bengal", "23": "Madhya Pradesh", "24": "Gujarat",
  "27": "Maharashtra", "29": "Karnataka", "30": "Goa", "33": "Tamil Nadu", "36": "Telangana",
};

export function QuickSupplier({
  masters,
  companyState,
  open,
  onClose,
  onCreated,
}: {
  masters: MasterData;
  companyState: string;
  open: boolean;
  onClose: () => void;
  onCreated: (supplier: SupplierMaster) => void;
}) {
  const create = async (input: QuickAddSupplierFormData): Promise<QuickAddSaveResult> => {
    const category = masters.categories.find((c) => c.categoryType === "supplier" && c.status === "active");
    const state = input.gstin ? (GSTIN_STATES[input.gstin.slice(0, 2)] ?? "Other") : companyState;
    const result = await save("suppliers", {
      ...blank("suppliers", masters),
      ...input,
      code: nextCode(masters, "suppliers"),
      state,
      categoryId: category?.id ?? "",
    });
    if (!result.ok) return refusal(result as ServiceResult & { ok: false }, ["name", "contactPerson", "mobile", "email", "gstin", "city"]);
    const record = (result as { record: AnyRecord }).record as SupplierMaster;
    toast.success(`${record.name}: state ${state}, category ${category?.name ?? "not set"}`, "Change these in the Supplier Master if needed.");
    onCreated(record);
    return { ok: true, message: `${record.name} added.` };
  };

  return (
    <QuickAddSupplierDialog
      open={open}
      onClose={onClose}
      onSave={create}
      existingNames={masters.suppliers.map((s) => s.name)}
      existingGstins={masters.suppliers.map((s) => String(s.gstin ?? "")).filter(Boolean)}
    />
  );
}

export function QuickMaterial({
  masters,
  open,
  onClose,
  onCreated,
}: {
  masters: MasterData;
  open: boolean;
  onClose: () => void;
  onCreated: (material: MaterialMaster) => void;
}) {
  const create = async (input: QuickAddMaterialFormData): Promise<QuickAddSaveResult> => {
    const unit = masters.units.find((u) => u.id === input.defaultUnitId);
    // Only some forms carry a thickness, so the form is chosen to keep what was typed.
    const materialForm = unit?.symbol.toUpperCase().startsWith("SHEET") ? "Sheet" : input.thickness ? "Coil" : "Other";
    const result = await save("materials", {
      ...blank("materials", masters),
      name: input.name,
      code: input.code,
      categoryId: input.categoryId,
      grade: input.grade,
      thickness: input.thickness,
      minimumStock: input.minimumStock,
      materialForm,
      stockUnitId: input.defaultUnitId,
      purchaseUnitId: input.defaultUnitId,
      consumptionUnitId: input.defaultUnitId,
    });
    if (!result.ok) {
      return refusal(result as ServiceResult & { ok: false }, ["name", "code", "categoryId", "grade", "thickness", "minimumStock"]);
    }
    const record = (result as { record: AnyRecord }).record as MaterialMaster;
    onCreated(record);
    return { ok: true, message: `${record.name} added.` };
  };

  return (
    <QuickAddMaterialDialog
      open={open}
      onClose={onClose}
      onSave={create}
      categories={masters.categories.filter((c) => c.categoryType === "material" && c.status === "active").map((c) => ({ value: c.id, label: c.name }))}
      units={masters.units.filter((u) => u.status === "active").map((u) => ({ value: u.id, label: `${u.name} (${u.symbol})`, hint: u.symbol }))}
      defaultValues={{ code: nextCode(masters, "materials") }}
      existingCodes={masters.materials.map((m) => m.code)}
      existingNames={masters.materials.map((m) => m.name)}
    />
  );
}
