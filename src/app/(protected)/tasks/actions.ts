"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { requireActiveUser, requireManager } from "@/lib/auth/dal";
import { canManageOperations } from "@/lib/domain/authorization";
import { HOUSEKEEPING_PHOTO_CONTEXTS, MAINTENANCE_PHOTO_CONTEXTS } from "@/lib/domain/constants";
import { canTransitionTask } from "@/lib/domain/task-lifecycle";
import {
  checklistItemSchema,
  type FormState,
  taskCommentSchema,
  taskSchema,
} from "@/lib/domain/validation";
import { createClient } from "@/lib/supabase/server";
import type { HousekeepingPhotoContext, MaintenancePhotoContext, TaskStatus } from "@/types/database";

const idSchema = z.string().uuid();
const imageTypes = ["image/jpeg", "image/png", "image/webp"] as const;

function taskValues(formData: FormData) {
  return {
    title: formData.get("title"),
    instructions: formData.get("instructions"),
    apartment_id: formData.get("apartment_id"),
    task_type: formData.get("task_type"),
    priority: formData.get("priority"),
    assigned_employee_id: formData.get("assigned_employee_id"),
    due_at: formData.get("due_at"),
  };
}

function checklistValues(formData: FormData): string[] {
  return String(formData.get("checklist") ?? "")
    .split("\n")
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 30);
}

function toDatabaseDateTime(value: string | null): string | null {
  return value ? new Date(value).toISOString() : null;
}

function revalidateTask(id: string) {
  revalidatePath("/tasks");
  revalidatePath(`/tasks/${id}`);
  revalidatePath("/overview");
  revalidatePath("/maintenance");
  revalidatePath(`/maintenance/${id}`);
}

function taskErrorMessage(message?: string): string {
  if (message?.includes("active employees")) return "Choose an active employee.";
  if (message?.includes("required checklist")) return "Complete all required checklist items first.";
  if (message?.includes("Invalid task status")) return "That task transition is not permitted.";
  return "The task could not be saved. Try again.";
}

export async function createTaskAction(
  _previousState: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireManager();
  const parsed = taskSchema.safeParse(taskValues(formData));
  const checklist = checklistValues(formData);
  if (!parsed.success) {
    return { message: "Check the highlighted fields.", fieldErrors: parsed.error.flatten().fieldErrors };
  }
  if (checklist.some((item) => item.length > 500)) {
    return { message: "Checklist items must be 500 characters or fewer.", fieldErrors: { checklist: ["Shorten the checklist items."] } };
  }

  const supabase = await createClient();
  const { data: id, error } = await supabase.rpc("create_task_with_checklist", {
    task_title: parsed.data.title,
    task_instructions: parsed.data.instructions,
    task_apartment_id: parsed.data.apartment_id,
    task_type_name: parsed.data.task_type,
    task_priority_value: parsed.data.priority,
    task_assigned_employee_id: parsed.data.assigned_employee_id,
    task_due_at: toDatabaseDateTime(parsed.data.due_at),
    checklist_descriptions: checklist,
  });
  if (error || !id) return { message: taskErrorMessage(error?.message) };

  revalidateTask(id);
  redirect(`/tasks/${id}?saved=created`);
}

