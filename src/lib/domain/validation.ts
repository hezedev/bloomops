import { z } from "zod";

import {
  APARTMENT_CATEGORIES,
  APARTMENT_STATUSES,
  EMPLOYEE_DEPARTMENTS,
  TASK_PRIORITIES,
  CLEANING_TYPES,
  MAINTENANCE_CATEGORIES,
  MAINTENANCE_IMPACTS,
  MAINTENANCE_SEVERITIES,
  PERSONAL_TODO_SCOPES,
  INVENTORY_CATEGORIES,
  INVENTORY_ASSET_CONDITIONS,
  INVENTORY_ASSET_STATUSES,
  INVENTORY_ASSET_TYPES,
  INVENTORY_ITEM_KINDS,
  INVENTORY_LOCATION_TYPES,
  INVENTORY_MOVEMENT_TYPES,
  INVENTORY_UNITS,
} from "@/lib/domain/constants";

const optionalText = (maximum: number) =>
  z.preprocess(
    (value) => (value == null || (typeof value === "string" && value.trim() === "") ? null : value),
    z.string().trim().max(maximum).nullable(),
  );

const optionalEmail = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? null : value),
  z.string().trim().email("Enter a valid email address.").max(254).nullable(),
);

const optionalDate = z.preprocess(
  (value) => (value == null || (typeof value === "string" && value.trim() === "") ? null : value),
  z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a valid date.")
    .nullable(),
);

export const loginSchema = z.object({
  identifier: z.string().trim().min(1, "Enter your email or username.").max(254),
  password: z.string().min(1, "Enter your password."),
});

export const apartmentSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Apartment number or name is required.")
    .max(80),
  apartment_type: z.enum(APARTMENT_CATEGORIES, { error: "Choose a Bloom apartment category." }),
  floor: z.string().trim().min(1, "Floor is required.").max(40),
  status: z.enum(APARTMENT_STATUSES),
  notes: optionalText(2000),
});

export const employeeSchema = z.object({
  first_name: z.string().trim().min(1, "First name is required.").max(80),
  last_name: z.string().trim().min(1, "Last name is required.").max(80),
  email: optionalEmail,
  phone: optionalText(40),
  department: z.enum(EMPLOYEE_DEPARTMENTS),
  job_title: z.string().trim().min(1, "Job title is required.").max(120),
  start_date: optionalDate,
  date_of_birth: optionalDate.refine(
    (value) => value === null || (value >= "1900-01-01" && value <= new Date().toISOString().slice(0, 10)),
    "Enter a valid date of birth.",
  ),
  nationality: optionalText(80),
  sex: z.preprocess(
    (value) => (value == null || (typeof value === "string" && value.trim() === "") ? null : value),
    z.enum(["female", "male", "diverse", "not_specified"]).nullable(),
  ),
  notes: optionalText(2000),
});

const optionalUuid = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? null : value),
  z.string().uuid().nullable(),
);

const optionalDateTime = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? null : value),
  z.string().datetime({ local: true }).nullable(),
);

export const taskSchema = z.object({
  title: z.string().trim().min(1, "Task title is required.").max(160),
  instructions: optionalText(5000),
  apartment_id: optionalUuid,
  task_type: z.string().trim().min(1, "Task type is required.").max(80),
  priority: z.enum(TASK_PRIORITIES),
  assigned_employee_id: optionalUuid,
  due_at: optionalDateTime,
});

export const taskCommentSchema = z.object({
  body: z.string().trim().min(1, "Enter a comment.").max(2000),
});

export const checklistItemSchema = z.object({
  description: z.string().trim().min(1, "Enter a checklist item.").max(500),
  is_required: z.boolean(),
});

export const personalTodoSchema = z.object({
  title: z.string().trim().min(1, "Add a to-do title.").max(200, "Keep the title to 200 characters or fewer."),
  notes: optionalText(2000),
  scope: z.enum(PERSONAL_TODO_SCOPES),
  due_on: optionalDate,
});

