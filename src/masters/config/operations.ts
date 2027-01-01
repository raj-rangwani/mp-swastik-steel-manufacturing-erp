import { Cog, Users, Warehouse } from "lucide-react";
import type { EmployeeMaster, WarehouseMaster } from "@/types/masters";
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
} from "./shared";
import type { ModuleDef } from "./types";

const EMPLOYEE_TYPES = [
  "Worker",
  "Supervisor",
  "Machine Operator",
  "Quality Inspector",
  "Storekeeper",
  "Production Manager",
  "Administrator",
];
const SHIFTS = ["General", "Shift A", "Shift B", "Shift C"];
const MACHINE_TYPES = ["Manual", "Semi-Automatic", "CNC", "Fixture / Station"];
const CAPACITY_UNITS = ["sheets / hour", "holes / hour", "bends / hour", "metres / hour", "doors / shift", "kg"];
const WAREHOUSE_TYPES = ["Raw Material", "Components", "Work in Progress", "Finished Goods", "Dispatch", "Scrap"];
export const LOCATION_KINDS = ["Rack", "Shelf", "Floor Area", "Bay", "Bin"];
const MACHINE_STATUSES = ["active", "inactive", "maintenance"] as const;

export const employeeModule: ModuleDef = {
  key: "employees",
  slug: "employees",
  title: "Employee / Worker Master",
  singular: "Employee",
  description: "People who run production, quality, stores and dispatch.",
  icon: Users,
  codePrefix: "EMP",
  codeLabel: "Employee ID",
  nameLabel: "Full Name",
  allowDuplicateNames: true,
  defaults: () => ({ employeeType: "Worker", shift: "General" }),
  sections: [
    {
      title: "Personal details",
      fields: [
        codeField("Employee ID"),
        nameField("Full Name"),
        {
          key: "mobile",
          label: "Contact Number",
          type: "text",
          format: "phone",
          required: true,
          validate: (value, _values, data, recordId) => {
            const digits = String(value).replace(/\D/g, "");
            const owner = data.employees.find((item) => item.id !== recordId && item.mobile.replace(/\D/g, "") === digits);
            return digits && owner ? `Already recorded for ${owner.name} (${owner.code}).` : undefined;
          },
        },
        { key: "email", label: "Email", type: "text", format: "email" },
        { key: "address", label: "Address", type: "textarea", wide: true },
      ],
    },
    {
      title: "Employment",
      fields: [
        { key: "joiningDate", label: "Joining Date", type: "date", required: true },
        { key: "departmentId", label: "Department", type: "ref", ref: { master: "categories", categoryType: "department" }, required: true },
        { key: "designation", label: "Designation", type: "text", required: true },
        { key: "employeeType", label: "Employee Type", type: "select", options: EMPLOYEE_TYPES, required: true },
        { key: "shift", label: "Shift", type: "select", options: SHIFTS },
        {
          key: "supervisorId",
          label: "Reporting Supervisor",
          type: "ref",
          ref: { master: "employees" },
          validate: (value, _values, data, recordId) => {
            // Walk up the reporting line so no one ends up above themselves.
            const seen = new Set<string>();
            let current = String(value ?? "");
            while (current && !seen.has(current)) {
              if (current === recordId) return "This would create a circular reporting line.";
              seen.add(current);
              current = (data.employees as EmployeeMaster[]).find((item) => item.id === current)?.supervisorId ?? "";
            }
            return undefined;
          },
        },
        statusField(),
        { key: "notes", label: "Notes", type: "textarea", wide: true },
      ],
    },
  ],
  columns: [
    codeColumn("Employee ID"),
    nameColumn("Employee Name"),
    { key: "department", label: "Department", value: (record, data) => nameOf(data, "categories", record.departmentId) },
    textColumn("designation", "Designation"),
    textColumn("mobile", "Contact Number"),
    textColumn("joiningDate", "Joining Date"),
  ],
  filters: [
    categoryFilter("department", "departmentId", "Department"),
    fieldFilter("employeeType", "Type", EMPLOYEE_TYPES),
    statusFilter(),
  ],
  summary: (data) => [
    ...countSummary("Employees", data.employees),
    { label: "Departments Staffed", value: distinct(data.employees.map((item) => item.departmentId)) },
  ],
};

