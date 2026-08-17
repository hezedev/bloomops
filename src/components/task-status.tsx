import { TASK_PRIORITY_LABELS, TASK_STATUS_LABELS } from "@/lib/domain/constants";
import type { TaskPriority, TaskStatus } from "@/types/database";

export function TaskStatusPill({ status }: { status: TaskStatus }) {
  return <span className={`status-pill task-status-${status}`}><span />{TASK_STATUS_LABELS[status]}</span>;
}

export function TaskPriorityPill({ priority }: { priority: TaskPriority }) {
  return <span className={`priority-pill task-priority-${priority}`}>{TASK_PRIORITY_LABELS[priority]}</span>;
}
