/**
 * Master records. Relationships are stored as IDs; a database repository must
 * return these same shapes.
 */

export type RecordStatus = "active" | "inactive" | "maintenance";

export type BaseRecord = {
  id: string;
  code: string;
  name: string;
  status: RecordStatus;
  createdAt: string;
  updatedAt: string;
  isSample: boolean;
};

export type CategoryType =
  | "product"
  | "material"
  | "component"
  | "supplier"
  | "customer"
  | "machine"
  | "department"
  | "work_centre";

/** Which technical fields a product category asks for. */
export type SpecProfile = "door" | "fire_door" | "shutter" | "fire_shutter";

export type CategoryMaster = BaseRecord & {
  categoryType: CategoryType;
  specProfile?: SpecProfile | "";
  description?: string;
};

export type UnitMaster = BaseRecord & {
  symbol: string;
  unitCategory: string;
  precision: number;
};

export type SpecEntry = { id: string; name: string; value: string };

export type ProductMaster = BaseRecord & {
  categoryId: string;
  productType: string;
  description?: string;
  defaultUnitId: string;
  sellingUnitId: string;
  hsnCode?: string;
  materialType?: string;
  doorType?: string;
  width?: number | null;
  height?: number | null;
  thickness?: number | null;
  sheetGauge?: string;
  fireRating?: string;
  infill?: string;
  frameType?: string;
  finish?: string;
  colour?: string;
  lockType?: string;
  handleType?: string;
  hardware?: string;
  slatProfile?: string;
  operation?: string;
  slatThickness?: number | null;
  motorSpec?: string;
  specs?: SpecEntry[];
};

export type MaterialMaster = BaseRecord & {
  categoryId: string;
  description?: string;
  grade?: string;
  brand?: string;
  preferredSupplierId?: string;
  materialForm: string;
  thickness?: number | null;
  width?: number | null;
  length?: number | null;
  diameter?: number | null;
  standard?: string;
  finish?: string;
  stockUnitId: string;
  purchaseUnitId: string;
  consumptionUnitId: string;
  /** Stock units in one purchase unit. */
  purchaseFactor: number;
  /** Stock units in one consumption unit. */
  consumptionFactor: number;
  minimumStock?: number | null;
  reorderLevel?: number | null;
  warehouseId?: string;
  purchaseRate?: number | null;
  gstRate?: string;
  hsnCode?: string;
};

export type SupplierMaster = BaseRecord & {
  supplierType: string;
  contactPerson: string;
  email?: string;
  mobile: string;
  alternateNumber?: string;
  website?: string;
  address1?: string;
  address2?: string;
  city: string;
  state?: string;
  pin?: string;
  country?: string;
  gstin?: string;
  pan?: string;
  taxRegistration?: string;
  categoryId: string;
  materialIds?: string[];
  paymentTerms?: string;
  creditDays?: number | null;
  openingBalance?: number | null;
  notes?: string;
};

export type CustomerAddress = {
  id: string;
  label: string;
  kind: string;
  address: string;
  city: string;
  state?: string;
  pin?: string;
  siteContact?: string;
  siteContactNumber?: string;
  siteLocation?: string;
  isDefaultBilling: boolean;
  isDefaultShipping: boolean;
};

export type CustomerMaster = BaseRecord & {
  customerType: string;
  categoryId?: string;
  contactPerson: string;
  email?: string;
  mobile: string;
  alternateContact?: string;
  gstin?: string;
  pan?: string;
  addresses: CustomerAddress[];
  paymentTerms?: string;
  creditDays?: number | null;
  notes?: string;
};

export type EmployeeMaster = BaseRecord & {
  mobile: string;
  email?: string;
  address?: string;
  joiningDate: string;
  departmentId: string;
  designation: string;
  employeeType: string;
  shift?: string;
  supervisorId?: string;
  notes?: string;
};

export type MachineMaster = BaseRecord & {
  categoryId: string;
  workCentreId: string;
  machineType: string;
  manufacturer?: string;
  modelNumber?: string;
  serialNumber?: string;
  installationDate?: string;
  capacity?: number | null;
  capacityUnit?: string;
  location?: string;
  operatorId?: string;
  maintenanceNotes?: string;
};

export type StorageLocation = {
  id: string;
  code: string;
  name: string;
  kind: string;
  active: boolean;
};

export type WarehouseMaster = BaseRecord & {
  warehouseType: string;
  location: string;
  address?: string;
  responsibleId?: string;
  contactNumber?: string;
  description?: string;
  locations?: StorageLocation[];
};

export type MasterData = {
  products: ProductMaster[];
  materials: MaterialMaster[];
  suppliers: SupplierMaster[];
  customers: CustomerMaster[];
  employees: EmployeeMaster[];
  machines: MachineMaster[];
  warehouses: WarehouseMaster[];
  categories: CategoryMaster[];
  units: UnitMaster[];
};

export type MasterKey = keyof MasterData;

/** A record handled generically by the shared table, form and detail views. */
export type AnyRecord = BaseRecord & { [field: string]: unknown };

/** Unsaved form values. */
export type FormValues = Record<string, unknown>;
