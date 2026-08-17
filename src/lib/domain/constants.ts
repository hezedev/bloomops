import type {
  ApartmentStatus,
  AppRole,
  EmployeeDepartment,
} from "@/types/database";

export const APP_ROLES: readonly AppRole[] = [
  "owner_admin",
  "manager",
  "housekeeping",
  "maintenance",
];

export const ROLE_LABELS: Record<AppRole, string> = {
  owner_admin: "Owner / Admin",
  manager: "Manager",
  housekeeping: "Housekeeping",
  maintenance: "Maintenance",
};

export const APARTMENT_STATUSES: readonly ApartmentStatus[] = [
  "vacant",
  "occupied",
  "cleaning_required",
  "cleaning",
  "inspection",
  "ready",
  "maintenance",
];

export const APARTMENT_STATUS_LABELS: Record<ApartmentStatus, string> = {
  vacant: "Vacant",
  occupied: "Occupied",
  cleaning_required: "Cleaning required",
  cleaning: "Cleaning",
  inspection: "Inspection",
  ready: "Ready",
  maintenance: "Maintenance",
};

export const EMPLOYEE_DEPARTMENTS: readonly EmployeeDepartment[] = [
  "administration",
  "management",
  "housekeeping",
  "maintenance",
  "operations",
];

export const DEPARTMENT_LABELS: Record<EmployeeDepartment, string> = {
  administration: "Administration",
  management: "Management",
  housekeeping: "Housekeeping",
  maintenance: "Maintenance",
  operations: "Operations",
};