export async function updateTaskAction(
  id: string,
  _previousState: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireManager();
  if (!idSchema.safeParse(id).success) return { message: "The task reference is invalid." };
  const parsed = taskSchema.safeParse(taskValues(formData));
  if (!parsed.success) {
    return { message: "Check the highlighted fields.", fieldErrors: parsed.error.flatten().fieldErrors };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("tasks").update({
    ...parsed.data,
    due_at: toDatabaseDateTime(parsed.data.due_at),
  }).eq("id", id);
  if (error) return { message: taskErrorMessage(error.message) };

  revalidateTask(id);
  redirect(`/tasks/${id}?saved=updated`);
}

export async function transitionTaskAction(
  id: string,
  nextStatus: TaskStatus,
  formData: FormData,
): Promise<void> {
  const user = await requireActiveUser();
  if (!idSchema.safeParse(id).success) throw new Error("Invalid task reference.");
  const supabase = await createClient();
  const { data: task, error: readError } = await supabase.from("tasks").select("status").eq("id", id).maybeSingle();
  if (readError || !task) throw new Error("The task is unavailable.");
  const actor = canManageOperations(user.role) ? "management" : "assigned_employee";
  if (!canTransitionTask(task.status, nextStatus, actor)) throw new Error("That task transition is not permitted.");

  const note = String(formData.get("note") ?? "").trim();
  if (nextStatus === "rejected" && !note) throw new Error("Add a rejection reason.");
  const { error } = await supabase.rpc("transition_task", {
    target_task_id: id,
    next_status: nextStatus,
    transition_note: note || null,
  });
  if (error) throw new Error(taskErrorMessage(error.message));
  revalidateTask(id);
  redirect(`/tasks/${id}?saved=${nextStatus}`);
}

export async function setChecklistItemAction(
  taskId: string,
  itemId: string,
  completed: boolean,
): Promise<void> {
  await requireActiveUser();
  if (!idSchema.safeParse(taskId).success || !idSchema.safeParse(itemId).success) throw new Error("Invalid checklist reference.");
  const supabase = await createClient();
  const { error } = await supabase.from("task_checklist_items").update({ is_completed: completed }).eq("id", itemId).eq("task_id", taskId);
  if (error) throw new Error("The checklist item could not be updated.");
  revalidateTask(taskId);
}

export async function addChecklistItemAction(
  taskId: string,
  _previousState: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireManager();
  const parsed = checklistItemSchema.safeParse({
    description: formData.get("description"),
    is_required: formData.get("is_required") === "on",
  });
  if (!parsed.success) return { message: "Enter a valid checklist item.", fieldErrors: parsed.error.flatten().fieldErrors };
  const supabase = await createClient();
  const { data: last } = await supabase.from("task_checklist_items").select("position").eq("task_id", taskId).order("position", { ascending: false }).limit(1).maybeSingle();
  const { error } = await supabase.from("task_checklist_items").insert({
    task_id: taskId,
    description: parsed.data.description,
    is_required: parsed.data.is_required,
    position: (last?.position ?? -1) + 1,
  });
  if (error) return { message: taskErrorMessage(error.message) };
  revalidateTask(taskId);
  return { message: "Checklist item added.", success: true };
}

export async function deleteChecklistItemAction(taskId: string, itemId: string): Promise<void> {
  await requireManager();
  const supabase = await createClient();
  const { error } = await supabase.from("task_checklist_items").delete().eq("id", itemId).eq("task_id", taskId);
  if (error) throw new Error("The checklist item could not be removed.");
  revalidateTask(taskId);
}

export async function addTaskCommentAction(
  taskId: string,
  _previousState: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await requireActiveUser();
  const parsed = taskCommentSchema.safeParse({ body: formData.get("body") });
  if (!parsed.success) return { message: "Enter a comment.", fieldErrors: parsed.error.flatten().fieldErrors };
  const supabase = await createClient();
  const { error } = await supabase.from("task_comments").insert({ task_id: taskId, author_user_id: user.id, body: parsed.data.body });
  if (error) return { message: "The comment could not be added." };
  revalidateTask(taskId);
  return { message: "Comment added.", success: true };
}

export async function uploadTaskAttachmentAction(
  taskId: string,
  _previousState: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await requireActiveUser();
  const file = formData.get("attachment");
  if (!(file instanceof File) || file.size === 0) return { message: "Choose an image to upload." };
  if (!imageTypes.includes(file.type as (typeof imageTypes)[number])) return { message: "Use a JPEG, PNG, or WebP image." };
  if (file.size > 5 * 1024 * 1024) return { message: "Images must be 5 MB or smaller." };

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "-").slice(-120) || "task-image";
  const rawContext = String(formData.get("housekeeping_context") ?? "");
  const housekeepingContext = HOUSEKEEPING_PHOTO_CONTEXTS.includes(rawContext as HousekeepingPhotoContext)
    ? rawContext as HousekeepingPhotoContext
    : null;
  const rawMaintenanceContext = String(formData.get("maintenance_context") ?? "");
  const maintenanceContext = MAINTENANCE_PHOTO_CONTEXTS.includes(rawMaintenanceContext as MaintenancePhotoContext)
    ? rawMaintenanceContext as MaintenancePhotoContext
    : null;
  const path = `${taskId}/${user.id}/${crypto.randomUUID()}-${safeName}`;
  const supabase = await createClient();
  const { error: uploadError } = await supabase.storage.from("task-attachments").upload(path, file, { contentType: file.type, upsert: false });
  if (uploadError) return { message: "The image could not be uploaded." };

  const { error: metadataError } = await supabase.from("task_attachments").insert({
    task_id: taskId,
    uploader_user_id: user.id,
    storage_path: path,
    file_name: file.name.slice(0, 255),
    mime_type: file.type as (typeof imageTypes)[number],
    size_bytes: file.size,
    housekeeping_context: housekeepingContext,
    maintenance_context: maintenanceContext,
  });
  if (metadataError) {
    await supabase.storage.from("task-attachments").remove([path]);
    return { message: "The image could not be attached to this task." };
  }
  revalidateTask(taskId);
  return { message: "Image attached.", success: true };
}

export async function deleteTaskAttachmentAction(taskId: string, attachmentId: string): Promise<void> {
  await requireActiveUser();
  const supabase = await createClient();
  const { data: attachment } = await supabase.from("task_attachments").select("storage_path").eq("id", attachmentId).eq("task_id", taskId).maybeSingle();
  if (!attachment) throw new Error("The attachment is unavailable.");
  const { error: storageError } = await supabase.storage.from("task-attachments").remove([attachment.storage_path]);
  if (storageError) throw new Error("The attachment file could not be removed.");
  const { error } = await supabase.from("task_attachments").delete().eq("id", attachmentId).eq("task_id", taskId);
  if (error) throw new Error("The attachment record could not be removed.");
  revalidateTask(taskId);
}

export async function setTaskArchivedAction(id: string, archived: boolean): Promise<void> {
  await requireManager();
  if (!idSchema.safeParse(id).success) throw new Error("Invalid task reference.");
  const supabase = await createClient();
  const { error } = await supabase.from("tasks").update({ is_archived: archived }).eq("id", id);
  if (error) throw new Error(archived ? "Only completed or cancelled tasks can be archived." : "The task could not be restored.");
  revalidateTask(id);
  redirect(`/tasks/${id}?saved=${archived ? "archived" : "restored"}`);
}
