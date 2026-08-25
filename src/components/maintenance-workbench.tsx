import Link from "next/link";

import { TaskStatusPill } from "@/components/task-status";
import { ChecklistProgress } from "@/components/workflow-ui";
import {
  MAINTENANCE_CATEGORY_LABELS,
  MAINTENANCE_IMPACT_LABELS,
  MAINTENANCE_SEVERITY_LABELS,
} from "@/lib/domain/constants";
import type { MaintenanceIssueSummary } from "@/lib/data/maintenance";
import type { Employee, TaskStatus } from "@/types/database";

export type MaintenanceView = "todo" | "table" | "calendar" | "workload";

const VIEW_LABELS: Array<{ value: MaintenanceView; label: string }> = [
  { value: "todo", label: "To do" },
  { value: "table", label: "Table" },
  { value: "calendar", label: "Calendar" },
  { value: "workload", label: "Workload" },
];

const FLOW: Array<{ label: string; statuses: TaskStatus[] }> = [
  { label: "Reported", statuses: ["todo", "rejected"] },
  { label: "Repair", statuses: ["in_progress"] },
  { label: "Verify", statuses: ["review"] },
  { label: "Closed", statuses: ["completed", "cancelled"] },
];

const viennaDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Vienna",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function dateKey(value: Date | string) {
  return viennaDate.format(typeof value === "string" ? new Date(value) : value);
}