export const machineModule: ModuleDef = {
  key: "machines",
  slug: "machines",
  title: "Machine / Work Centre Master",
  singular: "Machine",
  description: "Equipment and stations, grouped by work centre.",
  icon: Cog,
  codePrefix: "MC",
  codeLabel: "Machine Code",
  nameLabel: "Machine Name",
  statuses: [...MACHINE_STATUSES],
  defaults: () => ({ machineType: "Manual" }),
  sections: [
    {
      title: "Machine details",
      fields: [
        codeField("Machine Code"),
        nameField("Machine Name"),
        { key: "categoryId", label: "Machine Category", type: "ref", ref: { master: "categories", categoryType: "machine" }, required: true },
        { key: "workCentreId", label: "Work Centre", type: "ref", ref: { master: "categories", categoryType: "work_centre" }, required: true },
        { key: "machineType", label: "Machine Type", type: "select", options: MACHINE_TYPES, required: true },
        statusField([...MACHINE_STATUSES]),
      ],
    },
    {
      title: "Make and installation",
      fields: [
        { key: "manufacturer", label: "Manufacturer", type: "text" },
        { key: "modelNumber", label: "Model Number", type: "text" },
        { key: "serialNumber", label: "Serial Number", type: "text" },
        { key: "installationDate", label: "Installation Date", type: "date" },
      ],
    },
    {
      title: "Operation",
      fields: [
        { key: "capacity", label: "Capacity", type: "number", positive: true },
        { key: "capacityUnit", label: "Capacity Unit", type: "select", options: CAPACITY_UNITS },
        { key: "location", label: "Location", type: "text" },
        { key: "operatorId", label: "Responsible Operator", type: "ref", ref: { master: "employees" } },
        { key: "maintenanceNotes", label: "Maintenance Notes", type: "textarea", wide: true },
      ],
    },
  ],
  columns: [
    codeColumn("Machine Code"),
    nameColumn("Machine Name"),
    { key: "workCentre", label: "Work Centre", value: (record, data) => nameOf(data, "categories", record.workCentreId) },
    textColumn("machineType", "Machine Type"),
    textColumn("location", "Location"),
    { key: "capacity", label: "Capacity", value: (record) => (record.capacity ? `${record.capacity} ${record.capacityUnit ?? ""}` : "—") },
  ],
  filters: [
    categoryFilter("work_centre", "workCentreId", "Work Centre"),
    categoryFilter("machine"),
    statusFilter([...MACHINE_STATUSES]),
  ],
  summary: (data) => [
    { label: "Total Machines", value: data.machines.length },
    { label: "Active Machines", value: data.machines.filter((item) => item.status === "active").length },
    { label: "Under Maintenance", value: data.machines.filter((item) => item.status === "maintenance").length },
    { label: "Work Centres Used", value: distinct(data.machines.map((item) => item.workCentreId)) },
  ],
};

export const warehouseModule: ModuleDef = {
  key: "warehouses",
  slug: "warehouses",
  title: "Warehouse Master",
  singular: "Warehouse",
  description: "Stores, work areas and the storage locations inside them.",
  icon: Warehouse,
  codePrefix: "WH",
  codeLabel: "Warehouse Code",
  nameLabel: "Warehouse Name",
  defaults: () => ({ warehouseType: "Raw Material" }),
  searchText: (record) => ((record as unknown as WarehouseMaster).locations ?? []).map((item) => item.name).join(" "),
  sections: [
    {
      title: "Warehouse details",
      fields: [
        codeField("Warehouse Code"),
        nameField("Warehouse Name"),
        { key: "warehouseType", label: "Warehouse Type", type: "select", options: WAREHOUSE_TYPES, required: true },
        { key: "location", label: "Location", type: "text", required: true },
        { key: "responsibleId", label: "Responsible Person", type: "ref", ref: { master: "employees" } },
        { key: "contactNumber", label: "Contact Number", type: "text", format: "phone" },
        statusField(),
        { key: "address", label: "Address", type: "textarea", wide: true },
        { key: "description", label: "Description", type: "textarea", wide: true },
      ],
    },
    {
      title: "Storage locations",
      description: "Racks, shelves and areas within this warehouse.",
      fields: [{ key: "locations", label: "Storage Locations", type: "locations", wide: true }],
    },
  ],
  columns: [
    codeColumn("Warehouse Code"),
    nameColumn("Warehouse Name"),
    textColumn("warehouseType", "Type"),
    textColumn("location", "Location"),
    { key: "responsible", label: "Responsible Person", value: (record, data) => nameOf(data, "employees", record.responsibleId) },
    { key: "locations", label: "Storage Locations", value: (record) => (record as unknown as WarehouseMaster).locations?.length ?? 0, align: "right" },
  ],
  filters: [fieldFilter("warehouseType", "Type", WAREHOUSE_TYPES), statusFilter()],
  summary: (data) => [
    ...countSummary("Warehouses", data.warehouses),
    { label: "Storage Locations", value: data.warehouses.reduce((sum, item) => sum + (item.locations?.length ?? 0), 0) },
  ],
};
