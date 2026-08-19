import type { Metadata } from "next";
import Link from "next/link";

import { EmptyState } from "@/components/empty-state";
import { TaskStatusPill } from "@/components/task-status";
import { SectionHead } from "@/components/workflow-ui";
import { requireActiveUser } from "@/lib/auth/dal";
import { canManageOperations } from "@/lib/domain/authorization";
import {
  MAINTENANCE_CATEGORIES,
  MAINTENANCE_CATEGORY_LABELS,
  MAINTENANCE_IMPACTS,
  MAINTENANCE_IMPACT_LABELS,
  MAINTENANCE_SEVERITIES,
  MAINTENANCE_SEVERITY_LABELS,
  TASK_STATUSES,
  TASK_STATUS_LABELS,
} from "@/lib/domain/constants";
import {
  listMaintenanceIssues,
  listMaintenanceOptions,
  maintenanceMetrics,
  maintenanceWorkload,
} from "@/lib/data/maintenance";
import { isOpenMaintenanceStatus } from "@/lib/domain/maintenance";
import type { MaintenanceCategory, MaintenanceImpact, MaintenanceSeverity, TaskStatus } from "@/types/database";

export const metadata: Metadata = { title: "Maintenance" };
export const dynamic = "force-dynamic";
type Query = { [key: string]: string | string[] | undefined };
const one = (value: string | string[] | undefined) => (typeof value === "string" ? value : undefined);

