"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireActiveUser, requireManager } from "@/lib/auth/dal";
import { canManageOperations } from "@/lib/domain/authorization";
import { canTransitionTask } from "@/lib/domain/task-lifecycle";
import { maintenanceIssueSchema, maintenanceWorkSchema, type FormState } from "@/lib/domain/validation";
import { createClient } from "@/lib/supabase/server";
import type { TaskStatus } from "@/types/database";

const idSchema = z.string().uuid();
const databaseDate = (value: string | null) => value ? new Date(value).toISOString() : null;

function revalidateMaintenance(taskId: string, apartmentId?: string | null) {
  revalidatePath("/maintenance"); revalidatePath(`/maintenance/${taskId}`);
  revalidatePath("/tasks"); revalidatePath("/overview");
  if (apartmentId) revalidatePath(`/apartments/${apartmentId}`);
}

function errorMessage(message?: string, operation: "report" | "update" = "update") {
  if (message?.includes("Critical maintenance")) return "Critical issues require high or urgent task priority.";
  if (message?.includes("active maintenance employee")) return "Choose an active maintenance employee.";
  if (message?.includes("active apartment")) return "Choose an active apartment.";
  if (message?.includes("Bloom apartment category") || message?.includes("apartments_bloom_category")) return "This apartment needs a confirmed Bloom category before its operational status can change.";
  if (message?.includes("resolution summary")) return "Add a repair resolution summary before review.";
  if (message?.includes("repaired-condition")) return "Add repaired-condition evidence before review.";
  if (message?.includes("internal location")) return "Choose an apartment or describe the internal location.";
  return operation === "report" ? "The maintenance issue could not be reported. Try again." : "The maintenance issue could not be updated. Try again.";
}

function issueValues(formData: FormData) {
  return {
    title: formData.get("title"), description: formData.get("description"),
    apartment_id: formData.get("apartment_id"), location_description: formData.get("location_description"),
    category: formData.get("category"), severity: formData.get("severity"),
    operational_impact: formData.get("operational_impact") ?? "none", priority: formData.get("priority"),
    assigned_employee_id: formData.get("assigned_employee_id"), due_at: formData.get("due_at"),
    source_housekeeping_job_id: formData.get("source_housekeeping_job_id"),
  };
}

export async function createMaintenanceIssueAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const user = await requireActiveUser();
  const canManage = canManageOperations(user.role);
  const parsed = maintenanceIssueSchema.safeParse({
    ...issueValues(formData),
    operational_impact: canManage ? formData.get("operational_impact") : "none",
    assigned_employee_id: canManage ? formData.get("assigned_employee_id") : null,
  });
  if (!parsed.success) return { message: "Check the highlighted fields.", fieldErrors: parsed.error.flatten().fieldErrors };
  const supabase = await createClient();
  const { data: taskId, error } = await supabase.rpc("create_maintenance_issue", {
    problem_title: parsed.data.title, problem_description: parsed.data.description,
    target_apartment_id: parsed.data.apartment_id, internal_location: parsed.data.location_description ?? "",
    selected_category: parsed.data.category, selected_severity: parsed.data.severity,
    selected_impact: parsed.data.operational_impact, task_priority_value: parsed.data.priority,
    assigned_maintenance_id: parsed.data.assigned_employee_id,
    task_due_at: databaseDate(parsed.data.due_at), housekeeping_source_id: parsed.data.source_housekeeping_job_id,
  });
  if (error || !taskId) {
    console.error("Maintenance report failed", { code: error?.code, message: error?.message });
    return { message: errorMessage(error?.message, "report") };
  }
  revalidateMaintenance(taskId, parsed.data.apartment_id);
  redirect(`/maintenance/${taskId}?saved=reported`);
}

export async function updateMaintenanceIssueAction(taskId: string, formData: FormData): Promise<void> {
  await requireManager();
  const parsed = maintenanceIssueSchema.pick({ category: true, severity: true, operational_impact: true, priority: true, assigned_employee_id: true, due_at: true }).safeParse(issueValues(formData));
  if (!parsed.success) throw new Error("Check the maintenance controls.");
  const supabase = await createClient();
  const { data: issue } = await supabase.from("maintenance_issues").select("apartment_id").eq("task_id", taskId).maybeSingle();
  const { error } = await supabase.rpc("update_maintenance_issue", {
    target_task_id: taskId, selected_category: parsed.data.category, selected_severity: parsed.data.severity,
    selected_impact: parsed.data.operational_impact, task_priority_value: parsed.data.priority,
    assigned_maintenance_id: parsed.data.assigned_employee_id, task_due_at: databaseDate(parsed.data.due_at),
  });
  if (error) throw new Error(errorMessage(error.message));
  revalidateMaintenance(taskId, issue?.apartment_id);
}

export async function updateMaintenanceWorkAction(taskId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  await requireActiveUser();
  const parsed = maintenanceWorkSchema.safeParse({ diagnostic_notes: formData.get("diagnostic_notes"), work_performed: formData.get("work_performed"), parts_notes: formData.get("parts_notes"), resolution_summary: formData.get("resolution_summary") });
  if (!parsed.success) return { message: "Repair notes are too long.", fieldErrors: parsed.error.flatten().fieldErrors };
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_maintenance_work", {
    target_task_id: taskId, new_diagnostic_notes: parsed.data.diagnostic_notes ?? "",
    new_work_performed: parsed.data.work_performed ?? "", new_parts_notes: parsed.data.parts_notes ?? "",
    new_resolution_summary: parsed.data.resolution_summary ?? "",
  });
  if (error) return { message: errorMessage(error.message) };
  revalidateMaintenance(taskId);
  return { message: "Repair record saved.", success: true };
}

export async function transitionMaintenanceAction(taskId: string, nextStatus: TaskStatus, formData: FormData): Promise<void> {
  const user = await requireActiveUser();
  if (!idSchema.safeParse(taskId).success) throw new Error("Invalid maintenance reference.");
  const supabase = await createClient();
  const { data: task } = await supabase.from("tasks").select("status, apartment_id").eq("id", taskId).maybeSingle();
  if (!task) throw new Error("The maintenance issue is unavailable.");
  const actor = canManageOperations(user.role) ? "management" : "assigned_employee";
  if (!canTransitionTask(task.status, nextStatus, actor)) throw new Error("That maintenance transition is not permitted.");
  const note = String(formData.get("note") ?? "").trim();
  if (nextStatus === "rejected" && !note) throw new Error("Add a rework reason.");
  const { error } = await supabase.rpc("transition_maintenance_issue", { target_task_id: taskId, next_status: nextStatus, transition_note: note || null });
  if (error) throw new Error(errorMessage(error.message));
  revalidateMaintenance(taskId, task.apartment_id);
  redirect(`/maintenance/${taskId}?saved=${nextStatus}`);
}
