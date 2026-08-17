import type { TaskChecklistItem, TaskStatus } from "@/types/database";

export type TaskActor = "management" | "assigned_employee";

const MANAGEMENT_TRANSITIONS: Record<TaskStatus, readonly TaskStatus[]> = {
  todo: ["in_progress", "cancelled"],
  in_progress: ["review", "cancelled"],
  review: ["completed", "rejected", "cancelled"],
  completed: [],
  rejected: ["in_progress", "cancelled"],
  cancelled: [],
};

const EMPLOYEE_TRANSITIONS: Record<TaskStatus, readonly TaskStatus[]> = {
  todo: ["in_progress"],
  in_progress: ["review"],
  review: [],
  completed: [],
  rejected: ["in_progress"],
  cancelled: [],
};

export function allowedTaskTransitions(
  status: TaskStatus,
  actor: TaskActor,
): readonly TaskStatus[] {
  return actor === "management"
    ? MANAGEMENT_TRANSITIONS[status]
    : EMPLOYEE_TRANSITIONS[status];
}

export function canTransitionTask(
  from: TaskStatus,
  to: TaskStatus,
  actor: TaskActor,
): boolean {
  return allowedTaskTransitions(from, actor).includes(to);
}

export function requiredChecklistComplete(
  items: Pick<TaskChecklistItem, "is_required" | "is_completed">[],
): boolean {
  return items.every((item) => !item.is_required || item.is_completed);
}

export function isTaskOverdue(
  dueAt: string | null,
  status: TaskStatus,
  now = new Date(),
): boolean {
  if (!dueAt || status === "completed" || status === "cancelled") return false;
  return new Date(dueAt).getTime() < now.getTime();
}

export function isTaskDueToday(
  dueAt: string | null,
  status: TaskStatus,
  now = new Date(),
): boolean {
  if (!dueAt || status === "completed" || status === "cancelled") return false;
  const due = new Date(dueAt);
  return due.getFullYear() === now.getFullYear()
    && due.getMonth() === now.getMonth()
    && due.getDate() === now.getDate();
}