export const inventoryItemSchema = z.object({
  name: z.string().trim().min(1, "Item name is required.").max(160),
  sku: z.string().trim().min(1, "SKU is required.").max(60).regex(/^[A-Za-z0-9][A-Za-z0-9._-]*$/, "Use letters, numbers, dots, dashes, or underscores."),
  category: z.enum(INVENTORY_CATEGORIES),
  item_kind: z.enum(INVENTORY_ITEM_KINDS),
  unit: z.enum(INVENTORY_UNITS),
  default_location_id: z.string().uuid("Choose a default location."),
  reorder_level: z.coerce.number().int("Use a whole number.").min(0, "Reorder level cannot be negative.").max(1_000_000),
  notes: optionalText(2000),
});

export const inventoryAdjustmentSchema = z.object({
  movement_type: z.enum(INVENTORY_MOVEMENT_TYPES),
  quantity: z.coerce.number().int("Use a whole number.").min(1, "Enter at least 1.").max(1_000_000),
  reason: z.string().trim().min(3, "Add a reason of at least 3 characters.").max(500),
  correction_direction: z.enum(["increase", "decrease"]).optional(),
  location_id: z.string().uuid("Choose a location."),
});

export const inventoryTransferSchema = z.object({
  from_location_id: z.string().uuid("Choose a source location."),
  to_location_id: z.string().uuid("Choose a destination."),
  quantity: z.coerce.number().int("Use a whole number.").min(1, "Enter at least 1.").max(1_000_000),
  reason: z.string().trim().min(3, "Add a reason of at least 3 characters.").max(500),
}).refine((value) => value.from_location_id !== value.to_location_id, { path: ["to_location_id"], message: "Choose a different destination." });

export const inventoryLocationSchema = z.object({
  name: z.string().trim().min(1, "Location name is required.").max(120),
  location_type: z.enum(INVENTORY_LOCATION_TYPES),
  apartment_id: optionalUuid,
  employee_id: optionalUuid,
  notes: optionalText(1000),
}).superRefine((value, context) => {
  if (value.location_type === "apartment" && !value.apartment_id) context.addIssue({ code: "custom", path: ["apartment_id"], message: "Choose an apartment." });
  if (value.location_type === "employee" && !value.employee_id) context.addIssue({ code: "custom", path: ["employee_id"], message: "Choose an employee." });
});

export const inventoryAssetSchema = z.object({
  asset_tag: z.string().trim().min(1, "Asset ID is required.").max(60).regex(/^[A-Za-z0-9][A-Za-z0-9._-]*$/, "Use letters, numbers, dots, dashes, or underscores."),
  name: z.string().trim().min(1, "Asset name is required.").max(160),
  asset_type: z.enum(INVENTORY_ASSET_TYPES),
  category: z.enum(INVENTORY_CATEGORIES),
  serial_number: optionalText(120),
  key_code: optionalText(120),
  access_scope: optionalText(240),
  condition: z.enum(INVENTORY_ASSET_CONDITIONS),
  current_location_id: optionalUuid,
  assigned_employee_id: optionalUuid,
  purchase_date: optionalDate,
  purchase_price: z.preprocess((value) => value == null || value === "" ? null : value, z.coerce.number().min(0).max(100_000_000).nullable()),
  warranty_expires_on: optionalDate,
  notes: optionalText(2000),
}).superRefine((value, context) => {
  if (value.asset_type === "key_access" && !value.access_scope) context.addIssue({ code: "custom", path: ["access_scope"], message: "Describe what this key or fob opens." });
  if (value.current_location_id && value.assigned_employee_id) context.addIssue({ code: "custom", path: ["assigned_employee_id"], message: "Choose either a location or an employee holder, not both." });
});

export const inventoryAssetTransitionSchema = z.object({
  status: z.enum(INVENTORY_ASSET_STATUSES),
  condition: z.enum(INVENTORY_ASSET_CONDITIONS),
  location_id: optionalUuid,
  employee_id: optionalUuid,
  note: z.string().trim().min(3, "Add a note of at least 3 characters.").max(1000),
});

export const housekeepingJobSchema = z.object({
  apartment_id: z.string().uuid("Choose an apartment."),
  cleaning_type: z.enum(CLEANING_TYPES),
  template_id: z.string().uuid("Choose a checklist template."),
  assigned_employee_id: optionalUuid,
  priority: z.enum(TASK_PRIORITIES),
  due_at: optionalDateTime,
  instructions: optionalText(5000),
  requires_final_photo: z.boolean(),
});

