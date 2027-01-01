import "server-only";
import type {
  CategoryMaster,
  CategoryType,
  CustomerAddress,
  MasterData,
  RecordStatus,
  SpecProfile,
  UnitMaster,
} from "@/types/masters";
import { customers, materials, products, suppliers } from "./catalog";

/*
 * SAMPLE DATA for the master modules. Specifications, people, addresses and tax
 * numbers are fictional. Codes and names follow the dashboard catalogue.
 */

const CREATED = "2026-01-05T04:30:00.000Z";

const base = (id: string, code: string, name: string, status: RecordStatus = "active") => ({
  id,
  code,
  name,
  status,
  createdAt: CREATED,
  updatedAt: CREATED,
  isSample: true,
});

const pad = (value: number) => String(value).padStart(3, "0");

/* ---------- Units ---------- */

const unitRows: [string, string, string, string, number][] = [
  ["KG", "Kilogram", "kg", "Weight", 2],
  ["GM", "Gram", "g", "Weight", 0],
  ["NOS", "Numbers", "nos", "Quantity", 0],
  ["SHEET", "Sheet", "sheet", "Quantity", 0],
  ["METER", "Meter", "m", "Length", 2],
  ["MM", "Millimetre", "mm", "Length", 0],
  ["SQ.FT", "Square Feet", "sq.ft", "Area", 2],
  ["SQ.METER", "Square Meter", "sq.m", "Area", 2],
  ["LTR", "Litre", "L", "Volume", 2],
  ["SET", "Set", "set", "Quantity", 0],
  ["PCS", "Pieces", "pcs", "Quantity", 0],
  ["TON", "Metric Ton", "t", "Weight", 3],
];
const unit = (code: string) => `unit-${code.toLowerCase().replace(".", "")}`;
const units: UnitMaster[] = unitRows.map(([code, name, symbol, unitCategory, precision]) => ({
  ...base(unit(code), code, name),
  symbol,
  unitCategory,
  precision,
}));

/* ---------- Categories, departments and work centres ---------- */

const categories: CategoryMaster[] = [];
const categoryIds = new Map<string, string>();

function addCategories(categoryType: CategoryType, names: (string | [string, SpecProfile])[]) {
  for (const entry of names) {
    const [name, specProfile] = typeof entry === "string" ? [entry, undefined] : entry;
    const number = categories.length + 1;
    const id = `cat-${number}`;
    categories.push({ ...base(id, `CAT-${pad(number)}`, name), categoryType, ...(specProfile && { specProfile }) });
    categoryIds.set(`${categoryType}:${name}`, id);
  }
}

function category(type: CategoryType, name: string): string {
  const id = categoryIds.get(`${type}:${name}`);
  if (!id) throw new Error(`Unknown ${type} category ${name}`);
  return id;
}

addCategories("product", [
  ["Fire Resistant Doors", "fire_door"],
  ["Pharmaceutical Doors", "door"],
  ["Emergency Exit Doors", "fire_door"],
  ["Safety Doors", "door"],
  ["HMPS Doors", "door"],
  ["Single Skin Doors", "door"],
  ["Double Leaf Doors", "door"],
  ["Rolling Shutters", "shutter"],
  ["Fire Rated Rolling Shutters", "fire_shutter"],
  ["Aluminium Rolling Shutters", "shutter"],
  ["GI Rolling Shutters", "shutter"],
  ["Galvalume Rolling Shutters", "shutter"],
]);
addCategories("material", [
  "Steel Sheets",
  "Steel Coils",
  "Metal Sections",
  "Pipes and Tubes",
  "Infill Materials",
  "Hardware Components",
  "Fasteners",
  "Paint and Coating",
  "Sealing Materials",
  "Electrical Components",
  "Shutter Components",
  "Packaging Materials",
]);
addCategories("component", ["Door Hardware", "Shutter Assembly"]);
addCategories("supplier", ["Steel", "Hardware", "Insulation", "Coatings", "Shutter Parts"]);
addCategories("customer", ["Healthcare and Pharma", "Commercial", "Industrial", "Real Estate"]);
addCategories("machine", ["Cutting Equipment", "Forming Equipment", "Joining Equipment", "Finishing Equipment", "Inspection Equipment"]);
addCategories("department", [
  "Cutting",
  "Punching",
  "Bending",
  "Welding",
  "Grinding",
  "Painting",
  "Assembly",
  "Quality Control",
  "Packing",
  "Stores",
  "Administration",
  "Dispatch",
]);
addCategories("work_centre", [
  "Sheet Cutting",
  "Punching",
  "Press Brake / Bending",
  "Welding",
  "Grinding",
  "Surface Treatment",
  "Powder Coating",
  "Assembly",
  "Quality Inspection",
  "Packing",
]);

