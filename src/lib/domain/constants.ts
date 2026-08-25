import type {
  ApartmentCategory,
  ApartmentStatus,
  AppRole,
  AttendanceEventType,
  AttendanceExceptionCode,
  TimesheetStatus,
  EmployeeDepartment,
  TaskActivityType,
  TaskPriority,
  TaskStatus,
  CleaningType,
  HousekeepingPhotoContext,
  MaintenanceCategory,
  MaintenanceImpact,
  MaintenancePhotoContext,
  MaintenanceSeverity,
  PersonalTodoScope,
  InventoryCategory,
  InventoryAssetCondition,
  InventoryAssetEventType,
  InventoryAssetStatus,
  InventoryAssetType,
  InventoryItemKind,
  InventoryLocationType,
  InventoryMovementType,
  InventoryUnit,
  InventoryArea,
  InventoryRecordType,
  EmployeeSex,
  EmployeeFileType,
} from "@/types/database";

export const INVENTORY_AREAS: readonly InventoryArea[] = [
  "bedroom", "living_area", "kitchen", "bathroom", "laundry", "cleaning",
  "guest_consumables", "electronics", "safety", "access_keys", "balcony_outdoor",
  "pet_equipment", "maintenance", "linen_store", "housekeeping_store", "property_building",
];
export const INVENTORY_AREA_LABELS: Record<InventoryArea, string> = {
  bedroom: "Bedroom", living_area: "Living area", kitchen: "Kitchen", bathroom: "Bathroom",
  laundry: "Laundry", cleaning: "Cleaning", guest_consumables: "Guest consumables",
  electronics: "Electronics", safety: "Safety", access_keys: "Access & keys",
  balcony_outdoor: "Balcony & outdoor", pet_equipment: "Pet equipment", maintenance: "Maintenance",
  linen_store: "Linen store", housekeeping_store: "Housekeeping store", property_building: "Property & building",
};
export const INVENTORY_RECORD_TYPE_LABELS: Record<InventoryRecordType, string> = {
  fixed_asset: "Fixed asset", reusable_stock: "Reusable item", consumable: "Consumable",
  maintenance_part: "Maintenance part", safety_access: "Safety / access",
};

export const APARTMENT_CATEGORIES: readonly ApartmentCategory[] = ["Studio", "Premium", "Superior"];

export const EMPLOYEE_SEXES: readonly EmployeeSex[] = ["female", "male", "diverse", "not_specified"];
export const EMPLOYEE_SEX_LABELS: Record<EmployeeSex, string> = {
  female: "Female",
  male: "Male",
  diverse: "Diverse",
  not_specified: "Not specified",
};
export const EMPLOYEE_FILE_TYPES: readonly EmployeeFileType[] = [
  "residence_permit", "proof_of_accommodation", "bank_details", "other",
];
export const EMPLOYEE_FILE_TYPE_LABELS: Record<EmployeeFileType, string> = {
  profile_photo: "Profile photo",
  residence_permit: "Residence permit",
  proof_of_accommodation: "Proof of accommodation",
  bank_details: "Bank details",
  other: "Other document",
};

