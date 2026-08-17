import "server-only";

import { notFound } from "next/navigation";

import { requireActiveUser } from "@/lib/auth/dal";
import { isTaskDueToday, isTaskOverdue } from "@/lib/domain/task-lifecycle";
import { createClient } from "@/lib/supabase/server";
import type {
  Apartment,
  Employee,
  Profile,
  Task,
  TaskActivity,
  TaskAttachment,
  TaskChecklistItem,
  TaskComment,
  TaskPriority,
  TaskStatus,
} from "@/types/database";

export type TaskFilters = {
  q?: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  employee?: string;
  apartment?: string;
  due?: "overdue" | "today";
  type?: string;
};

export type TaskSummary = Task & {
  apartment: Pick<Apartment, "id" | "name" | "status" | "notes"> | null;
  assignee: Pick<Employee, "id" | "first_name" | "last_name" | "department"> | null;
  overdue: boolean;
  dueToday: boolean;
};

export type TaskDetail = TaskSummary & {
  checklist: TaskChecklistItem[];
  comments: Array<TaskComment & { authorName: string }>;
  attachments: Array<TaskAttachment & { signedUrl: string | null }>;
  activity: Array<TaskActivity & { actorName: string }>;
};

function cleanSearch(value: string): string {
  return value.replace(/[,%()]/g, " ").trim().slice(0, 100);
}

async function supportingRecords() {
  const supabase = await createClient();
  const [{ data: apartments }, { data: employees }] = await Promise.all([
    supabase.from("apartments").select("id, name, status, notes").order("name"),
    supabase
      .from("employees")
      .select("id, first_name, last_name, department, is_active")
      .order("last_name"),
  ]);
  return { apartments: apartments ?? [], employees: employees ?? [] };
}

export async function listTaskOptions() {
  await requireActiveUser();
  const records = await supportingRecords();
  return {
    apartments: records.apartments,
    employees: records.employees.filter((employee) => employee.is_active),
  };
}

export async function listTasks(filters: TaskFilters = {}): Promise<TaskSummary[]> {
  await requireActiveUser();
  const supabase = await createClient();
  let query = supabase.from("tasks").select("*").eq("is_archived", false);

  if (filters.status) query = query.eq("status", filters.status);
  if (filters.priority) query = query.eq("priority", filters.priority);
  if (filters.employee) query = query.eq("assigned_employee_id", filters.employee);
  if (filters.apartment) query = query.eq("apartment_id", filters.apartment);
  if (filters.type) query = query.eq("task_type", filters.type);
  const search = filters.q ? cleanSearch(filters.q) : "";
  if (search) {
    query = query.or(`title.ilike.%${search}%,instructions.ilike.%${search}%,task_type.ilike.%${search}%`);
  }

  const [{ data, error }, records] = await Promise.all([
    query.order("due_at", { ascending: true, nullsFirst: false }).order("created_at", { ascending: false }),
    supportingRecords(),
  ]);
  if (error) throw new Error("Tasks could not be loaded.");

  const apartments = new Map(records.apartments.map((item) => [item.id, item]));
  const employees = new Map(records.employees.map((item) => [item.id, item]));
  const summaries = (data ?? []).map((task) => ({
    ...task,
    apartment: task.apartment_id ? apartments.get(task.apartment_id) ?? null : null,
    assignee: task.assigned_employee_id ? employees.get(task.assigned_employee_id) ?? null : null,
    overdue: isTaskOverdue(task.due_at, task.status),
    dueToday: isTaskDueToday(task.due_at, task.status),
  }));

  if (filters.due === "overdue") return summaries.filter((task) => task.overdue);
  if (filters.due === "today") return summaries.filter((task) => task.dueToday);
  return summaries;
}

export async function getTaskDetail(id: string): Promise<TaskDetail> {
  await requireActiveUser();
  const supabase = await createClient();
  const { data: task, error } = await supabase.from("tasks").select("*").eq("id", id).maybeSingle();
  if (error || !task) notFound();

  const [records, checklistResult, commentsResult, attachmentsResult, activityResult, profilesResult] = await Promise.all([
    supportingRecords(),
    supabase.from("task_checklist_items").select("*").eq("task_id", id).order("position"),
    supabase.from("task_comments").select("*").eq("task_id", id).order("created_at"),
    supabase.from("task_attachments").select("*").eq("task_id", id).order("created_at"),
    supabase.from("task_activity").select("*").eq("task_id", id).order("created_at", { ascending: false }),
    supabase.from("profiles").select("id, first_name, last_name, display_name"),
  ]);

  for (const result of [checklistResult, commentsResult, attachmentsResult, activityResult]) {
    if (result.error) throw new Error("Task details could not be loaded.");
  }

  const profileNames = new Map(
    ((profilesResult.data ?? []) as Pick<Profile, "id" | "first_name" | "last_name" | "display_name">[])
      .map((profile) => [profile.id, profile.display_name || `${profile.first_name} ${profile.last_name}`.trim() || "Team member"]),
  );
  const apartments = new Map(records.apartments.map((item) => [item.id, item]));
  const employees = new Map(records.employees.map((item) => [item.id, item]));
  const attachments = await Promise.all((attachmentsResult.data ?? []).map(async (attachment) => {
    const { data: signed } = await supabase.storage.from("task-attachments").createSignedUrl(attachment.storage_path, 600);
    return { ...attachment, signedUrl: signed?.signedUrl ?? null };
  }));

  return {
    ...task,
    apartment: task.apartment_id ? apartments.get(task.apartment_id) ?? null : null,
    assignee: task.assigned_employee_id ? employees.get(task.assigned_employee_id) ?? null : null,
    overdue: isTaskOverdue(task.due_at, task.status),
    dueToday: isTaskDueToday(task.due_at, task.status),
    checklist: checklistResult.data ?? [],
    comments: (commentsResult.data ?? []).map((comment) => ({
      ...comment,
      authorName: profileNames.get(comment.author_user_id) ?? "Team member",
    })),
    attachments,
    activity: (activityResult.data ?? []).map((activity) => ({
      ...activity,
      actorName: activity.actor_user_id ? profileNames.get(activity.actor_user_id) ?? "Team member" : "System",
    })),
  };
}

export async function taskCounts() {
  const tasks = await listTasks();
  return {
    total: tasks.length,
    dueToday: tasks.filter((task) => task.dueToday).length,
    overdue: tasks.filter((task) => task.overdue).length,
    inProgress: tasks.filter((task) => task.status === "in_progress").length,
    review: tasks.filter((task) => task.status === "review").length,
  };
}
