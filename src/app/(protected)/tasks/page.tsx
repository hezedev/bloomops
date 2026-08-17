import type { Metadata } from "next";
import Link from "next/link";

import { EmptyState } from "@/components/empty-state";
import { TaskPriorityPill, TaskStatusPill } from "@/components/task-status";
import { requireActiveUser } from "@/lib/auth/dal";
import { canManageOperations } from "@/lib/domain/authorization";
import { TASK_PRIORITIES, TASK_PRIORITY_LABELS, TASK_STATUSES, TASK_STATUS_LABELS } from "@/lib/domain/constants";
import { listTaskOptions, listTasks, taskCounts, type TaskFilters } from "@/lib/data/tasks";
import type { TaskPriority, TaskStatus } from "@/types/database";

export const metadata: Metadata = { title: "Tasks" };
export const dynamic = "force-dynamic";

type Query = { [key: string]: string | string[] | undefined };
const one = (value: string | string[] | undefined) => typeof value === "string" ? value : undefined;

export default async function TasksPage({ searchParams }: { searchParams: Promise<Query> }) {
  const [user, query] = await Promise.all([requireActiveUser(), searchParams]);
  const canManage = canManageOperations(user.role);
  const rawStatus = one(query.status);
  const rawPriority = one(query.priority);
  const rawDue = one(query.due);
  const filters: TaskFilters = {
    q: one(query.q),
    status: TASK_STATUSES.includes(rawStatus as TaskStatus) ? rawStatus as TaskStatus : undefined,
    priority: TASK_PRIORITIES.includes(rawPriority as TaskPriority) ? rawPriority as TaskPriority : undefined,
    employee: canManage ? one(query.employee) : undefined,
    apartment: one(query.apartment),
    due: rawDue === "today" || rawDue === "overdue" ? rawDue : undefined,
    type: one(query.type),
  };
  const [tasks, options, counts] = await Promise.all([listTasks(filters), listTaskOptions(), taskCounts()]);
  const activeFilters = Object.values(filters).some(Boolean);

  return (
    <div className="page-shell">
      <header className="page-header">
        <div>
          <p className="eyebrow">Operational work</p>
          <h1>{canManage ? "Tasks" : "My Tasks"}</h1>
          <p>{canManage ? "Assign, monitor, and review work without losing its operational history." : "Focus on the work assigned to you and move it through the permitted steps."}</p>
        </div>
        {canManage && <Link className="button button-primary" href="/tasks/new">+ Create task</Link>}
      </header>

      <section className="task-mini-metrics" aria-label="Task workload summary">
        <Link href="/tasks?due=today"><strong>{counts.dueToday}</strong><span>Due today</span></Link>
        <Link className={counts.overdue ? "is-alert" : ""} href="/tasks?due=overdue"><strong>{counts.overdue}</strong><span>Overdue</span></Link>
        <Link href="/tasks?status=in_progress"><strong>{counts.inProgress}</strong><span>In progress</span></Link>
        <Link href="/tasks?status=review"><strong>{counts.review}</strong><span>Waiting review</span></Link>
      </section>

      <form className="task-filters panel" method="get">
        <div className="field-group filter-search"><label htmlFor="q">Search</label><input id="q" name="q" defaultValue={filters.q} placeholder="Title, instructions, or type" /></div>
        <div className="field-group"><label htmlFor="status">Status</label><select id="status" name="status" defaultValue={filters.status ?? ""}><option value="">All statuses</option>{TASK_STATUSES.map((status) => <option key={status} value={status}>{TASK_STATUS_LABELS[status]}</option>)}</select></div>
        <div className="field-group"><label htmlFor="priority">Priority</label><select id="priority" name="priority" defaultValue={filters.priority ?? ""}><option value="">All priorities</option>{TASK_PRIORITIES.map((priority) => <option key={priority} value={priority}>{TASK_PRIORITY_LABELS[priority]}</option>)}</select></div>
        <div className="field-group"><label htmlFor="due">Due</label><select id="due" name="due" defaultValue={filters.due ?? ""}><option value="">Any date</option><option value="today">Due today</option><option value="overdue">Overdue</option></select></div>
        <div className="field-group"><label htmlFor="type">Task type</label><input id="type" name="type" defaultValue={filters.type} placeholder="Any type" /></div>
        {canManage && <div className="field-group"><label htmlFor="employee">Employee</label><select id="employee" name="employee" defaultValue={filters.employee ?? ""}><option value="">All employees</option>{options.employees.map((employee) => <option key={employee.id} value={employee.id}>{employee.first_name} {employee.last_name}</option>)}</select></div>}
        <div className="field-group"><label htmlFor="apartment">Apartment</label><select id="apartment" name="apartment" defaultValue={filters.apartment ?? ""}><option value="">All apartments</option>{options.apartments.map((apartment) => <option key={apartment.id} value={apartment.id}>{apartment.name}</option>)}</select></div>
        <div className="filter-actions"><button className="button button-primary" type="submit">Apply filters</button>{activeFilters && <Link className="button button-quiet" href="/tasks">Clear</Link>}</div>
      </form>

      {tasks.length === 0 ? (
        <EmptyState eyebrow="Tasks" title={activeFilters ? "No tasks match these filters" : canManage ? "No tasks yet" : "No work is assigned to you"} description={activeFilters ? "Clear or adjust the filters to see more work." : canManage ? "Create the first operational task and optionally assign it to an active employee." : "Assigned work will appear here."} action={canManage && !activeFilters ? <Link className="button button-primary" href="/tasks/new">Create task</Link> : undefined} />
      ) : (
        <section className="table-panel">
          <div className="table-summary"><strong>{tasks.length} {tasks.length === 1 ? "task" : "tasks"}</strong><span>{tasks.filter((task) => task.overdue).length} overdue</span></div>
          <div className="data-table task-table">
            <div className="table-row table-head"><span>Task</span><span>Location</span><span>Assignee</span><span>Priority</span><span>Status</span><span>Due</span><span /></div>
            {tasks.map((task) => (
              <Link className="table-row" href={`/tasks/${task.id}`} key={task.id}>
                <span className="primary-cell"><strong>{task.title}</strong><small>{task.task_type}</small></span>
                <span data-label="Location">{task.apartment?.name ?? "—"}</span>
                <span data-label="Assignee">{task.assignee ? `${task.assignee.first_name} ${task.assignee.last_name}` : "Unassigned"}</span>
                <span data-label="Priority"><TaskPriorityPill priority={task.priority} /></span>
                <span data-label="Status"><TaskStatusPill status={task.status} /></span>
                <span data-label="Due" className={task.overdue ? "due-label is-overdue" : "due-label"}>{task.due_at ? new Date(task.due_at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }) : "No due date"}{task.overdue && <small>Overdue</small>}</span>
                <span className="row-arrow">→</span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