function timeLabel(value: string | null) {
  if (!value) return null;
  return new Date(value).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

export default async function MaintenancePage({ searchParams }: { searchParams: Promise<Query> }) {
  const [user, query] = await Promise.all([requireActiveUser(), searchParams]);
  const canManage = canManageOperations(user.role);
  const status = one(query.status);
  const category = one(query.category);
  const severity = one(query.severity);
  const impact = one(query.impact);
  const filters = {
    status: TASK_STATUSES.includes(status as TaskStatus) ? (status as TaskStatus) : undefined,
    category: MAINTENANCE_CATEGORIES.includes(category as MaintenanceCategory) ? (category as MaintenanceCategory) : undefined,
    severity: MAINTENANCE_SEVERITIES.includes(severity as MaintenanceSeverity) ? (severity as MaintenanceSeverity) : undefined,
    impact: MAINTENANCE_IMPACTS.includes(impact as MaintenanceImpact) ? (impact as MaintenanceImpact) : undefined,
    apartment: one(query.apartment),
    worker: canManage ? one(query.worker) : undefined,
  };
  const [issues, allIssues, options] = await Promise.all([
    listMaintenanceIssues(filters),
    listMaintenanceIssues(),
    listMaintenanceOptions(),
  ]);
  const metrics = maintenanceMetrics(allIssues);
  const workloads = canManage ? maintenanceWorkload(allIssues, options.workers) : [];
  const activeFilters = Object.values(filters).some(Boolean);
  const title = canManage
    ? "Maintenance"
    : user.role === "maintenance"
      ? "My maintenance work"
      : "Reported maintenance issues";

  const stats: Array<{ label: string; value: number; href?: string; tone?: string; active?: boolean }> = [
    { label: "Open", value: metrics.open, href: "/maintenance", active: !activeFilters },
    { label: "Critical", value: metrics.critical, href: "/maintenance?severity=critical", tone: "is-alert", active: filters.severity === "critical" },
    { label: "Out of service", value: metrics.blocking, href: "/maintenance?impact=out_of_service", tone: "is-alert", active: filters.impact === "out_of_service" },
    { label: "Unassigned", value: metrics.unassigned, href: "/maintenance?worker=unassigned", tone: "is-warn", active: filters.worker === "unassigned" },
    {
      label: "In progress",
      value: allIssues.filter((issue) => issue.task.status === "in_progress").length,
      href: "/maintenance?status=in_progress",
      active: filters.status === "in_progress",
    },
    { label: "Verification", value: metrics.review, href: "/maintenance?status=review", active: filters.status === "review" },
    {
      label: "Overdue",
      value: allIssues.filter((issue) => issue.task.overdue && isOpenMaintenanceStatus(issue.task.status)).length,
      tone: "is-alert",
    },
  ];

  return (
    <div className="page-shell module-shell">
      <header className="page-header">
        <div>
          <h1>{title}</h1>
          <p>
            {canManage
              ? "Property issues, repairs and operational impact"
              : user.role === "maintenance"
                ? "Diagnose, document, repair, and submit your assigned work"
                : "Report problems discovered during cleaning and follow their resolution"}
          </p>
        </div>
        <Link className="button button-primary" href="/maintenance/new">
          + Report issue
        </Link>
      </header>

      <section className="ops-strip" aria-label="Maintenance summary">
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

      {canManage && (
        <section className="panel">
          <SectionHead eyebrow="Live capacity" title="Maintenance workload" />
          <div className="workload-grid">
            {workloads.map(({ worker, active, review }) => (
              <div key={worker.id}>
                <strong>
                  {worker.first_name} {worker.last_name}
                </strong>
                <span>
                  {active} active · {review} awaiting verification
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      <form className="ops-filters ops-filters-6" method="get" aria-label="Maintenance filters">
        <div className="field-group filter-field">
          <label htmlFor="status">Status</label>
          <select defaultValue={filters.status ?? ""} id="status" name="status">
            <option value="">All statuses</option>
            {TASK_STATUSES.map((value) => (
              <option key={value} value={value}>
                {TASK_STATUS_LABELS[value]}
              </option>
            ))}
          </select>
        </div>
        <div className="field-group filter-field">
          <label htmlFor="severity">Severity</label>
          <select defaultValue={filters.severity ?? ""} id="severity" name="severity">
            <option value="">All severities</option>
            {MAINTENANCE_SEVERITIES.map((value) => (
              <option key={value} value={value}>
                {MAINTENANCE_SEVERITY_LABELS[value]}
              </option>
            ))}
          </select>
        </div>
        <div className="field-group filter-field">
          <label htmlFor="impact">Impact</label>
          <select defaultValue={filters.impact ?? ""} id="impact" name="impact">
            <option value="">All impacts</option>
            {MAINTENANCE_IMPACTS.map((value) => (
              <option key={value} value={value}>
                {MAINTENANCE_IMPACT_LABELS[value]}
              </option>
            ))}
          </select>
        </div>
        <div className="field-group filter-field">
          <label htmlFor="category">Category</label>
          <select defaultValue={filters.category ?? ""} id="category" name="category">
            <option value="">All categories</option>
            {MAINTENANCE_CATEGORIES.map((value) => (
              <option key={value} value={value}>
                {MAINTENANCE_CATEGORY_LABELS[value]}
              </option>
            ))}
          </select>
        </div>
        {canManage && (
          <div className="field-group filter-field">
            <label htmlFor="worker">Worker</label>
            <select defaultValue={filters.worker ?? ""} id="worker" name="worker">
              <option value="">All workers</option>
              {options.workers.map((worker) => (
                <option key={worker.id} value={worker.id}>
                  {worker.first_name} {worker.last_name}
                </option>
              ))}
            </select>
          </div>
        )}
        <div className="ops-filter-actions">
          <button className="button button-primary">Apply filters</button>
          {activeFilters && (
            <Link className="button button-quiet" href="/maintenance">
              Clear
            </Link>
          )}
        </div>
      </form>

      {issues.length === 0 ? (
        <EmptyState
          eyebrow="Maintenance"
          title="No maintenance issues match"
          description="Report an issue or adjust the queue filters."
          action={
            <Link className="button button-primary" href="/maintenance/new">
              Report issue
            </Link>
          }
        />
      ) : (
        <section className="queue-panel" aria-label="Maintenance queue">
          <div className="queue-caption">
            <strong>
              {issues.length} {issues.length === 1 ? "issue" : "issues"}
            </strong>
            <span>
              {
                issues.filter(
                  (issue) => issue.operational_impact === "out_of_service" && isOpenMaintenanceStatus(issue.task.status),
                ).length
              }{" "}
              out of service
            </span>
          </div>
          <div className="queue-head mt-queue-row">
            <span>Issue</span>
            <span>Location</span>
            <span>Severity</span>
            <span>Impact</span>
            <span>Worker</span>
            <span>Status</span>
            <span>Due</span>
          </div>
          {issues.map((issue) => {
            const blocking = issue.operational_impact === "out_of_service" && isOpenMaintenanceStatus(issue.task.status);
            const due = timeLabel(issue.task.due_at);
            const rowTone = blocking ? " is-blocking" : issue.task.overdue ? " is-overdue" : "";
            return (
              <Link className={`queue-row mt-queue-row${rowTone}`} href={`/maintenance/${issue.task_id}`} key={issue.id}>
                <span className="queue-primary">
                  <strong>{issue.task.title}</strong>
                  <small>
                    {MAINTENANCE_CATEGORY_LABELS[issue.category]}
                    {issue.task.priority === "urgent" ? " · Urgent" : ""}
                  </small>
                </span>
                <span className="queue-meta">
                  <span className="queue-cell">{issue.task.apartment?.name ?? issue.location_description}</span>
                  <span className="queue-cell">
                    <span className={`severity-flag severity-${issue.severity}`}>
                      {MAINTENANCE_SEVERITY_LABELS[issue.severity]}
                    </span>
                  </span>
                  <span className="queue-cell">
                    {issue.operational_impact === "none" ? (
                      <span className="queue-cell is-muted">No impact</span>
                    ) : (
                      <span className={`impact-flag impact-${issue.operational_impact}`}>
                        {MAINTENANCE_IMPACT_LABELS[issue.operational_impact]}
                      </span>
                    )}
                  </span>
                  <span className={issue.task.assignee ? "queue-cell" : "queue-cell is-muted"}>
                    {issue.task.assignee
                      ? `${issue.task.assignee.first_name} ${issue.task.assignee.last_name}`
                      : "Unassigned"}
                  </span>
                  <span className="queue-cell">
                    <TaskStatusPill status={issue.task.status} />
                  </span>
                  <span className={issue.task.overdue ? "queue-due is-overdue" : "queue-due"}>
                    {due ? (
                      <>
                        <strong>{due}</strong>
                        <small>{issue.task.overdue ? "Overdue" : "Due"}</small>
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