/* ---------- Products ---------- */

const extraProducts = [
  { code: "EED-60", name: "Emergency Exit Door 60 min", unitPrice: 0 },
  { code: "SFD-01", name: "Steel Safety Door", unitPrice: 0 },
  { code: "SSD-01", name: "Single Skin Utility Door", unitPrice: 0 },
  { code: "RS-AL", name: "Aluminium Rolling Shutter", unitPrice: 0 },
  { code: "RS-GV", name: "Galvalume Rolling Shutter", unitPrice: 0 },
];

/** code → category, leaf type or slat profile, fire rating */
const productDetails: Record<string, [string, string, string?]> = {
  "FRD-60": ["Fire Resistant Doors", "Single Leaf", "60 min"],
  "FRD-120": ["Fire Resistant Doors", "Single Leaf", "120 min"],
  "PHD-SS": ["Pharmaceutical Doors", "Single Leaf"],
  "HMPS-S": ["HMPS Doors", "Single Leaf"],
  "HMPS-D": ["Double Leaf Doors", "Double Leaf"],
  "RS-GI": ["GI Rolling Shutters", "Flat"],
  "RS-FR": ["Fire Rated Rolling Shutters", "Double Wall", "120 min"],
  "EED-60": ["Emergency Exit Doors", "Single Leaf", "60 min"],
  "SFD-01": ["Safety Doors", "Single Leaf"],
  "SSD-01": ["Single Skin Doors", "Single Skin"],
  "RS-AL": ["Aluminium Rolling Shutters", "Perforated"],
  "RS-GV": ["Galvalume Rolling Shutters", "Curved"],
};

const seedProducts: MasterData["products"] = [...products, ...extraProducts].map((product) => {
  const [categoryName, variant, fireRating] = productDetails[product.code];
  const shutter = product.code.startsWith("RS-");
  const sheet =
    product.code === "PHD-SS" ? "SS 304" : product.code === "RS-AL" ? "Aluminium" : product.code === "RS-GV" ? "Galvalume" : "GI Steel";
  const shared = {
    ...base(`prd-${product.code.toLowerCase()}`, product.code, product.name, product.code === "SSD-01" ? "inactive" : "active"),
    categoryId: category("product", categoryName),
    productType: fireRating ? "Project Specific" : "Made to Order",
    description: "Factory-fabricated steel door / shutter assembly.",
    defaultUnitId: unit("NOS"),
    sellingUnitId: unit("NOS"),
    hsnCode: "",
    materialType: sheet,
    fireRating: fireRating ?? "",
    finish: "Powder Coated",
    colour: "RAL 7035",
  };
  return shutter
    ? { ...shared, width: 3000, height: 3000, slatProfile: variant, operation: "Motorised", slatThickness: 1.2, motorSpec: "Heavy-duty side motor", lockType: "Side Lock" }
    : {
        ...shared,
        doorType: variant,
        width: variant === "Double Leaf" ? 1800 : 1000,
        height: 2100,
        thickness: 46,
        sheetGauge: "18 SWG (1.2 mm)",
        infill: fireRating ? "Mineral Wool" : "Honeycomb Paper",
        frameType: "Double Rebate",
        lockType: fireRating ? "Panic Bar" : "Mortise Lock",
        handleType: fireRating ? "Panic Push Bar" : "SS Lever",
        hardware: "Hinges, lock set and closer as per the approved drawing.",
      };
});

/* ---------- Warehouses ---------- */