function dueLabel(value: string | null) {
  if (!value) return "Unscheduled";
  return new Date(value).toLocaleString("en-GB", {
    timeZone: "Europe/Vienna",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function location(issue: MaintenanceIssueSummary) {
  return issue.task.apartment?.name ?? issue.location_description ?? "Internal location";
}

function orderNumber(issue: MaintenanceIssueSummary) {
  return `WO-${issue.task_id.slice(-8).toUpperCase()}`;
}

function WorkOrderCard({ issue, selected = false }: { issue: MaintenanceIssueSummary; selected?: boolean }) {
  return (
    <article className={`work-order-card severity-edge-${issue.severity}${selected ? " is-selected" : ""}`}>
      <Link className="work-order-card-main" href={`/maintenance/${issue.task_id}`}>
        <span className="work-order-kicker">
          <span>{orderNumber(issue)}</span>
          <span>{MAINTENANCE_CATEGORY_LABELS[issue.category]}</span>
        </span>
        <strong>{issue.task.title}</strong>
        <span className="work-order-location">{location(issue)}</span>
        <span className="work-order-card-meta">
          <TaskStatusPill status={issue.task.status} />
          <span className={`severity-flag severity-${issue.severity}`}>
            {MAINTENANCE_SEVERITY_LABELS[issue.severity]}
          </span>
          <span className={issue.task.overdue ? "work-order-due is-overdue" : "work-order-due"}>
            {dueLabel(issue.task.due_at)}
          </span>
        </span>
      </Link>
      <Link
        aria-label="Preview work order details"
        className="work-order-preview-link"
        href={`/maintenance?view=todo&issue=${issue.task_id}`}
      >
        Preview
      </Link>
    </article>
  );
}

function TableView({ issues }: { issues: MaintenanceIssueSummary[] }) {
  return (
    <section className="queue-panel" aria-label="Maintenance table">
      <div className="queue-caption">
        <strong>{issues.length} work orders</strong>
        <span>Sorted by most recently reported</span>
      </div>
      <div className="queue-head mt-queue-row">
        <span>Issue</span><span>Location</span><span>Severity</span><span>Impact</span><span>Worker</span><span>Status</span><span>Due</span>
      </div>
      {issues.map((issue) => (
        <Link
          className={`queue-row mt-queue-row${issue.task.overdue ? " is-overdue" : ""}`}
          href={`/maintenance/${issue.task_id}`}
          key={issue.id}
        >
          <span className="queue-primary"><strong>{issue.task.title}</strong><small>{orderNumber(issue)}</small></span>
          <span className="queue-meta">
            <span className="queue-cell">{location(issue)}</span>
            <span className="queue-cell"><span className={`severity-flag severity-${issue.severity}`}>{MAINTENANCE_SEVERITY_LABELS[issue.severity]}</span></span>
            <span className="queue-cell">{MAINTENANCE_IMPACT_LABELS[issue.operational_impact]}</span>
            <span className={issue.task.assignee ? "queue-cell" : "queue-cell is-muted"}>{issue.task.assignee ? `${issue.task.assignee.first_name} ${issue.task.assignee.last_name}` : "Unassigned"}</span>
            <span className="queue-cell"><TaskStatusPill status={issue.task.status} /></span>
            <span className={issue.task.overdue ? "queue-due is-overdue" : "queue-due"}><strong>{dueLabel(issue.task.due_at)}</strong><small>{issue.task.overdue ? "Overdue" : "Due"}</small></span>
          </span>
        </Link>
      ))}
    </section>
  );
}

function CalendarView({ issues }: { issues: MaintenanceIssueSummary[] }) {
  const today = new Date();
  const todayKey = dateKey(today);
  const start = new Date(today);
  start.setHours(12, 0, 0, 0);
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  const days = Array.from({ length: 7 }, (_, index) => {
    const day = new Date(start);
    day.setDate(start.getDate() + index);
    return day;
  });
  const scheduledKeys = new Set(days.map(dateKey));
  const overdue = issues.filter((issue) => issue.task.overdue);
  const unscheduled = issues.filter((issue) => !issue.task.due_at);

  return (
    <div className="maintenance-calendar-wrap">
      {overdue.length > 0 && (
        <section className="maintenance-calendar-alert" aria-label="Overdue work orders">
          <strong>{overdue.length} overdue</strong>
          <div>{overdue.map((issue) => <Link href={`/maintenance/${issue.task_id}`} key={issue.id}>{issue.task.title}</Link>)}</div>
        </section>
      )}
      <section className="maintenance-calendar" aria-label="Seven day maintenance schedule">
        {days.map((day) => {
          const key = dateKey(day);
          const orders = issues.filter((issue) => issue.task.due_at && dateKey(issue.task.due_at) === key);
          return (
            <article className={key === todayKey ? "calendar-day is-today" : "calendar-day"} key={key}>
              <header><span>{day.toLocaleDateString("en-GB", { weekday: "short", timeZone: "Europe/Vienna" })}</span><strong>{day.getDate()}</strong></header>
              <div className="calendar-orders">
                {orders.length === 0 ? <span className="calendar-empty">No work</span> : orders.map((issue) => (
                  <Link className={`calendar-order severity-edge-${issue.severity}`} href={`/maintenance/${issue.task_id}`} key={issue.id}>
                    <span>{new Date(issue.task.due_at!).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Vienna" })}</span>
                    <strong>{issue.task.title}</strong>
                    <small>{location(issue)}</small>
                  </Link>
                ))}
              </div>
            </article>
          );
        })}
      </section>
      {(unscheduled.length > 0 || issues.some((issue) => issue.task.due_at && !scheduledKeys.has(dateKey(issue.task.due_at)) && !issue.task.overdue)) && (
        <section className="panel maintenance-unscheduled">
          <div><p className="eyebrow">Backlog</p><h2>Unscheduled work</h2></div>
          <div className="unscheduled-list">{unscheduled.map((issue) => <Link href={`/maintenance/${issue.task_id}`} key={issue.id}>{issue.task.title}<span>{location(issue)}</span></Link>)}</div>
        </section>
      )}
    </div>
  );
}

function WorkloadView({ issues, workers }: { issues: MaintenanceIssueSummary[]; workers: Employee[] }) {
  const open = issues.filter((issue) => !["completed", "cancelled"].includes(issue.task.status));
  const groups = [
    ...workers.map((worker) => ({
      id: worker.id,
      name: `${worker.first_name} ${worker.last_name}`,
      initials: `${worker.first_name[0] ?? ""}${worker.last_name[0] ?? ""}`,
      orders: open.filter((issue) => issue.task.assigned_employee_id === worker.id),
    })),
    { id: "unassigned", name: "Unassigned", initials: "—", orders: open.filter((issue) => !issue.task.assigned_employee_id) },
  ];
  return (
    <section>
      <div className="workload-intro"><div><p className="eyebrow">Current allocation</p><h2>Maintenance workload</h2></div><p>Open orders by technician. Capacity hours are not estimated.</p></div>
      <div className="maintenance-workload-grid">
        {groups.map((group) => (
          <article className="maintenance-worker-card" key={group.id}>
            <header><span className="worker-avatar">{group.initials}</span><div><strong>{group.name}</strong><small>{group.orders.length} open · {group.orders.filter((issue) => issue.task.status === "review").length} to verify</small></div></header>
            <div className="worker-order-list">
              {group.orders.length === 0 ? <p>No open work orders.</p> : group.orders.map((issue) => (
                <Link href={`/maintenance/${issue.task_id}`} key={issue.id}><span><strong>{issue.task.title}</strong><small>{location(issue)}</small></span><TaskStatusPill status={issue.task.status} /></Link>
              ))}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

export function MaintenanceWorkbench({
  issues,
  workers,
  view,
  selectedId,
  canManage,
}: {
  issues: MaintenanceIssueSummary[];
  workers: Employee[];
  view: MaintenanceView;
  selectedId?: string;
  canManage: boolean;
}) {
  const selected = issues.find((issue) => issue.task_id === selectedId) ?? issues[0];
  const checklistDone = selected?.task.checklist.filter((item) => item.is_completed).length ?? 0;
  const currentStep = selected ? FLOW.findIndex((step) => step.statuses.includes(selected.task.status)) : 0;

  return (
    <>
      {canManage && (
        <nav className="maintenance-view-switcher" aria-label="Maintenance views">
          {VIEW_LABELS.map((item) => <Link aria-current={view === item.value ? "page" : undefined} href={`/maintenance?view=${item.value}`} key={item.value}>{item.label}</Link>)}
        </nav>
      )}
      {view === "table" && canManage ? <TableView issues={issues} /> : view === "calendar" && canManage ? <CalendarView issues={issues} /> : view === "workload" && canManage ? <WorkloadView issues={issues} workers={workers} /> : (
        <section className={`maintenance-workbench${canManage ? "" : " is-technician"}`} aria-label="Maintenance work orders">
          <div className="work-order-list">
            <div className="work-order-list-head"><strong>{issues.length} work orders</strong><span>Priority and due date</span></div>
            {issues.map((issue) => <WorkOrderCard issue={issue} key={issue.id} selected={canManage && issue.id === selected?.id} />)}
          </div>
          {canManage && selected && (
            <aside className="maintenance-preview">
              <header><div><p className="eyebrow">{orderNumber(selected)} · {MAINTENANCE_CATEGORY_LABELS[selected.category]}</p><h2>{selected.task.title}</h2><span>{location(selected)}</span></div><Link className="button button-primary" href={`/maintenance/${selected.task_id}`}>Open work order</Link></header>
              <div className="preview-flow" aria-label="Work order progress">{FLOW.map((step, index) => <span className={index === currentStep ? "is-current" : index < currentStep ? "is-done" : ""} key={step.label}><i />{step.label}</span>)}</div>
              <dl className="preview-facts">
                <div><dt>Status</dt><dd><TaskStatusPill status={selected.task.status} /></dd></div>
                <div><dt>Severity</dt><dd>{MAINTENANCE_SEVERITY_LABELS[selected.severity]}</dd></div>
                <div><dt>Impact</dt><dd>{MAINTENANCE_IMPACT_LABELS[selected.operational_impact]}</dd></div>
                <div><dt>Assigned</dt><dd>{selected.task.assignee ? `${selected.task.assignee.first_name} ${selected.task.assignee.last_name}` : "Unassigned"}</dd></div>
                <div><dt>Due</dt><dd className={selected.task.overdue ? "is-overdue" : ""}>{dueLabel(selected.task.due_at)}</dd></div>
                <div><dt>Reported by</dt><dd>{selected.reporterName}</dd></div>
              </dl>
              <section className="preview-description"><p className="eyebrow">Reported problem</p><p>{selected.task.instructions || "No problem description provided."}</p></section>
              <section className="preview-resources">
                <div><span>Checklist</span><strong>{checklistDone}/{selected.task.checklist.length}</strong></div>
                {selected.task.checklist.length > 0 && <ChecklistProgress completed={checklistDone} total={selected.task.checklist.length} />}
                <div className="preview-resource-counts"><span>{selected.task.attachments.length} photos</span><span>{selected.task.comments.length} comments</span><span>{selected.task.activity.length} history events</span></div>
              </section>
            </aside>
          )}
        </section>
      )}
    </>
  );
}
