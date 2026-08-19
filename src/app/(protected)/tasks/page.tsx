import type { Metadata } from "next";
import Link from "next/link";

import { EmptyState } from "@/components/empty-state";
import { TaskPriorityPill, TaskStatusPill } from "@/components/task-status";
import { requireActiveUser } from "@/lib/auth/dal";
import { canManageOperations } from "@/lib/domain/authorization";
import { TASK_PRIORITIES, TASK_PRIORITY_LABELS, TASK_STATUSES, TASK_STATUS_LABELS } from "@/lib/domain/constants";
import { listTaskOptions, listTasks, type TaskFilters } from "@/lib/data/tasks";
import type { TaskPriority, TaskStatus } from "@/types/database";

export const metadata: Metadata = { title: "Tasks" };
export const dynamic = "force-dynamic";

type Query = { [key: string]: string | string[] | undefined };
const one = (value: string | string[] | undefined) => (typeof value === "string" ? value : undefined);

function dueLabel(dueAt: string | null): { day: string; time: string } | null {
  if (!dueAt) return null;
  const value = new Date(dueAt);
  return {
    day: value.toLocaleDateString("en-GB", { day: "2-digit", month: "short" }),
    time: value.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }),
  };
}

export default async function TasksPage({ searchParams }: { searchParams: Promise<Query> }) {
  const [user, query] = await Promise.all([requireActiveUser(), searchParams]);
  const canManage = canManageOperations(user.role);
  const rawStatus = one(query.status);
  const rawPriority = one(query.priority);
  const rawDue = one(query.due);
  const filters: TaskFilters = {
    q: one(query.q),
    status: TASK_STATUSES.includes(rawStatus as TaskStatus) ? (rawStatus as TaskStatus) : undefined,
    priority: TASK_PRIORITIES.includes(rawPriority as TaskPriority) ? (rawPriority as TaskPriority) : undefined,
    employee: canManage ? one(query.employee) : undefined,
    apartment: one(query.apartment),
    due: rawDue === "today" || rawDue === "overdue" ? rawDue : undefined,
    type: one(query.type),
  };
  const [tasks, options, all] = await Promise.all([listTasks(filters), listTaskOptions(), listTasks()]);
  const activeFilters = Object.values(filters).some(Boolean);
  const open = all.filter((task) => !["completed", "cancelled"].includes(task.status));

  // Every figure reuses the canonical Phase 2 flags already computed by listTasks.
  const stats: Array<{ label: string; value: number; href?: string; tone?: string; active?: boolean }> = [
    { label: "Open", value: open.length, href: "/tasks", active: !activeFilters },
    { label: "Unassigned", value: open.filter((task) => !task.assigned_employee_id).length },
    {
      label: "In progress",
      value: all.filter((task) => task.status === "in_progress").length,
      href: "/tasks?status=in_progress",
      active: filters.status === "in_progress",
    },
    {
      label: "Review",
      value: all.filter((task) => task.status === "review").length,
      href: "/tasks?status=review",
      active: filters.status === "review",
    },
    {
      label: "Overdue",
      value: all.filter((task) => task.overdue).length,
      href: "/tasks?due=overdue",
      tone: "is-alert",
      active: filters.due === "overdue",
    },
    {
      label: "Urgent",
      value: open.filter((task) => task.priority === "urgent").length,
      href: "/tasks?priority=urgent",
      tone: "is-warn",
      active: filters.priority === "urgent",
    },
  ];

  return (
    <div className="page-shell module-shell">
      <header className="page-header">
        <div>
          <h1>{canManage ? "Tasks" : "My tasks"}</h1>
          <p>
            {canManage
              ? "Operational work across the property"
              : "The work assigned to you and the steps you can take next"}
          </p>
        </div>
        {canManage && (
          <Link className="button button-primary" href="/tasks/new">
            + Create task
          </Link>
        )}
      </header>

      <section className="ops-strip" aria-label="Task summary">
        {stats.map((stat) =>
          stat.href ? (
            <Link
              aria-current={stat.active ? "true" : undefined}
              className={`ops-stat ${stat.tone ?? ""}`.trim()}
              href={stat.href}
              key={stat.label}
            >
              <strong>{stat.value}</strong>
              {stat.label}
            </Link>
          ) : (
            <span className={`ops-stat ${stat.tone ?? ""}`.trim()} key={stat.label}>
              <strong>{stat.value}</strong>
              {stat.label}
            </span>
          ),
        )}
      </section>

      <form className="ops-filters ops-filters-4" method="get" aria-label="Task filters">
        <div className="field-group filter-field filter-field-wide">
          <label htmlFor="q">Search</label>
          <input defaultValue={filters.q} id="q" name="q" placeholder="Title, instructions, or type" />
        </div>
        <div className="field-group filter-field">
          <label htmlFor="status">Status</label>
          <select defaultValue={filters.status ?? ""} id="status" name="status">
            <option value="">All statuses</option>
            {TASK_STATUSES.map((status) => (
              <option key={status} value={status}>
                {TASK_STATUS_LABELS[status]}
              </option>
            ))}
          </select>
        </div>
        <div className="field-group filter-field">
          <label htmlFor="priority">Priority</label>
          <select defaultValue={filters.priority ?? ""} id="priority" name="priority">
            <option value="">All priorities</option>
            {TASK_PRIORITIES.map((priority) => (
              <option key={priority} value={priority}>
                {TASK_PRIORITY_LABELS[priority]}
              </option>
            ))}
          </select>
        </div>
        <div className="field-group filter-field">
          <label htmlFor="due">Due</label>
          <select defaultValue={filters.due ?? ""} id="due" name="due">
            <option value="">Any date</option>
            <option value="today">Due today</option>
            <option value="overdue">Overdue</option>
          </select>
        </div>
        <div className="field-group filter-field">
          <label htmlFor="type">Task type</label>
          <input defaultValue={filters.type} id="type" name="type" placeholder="Any type" />
        </div>
        {canManage && (
          <div className="field-group filter-field">
            <label htmlFor="employee">Employee</label>
            <select defaultValue={filters.employee ?? ""} id="employee" name="employee">
              <option value="">All employees</option>
              {options.employees.map((employee) => (
                <option key={employee.id} value={employee.id}>
                  {employee.first_name} {employee.last_name}
                </option>
              ))}
            </select>
          </div>
        )}
        <div className="field-group filter-field">
          <label htmlFor="apartment">Apartment</label>
          <select defaultValue={filters.apartment ?? ""} id="apartment" name="apartment">
            <option value="">All apartments</option>
            {options.apartments.map((apartment) => (
              <option key={apartment.id} value={apartment.id}>
                {apartment.name}
              </option>
            ))}
          </select>
        </div>
        <div className="ops-filter-actions">
          <button className="button button-primary" type="submit">
            Apply filters
          </button>
          {activeFilters && (
            <Link className="button button-quiet" href="/tasks">
              Clear
            </Link>
          )}
        </div>
      </form>

      {tasks.length === 0 ? (
        <EmptyState
          eyebrow="Tasks"
          title={activeFilters ? "No tasks match these filters" : canManage ? "No tasks yet" : "No work is assigned to you"}
          description={
            activeFilters
              ? "Clear or adjust the filters to see more work."
              : canManage
                ? "Create the first operational task and optionally assign it to an active employee."
                : "Assigned work will appear here."
          }
          action={
            canManage && !activeFilters ? (
              <Link className="button button-primary" href="/tasks/new">
                Create task
              </Link>
            ) : undefined
          }
        />
      ) : (
        <section className="queue-panel" aria-label="Task queue">
          <div className="queue-caption">
            <strong>
              {tasks.length} {tasks.length === 1 ? "task" : "tasks"}
            </strong>
            <span>{tasks.filter((task) => task.overdue).length} overdue</span>
          </div>
          <div className="queue-head task-queue-row">
            <span>Task</span>
            <span>Location</span>
            <span>Assignee</span>
            <span>Priority</span>
            <span>Status</span>
            <span>Due</span>
          </div>
          {tasks.map((task) => {
            const due = dueLabel(task.due_at);
            const rowTone = task.overdue ? " is-overdue" : task.priority === "urgent" ? " is-urgent" : "";
            return (
              <Link className={`queue-row task-queue-row${rowTone}`} href={`/tasks/${task.id}`} key={task.id}>
                <span className="queue-primary">
                  <strong>{task.title}</strong>
                  <small>{task.task_type}</small>
                </span>
                <span className="queue-meta">
                  <span className="queue-cell">{task.apartment?.name ?? "—"}</span>
                  <span className={task.assignee ? "queue-cell" : "queue-cell is-muted"}>
                    {task.assignee ? `${task.assignee.first_name} ${task.assignee.last_name}` : "Unassigned"}
                  </span>
                  <span className="queue-cell">
                    <TaskPriorityPill priority={task.priority} />
                  </span>
                  <span className="queue-cell">
                    <TaskStatusPill status={task.status} />
                  </span>
                  <span className={task.overdue ? "queue-due is-overdue" : "queue-due"}>
                    {due ? (
                      <>
                        <strong>
                          {due.day} {due.time}
                        </strong>
                        <small>{task.overdue ? "Overdue" : "Due"}</small>
                      </>
                    ) : (
                      <small>No due date</small>
                    )}
                  </span>
                </span>
              </Link>
            );
          })}
        </section>
      )}
    </div>
  );
}