const warehouseRows: [string, string, string, string[]][] = [
  ["Main Raw Material Store", "Raw Material", "Ground floor, bay 1", ["Rack A", "Rack B", "Sheet Storage Area", "Component Shelf"]],
  ["Steel Sheet Store", "Raw Material", "Ground floor, bay 2", ["Sheet Rack 1", "Coil Bay"]],
  ["Components Store", "Components", "Mezzanine", ["Hardware Shelf", "Fastener Bins"]],
  ["Production WIP Area", "Work in Progress", "Shop floor", ["Pre-weld Area", "Pre-paint Area"]],
  ["Finished Goods Warehouse", "Finished Goods", "Block B", ["Door Bay", "Shutter Bay"]],
  ["Dispatch Area", "Dispatch", "Gate 2", ["Loading Bay"]],
  ["Scrap Storage Area", "Scrap", "Rear yard", ["Metal Scrap Yard"]],
];

const seedWarehouses: MasterData["warehouses"] = warehouseRows.map(([name, warehouseType, location, places], index) => ({
  ...base(`wh-${index + 1}`, `WH-${pad(index + 1)}`, name),
  warehouseType,
  location,
  address: "MIDC Industrial Area, Phase II",
  responsibleId: index < 3 ? "emp-10" : index === 5 ? "emp-12" : "",
  contactNumber: "",
  description: "",
  locations: places.map((place, position) => ({
    id: `loc-${index + 1}-${position + 1}`,
    code: `L${index + 1}-${position + 1}`,
    name: place,
    kind: /rack/i.test(place) ? "Rack" : /shelf/i.test(place) ? "Shelf" : /bay/i.test(place) ? "Bay" : /bins/i.test(place) ? "Bin" : "Floor Area",
    active: true,
  })),
}));

/* ---------- Raw materials ---------- */

const extraMaterials: [string, string, string, number, number][] = [
  ["RM-SS-12", "SS Steel Sheet 1.2 mm", "kg", 800, 290],
  ["RM-GV-COIL", "Galvalume Coil", "kg", 1500, 92],
  ["RM-MS-REC", "MS Rectangular Pipe 80 × 40", "kg", 1000, 70],
  ["RM-DFS", "Door Frame Section", "m", 400, 210],
  ["RM-STF", "Steel Stiffener", "m", 500, 60],
  ["IN-HC-40", "Honeycomb Infill 40 mm", "m", 300, 120],
  ["SH-SLAT", "Shutter Slats", "m", 600, 240],
  ["SH-GUIDE", "Guide Channel", "m", 200, 190],
  ["SH-SHAFT", "Rolling Shutter Shaft", "nos", 10, 3200],
  ["SH-MOTOR", "Shutter Motor", "nos", 6, 9500],
  ["SH-SPRBKT", "Springs and Brackets", "set", 40, 650],
  ["FS-SCRW", "Self Drilling Screws", "nos", 2000, 2],
  ["PK-FILM", "Protective Packing Film", "m", 500, 12],
];

const materialCategory = (code: string): string => {
  if (code.startsWith("SH-MOTOR")) return "Electrical Components";
  if (code.startsWith("SH-")) return "Shutter Components";
  if (code.startsWith("RM-GV")) return "Steel Coils";
  if (code.startsWith("RM-MS-SQ") || code.startsWith("RM-MS-REC")) return "Pipes and Tubes";
  if (/^RM-(CR|GI|SS)/.test(code)) return "Steel Sheets";
  if (code.startsWith("RM-")) return "Metal Sections";
  if (code.startsWith("IN-SEAL")) return "Sealing Materials";
  if (code.startsWith("IN-")) return "Infill Materials";
  if (code.startsWith("HW-")) return "Hardware Components";
  if (code.startsWith("CT-")) return "Paint and Coating";
  if (code.startsWith("FS-")) return "Fasteners";
  return "Packaging Materials";
};

/** Catalogue unit text → unit code */
const UNIT_CODES: Record<string, string> = { kg: "KG", nos: "NOS", set: "SET", m: "METER", L: "LTR" };

