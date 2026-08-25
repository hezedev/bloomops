export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type AppRole =
  | "owner_admin"
  | "manager"
  | "housekeeping"
  | "maintenance";

export type ApartmentStatus =
  | "vacant"
  | "occupied"
  | "cleaning_required"
  | "cleaning"
  | "inspection"
  | "ready"
  | "maintenance";

export type ApartmentCategory = "Studio" | "Premium" | "Superior";

export type EmployeeDepartment =
  | "administration"
  | "management"
  | "housekeeping"
  | "maintenance"
  | "operations";

export type EmployeeSex = "female" | "male" | "diverse" | "not_specified";
export type EmployeeFileType =
  | "profile_photo"
  | "residence_permit"
  | "proof_of_accommodation"
  | "bank_details"
  | "other";

export type TaskPriority = "low" | "normal" | "high" | "urgent";

export type PersonalTodoScope = "company" | "personal";

export type InventoryCategory =
  | "linen_bedding"
  | "towels"
  | "guest_consumables"
  | "cleaning_supplies"
  | "housekeeping_equipment"
  | "kitchen_inventory"
  | "bathroom_inventory"
  | "furniture_apartment_equipment"
  | "electronics_appliances"
  | "maintenance_stock"
  | "keys_access"
  | "safety_equipment"
  | "laundry_stock"
  | "welcome_guest_items"
  | "office_staff_supplies"
  | "other";
export type InventoryUnit = "each" | "pack" | "box" | "bottle" | "roll" | "litre" | "kilogram";
export type InventoryMovementType = "received" | "consumed" | "correction" | "transfer_out" | "transfer_in";
export type InventoryItemKind = "consumable" | "reusable";
export type InventoryLocationType = "central_store" | "housekeeping_store" | "maintenance_store" | "laundry" | "apartment" | "employee" | "repair" | "retired" | "other";
export type InventoryAssetType = "equipment" | "appliance" | "furniture" | "safety" | "key_access" | "other";
export type InventoryAssetCondition = "new" | "good" | "fair" | "poor" | "damaged";
export type InventoryAssetStatus = "available" | "assigned" | "in_repair" | "lost" | "retired";
export type InventoryAssetEventType = "registered" | "assigned" | "returned" | "moved" | "condition_changed" | "sent_to_repair" | "returned_from_repair" | "reported_lost" | "retired";
export type InventoryArea = "bedroom" | "living_area" | "kitchen" | "bathroom" | "laundry" | "cleaning" | "guest_consumables" | "electronics" | "safety" | "access_keys" | "balcony_outdoor" | "pet_equipment" | "maintenance" | "linen_store" | "housekeeping_store" | "property_building";
export type InventoryRecordType = "fixed_asset" | "reusable_stock" | "consumable" | "maintenance_part" | "safety_access";

export type TaskStatus =
  | "todo"
  | "in_progress"
  | "review"
  | "completed"
  | "rejected"
  | "cancelled";

export type TaskActivityType =
  | "created"
  | "assigned"
  | "reassigned"
  | "unassigned"
  | "started"
  | "submitted_review"
  | "rejected"
  | "reopened"
  | "completed"
  | "cancelled"
  | "checklist_completed"
  | "comment_added"
  | "attachment_added";

export type CleaningType = "checkout" | "routine" | "deep" | "linen_service";
export type HousekeepingPhotoContext =
  | "general"
  | "bedroom"
  | "bathroom"
  | "kitchen"
  | "damage"
  | "final_condition";

export type MaintenanceCategory =
  | "plumbing" | "electrical" | "heating_cooling" | "appliance" | "furniture"
  | "access_lock" | "internet_wifi" | "structural" | "bathroom" | "kitchen"
  | "safety" | "general" | "other";
export type MaintenanceSeverity = "minor" | "moderate" | "major" | "critical";
export type MaintenanceImpact = "none" | "degraded" | "out_of_service";
export type MaintenancePhotoContext =
  | "reported_problem" | "diagnostic" | "during_repair"
  | "repaired_condition" | "damage" | "other";

