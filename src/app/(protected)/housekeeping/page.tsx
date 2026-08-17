import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { EmptyState } from "@/components/empty-state";
import { TaskPriorityPill, TaskStatusPill } from "@/components/task-status";
import { requireActiveUser } from "@/lib/auth/dal";
import { canManageOperations } from "@/lib/domain/authorization";
import { CLEANING_TYPES, CLEANING_TYPE_LABELS, TASK_STATUSES, TASK_STATUS_LABELS } from "@/lib/domain/constants";
import { cleanerWorkload, housekeepingMetrics, listHousekeepingJobs, listHousekeepingOptions } from "@/lib/data/housekeeping";
import type { CleaningType, TaskStatus } from "@/types/database";

export const metadata: Metadata = { title: "Housekeeping" };
export const dynamic = "force-dynamic";
type Query = { [key: string]: string | string[] | undefined };
const one = (value: string | string[] | undefined) => typeof value === "string" ? value : undefined;

export default async function HousekeepingPage({ searchParams }: { searchParams: Promise<Query> }) {
  const [user, query] = await Promise.all([requireActiveUser(), searchParams]);
  if (user.role === "maintenance") redirect("/access-denied");
  const canManage = canManageOperations(user.role);
  const rawStatus = one(query.status);
  const rawType = one(query.type);
  const filters = {
    status: TASK_STATUSES.includes(rawStatus as TaskStatus) ? rawStatus as TaskStatus : undefined,
    cleaningType: CLEANING_TYPES.includes(rawType as CleaningType) ? rawType as CleaningType : undefined,
    apartment: one(query.apartment),
    cleaner: canManage ? one(query.cleaner) : undefined,
  };
  const [jobs, allJobs, options] = await Promise.all([listHousekeepingJobs(filters), listHousekeepingJobs(), listHousekeepingOptions()]);
  const metrics = await housekeepingMetrics(allJobs);
  const workloads = canManage ? cleanerWorkload(allJobs, options.cleaners) : [];

  return <div className="page-shell">
    <header className="page-header"><div><p className="eyebrow">Apartment readiness</p><h1>{canManage ? "Housekeeping queue" : "My cleaning queue"}</h1><p>{canManage ? "Assign, inspect, and track every apartment through a controlled cleaning workflow." : "A focused queue for starting, documenting, and submitting your assigned cleaning work."}</p></div>{canManage && <div className="header-actions"><Link className="button button-secondary" href="/housekeeping/templates">Checklist templates</Link><Link className="button button-primary" href="/housekeeping/new">+ Create cleaning job</Link></div>}</header>
    <section className="task-mini-metrics" aria-label="Housekeeping summary"><Link href="/housekeeping?status=todo"><strong>{metrics.queued}</strong><span>Needs cleaning</span></Link><Link href="/housekeeping?status=in_progress"><strong>{metrics.cleaning}</strong><span>Cleaning now</span></Link><Link href="/housekeeping?status=review"><strong>{metrics.inspection}</strong><span>Awaiting inspection</span></Link><span><strong>{metrics.readyToday}</strong><span>Ready today</span></span></section>
    {canManage && <section className="panel workload-panel"><div className="panel-header"><div><p className="eyebrow">Live capacity</p><h2>Cleaner workload</h2></div></div><div className="workload-grid">{workloads.map(({ cleaner, active, inspection }) => <div key={cleaner.id}><strong>{cleaner.first_name} {cleaner.last_name}</strong><span>{active} active · {inspection} in inspection</span></div>)}</div></section>}
    <form className="task-filters panel" method="get"><div className="field-group"><label htmlFor="status">Status</label><select id="status" name="status" defaultValue={filters.status ?? ""}><option value="">All statuses</option>{TASK_STATUSES.map((status) => <option key={status} value={status}>{TASK_STATUS_LABELS[status]}</option>)}</select></div><div className="field-group"><label htmlFor="type">Cleaning type</label><select id="type" name="type" defaultValue={filters.cleaningType ?? ""}><option value="">All types</option>{CLEANING_TYPES.map((type) => <option key={type} value={type}>{CLEANING_TYPE_LABELS[type]}</option>)}</select></div>{canManage && <div className="field-group"><label htmlFor="cleaner">Cleaner</label><select id="cleaner" name="cleaner" defaultValue={filters.cleaner ?? ""}><option value="">All cleaners</option>{options.cleaners.map((cleaner) => <option key={cleaner.id} value={cleaner.id}>{cleaner.first_name} {cleaner.last_name}</option>)}</select></div>}<div className="field-group"><label htmlFor="apartment">Apartment</label><select id="apartment" name="apartment" defaultValue={filters.apartment ?? ""}><option value="">All apartments</option>{options.apartments.map((apartment) => <option key={apartment.id} value={apartment.id}>{apartment.name}</option>)}</select></div><div className="filter-actions"><button className="button button-primary" type="submit">Apply filters</button><Link className="button button-quiet" href="/housekeeping">Clear</Link></div></form>
    {jobs.length === 0 ? <EmptyState eyebrow="Housekeeping" title={canManage ? "No cleaning work matches" : "No cleaning work assigned"} description={canManage ? "Create a cleaning job or adjust the queue filters." : "Assigned apartment cleaning will appear here."} action={canManage ? <Link className="button button-primary" href="/housekeeping/new">Create cleaning job</Link> : undefined} /> : <section className="housekeeping-card-grid">{jobs.map((job) => <Link className="panel housekeeping-card" href={`/housekeeping/${job.task_id}`} key={job.id}><div className="housekeeping-card-top"><span>{CLEANING_TYPE_LABELS[job.cleaning_type]}</span><TaskStatusPill status={job.task.status} /></div><h2>{job.task.apartment?.name}</h2><p>{job.task.instructions || job.template_name_snapshot}</p><div className="housekeeping-card-meta"><span>{job.task.assignee ? `${job.task.assignee.first_name} ${job.task.assignee.last_name}` : "Unassigned"}</span><TaskPriorityPill priority={job.task.priority} /><span>{job.task.due_at ? new Date(job.task.due_at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }) : "No due date"}</span></div></Link>)}</section>}
  </div>;
}