/** Minimum stock in sheets and rate per sheet. */
const SHEET_MINIMUM: Record<string, number> = { "RM-CR-12": 150, "RM-GI-12": 150, "RM-SS-12": 40, "RM-CR-16": 100, "RM-GI-08": 100 };
const SHEET_RATE: Record<string, number> = { "RM-CR-12": 1900, "RM-GI-12": 2150, "RM-SS-12": 8100, "RM-CR-16": 2580, "RM-GI-08": 1450 };

/** Supplier index in the catalogue for each material category. */
const supplierFor: Record<string, number> = {
  "Steel Sheets": 0,
  "Steel Coils": 1,
  "Metal Sections": 1,
  "Pipes and Tubes": 1,
  "Hardware Components": 2,
  Fasteners: 2,
  "Shutter Components": 1,
  "Electrical Components": 2,
  "Infill Materials": 3,
  "Sealing Materials": 3,
  "Paint and Coating": 4,
  "Packaging Materials": 4,
};

const seedMaterials: MasterData["materials"] = [
  ...materials.map((item) => ({
    code: item.code,
    name: item.name,
    unit: item.unit,
    minimum: item.minimumStock,
    rate: item.unitRate,
  })),
  ...extraMaterials.map(([code, name, unitText, minimum, rate]) => ({ code, name, unit: unitText, minimum, rate })),
].map((item) => {
  const categoryName = materialCategory(item.code);
  const stockUnit = unit(UNIT_CODES[item.unit]);
  const sheet = categoryName === "Steel Sheets";
  const thickness = Number(/(\d+\.\d+) mm/.exec(item.name)?.[1]) || null;
  return {
    ...base(`mat-${item.code.toLowerCase()}`, item.code, item.name),
    categoryId: category("material", categoryName),
    description: "",
    grade: item.code.startsWith("RM-CR") ? "IS 513 CR1" : item.code.startsWith("RM-GI") ? "IS 277 Z120" : item.code.startsWith("RM-SS") ? "SS 304" : item.code.startsWith("RM-GV") ? "AZ150" : "Standard",
    brand: "",
    preferredSupplierId: `sup-${supplierFor[categoryName] + 1}`,
    materialForm: sheet ? "Sheet" : categoryName === "Steel Coils" ? "Coil" : categoryName === "Pipes and Tubes" ? "Pipe" : categoryName === "Metal Sections" ? "Bar" : categoryName === "Paint and Coating" ? "Liquid" : "Component",
    thickness,
    width: sheet ? 1220 : null,
    length: sheet ? 2440 : null,
    diameter: null,
    standard: "",
    finish: "",
    stockUnitId: sheet ? unit("SHEET") : stockUnit,
    // Sheets are counted by the piece. The coil is bought by the tonne and held by weight.
    purchaseUnitId: sheet ? unit("SHEET") : item.code === "RM-GV-COIL" ? unit("TON") : stockUnit,
    consumptionUnitId: sheet ? unit("SHEET") : stockUnit,
    purchaseFactor: item.code === "RM-GV-COIL" ? 1000 : 1,
    consumptionFactor: 1,
    minimumStock: SHEET_MINIMUM[item.code] ?? item.minimum,
    reorderLevel: Math.round((SHEET_MINIMUM[item.code] ?? item.minimum) * 1.25),
    warehouseId: sheet || categoryName === "Steel Coils" ? "wh-2" : categoryName === "Hardware Components" ? "wh-3" : "wh-1",
    purchaseRate: SHEET_RATE[item.code] ?? (item.code === "RM-GV-COIL" ? item.rate * 1000 : item.rate),
    gstRate: "18",
    hsnCode: "",
  };
});

/* ---------- Suppliers and customers ---------- */

const supplierCategories = ["Steel", "Steel", "Hardware", "Insulation", "Coatings"];
const cities = ["Mumbai", "Thane", "Palghar", "Pune", "Vasai", "Nashik", "Surat", "Navi Mumbai"];
const contacts = ["A. Sharma", "R. Patil", "S. Khan", "M. Joshi", "P. Nair", "V. Mehta", "K. Desai", "N. Rao"];
const sampleGstin = (letter: string, number: number) => `27AAA${letter}Z${String(number).padStart(4, "0")}A1Z5`;