export type Profile = {
  id: string;
  first_name: string;
  last_name: string;
  display_name: string | null;
  role: AppRole;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type Apartment = {
  id: string;
  name: string;
  apartment_type: string;
  floor: string;
  status: ApartmentStatus;
  notes: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type Employee = {
  id: string;
  profile_id: string | null;
  first_name: string;
  last_name: string;
  email: string | null;
  phone: string | null;
  department: EmployeeDepartment;
  job_title: string;
  is_active: boolean;
  start_date: string | null;
  date_of_birth: string | null;
  nationality: string | null;
  sex: EmployeeSex | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

export type EmployeeFile = {
  id: string;
  employee_id: string;
  file_type: EmployeeFileType;
  label: string | null;
  storage_path: string;
  file_name: string;
  mime_type: "image/jpeg" | "image/png" | "image/webp" | "application/pdf";
  size_bytes: number;
  uploaded_by: string;
  created_at: string;
};

export type Task = {
  id: string;
  title: string;
  instructions: string | null;
  apartment_id: string | null;
  task_type: string;
  priority: TaskPriority;
  status: TaskStatus;
  created_by: string;
  assigned_employee_id: string | null;
  due_at: string | null;
  started_at: string | null;
  submitted_at: string | null;
  completed_at: string | null;
  cancelled_at: string | null;
  is_archived: boolean;
  created_at: string;
  updated_at: string;
};

export type PersonalTodo = {
  id: string;
  owner_id: string;
  title: string;
  notes: string | null;
  scope: PersonalTodoScope;
  due_on: string | null;
  is_completed: boolean;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
};

export type InventoryItem = {
  id: string;
  name: string;
  sku: string;
  category: InventoryCategory;
  item_kind: InventoryItemKind;
  unit: InventoryUnit;
  storage_location: string | null;
  default_location_id: string | null;
  current_quantity: number;
  reorder_level: number;
  notes: string | null;
  is_active: boolean;
  created_by: string;
  created_at: string;
  updated_at: string;
};

export type InventoryMovement = {
  id: number;
  item_id: string;
  movement_type: InventoryMovementType;
  quantity_change: number;
  balance_after: number;
  reason: string;
  actor_user_id: string;
  location_id: string | null;
  related_location_id: string | null;
  created_at: string;
};

export type InventoryLocation = {
  id: string;
  name: string;
  location_type: InventoryLocationType;
  apartment_id: string | null;
  employee_id: string | null;
  notes: string | null;
  is_active: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type InventoryStockBalance = {
  item_id: string;
  location_id: string;
  quantity: number;
  updated_at: string;
};

export type InventoryTransfer = {
  id: string;
  item_id: string;
  from_location_id: string;
  to_location_id: string;
  quantity: number;
  reason: string;
  actor_user_id: string;
  created_at: string;
};

export type InventoryAsset = {
  id: string;
  asset_tag: string;
  name: string;
  asset_type: InventoryAssetType;
  category: InventoryCategory;
  serial_number: string | null;
  key_code: string | null;
  access_scope: string | null;
  condition: InventoryAssetCondition;
  status: InventoryAssetStatus;
  current_location_id: string | null;
  assigned_employee_id: string | null;
  purchase_date: string | null;
  purchase_price: number | null;
  warranty_expires_on: string | null;
  notes: string | null;
  is_active: boolean;
  created_by: string;
  created_at: string;
  updated_at: string;
};

export type InventoryAssetEvent = {
  id: number;
  asset_id: string;
  event_type: InventoryAssetEventType;
  from_location_id: string | null;
  to_location_id: string | null;
  from_employee_id: string | null;
  to_employee_id: string | null;
  condition: InventoryAssetCondition | null;
  notes: string;
  actor_user_id: string;
  created_at: string;
};

export type InventoryCatalogItem = {
  id: string;
  name: string;
  area: InventoryArea;
  record_type: InventoryRecordType;
  unit: InventoryUnit;
  description: string | null;
  is_system: boolean;
  is_active: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type ApartmentInventoryStandard = {
  id: string;
  catalog_item_id: string;
  apartment_category: string | null;
  apartment_id: string | null;
  expected_quantity: number;
  notes: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
};

export type ApartmentInventoryCheck = {
  id: string;
  apartment_id: string;
  checked_by: string;
  notes: string | null;
  checked_at: string;
};

export type ApartmentInventoryCheckItem = {
  id: number;
  check_id: string;
  catalog_item_id: string;
  source_standard_id: string;
  item_name: string;
  area: InventoryArea;
  record_type: InventoryRecordType;
  unit: InventoryUnit;
  expected_quantity: number;
  present_quantity: number;
  missing_quantity: number;
  damaged_quantity: number;
  needs_replacement_quantity: number;
  notes: string | null;
};

export type TaskChecklistItem = {
  id: string;
  task_id: string;
  description: string;
  position: number;
  is_required: boolean;
  is_completed: boolean;
  completed_at: string | null;
  completed_by: string | null;
  created_at: string;
  updated_at: string;
};

export type TaskComment = {
  id: string;
  task_id: string;
  author_user_id: string;
  body: string;
  created_at: string;
};

export type TaskAttachment = {
  id: string;
  task_id: string;
  uploader_user_id: string;
  storage_path: string;
  file_name: string;
  mime_type: "image/jpeg" | "image/png" | "image/webp";
  size_bytes: number;
  housekeeping_context: HousekeepingPhotoContext | null;
  maintenance_context: MaintenancePhotoContext | null;
  created_at: string;
};

export type HousekeepingChecklistTemplate = {
  id: string;
  name: string;
  cleaning_type: CleaningType;
  description: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type HousekeepingChecklistTemplateItem = {
  id: string;
  template_id: string;
  description: string;
  position: number;
  is_required: boolean;
  created_at: string;
  updated_at: string;
};

export type HousekeepingJob = {
  id: string;
  task_id: string;
  apartment_id: string;
  cleaning_type: CleaningType;
  template_id: string | null;
  template_name_snapshot: string;
  previous_apartment_status: ApartmentStatus;
  requires_final_photo: boolean;
  inspected_by: string | null;
  inspected_at: string | null;
  created_at: string;
  updated_at: string;
};

export type WorkScheduleStatus = "scheduled" | "cancelled";

export type AttendanceSessionStatus = "open" | "on_break" | "closed";

export type AttendanceSource = "employee" | "manager_correction";

export type TimesheetStatus = "open" | "submitted" | "approved" | "returned";

export type AttendanceEventType =
  | "clocked_in"
  | "break_started"
  | "break_ended"
  | "clocked_out"
  | "session_corrected"
  | "break_corrected"
  | "missing_punch_resolved"
  | "timesheet_submitted"
  | "timesheet_approved"
  | "timesheet_returned"
  | "timesheet_reopened"
  | "schedule_created"
  | "schedule_updated"
  | "schedule_cancelled"
  | "settings_updated";

export type AttendanceExceptionCode =
  | "missing_clock_out"
  | "missing_clock_in"
  | "open_break"
  | "late_arrival"
  | "early_departure"
  | "unscheduled_work";

export type MaintenanceIssue = {
  id: string;
  task_id: string;
  apartment_id: string | null;
  location_description: string | null;
  category: MaintenanceCategory;
  severity: MaintenanceSeverity;
  reported_by: string;
  reported_at: string;
  operational_impact: MaintenanceImpact;
  restoration_status: ApartmentStatus | null;
  source_housekeeping_job_id: string | null;
  diagnostic_notes: string | null;
  work_performed: string | null;
  parts_notes: string | null;
  resolution_summary: string | null;
  verified_by: string | null;
  verified_at: string | null;
  closed_at: string | null;
  created_at: string;
  updated_at: string;
};

export type AttendanceSettings = {
  id: boolean;
  timezone: string;
  late_grace_minutes: number;
  early_departure_grace_minutes: number;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
};

export type WorkSchedule = {
  id: string;
  employee_id: string;
  work_date: string;
  starts_at: string;
  ends_at: string;
  unpaid_break_minutes: number;
  notes: string | null;
  status: WorkScheduleStatus;
  created_by: string;
  created_at: string;
  updated_at: string;
};

export type AttendanceSession = {
  id: string;
  employee_id: string;
  work_date: string;
  clocked_in_at: string;
  clocked_out_at: string | null;
  status: AttendanceSessionStatus;
  source: AttendanceSource;
  schedule_id: string | null;
  created_at: string;
  updated_at: string;
};

export type AttendanceBreak = {
  id: string;
  session_id: string;
  started_at: string;
  ended_at: string | null;
  source: AttendanceSource;
  created_at: string;
  updated_at: string;
};

export type Timesheet = {
  id: string;
  employee_id: string;
  period_start: string;
  period_end: string;
  status: TimesheetStatus;
  submitted_by: string | null;
  submitted_at: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  review_note: string | null;
  created_at: string;
  updated_at: string;
};

export type AttendanceEvent = {
  id: number;
  employee_id: string;
  session_id: string | null;
  timesheet_id: string | null;
  event_type: AttendanceEventType;
  actor_user_id: string | null;
  reason: string | null;
  old_data: Json | null;
  new_data: Json | null;
  occurred_at: string;
};

export type TaskActivity = {
  id: number;
  task_id: string;
  actor_user_id: string | null;
  event_type: TaskActivityType;
  details: Json;
  created_at: string;
};

type TableDefinition<Row, Insert, Update> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
};

export type Database = {
  public: {
    Tables: {
      profiles: TableDefinition<
        Profile,
        Omit<Profile, "created_at" | "updated_at"> &
          Partial<Pick<Profile, "created_at" | "updated_at">>,
        Partial<Omit<Profile, "id" | "created_at" | "updated_at">>
      >;
      apartments: TableDefinition<
        Apartment,
        Omit<Apartment, "id" | "created_at" | "updated_at"> &
          Partial<Pick<Apartment, "id" | "created_at" | "updated_at">>,
        Partial<Omit<Apartment, "id" | "created_at" | "updated_at">>
      >;
      employees: TableDefinition<
        Employee,
        Omit<Employee, "id" | "created_at" | "updated_at"> &
          Partial<Pick<Employee, "id" | "created_at" | "updated_at">>,
        Partial<Omit<Employee, "id" | "created_at" | "updated_at">>
      >;
      employee_files: TableDefinition<
        EmployeeFile,
        Omit<EmployeeFile, "id" | "created_at"> &
          Partial<Pick<EmployeeFile, "id" | "created_at">>,
        Partial<Omit<EmployeeFile, "id" | "employee_id" | "uploaded_by" | "created_at">>
      >;
      work_schedules: TableDefinition<
        WorkSchedule,
        Omit<WorkSchedule, "id" | "created_at" | "updated_at"> &
          Partial<Pick<WorkSchedule, "id" | "created_at" | "updated_at">>,
        Partial<Omit<WorkSchedule, "id" | "created_at" | "updated_at">>
      >;
      attendance_sessions: TableDefinition<
        AttendanceSession,
        Omit<AttendanceSession, "id" | "created_at" | "updated_at"> &
          Partial<Pick<AttendanceSession, "id" | "created_at" | "updated_at">>,
        Partial<Omit<AttendanceSession, "id" | "created_at" | "updated_at">>
      >;
      attendance_breaks: TableDefinition<
        AttendanceBreak,
        Omit<AttendanceBreak, "id" | "created_at" | "updated_at"> &
          Partial<Pick<AttendanceBreak, "id" | "created_at" | "updated_at">>,
        Partial<Omit<AttendanceBreak, "id" | "created_at" | "updated_at">>
      >;
      timesheets: TableDefinition<
        Timesheet,
        Omit<Timesheet, "id" | "created_at" | "updated_at"> &
          Partial<Pick<Timesheet, "id" | "created_at" | "updated_at">>,
        Partial<Omit<Timesheet, "id" | "created_at" | "updated_at">>
      >;
      attendance_settings: TableDefinition<
        AttendanceSettings,
        Partial<AttendanceSettings>,
        Partial<Omit<AttendanceSettings, "id">>
      >;
      attendance_events: TableDefinition<
        AttendanceEvent,
        Omit<AttendanceEvent, "id" | "occurred_at"> &
          Partial<Pick<AttendanceEvent, "id" | "occurred_at">>,
        never
      >;
      audit_log: TableDefinition<
        {
          id: number;
          actor_user_id: string | null;
          table_name: string;
          record_id: string;
          action: "INSERT" | "UPDATE" | "DELETE";
          old_data: Json | null;
          new_data: Json | null;
          created_at: string;
        },
        never,
        never
      >;
      tasks: TableDefinition<
        Task,
        Omit<Task, "id" | "started_at" | "submitted_at" | "completed_at" | "cancelled_at" | "created_at" | "updated_at"> &
          Partial<Pick<Task, "id" | "started_at" | "submitted_at" | "completed_at" | "cancelled_at" | "created_at" | "updated_at">>,
        Partial<Omit<Task, "id" | "created_by" | "created_at" | "updated_at">>
      >;
      personal_todos: TableDefinition<
        PersonalTodo,
        Omit<PersonalTodo, "id" | "completed_at" | "created_at" | "updated_at"> &
          Partial<Pick<PersonalTodo, "id" | "completed_at" | "created_at" | "updated_at">>,
        Partial<Omit<PersonalTodo, "id" | "owner_id" | "created_at" | "updated_at">>
      >;
      inventory_items: TableDefinition<
        InventoryItem,
        Omit<InventoryItem, "id" | "current_quantity" | "created_at" | "updated_at"> &
          Partial<Pick<InventoryItem, "id" | "current_quantity" | "created_at" | "updated_at">>,
        Partial<Omit<InventoryItem, "id" | "current_quantity" | "created_by" | "created_at" | "updated_at">>
      >;
      inventory_movements: TableDefinition<InventoryMovement, never, never>;
      inventory_locations: TableDefinition<
        InventoryLocation,
        Omit<InventoryLocation, "id" | "created_at" | "updated_at"> & Partial<Pick<InventoryLocation, "id" | "created_at" | "updated_at">>,
        Partial<Pick<InventoryLocation, "name" | "notes" | "is_active">>
      >;
      inventory_stock_balances: TableDefinition<InventoryStockBalance, never, never>;
      inventory_transfers: TableDefinition<InventoryTransfer, never, never>;
      inventory_assets: TableDefinition<
        InventoryAsset,
        Omit<InventoryAsset, "id" | "created_at" | "updated_at"> & Partial<Pick<InventoryAsset, "id" | "created_at" | "updated_at">>,
        Partial<Pick<InventoryAsset, "name" | "serial_number" | "key_code" | "access_scope" | "purchase_date" | "purchase_price" | "warranty_expires_on" | "notes" | "is_active">>
      >;
      inventory_asset_events: TableDefinition<InventoryAssetEvent, never, never>;
      inventory_catalog_items: TableDefinition<
        InventoryCatalogItem,
        Omit<InventoryCatalogItem, "id" | "created_at" | "updated_at"> & Partial<Pick<InventoryCatalogItem, "id" | "created_at" | "updated_at">>,
        Partial<Pick<InventoryCatalogItem, "name" | "area" | "record_type" | "unit" | "description" | "is_active">>
      >;
      apartment_inventory_standards: TableDefinition<ApartmentInventoryStandard, never, never>;
      apartment_inventory_checks: TableDefinition<ApartmentInventoryCheck, never, never>;
      apartment_inventory_check_items: TableDefinition<ApartmentInventoryCheckItem, never, never>;
      task_checklist_items: TableDefinition<
        TaskChecklistItem,
        Pick<TaskChecklistItem, "task_id" | "description" | "position" | "is_required"> &
          Partial<Omit<TaskChecklistItem, "id" | "task_id" | "description" | "position" | "is_required">>,
        Partial<Omit<TaskChecklistItem, "id" | "task_id" | "created_at" | "updated_at">>
      >;
      task_comments: TableDefinition<
        TaskComment,
        Omit<TaskComment, "id" | "created_at"> & Partial<Pick<TaskComment, "id" | "created_at">>,
        never
      >;
      task_attachments: TableDefinition<
        TaskAttachment,
        Omit<TaskAttachment, "id" | "created_at" | "housekeeping_context" | "maintenance_context"> & Partial<Pick<TaskAttachment, "id" | "created_at" | "housekeeping_context" | "maintenance_context">>,
        never
      >;
      task_activity: TableDefinition<TaskActivity, never, never>;
      housekeeping_checklist_templates: TableDefinition<
        HousekeepingChecklistTemplate,
        Omit<HousekeepingChecklistTemplate, "id" | "created_at" | "updated_at"> & Partial<Pick<HousekeepingChecklistTemplate, "id" | "created_at" | "updated_at">>,
        Partial<Omit<HousekeepingChecklistTemplate, "id" | "created_at" | "updated_at">>
      >;
      housekeeping_checklist_template_items: TableDefinition<
        HousekeepingChecklistTemplateItem,
        Omit<HousekeepingChecklistTemplateItem, "id" | "created_at" | "updated_at"> & Partial<Pick<HousekeepingChecklistTemplateItem, "id" | "created_at" | "updated_at">>,
        Partial<Omit<HousekeepingChecklistTemplateItem, "id" | "created_at" | "updated_at">>
      >;
      housekeeping_jobs: TableDefinition<
        HousekeepingJob,
        Omit<HousekeepingJob, "id" | "inspected_by" | "inspected_at" | "created_at" | "updated_at"> & Partial<Pick<HousekeepingJob, "id" | "inspected_by" | "inspected_at" | "created_at" | "updated_at">>,
        Partial<Pick<HousekeepingJob, "inspected_by" | "inspected_at">>
      >;
      maintenance_issues: TableDefinition<
        MaintenanceIssue,
        Omit<MaintenanceIssue, "id" | "reported_at" | "diagnostic_notes" | "work_performed" | "parts_notes" | "resolution_summary" | "verified_by" | "verified_at" | "closed_at" | "created_at" | "updated_at"> & Partial<Pick<MaintenanceIssue, "id" | "reported_at" | "diagnostic_notes" | "work_performed" | "parts_notes" | "resolution_summary" | "verified_by" | "verified_at" | "closed_at" | "created_at" | "updated_at">>,
        Partial<Omit<MaintenanceIssue, "id" | "task_id" | "reported_by" | "reported_at" | "created_at" | "updated_at">>
      >;
    };
    Views: Record<string, never>;
    Functions: {
      attendance_clock_in: { Args: Record<string, never>; Returns: string };
      attendance_start_break: { Args: Record<string, never>; Returns: string };
      attendance_end_break: { Args: Record<string, never>; Returns: undefined };
      attendance_clock_out: { Args: Record<string, never>; Returns: undefined };
      create_work_schedule: {
        Args: {
          target_employee_id: string;
          target_date: string;
          start_local: string;
          end_local: string;
          break_minutes?: number;
          schedule_notes?: string | null;
        };
        Returns: string;
      };
      cancel_work_schedule: {
        Args: { target_schedule_id: string; cancel_reason?: string | null };
        Returns: undefined;
      };
      correct_attendance_session: {
        Args: {
          target_session_id: string;
          new_clocked_in_local: string;
          new_clocked_out_local: string | null;
          correction_reason: string;
        };
        Returns: undefined;
      };
      correct_attendance_break: {
        Args: {
          target_break_id: string;
          new_started_local: string;
          new_ended_local: string;
          correction_reason: string;
        };
        Returns: undefined;
      };
      create_corrected_attendance_session: {
        Args: {
          target_employee_id: string;
          new_clocked_in_local: string;
          new_clocked_out_local: string;
          correction_reason: string;
        };
        Returns: string;
      };
      submit_timesheet: { Args: { target_period: string }; Returns: string };
      review_timesheet: {
        Args: {
          target_employee_id: string;
          target_period: string;
          review_action: "approve" | "return" | "reopen";
          note?: string | null;
        };
        Returns: undefined;
      };
      update_attendance_settings: {
        Args: { late_minutes: number; early_minutes: number };
        Returns: undefined;
      };
      create_task_with_checklist: {
        Args: {
          task_title: string;
          task_instructions: string | null;
          task_apartment_id: string | null;
          task_type_name: string;
          task_priority_value: TaskPriority;
          task_assigned_employee_id: string | null;
          task_due_at: string | null;
          checklist_descriptions: string[];
        };
        Returns: string;
      };
      transition_task: {
        Args: {
          target_task_id: string;
          next_status: TaskStatus;
          transition_note?: string | null;
        };
        Returns: undefined;
      };
      create_housekeeping_job: {
        Args: {
          target_apartment_id: string;
          selected_cleaning_type: CleaningType;
          selected_template_id: string;
          assigned_cleaner_id: string | null;
          task_priority_value: TaskPriority;
          task_due_at: string | null;
          task_instructions: string;
          final_photo_required?: boolean;
        };
        Returns: string;
      };
      create_housekeeping_template: {
        Args: {
          template_name: string;
          template_cleaning_type: CleaningType;
          template_description: string;
          required_items: string[];
          optional_items: string[];
        };
        Returns: string;
      };
      transition_housekeeping_job: {
        Args: {
          target_task_id: string;
          next_status: TaskStatus;
          transition_note?: string | null;
        };
        Returns: undefined;
      };
      create_maintenance_issue: {
        Args: {
          problem_title: string;
          problem_description: string;
          target_apartment_id: string | null;
          internal_location: string;
          selected_category: MaintenanceCategory;
          selected_severity: MaintenanceSeverity;
          selected_impact: MaintenanceImpact;
          task_priority_value: TaskPriority;
          assigned_maintenance_id: string | null;
          task_due_at: string | null;
          housekeeping_source_id?: string | null;
        };
        Returns: string;
      };
      update_maintenance_issue: {
        Args: {
          target_task_id: string;
          selected_category: MaintenanceCategory;
          selected_severity: MaintenanceSeverity;
          selected_impact: MaintenanceImpact;
          task_priority_value: TaskPriority;
          assigned_maintenance_id: string | null;
          task_due_at: string | null;
        };
        Returns: undefined;
      };
      update_maintenance_work: {
        Args: { target_task_id: string; new_diagnostic_notes: string; new_work_performed: string; new_parts_notes: string; new_resolution_summary: string };
        Returns: undefined;
      };
      transition_maintenance_issue: {
        Args: { target_task_id: string; next_status: TaskStatus; transition_note?: string | null };
        Returns: undefined;
      };
      adjust_inventory_stock: {
        Args: {
          target_item_id: string;
          selected_movement_type: InventoryMovementType;
          quantity_change: number;
          movement_reason: string;
        };
        Returns: number;
      };
      adjust_inventory_stock_at_location: {
        Args: {
          target_item_id: string;
          target_location_id: string;
          selected_movement_type: InventoryMovementType;
          quantity_change: number;
          movement_reason: string;
        };
        Returns: number;
      };
      transfer_inventory_stock: {
        Args: {
          target_item_id: string;
          source_location_id: string;
          destination_location_id: string;
          transfer_quantity: number;
          transfer_reason: string;
        };
        Returns: string;
      };
      transition_inventory_asset: {
        Args: {
          target_asset_id: string;
          next_status: InventoryAssetStatus;
          next_condition: InventoryAssetCondition;
          next_location_id: string | null;
          next_employee_id: string | null;
          transition_note: string;
        };
        Returns: undefined;
      };
      replace_apartment_inventory_standard: {
        Args: { selected_category: string | null; selected_apartment_id: string | null; standard_rows: Json };
        Returns: number;
      };
      record_apartment_inventory_check: {
        Args: { target_apartment_id: string; result_rows: Json; check_notes?: string | null };
        Returns: string;
      };
      register_employee_file: {
        Args: {
          target_employee_id: string;
          selected_file_type: EmployeeFileType;
          selected_label: string;
          selected_storage_path: string;
          selected_file_name: string;
          selected_mime_type: string;
          selected_size_bytes: number;
        };
        Returns: { file_id: string; replaced_storage_path: string | null }[];
      };
      storage_employee_id: { Args: { object_name: string }; Returns: string | null };
    };
    Enums: {
      app_role: AppRole;
      apartment_status: ApartmentStatus;
      employee_department: EmployeeDepartment;
      employee_sex: EmployeeSex;
      employee_file_type: EmployeeFileType;
      task_priority: TaskPriority;
      personal_todo_scope: PersonalTodoScope;
      inventory_category: InventoryCategory;
      inventory_unit: InventoryUnit;
      inventory_movement_type: InventoryMovementType;
      inventory_item_kind: InventoryItemKind;
      inventory_location_type: InventoryLocationType;
      inventory_asset_type: InventoryAssetType;
      inventory_asset_condition: InventoryAssetCondition;
      inventory_asset_status: InventoryAssetStatus;
      inventory_asset_event_type: InventoryAssetEventType;
      inventory_area: InventoryArea;
      inventory_record_type: InventoryRecordType;
      task_status: TaskStatus;
      task_activity_type: TaskActivityType;
      cleaning_type: CleaningType;
      housekeeping_photo_context: HousekeepingPhotoContext;
      maintenance_category: MaintenanceCategory;
      maintenance_severity: MaintenanceSeverity;
      maintenance_impact: MaintenanceImpact;
      maintenance_photo_context: MaintenancePhotoContext;
    };
    CompositeTypes: Record<string, never>;
  };
};
