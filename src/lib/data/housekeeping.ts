import "server-only";

import { notFound } from "next/navigation";

import { requireActiveUser } from "@/lib/auth/dal";
import { getTaskDetail, type TaskDetail } from "@/lib/data/tasks";
import { createClient } from "@/lib/supabase/server";
import type {
  Apartment,
  CleaningType,
  Employee,
  HousekeepingChecklistTemplate,
  HousekeepingChecklistTemplateItem,
  HousekeepingJob,
  TaskStatus,
} from "@/types/database";

export type HousekeepingJobSummary = HousekeepingJob & {
  task: TaskDetail;
};

export type HousekeepingDetail = HousekeepingJob & {
  task: TaskDetail;
  templateItems: HousekeepingChecklistTemplateItem[];
};

export async function listHousekeepingOptions(includeInactiveTemplates = false) {
  await requireActiveUser();
  const supabase = await createClient();
  let templateQuery = supabase.from("housekeeping_checklist_templates").select("*").order("name");
  if (!includeInactiveTemplates) templateQuery = templateQuery.eq("is_active", true);
  const [apartments, employees, templates, items] = await Promise.all([
    supabase.from("apartments").select("*").eq("is_active", true).order("name"),
    supabase.from("employees").select("*").eq("is_active", true).eq("department", "housekeeping").order("last_name"),
    templateQuery,
    supabase.from("housekeeping_checklist_template_items").select("*").order("position"),
  ]);
  if (apartments.error || employees.error || templates.error || items.error) {
    throw new Error("Housekeeping options could not be loaded.");
  }
  return {
    apartments: apartments.data as Apartment[],
    cleaners: employees.data as Employee[],
    templates: (templates.data as HousekeepingChecklistTemplate[]).map((template) => ({
      ...template,
      items: (items.data as HousekeepingChecklistTemplateItem[]).filter((item) => item.template_id === template.id),
    })),
  };
}

export async function listHousekeepingJobs(filters: {
  status?: TaskStatus;
  cleaningType?: CleaningType;
  apartment?: string;
  cleaner?: string;
} = {}): Promise<HousekeepingJobSummary[]> {
  await requireActiveUser();
  const supabase = await createClient();
  let jobQuery = supabase.from("housekeeping_jobs").select("*");
  if (filters.cleaningType) jobQuery = jobQuery.eq("cleaning_type", filters.cleaningType);
  if (filters.apartment) jobQuery = jobQuery.eq("apartment_id", filters.apartment);
  const { data: jobs, error } = await jobQuery.order("created_at", { ascending: false });
  if (error) throw new Error("Housekeeping work could not be loaded.");

  const summaries: HousekeepingJobSummary[] = [];
  for (const job of jobs as HousekeepingJob[]) {
    const task = await getTaskDetail(job.task_id);
    if (filters.status && task.status !== filters.status) continue;
    if (filters.cleaner && task.assigned_employee_id !== filters.cleaner) continue;
    summaries.push({ ...job, task });
  }
  return summaries;
}

export async function getHousekeepingDetail(taskId: string): Promise<HousekeepingDetail> {
  await requireActiveUser();
  const supabase = await createClient();
  const { data: job, error } = await supabase.from("housekeeping_jobs").select("*").eq("task_id", taskId).maybeSingle();
  if (error || !job) notFound();
  const [task, templateItems] = await Promise.all([
    getTaskDetail(taskId),
    job.template_id
      ? supabase.from("housekeeping_checklist_template_items").select("*").eq("template_id", job.template_id).order("position")
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (templateItems.error) throw new Error("Housekeeping checklist history could not be loaded.");
  return { ...(job as HousekeepingJob), task, templateItems: templateItems.data as HousekeepingChecklistTemplateItem[] };
}

export async function isHousekeepingTask(taskId: string): Promise<boolean> {
  const supabase = await createClient();
  const { data } = await supabase.from("housekeeping_jobs").select("id").eq("task_id", taskId).maybeSingle();
  return Boolean(data);
}

export async function housekeepingMetrics(jobs?: HousekeepingJobSummary[]) {
  const records = jobs ?? await listHousekeepingJobs();
  return {
    queued: records.filter((job) => job.task.status === "todo" || job.task.status === "rejected").length,
    cleaning: records.filter((job) => job.task.status === "in_progress").length,
    inspection: records.filter((job) => job.task.status === "review").length,
    readyToday: records.filter((job) => job.task.status === "completed" && job.inspected_at && new Date(job.inspected_at).toDateString() === new Date().toDateString()).length,
  };
}

export function cleanerWorkload(jobs: HousekeepingJobSummary[], cleaners: Employee[]) {
  return cleaners.map((cleaner) => ({
    cleaner,
    active: jobs.filter((job) => job.task.assigned_employee_id === cleaner.id && !["completed", "cancelled"].includes(job.task.status)).length,
    inspection: jobs.filter((job) => job.task.assigned_employee_id === cleaner.id && job.task.status === "review").length,
  }));
}
