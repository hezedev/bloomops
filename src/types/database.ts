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
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: {
      app_role: AppRole;
      apartment_status: ApartmentStatus;
      employee_department: EmployeeDepartment;
    };
    CompositeTypes: Record<string, never>;
  };
};
