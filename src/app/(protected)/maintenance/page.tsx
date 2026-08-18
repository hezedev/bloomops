import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { TaskPriorityPill, TaskStatusPill } from "@/components/task-status";
import { requireActiveUser } from "@/lib/auth/dal";
import { canManageOperations } from "@/lib/domain/authorization";
import { MAINTENANCE_CATEGORIES, MAINTENANCE_CATEGORY_LABELS, MAINTENANCE_IMPACTS, MAINTENANCE_IMPACT_LABELS, MAINTENANCE_SEVERITIES, MAINTENANCE_SEVERITY_LABELS, TASK_STATUSES, TASK_STATUS_LABELS } from "@/lib/domain/constants";
import { listMaintenanceIssues, listMaintenanceOptions, maintenanceMetrics, maintenanceWorkload } from "@/lib/data/maintenance";
import type { MaintenanceCategory, MaintenanceImpact, MaintenanceSeverity, TaskStatus } from "@/types/database";

export const metadata: Metadata = { title: "Maintenance" };
export const dynamic = "force-dynamic";
type Query = { [key: string]: string | string[] | undefined };
const one = (value: string | string[] | undefined) => typeof value === "string" ? value : undefined;

export default async function MaintenancePage({ searchParams }: { searchParams: Promise<Query> }) {
  const [user, query] = await Promise.all([requireActiveUser(), searchParams]);
  const canManage = canManageOperations(user.role);
  const status = one(query.status); const category = one(query.category); const severity = one(query.severity); const impact = one(query.impact);
  const filters = {
    status: TASK_STATUSES.includes(status as TaskStatus) ? status as TaskStatus : undefined,
    category: MAINTENANCE_CATEGORIES.includes(category as MaintenanceCategory) ? category as MaintenanceCategory : undefined,
    severity: MAINTENANCE_SEVERITIES.includes(severity as MaintenanceSeverity) ? severity as MaintenanceSeverity : undefined,
    impact: MAINTENANCE_IMPACTS.includes(impact as MaintenanceImpact) ? impact as MaintenanceImpact : undefined,
    apartment: one(query.apartment), worker: canManage ? one(query.worker) : undefined,
  };
  const [issues, allIssues, options] = await Promise.all([listMaintenanceIssues(filters), listMaintenanceIssues(), listMaintenanceOptions()]);
  const metrics = maintenanceMetrics(allIssues); const workloads = canManage ? maintenanceWorkload(allIssues, options.workers) : [];
  const title = canManage ? "Maintenance queue" : user.role === "maintenance" ? "My maintenance work" : "Reported maintenance issues";
  return <div className="page-shell"><header className="page-header"><div><p className="eyebrow">Operational reliability</p><h1>{title}</h1><p>{canManage ? "Triage, assign, verify, and safely restore apartments after repairs." : user.role === "maintenance" ? "Diagnose, document, repair, and submit your assigned work for verification." : "Report problems discovered during cleaning and follow their resolution."}</p></div><Link className="button button-primary" href="/maintenance/new">+ Report issue</Link></header>
    <section className="task-mini-metrics maintenance-metrics" aria-label="Maintenance summary"><Link href="/maintenance"><strong>{metrics.open}</strong><span>Open</span></Link><Link href="/maintenance?worker=unassigned"><strong>{metrics.unassigned}</strong><span>Unassigned</span></Link><Link href="/maintenance?severity=critical"><strong>{metrics.critical}</strong><span>Critical</span></Link><Link href="/maintenance?impact=out_of_service"><strong>{metrics.blocking}</strong><span>Out of service</span></Link><Link href="/maintenance?status=review"><strong>{metrics.review}</strong><span>Awaiting verification</span></Link></section>
    {canManage && <section className="panel workload-panel"><div className="panel-header"><div><p className="eyebrow">Live capacity</p><h2>Maintenance workload</h2></div></div><div className="workload-grid">{workloads.map(({ worker, active, review }) => <div key={worker.id}><strong>{worker.first_name} {worker.last_name}</strong><span>{active} active · {review} awaiting verification</span></div>)}</div></section>}
    <form className="task-filters panel" method="get"><div className="field-group"><label htmlFor="status">Status</label><select id="status" name="status" defaultValue={filters.status ?? ""}><option value="">All statuses</option>{TASK_STATUSES.map((value) => <option key={value} value={value}>{TASK_STATUS_LABELS[value]}</option>)}</select></div><div className="field-group"><label htmlFor="category">Category</label><select id="category" name="category" defaultValue={filters.category ?? ""}><option value="">All categories</option>{MAINTENANCE_CATEGORIES.map((value) => <option key={value} value={value}>{MAINTENANCE_CATEGORY_LABELS[value]}</option>)}</select></div><div className="field-group"><label htmlFor="severity">Severity</label><select id="severity" name="severity" defaultValue={filters.severity ?? ""}><option value="">All severities</option>{MAINTENANCE_SEVERITIES.map((value) => <option key={value} value={value}>{MAINTENANCE_SEVERITY_LABELS[value]}</option>)}</select></div><div className="field-group"><label htmlFor="impact">Impact</label><select id="impact" name="impact" defaultValue={filters.impact ?? ""}><option value="">All impacts</option>{MAINTENANCE_IMPACTS.map((value) => <option key={value} value={value}>{MAINTENANCE_IMPACT_LABELS[value]}</option>)}</select></div>{canManage && <div className="field-group"><label htmlFor="worker">Worker</label><select id="worker" name="worker" defaultValue={filters.worker ?? ""}><option value="">All workers</option>{options.workers.map((worker) => <option key={worker.id} value={worker.id}>{worker.first_name} {worker.last_name}</option>)}</select></div>}<div className="filter-actions"><button className="button button-primary">Apply filters</button><Link className="button button-quiet" href="/maintenance">Clear</Link></div></form>
    {issues.length === 0 ? <EmptyState eyebrow="Maintenance" title="No maintenance issues match" description="Report an issue or adjust the queue filters." action={<Link className="button button-primary" href="/maintenance/new">Report issue</Link>} /> : <section className="housekeeping-card-grid">{issues.map((issue) => <Link className={`panel housekeeping-card maintenance-card severity-${issue.severity}`} href={`/maintenance/${issue.task_id}`} key={issue.id}><div className="housekeeping-card-top"><span>{MAINTENANCE_CATEGORY_LABELS[issue.category]} · {MAINTENANCE_SEVERITY_LABELS[issue.severity]}</span><TaskStatusPill status={issue.task.status} /></div><h2>{issue.task.title}</h2><p>{issue.task.apartment?.name ?? issue.location_description}</p><div className="housekeeping-card-meta"><span>{issue.task.assignee ? `${issue.task.assignee.first_name} ${issue.task.assignee.last_name}` : "Unassigned"}</span><TaskPriorityPill priority={issue.task.priority} /><span>{MAINTENANCE_IMPACT_LABELS[issue.operational_impact]}</span></div></Link>)}</section>}
  </div>;
}
