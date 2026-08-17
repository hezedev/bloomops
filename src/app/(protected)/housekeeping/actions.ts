"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { requireActiveUser, requireManager } from "@/lib/auth/dal";
import { canManageOperations } from "@/lib/domain/authorization";
import { canTransitionTask } from "@/lib/domain/task-lifecycle";
import { type FormState, housekeepingJobSchema } from "@/lib/domain/validation";
import { createClient } from "@/lib/supabase/server";
import type { TaskStatus } from "@/types/database";
import { CLEANING_TYPES } from "@/lib/domain/constants";

const idSchema = z.string().uuid();

function revalidateHousekeeping(taskId: string, apartmentId?: string | null) {
  revalidatePath("/housekeeping");
  revalidatePath(`/housekeeping/${taskId}`);
  revalidatePath("/tasks");
  revalidatePath("/overview");
  if (apartmentId) revalidatePath(`/apartments/${apartmentId}`);
}

function housekeepingError(message?: string) {
  if (message?.includes("active housekeeping employee") || message?.includes("active cleaner")) return "Choose an active housekeeping employee.";
  if (message?.includes("already has active")) return "This apartment already has active housekeeping work.";
  if (message?.includes("current status")) return "This apartment cannot enter housekeeping from its current status.";
  if (message?.includes("final-condition")) return "Add a final-condition image before submitting for inspection.";
  if (message?.includes("required checklist")) return "Complete every required checklist item first.";
  return "The housekeeping job could not be updated. Try again.";
}

export async function createHousekeepingJobAction(_previousState: FormState, formData: FormData): Promise<FormState> {
  await requireManager();
  const parsed = housekeepingJobSchema.safeParse({
    apartment_id: formData.get("apartment_id"),
    cleaning_type: formData.get("cleaning_type"),
    template_id: formData.get("template_id"),
    assigned_employee_id: formData.get("assigned_employee_id"),
    priority: formData.get("priority"),
    due_at: formData.get("due_at"),
    instructions: formData.get("instructions"),
    requires_final_photo: formData.get("requires_final_photo") === "on",
  });
  if (!parsed.success) return { message: "Check the highlighted fields.", fieldErrors: parsed.error.flatten().fieldErrors };
  const supabase = await createClient();
  const { data: taskId, error } = await supabase.rpc("create_housekeeping_job", {
    target_apartment_id: parsed.data.apartment_id,
    selected_cleaning_type: parsed.data.cleaning_type,
    selected_template_id: parsed.data.template_id,
    assigned_cleaner_id: parsed.data.assigned_employee_id,
    task_priority_value: parsed.data.priority,
    task_due_at: parsed.data.due_at ? new Date(parsed.data.due_at).toISOString() : null,
    task_instructions: parsed.data.instructions ?? "",
    final_photo_required: parsed.data.requires_final_photo,
  });
  if (error || !taskId) return { message: housekeepingError(error?.message) };
  revalidateHousekeeping(taskId, parsed.data.apartment_id);
  redirect(`/housekeeping/${taskId}?saved=created`);
}

export async function transitionHousekeepingAction(taskId: string, nextStatus: TaskStatus, formData: FormData): Promise<void> {
  const user = await requireActiveUser();
  if (!idSchema.safeParse(taskId).success) throw new Error("Invalid housekeeping reference.");
  const supabase = await createClient();
  const { data: task } = await supabase.from("tasks").select("status, apartment_id").eq("id", taskId).maybeSingle();
  if (!task) throw new Error("The housekeeping job is unavailable.");
  const actor = canManageOperations(user.role) ? "management" : "assigned_employee";
  if (!canTransitionTask(task.status, nextStatus, actor)) throw new Error("That housekeeping transition is not permitted.");
  const note = String(formData.get("note") ?? "").trim();
  if (nextStatus === "rejected" && !note) throw new Error("Add a rejection reason.");
  const { error } = await supabase.rpc("transition_housekeeping_job", {
    target_task_id: taskId,
    next_status: nextStatus,
    transition_note: note || null,
  });
  if (error) throw new Error(housekeepingError(error.message));
  revalidateHousekeeping(taskId, task.apartment_id);
  redirect(`/housekeeping/${taskId}?saved=${nextStatus}`);
}

export async function reassignHousekeepingAction(taskId: string, formData: FormData): Promise<void> {
  await requireManager();
  const cleanerId = String(formData.get("assigned_employee_id") ?? "");
  if (cleanerId && !idSchema.safeParse(cleanerId).success) throw new Error("Choose a valid cleaner.");
  const supabase = await createClient();
  const { data: task, error } = await supabase.from("tasks").update({ assigned_employee_id: cleanerId || null }).eq("id", taskId).select("apartment_id").single();
  if (error) throw new Error(housekeepingError(error.message));
  revalidateHousekeeping(taskId, task.apartment_id);
}

const templateSchema = z.object({
  name: z.string().trim().min(1).max(120),
  cleaning_type: z.enum(CLEANING_TYPES),
  description: z.string().trim().max(1000),
});

function lines(value: FormDataEntryValue | null) {
  return String(value ?? "").split("\n").map((item) => item.trim()).filter(Boolean).slice(0, 40);
}

export async function createHousekeepingTemplateAction(_previousState: FormState, formData: FormData): Promise<FormState> {
  await requireManager();
  const parsed = templateSchema.safeParse({ name: formData.get("name"), cleaning_type: formData.get("cleaning_type"), description: formData.get("description") });
  const requiredItems = lines(formData.get("required_items"));
  const optionalItems = lines(formData.get("optional_items"));
  if (!parsed.success || requiredItems.length === 0 || [...requiredItems, ...optionalItems].some((item) => item.length > 500)) {
    return { message: "Enter a name and at least one required checklist item of 500 characters or fewer." };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("create_housekeeping_template", {
    template_name: parsed.data.name,
    template_cleaning_type: parsed.data.cleaning_type,
    template_description: parsed.data.description,
    required_items: requiredItems,
    optional_items: optionalItems,
  });
  if (error) return { message: error.message.includes("unique") ? "A template with this name already exists." : "The template could not be created." };
  revalidatePath("/housekeeping/templates");
  revalidatePath("/housekeeping/new");
  return { message: "Checklist template created.", success: true };
}

export async function setHousekeepingTemplateActiveAction(templateId: string, active: boolean): Promise<void> {
  await requireManager();
  if (!idSchema.safeParse(templateId).success) throw new Error("Invalid template reference.");
  const supabase = await createClient();
  const { error } = await supabase.from("housekeeping_checklist_templates").update({ is_active: active }).eq("id", templateId);
  if (error) throw new Error("The checklist template could not be updated.");
  revalidatePath("/housekeeping/templates");
  revalidatePath("/housekeeping/new");
}
