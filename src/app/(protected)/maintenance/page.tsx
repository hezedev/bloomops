import type { Metadata } from "next";
import Link from "next/link";

import { EmptyState } from "@/components/empty-state";
import { MaintenanceWorkbench, type MaintenanceView } from "@/components/maintenance-workbench";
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
} from "@/lib/data/maintenance";
import { isOpenMaintenanceStatus } from "@/lib/domain/maintenance";
import type { MaintenanceCategory, MaintenanceImpact, MaintenanceSeverity, TaskStatus } from "@/types/database";

export const metadata: Metadata = { title: "Maintenance" };
export const dynamic = "force-dynamic";
type Query = { [key: string]: string | string[] | undefined };
const one = (value: string | string[] | undefined) => (typeof value === "string" ? value : undefined);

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
  const requestedView = one(query.view);
  const view: MaintenanceView = canManage && ["todo", "table", "calendar", "workload"].includes(requestedView ?? "")
    ? (requestedView as MaintenanceView)
    : "todo";
  const [issues, allIssues, options] = await Promise.all([
    listMaintenanceIssues(filters),
    listMaintenanceIssues(),
    listMaintenanceOptions(),
  ]);
  const metrics = maintenanceMetrics(allIssues);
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

      <form className="ops-filters ops-filters-6" method="get" aria-label="Maintenance filters">
        <input name="view" type="hidden" value={view} />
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
      ) : <MaintenanceWorkbench canManage={canManage} issues={issues} selectedId={one(query.issue)} view={view} workers={options.workers} />}
    </div>
  );
}
