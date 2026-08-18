import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { updateTaskAction } from "@/app/(protected)/tasks/actions";
import { TaskForm } from "@/components/task-form";
import { requireManager } from "@/lib/auth/dal";
import { getTaskDetail, listTaskOptions } from "@/lib/data/tasks";
import { isHousekeepingTask } from "@/lib/data/housekeeping";
import { isMaintenanceTask } from "@/lib/data/maintenance";

export const metadata: Metadata = { title: "Edit task" };

export default async function EditTaskPage({ params }: { params: Promise<{ id: string }> }) {
  await requireManager();
  const { id } = await params;
  const [task, options] = await Promise.all([getTaskDetail(id), listTaskOptions()]);
  if (await isHousekeepingTask(id)) redirect(`/housekeeping/${id}`);
  if (await isMaintenanceTask(id)) redirect(`/maintenance/${id}`);
  if (task.status === "completed" || task.status === "cancelled") redirect(`/tasks/${id}`);
  const action = updateTaskAction.bind(null, id);
  return (
    <div className="page-shell page-narrow">
      <header className="page-header"><div><p className="eyebrow">Task management</p><h1>Edit {task.title}</h1><p>Assignment and field changes remain visible in task activity and the audit log.</p></div></header>
      <TaskForm action={action} task={task} {...options} />
    </div>
  );
}