export const INVENTORY_CATEGORIES: readonly InventoryCategory[] = [
  "linen_bedding", "towels", "guest_consumables", "cleaning_supplies",
  "housekeeping_equipment", "kitchen_inventory", "bathroom_inventory",
  "furniture_apartment_equipment", "electronics_appliances", "maintenance_stock",
  "keys_access", "safety_equipment", "laundry_stock", "welcome_guest_items",
  "office_staff_supplies", "other",
];
export const INVENTORY_CATEGORY_LABELS: Record<InventoryCategory, string> = {
  linen_bedding: "Linen & bedding", towels: "Towels", guest_consumables: "Guest consumables",
  cleaning_supplies: "Cleaning supplies", housekeeping_equipment: "Housekeeping equipment",
  kitchen_inventory: "Kitchen inventory", bathroom_inventory: "Bathroom inventory",
  furniture_apartment_equipment: "Furniture & apartment equipment",
  electronics_appliances: "Electronics & appliances", maintenance_stock: "Maintenance stock",
  keys_access: "Keys & access", safety_equipment: "Safety equipment", laundry_stock: "Laundry stock",
  welcome_guest_items: "Welcome / guest items", office_staff_supplies: "Office / staff supplies", other: "Other",
};
export const INVENTORY_ITEM_KINDS: readonly InventoryItemKind[] = ["consumable", "reusable"];
export const INVENTORY_ITEM_KIND_LABELS: Record<InventoryItemKind, string> = { consumable: "Consumable stock", reusable: "Reusable pooled stock" };
export const INVENTORY_UNITS: readonly InventoryUnit[] = [
  "each", "pack", "box", "bottle", "roll", "litre", "kilogram",
];
export const INVENTORY_UNIT_LABELS: Record<InventoryUnit, string> = {
  each: "Each", pack: "Pack", box: "Box", bottle: "Bottle", roll: "Roll",
  litre: "Litre", kilogram: "Kilogram",
};
export const INVENTORY_MOVEMENT_TYPES: readonly InventoryMovementType[] = ["received", "consumed", "correction"];
export const INVENTORY_MOVEMENT_LABELS: Record<InventoryMovementType, string> = {
  received: "Stock received", consumed: "Stock used", correction: "Correction",
  transfer_out: "Transferred out", transfer_in: "Transferred in",
};
export const INVENTORY_LOCATION_TYPES: readonly InventoryLocationType[] = ["central_store", "housekeeping_store", "maintenance_store", "laundry", "apartment", "employee", "repair", "retired", "other"];
export const INVENTORY_LOCATION_TYPE_LABELS: Record<InventoryLocationType, string> = {
  central_store: "Central warehouse", housekeeping_store: "Housekeeping store", maintenance_store: "Maintenance store",
  laundry: "Laundry", apartment: "Apartment", employee: "Assigned employee", repair: "Repair", retired: "Retired / disposal", other: "Other",
};
export const INVENTORY_ASSET_TYPES: readonly InventoryAssetType[] = ["equipment", "appliance", "furniture", "safety", "key_access", "other"];
export const INVENTORY_ASSET_TYPE_LABELS: Record<InventoryAssetType, string> = { equipment: "Equipment", appliance: "Appliance", furniture: "Furniture", safety: "Safety equipment", key_access: "Key / access item", other: "Other asset" };
export const INVENTORY_ASSET_CONDITIONS: readonly InventoryAssetCondition[] = ["new", "good", "fair", "poor", "damaged"];
export const INVENTORY_ASSET_CONDITION_LABELS: Record<InventoryAssetCondition, string> = { new: "New", good: "Good", fair: "Fair", poor: "Poor", damaged: "Damaged" };
export const INVENTORY_ASSET_STATUSES: readonly InventoryAssetStatus[] = ["available", "assigned", "in_repair", "lost", "retired"];
export const INVENTORY_ASSET_STATUS_LABELS: Record<InventoryAssetStatus, string> = { available: "Available", assigned: "Assigned", in_repair: "In repair", lost: "Lost", retired: "Retired" };
export const INVENTORY_ASSET_EVENT_LABELS: Record<InventoryAssetEventType, string> = { registered: "Registered", assigned: "Assigned", returned: "Returned", moved: "Moved", condition_changed: "Condition updated", sent_to_repair: "Sent to repair", returned_from_repair: "Returned from repair", reported_lost: "Reported lost", retired: "Retired" };

export const PERSONAL_TODO_SCOPES: readonly PersonalTodoScope[] = ["company", "personal"];
export const PERSONAL_TODO_SCOPE_LABELS: Record<PersonalTodoScope, string> = {
  company: "Company",
  personal: "Personal",
};

export const MAINTENANCE_CATEGORIES: readonly MaintenanceCategory[] = [
  "plumbing", "electrical", "heating_cooling", "appliance", "furniture", "access_lock",
  "internet_wifi", "structural", "bathroom", "kitchen", "safety", "general", "other",
];
export const MAINTENANCE_CATEGORY_LABELS: Record<MaintenanceCategory, string> = {
  plumbing: "Plumbing", electrical: "Electrical", heating_cooling: "Heating / cooling",
  appliance: "Appliance", furniture: "Furniture", access_lock: "Access / lock",
  internet_wifi: "Internet / Wi-Fi", structural: "Structural", bathroom: "Bathroom",
  kitchen: "Kitchen", safety: "Safety", general: "General", other: "Other",
};
export const MAINTENANCE_SEVERITIES: readonly MaintenanceSeverity[] = ["minor", "moderate", "major", "critical"];
export const MAINTENANCE_SEVERITY_LABELS: Record<MaintenanceSeverity, string> = {
  minor: "Minor", moderate: "Moderate", major: "Major", critical: "Critical",
};
export const MAINTENANCE_IMPACTS: readonly MaintenanceImpact[] = ["none", "degraded", "out_of_service"];
export const MAINTENANCE_IMPACT_LABELS: Record<MaintenanceImpact, string> = {
  none: "No operational impact", degraded: "Degraded", out_of_service: "Out of service",
};
export const MAINTENANCE_PHOTO_CONTEXTS: readonly MaintenancePhotoContext[] = [
  "reported_problem", "diagnostic", "during_repair", "repaired_condition", "damage", "other",
];
export const MAINTENANCE_PHOTO_CONTEXT_LABELS: Record<MaintenancePhotoContext, string> = {
  reported_problem: "Reported problem", diagnostic: "Diagnostic", during_repair: "During repair",
  repaired_condition: "Repaired condition", damage: "Damage", other: "Other",
};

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

