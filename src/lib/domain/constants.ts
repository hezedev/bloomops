import type {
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
} from "@/types/database";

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
