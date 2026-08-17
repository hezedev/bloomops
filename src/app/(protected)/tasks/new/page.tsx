import type { Metadata } from "next";

import { createTaskAction } from "@/app/(protected)/tasks/actions";
import { TaskForm } from "@/components/task-form";
import { requireManager } from "@/lib/auth/dal";
import { listTaskOptions } from "@/lib/data/tasks";

export const metadata: Metadata = { title: "Create task" };

export default async function NewTaskPage() {
  await requireManager();
  const options = await listTaskOptions();
  return (
    <div className="page-shell page-narrow">
      <header className="page-header"><div><p className="eyebrow">New operational work</p><h1>Create a task</h1><p>Define the work, choose an active assignee if appropriate, and add any required checklist steps.</p></div></header>
      <TaskForm action={createTaskAction} {...options} />
    </div>
  );
}
