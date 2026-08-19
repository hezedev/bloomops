import "server-only";

import { requireActiveUser } from "@/lib/auth/dal";
import { isTaskOverdue } from "@/lib/domain/task-lifecycle";
import { createClient } from "@/lib/supabase/server";
import type {
  Apartment,
  ApartmentStatus,
  Employee,
  MaintenanceImpact,
  MaintenanceSeverity,
  TaskStatus,
} from "@/types/database";

export async function listApartments(): Promise<Apartment[]> {
  await requireActiveUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("apartments")
    .select("*")
    .order("is_active", { ascending: false })
    .order("name");

  if (error) {
    throw new Error("Unable to load apartments.");
  }

  return data;
}

export async function getApartment(id: string): Promise<Apartment | null> {
  await requireActiveUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("apartments")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (error) {
    throw new Error("Unable to load this apartment.");
  }

  return data;
}

export async function getApartmentCounts(): Promise<{
  total: number;
  active: number;
  byStatus: Record<ApartmentStatus, number>;
}> {
  await requireActiveUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("apartments")
    .select("status, is_active");

  if (error) {
    throw new Error("Unable to load apartment totals.");
  }

  const byStatus: Record<ApartmentStatus, number> = {
    vacant: 0,
    occupied: 0,
    cleaning_required: 0,
    cleaning: 0,
    inspection: 0,
    ready: 0,
    maintenance: 0,
  };

  for (const apartment of data) {
    if (apartment.is_active) {
      byStatus[apartment.status] += 1;
    }
  }

  return {
    total: data.length,
    active: data.filter((apartment) => apartment.is_active).length,
    byStatus,
  };
}

/**
 * Read-only presentation join for the operational apartment grid. It adds no
 * semantics: active work is the Phase 2 lifecycle definition, overdue is the Phase 2
 * helper, and severity/impact remain the Phase 4 values.
 */
export type ApartmentBoardEntry = Apartment & {
  cleaning: {
    taskId: string;
    status: TaskStatus;
    assigneeName: string | null;
    dueAt: string | null;
    overdue: boolean;
  } | null;
  maintenance: {
    taskId: string;
    severity: MaintenanceSeverity;
    impact: MaintenanceImpact;
    title: string;
  } | null;
};

const OPEN_STATUSES: readonly TaskStatus[] = ["todo", "in_progress", "review", "rejected"];

export async function listApartmentBoard(): Promise<ApartmentBoardEntry[]> {
  await requireActiveUser();
  const supabase = await createClient();
  const apartments = await listApartments();
  if (apartments.length === 0) return [];

  const apartmentIds = apartments.map((apartment) => apartment.id);
  const [tasksResult, housekeepingResult, maintenanceResult, employeesResult] = await Promise.all([
    supabase
      .from("tasks")
      .select("id, title, status, due_at, apartment_id, assigned_employee_id")
      .eq("is_archived", false)
      .in("apartment_id", apartmentIds)
      .in("status", OPEN_STATUSES),
    supabase.from("housekeeping_jobs").select("task_id, apartment_id"),
    supabase.from("maintenance_issues").select("task_id, apartment_id, severity, operational_impact"),
    supabase.from("employees").select("id, first_name, last_name"),
  ]);

  type OpenTask = {
    id: string;
    title: string;
    status: TaskStatus;
    due_at: string | null;
    apartment_id: string | null;
    assigned_employee_id: string | null;
  };
  const tasks = (tasksResult.data ?? []) as OpenTask[];
  const taskById = new Map(tasks.map((task) => [task.id, task]));
  const employeeNames = new Map(
    ((employeesResult.data ?? []) as Array<Pick<Employee, "id" | "first_name" | "last_name">>).map(
      (employee) => [employee.id, `${employee.first_name} ${employee.last_name}`],
    ),
  );

  const cleaningByApartment = new Map<string, ApartmentBoardEntry["cleaning"]>();
  for (const job of (housekeepingResult.data ?? []) as Array<{ task_id: string; apartment_id: string }>) {
    const task = taskById.get(job.task_id);
    if (!task || cleaningByApartment.has(job.apartment_id)) continue;
    cleaningByApartment.set(job.apartment_id, {
      taskId: task.id,
      status: task.status,
      assigneeName: task.assigned_employee_id
        ? (employeeNames.get(task.assigned_employee_id) ?? null)
        : null,
      dueAt: task.due_at,
      overdue: isTaskOverdue(task.due_at, task.status),
    });
  }

  const maintenanceByApartment = new Map<string, ApartmentBoardEntry["maintenance"]>();
  const severityRank: Record<MaintenanceSeverity, number> = {
    critical: 0,
    major: 1,
    moderate: 2,
    minor: 3,
  };
  for (const issue of (maintenanceResult.data ?? []) as Array<{
    task_id: string;
    apartment_id: string | null;
    severity: MaintenanceSeverity;
    operational_impact: MaintenanceImpact;
  }>) {
    const task = issue.apartment_id ? taskById.get(issue.task_id) : undefined;
    if (!task || !issue.apartment_id) continue;
    const current = maintenanceByApartment.get(issue.apartment_id);
    if (current && severityRank[current.severity] <= severityRank[issue.severity]) continue;
    maintenanceByApartment.set(issue.apartment_id, {
      taskId: task.id,
      severity: issue.severity,
      impact: issue.operational_impact,
      title: task.title,
    });
  }

  return apartments.map((apartment) => ({
    ...apartment,
    cleaning: cleaningByApartment.get(apartment.id) ?? null,
    maintenance: maintenanceByApartment.get(apartment.id) ?? null,
  }));
}
