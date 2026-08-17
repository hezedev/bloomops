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
  created_at: string;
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
        Omit<TaskAttachment, "id" | "created_at"> & Partial<Pick<TaskAttachment, "id" | "created_at">>,
        never
      >;
      task_activity: TableDefinition<TaskActivity, never, never>;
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
    };
    Enums: {
      app_role: AppRole;
      apartment_status: ApartmentStatus;
      employee_department: EmployeeDepartment;
      task_priority: TaskPriority;
      task_status: TaskStatus;
      task_activity_type: TaskActivityType;
    };
    CompositeTypes: Record<string, never>;
  };
};