const supplierDomains = ["balajisteel.in", "bharatmetal.in", "apexhardware.in", "thermoguard.in", "nationalcoatings.in"];
const supplierAddresses = [
  "Plot A-14, Kalamboli Steel Market",
  "Gala 7, Wagle Industrial Estate",
  "Unit 3, Tarapur MIDC",
  "Plot 22, Bhosari Industrial Area",
  "Sector 4, Vasai Industrial Park",
];
const customerDomains = [
  "apexpharma.in",
  "vardhmaninfra.in",
  "westportlogistics.in",
  "sahyadrihealth.in",
  "crestlinetech.in",
  "kaverifoods.in",
  "skylinerealty.in",
  "narmadaeng.in",
];

const seedSuppliers: MasterData["suppliers"] = suppliers.map((supplier, index) => ({
  ...base(`sup-${index + 1}`, `SUP-${pad(index + 1)}`, supplier.name),
  supplierType: index < 2 ? "Distributor" : "Manufacturer",
  contactPerson: contacts[index],
  email: `sales@${supplierDomains[index] ?? "tradeindia.in"}`,
  mobile: `98201 ${String(10400 + index * 37).padStart(5, "0")}`,
  alternateNumber: "",
  website: "",
  address1: supplierAddresses[index] ?? `Plot ${index + 10}, MIDC Industrial Estate`,
  address2: "",
  city: cities[index],
  state: "Maharashtra",
  pin: `40000${index + 1}`,
  country: "India",
  gstin: sampleGstin("S", index + 1),
  pan: "",
  taxRegistration: "Regular",
  categoryId: category("supplier", supplierCategories[index]),
  materialIds: seedMaterials.filter((item) => item.preferredSupplierId === `sup-${index + 1}`).map((item) => item.id),
  paymentTerms: index % 2 ? "45 days credit" : "30 days credit",
  creditDays: index % 2 ? 45 : 30,
  openingBalance: null,
  notes: "",
}));

const customerTypes = ["Company", "Contractor", "Company", "Government / Institutional", "Project Customer", "Company", "Builder", "Company"];
const customerCategories = ["Healthcare and Pharma", "Industrial", "Industrial", "Healthcare and Pharma", "Commercial", "Industrial", "Real Estate", "Industrial"];

const seedCustomers: MasterData["customers"] = customers.map((customer, index) => {
  const address = (position: number, kind: string, label: string, city: string): CustomerAddress => ({
    id: `adr-${index + 1}-${position}`,
    kind,
    label,
    address: `Plot ${index + 1}${position}, Industrial Estate, Phase ${position}`,
    city,
    state: "Maharashtra",
    pin: `4000${String(10 + index)}`,
    siteContact: kind === "Billing" ? "" : contacts[(index + position) % contacts.length],
    siteContactNumber: kind === "Billing" ? "" : `98330 ${String(20100 + index * 43 + position).padStart(5, "0")}`,
    siteLocation: "",
    isDefaultBilling: position === 1,
    isDefaultShipping: position === 2,
  });
  return {
    ...base(`cus-${index + 1}`, `CUS-${pad(index + 1)}`, customer.name),
    customerType: customerTypes[index],
    categoryId: category("customer", customerCategories[index]),
    contactPerson: contacts[(index + 3) % contacts.length],
    email: `projects@${customerDomains[index] ?? "clientcorp.in"}`,
    mobile: `98220 ${String(30500 + index * 29).padStart(5, "0")}`,
    alternateContact: "",
    gstin: sampleGstin("C", index + 1),
    pan: "",
    addresses: [
      address(1, "Billing", "Head Office", cities[index]),
      address(2, "Delivery", "Main Site", cities[(index + 1) % cities.length]),
      ...(index % 3 === 0 ? [address(3, "Project Site", "Expansion Project", cities[(index + 3) % cities.length])] : []),
    ],
    paymentTerms: "50% advance, balance before dispatch",
    creditDays: 30,
    notes: "",
  };
});

/* ---------- Employees and machines ---------- */

