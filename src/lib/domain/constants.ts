import type {
  ApartmentStatus,
  AppRole,
  EmployeeDepartment,
  TaskActivityType,
  TaskPriority,
  TaskStatus,
  CleaningType,
  HousekeepingPhotoContext,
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