export const maintenanceIssueSchema = z.object({
  title: z.string().trim().min(1, "Issue title is required.").max(160),
  description: z.string().trim().min(1, "Describe the reported problem.").max(5000),
  apartment_id: optionalUuid,
  location_description: optionalText(240),
  category: z.enum(MAINTENANCE_CATEGORIES),
  severity: z.enum(MAINTENANCE_SEVERITIES),
  operational_impact: z.enum(MAINTENANCE_IMPACTS),
  priority: z.enum(TASK_PRIORITIES),
  assigned_employee_id: optionalUuid,
  due_at: optionalDateTime,
  source_housekeeping_job_id: optionalUuid,
}).superRefine((value, context) => {
  if (!value.apartment_id && !value.location_description) {
    context.addIssue({ code: "custom", path: ["location_description"], message: "Choose an apartment or describe the internal location." });
  }
  if (value.severity === "critical" && !["high", "urgent"].includes(value.priority)) {
    context.addIssue({ code: "custom", path: ["priority"], message: "Critical issues require high or urgent priority." });
  }
  if (value.operational_impact === "out_of_service" && !value.apartment_id) {
    context.addIssue({ code: "custom", path: ["operational_impact"], message: "Out-of-service impact requires an apartment." });
  }
});

export const maintenanceWorkSchema = z.object({
  diagnostic_notes: optionalText(5000),
  work_performed: optionalText(5000),
  parts_notes: optionalText(3000),
  resolution_summary: optionalText(3000),
});

const localTime = z.string().regex(/^\d{2}:\d{2}$/, "Use a valid time.");

export const workScheduleSchema = z
  .object({
    employee_id: z.string().uuid("Choose an employee."),
    work_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a valid date."),
    start_local: localTime,
    end_local: localTime,
    unpaid_break_minutes: z.coerce
      .number()
      .int("Use whole minutes.")
      .min(0, "Break minutes cannot be negative.")
      .max(480, "Break minutes cannot exceed 480."),
    notes: optionalText(1000),
  })
  .superRefine((value, context) => {
    if (value.start_local === value.end_local) {
      context.addIssue({
        code: "custom",
        path: ["end_local"],
        message: "Scheduled end must differ from the start.",
      });
    }
  });

const correctionMoment = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Use a valid local date and time.");

export const attendanceCorrectionSchema = z
  .object({
    clocked_in_local: correctionMoment,
    clocked_out_local: z.preprocess(
      (value) => (typeof value === "string" && value.trim() === "" ? null : value),
      correctionMoment.nullable(),
    ),
    reason: z.string().trim().min(5, "Explain the correction in at least 5 characters.").max(1000),
  })
  .superRefine((value, context) => {
    if (value.clocked_out_local && value.clocked_out_local <= value.clocked_in_local) {
      context.addIssue({
        code: "custom",
        path: ["clocked_out_local"],
        message: "Clock-out must be after clock-in.",
      });
    }
  });

export const attendanceSettingsSchema = z.object({
  late_grace_minutes: z.coerce.number().int().min(0).max(120),
  early_departure_grace_minutes: z.coerce.number().int().min(0).max(120),
});

export const timesheetReviewSchema = z.object({
  action: z.enum(["approve", "return", "reopen"]),
  note: optionalText(1000),
});

export type WorkScheduleInput = z.infer<typeof workScheduleSchema>;
export type AttendanceCorrectionInput = z.infer<typeof attendanceCorrectionSchema>;

export type ApartmentInput = z.infer<typeof apartmentSchema>;
export type EmployeeInput = z.infer<typeof employeeSchema>;
export type TaskInput = z.infer<typeof taskSchema>;
export type PersonalTodoInput = z.infer<typeof personalTodoSchema>;
export type InventoryItemInput = z.infer<typeof inventoryItemSchema>;
export type HousekeepingJobInput = z.infer<typeof housekeepingJobSchema>;
export type MaintenanceIssueInput = z.infer<typeof maintenanceIssueSchema>;

export type FormState = {
  message: string;
  fieldErrors?: Record<string, string[]>;
  success?: boolean;
};

export const INITIAL_FORM_STATE: FormState = { message: "" };