/** name, department, designation, type */
const employeeRows: [string, string, string, string][] = [
  ["Rajesh Menon", "Administration", "Production Manager", "Production Manager"],
  ["Ramesh Nair", "Cutting", "Shearing Operator", "Machine Operator"],
  ["Suresh Patil", "Punching", "Punch Press Operator", "Machine Operator"],
  ["Mahesh Verma", "Bending", "Press Brake Operator", "Machine Operator"],
  ["Dinesh Yadav", "Welding", "Welding Supervisor", "Supervisor"],
  ["Ganesh Pawar", "Welding", "Welder", "Worker"],
  ["Rakesh Kulkarni", "Grinding", "Grinder", "Worker"],
  ["Mukesh Joshi", "Painting", "Coating Operator", "Machine Operator"],
  ["Sunita Desai", "Quality Control", "Quality Inspector", "Quality Inspector"],
  ["Anita Patel", "Stores", "Storekeeper", "Storekeeper"],
  ["Kavita Joshi", "Assembly", "Assembly Supervisor", "Supervisor"],
  ["Vijay Deshmukh", "Dispatch", "Dispatch Supervisor", "Supervisor"],
  ["Ajay More", "Packing", "Packer", "Worker"],
];

const seedEmployees: MasterData["employees"] = employeeRows.map(([name, department, designation, employeeType], index) => ({
  ...base(`emp-${index + 1}`, `EMP-${pad(index + 1)}`, name),
  mobile: `93000 000${String(index + 1).padStart(2, "0")}`,
  email: "",
  address: "",
  joiningDate: `20${String(17 + (index % 8)).padStart(2, "0")}-0${1 + (index % 9)}-15`,
  departmentId: category("department", department),
  designation,
  employeeType,
  shift: "General",
  supervisorId: index === 0 ? "" : index === 5 ? "emp-5" : "emp-1",
  notes: "",
}));

/** name, category, work centre, type, operator, capacity, unit, status */
const machineRows: [string, string, string, string, string, number, string, RecordStatus?][] = [
  ["Hydraulic Shearing Machine", "Cutting Equipment", "Sheet Cutting", "Semi-Automatic", "emp-2", 40, "sheets / hour"],
  ["CNC Punching Machine", "Forming Equipment", "Punching", "CNC", "emp-3", 300, "holes / hour"],
  ["Press Brake 100 T", "Forming Equipment", "Press Brake / Bending", "CNC", "emp-4", 120, "bends / hour"],
  ["MIG Welding Station 1", "Joining Equipment", "Welding", "Manual", "emp-6", 12, "doors / shift"],
  ["Spot Welding Machine", "Joining Equipment", "Welding", "Semi-Automatic", "emp-5", 20, "doors / shift", "maintenance"],
  ["Surface Grinding Bench", "Finishing Equipment", "Grinding", "Manual", "emp-7", 16, "doors / shift"],
  ["Pre-treatment Line", "Finishing Equipment", "Surface Treatment", "Semi-Automatic", "emp-8", 25, "doors / shift"],
  ["Powder Coating Booth", "Finishing Equipment", "Powder Coating", "Semi-Automatic", "emp-8", 25, "doors / shift"],
  ["Assembly Jig Table", "Joining Equipment", "Assembly", "Fixture / Station", "emp-11", 18, "doors / shift"],
  ["Inspection Bench", "Inspection Equipment", "Quality Inspection", "Fixture / Station", "emp-9", 30, "doors / shift"],
];

const seedMachines: MasterData["machines"] = machineRows.map(
  ([name, categoryName, workCentre, machineType, operatorId, capacity, capacityUnit, status], index) => ({
    ...base(`mc-${index + 1}`, `MC-${pad(index + 1)}`, name, status),
    categoryId: category("machine", categoryName),
    workCentreId: category("work_centre", workCentre),
    machineType,
    manufacturer: "",
    modelNumber: "",
    serialNumber: "",
    installationDate: "",
    capacity,
    capacityUnit,
    location: "Shop floor",
    operatorId,
    maintenanceNotes: status === "maintenance" ? "Awaiting electrode arm service." : "",
  }),
);

export const masterSeed: MasterData = {
  products: seedProducts,
  materials: seedMaterials,
  suppliers: seedSuppliers,
  customers: seedCustomers,
  employees: seedEmployees,
  machines: seedMachines,
  warehouses: seedWarehouses,
  categories,
  units,
};