export const CLEANING_TYPES: readonly CleaningType[] = ["checkout", "routine", "deep", "linen_service"];
export const CLEANING_TYPE_LABELS: Record<CleaningType, string> = {
  checkout: "Checkout",
  routine: "Routine",
  deep: "Deep clean",
  linen_service: "Linen service",
};

export const HOUSEKEEPING_PHOTO_CONTEXTS: readonly HousekeepingPhotoContext[] = [
  "general", "bedroom", "bathroom", "kitchen", "damage", "final_condition",
];
export const HOUSEKEEPING_PHOTO_CONTEXT_LABELS: Record<HousekeepingPhotoContext, string> = {
  general: "General progress",
  bedroom: "Bedroom",
  bathroom: "Bathroom",
  kitchen: "Kitchen",
  damage: "Damage / issue",
  final_condition: "Final condition",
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

export const TASK_PRIORITIES: readonly TaskPriority[] = [
  "low",
  "normal",
  "high",
  "urgent",
];

export const TASK_PRIORITY_LABELS: Record<TaskPriority, string> = {
  low: "Low",
  normal: "Normal",
  high: "High",
  urgent: "Urgent",
};

export const TASK_STATUSES: readonly TaskStatus[] = [
  "todo",
  "in_progress",
  "review",
  "completed",
  "rejected",
  "cancelled",
];

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  todo: "To do",
  in_progress: "In progress",
  review: "Waiting for review",
  completed: "Completed",
  rejected: "Rejected",
  cancelled: "Cancelled",
};

export const TASK_ACTIVITY_LABELS: Record<TaskActivityType, string> = {
  created: "Task created",
  assigned: "Task assigned",
  reassigned: "Task reassigned",
  unassigned: "Task unassigned",
  started: "Work started",
  submitted_review: "Submitted for review",
  rejected: "Review rejected",
  reopened: "Work reopened",
  completed: "Task completed",
  cancelled: "Task cancelled",
  checklist_completed: "Checklist item completed",
  comment_added: "Comment added",
  attachment_added: "Image attached",
};

export const ATTENDANCE_EXCEPTION_LABELS: Record<AttendanceExceptionCode, string> = {
  missing_clock_out: "Missing clock-out",
  missing_clock_in: "Missing clock-in",
  open_break: "Unfinished break",
  late_arrival: "Late arrival",
  early_departure: "Early departure",
  unscheduled_work: "Unscheduled work",
};

export const ATTENDANCE_EVENT_LABELS: Record<AttendanceEventType, string> = {
  clocked_in: "Clocked in",
  break_started: "Break started",
  break_ended: "Break ended",
  clocked_out: "Clocked out",
  session_corrected: "Attendance corrected",
  break_corrected: "Break corrected",
  missing_punch_resolved: "Missing punch resolved",
  timesheet_submitted: "Timesheet submitted",
  timesheet_approved: "Timesheet approved",
  timesheet_returned: "Timesheet returned",
  timesheet_reopened: "Timesheet reopened",
  schedule_created: "Schedule created",
  schedule_updated: "Schedule updated",
  schedule_cancelled: "Schedule cancelled",
  settings_updated: "Attendance policy updated",
};

export const TIMESHEET_STATUS_LABELS: Record<TimesheetStatus, string> = {
  open: "Open",
  submitted: "Submitted",
  approved: "Approved",
  returned: "Returned",
};

export const ATTENDANCE_STATE_LABELS = {
  working: "Working now",
  on_break: "On break",
  not_clocked_in: "Not clocked in",
  finished: "Finished",
} as const;
