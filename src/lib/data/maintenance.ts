import "server-only";

import { notFound } from "next/navigation";
import { requireActiveUser } from "@/lib/auth/dal";
import { getTaskDetail, type TaskDetail } from "@/lib/data/tasks";
import { createClient } from "@/lib/supabase/server";
import type { Apartment, Employee, MaintenanceCategory, MaintenanceImpact, MaintenanceIssue, MaintenanceSeverity, Profile, TaskStatus } from "@/types/database";

export type MaintenanceIssueSummary = MaintenanceIssue & { task: TaskDetail; reporterName: string };
export type MaintenanceDetail = MaintenanceIssueSummary & { sourceHousekeepingTaskId: string | null };

export async function listMaintenanceOptions() {
  await requireActiveUser();
  const supabase = await createClient();
  const [apartments, employees] = await Promise.all([
    supabase.from("apartments").select("*").eq("is_active", true).order("name"),
    supabase.from("employees").select("*").eq("is_active", true).eq("department", "maintenance").order("last_name"),
  ]);
  if (apartments.error || employees.error) throw new Error("Maintenance options could not be loaded.");
  return { apartments: apartments.data as Apartment[], workers: employees.data as Employee[] };
}

export async function listMaintenanceIssues(filters: {
  status?: TaskStatus; category?: MaintenanceCategory; severity?: MaintenanceSeverity;
  impact?: MaintenanceImpact; apartment?: string; worker?: string;
} = {}): Promise<MaintenanceIssueSummary[]> {
  await requireActiveUser();
  const supabase = await createClient();
  let query = supabase.from("maintenance_issues").select("*");
  if (filters.category) query = query.eq("category", filters.category);
  if (filters.severity) query = query.eq("severity", filters.severity);
  if (filters.impact) query = query.eq("operational_impact", filters.impact);
  if (filters.apartment) query = query.eq("apartment_id", filters.apartment);
  const [{ data: issues, error }, { data: profiles }] = await Promise.all([
    query.order("reported_at", { ascending: false }),
    supabase.from("profiles").select("id, first_name, last_name, display_name"),
  ]);
  if (error) throw new Error("Maintenance issues could not be loaded.");
  const names = new Map(((profiles ?? []) as Pick<Profile, "id" | "first_name" | "last_name" | "display_name">[])
    .map((profile) => [profile.id, profile.display_name || `${profile.first_name} ${profile.last_name}`]));
  const summaries: MaintenanceIssueSummary[] = [];
  for (const issue of issues as MaintenanceIssue[]) {
    const task = await getTaskDetail(issue.task_id);
    if (filters.status && task.status !== filters.status) continue;
    if (filters.worker === "unassigned" && task.assigned_employee_id !== null) continue;
    if (filters.worker && filters.worker !== "unassigned" && task.assigned_employee_id !== filters.worker) continue;
    summaries.push({ ...issue, task, reporterName: names.get(issue.reported_by) ?? "Team member" });
  }
  return summaries;
}

export async function getMaintenanceDetail(taskId: string): Promise<MaintenanceDetail> {
  await requireActiveUser();
  const supabase = await createClient();
  const { data: issue, error } = await supabase.from("maintenance_issues").select("*").eq("task_id", taskId).maybeSingle();
  if (error || !issue) notFound();
  const [task, reporter, sourceJob] = await Promise.all([
    getTaskDetail(taskId),
    supabase.from("profiles").select("first_name, last_name, display_name").eq("id", issue.reported_by).maybeSingle(),
    issue.source_housekeeping_job_id
      ? supabase.from("housekeeping_jobs").select("task_id").eq("id", issue.source_housekeeping_job_id).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);
  return {
    ...(issue as MaintenanceIssue), task,
    reporterName: reporter.data?.display_name || `${reporter.data?.first_name ?? ""} ${reporter.data?.last_name ?? ""}`.trim() || "Team member",
    sourceHousekeepingTaskId: sourceJob.data?.task_id ?? null,
  };
}

export async function isMaintenanceTask(taskId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("maintenance_issues").select("id").eq("task_id", taskId).maybeSingle();
  return Boolean(data);
}

export function maintenanceMetrics(issues: MaintenanceIssueSummary[]) {
  return {
    open: issues.filter((issue) => !["completed", "cancelled"].includes(issue.task.status)).length,
    unassigned: issues.filter((issue) => !issue.task.assigned_employee_id && !["completed", "cancelled"].includes(issue.task.status)).length,
    critical: issues.filter((issue) => issue.severity === "critical" && !["completed", "cancelled"].includes(issue.task.status)).length,
    blocking: issues.filter((issue) => issue.operational_impact === "out_of_service" && !["completed", "cancelled"].includes(issue.task.status)).length,
    review: issues.filter((issue) => issue.task.status === "review").length,
  };
}

export function maintenanceWorkload(issues: MaintenanceIssueSummary[], workers: Employee[]) {
  return workers.map((worker) => ({
    worker,
    active: issues.filter((issue) => issue.task.assigned_employee_id === worker.id && !["completed", "cancelled"].includes(issue.task.status)).length,
    review: issues.filter((issue) => issue.task.assigned_employee_id === worker.id && issue.task.status === "review").length,
  }));
}
