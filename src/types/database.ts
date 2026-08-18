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

export type EmployeeDepartment =
  | "administration"
  | "management"
  | "housekeeping"
  | "maintenance"
  | "operations";

export type TaskPriority = "low" | "normal" | "high" | "urgent";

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
  notes: string | null;
  created_at: string;
  updated_at: string;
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
    };
    Enums: {
      app_role: AppRole;
      apartment_status: ApartmentStatus;
      employee_department: EmployeeDepartment;
      task_priority: TaskPriority;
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
