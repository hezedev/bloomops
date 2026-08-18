import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { setApartmentActiveAction } from "@/app/(protected)/apartments/actions";
import { SavedBanner } from "@/components/saved-banner";
import { ActivePill, StatusPill } from "@/components/status-pill";
import { ConfirmSubmitButton } from "@/components/submit-button";
import { requireActiveUser } from "@/lib/auth/dal";
import { canManageOperations } from "@/lib/domain/authorization";
import { getApartment } from "@/lib/data/apartments";
import { listTasks } from "@/lib/data/tasks";
import { listHousekeepingJobs } from "@/lib/data/housekeeping";
import { listMaintenanceIssues } from "@/lib/data/maintenance";
import { MAINTENANCE_IMPACT_LABELS, MAINTENANCE_SEVERITY_LABELS } from "@/lib/domain/constants";
import { TaskStatusPill } from "@/components/task-status";

export const metadata: Metadata = { title: "Apartment details" };

export default async function ApartmentDetailPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string | string[] }> }) {
  const [{ id }, query, user] = await Promise.all([params, searchParams, requireActiveUser()]);
  const [apartment, tasks, cleaningJobs, maintenanceIssues] = await Promise.all([getApartment(id), listTasks({ apartment: id }), listHousekeepingJobs({ apartment: id }), listMaintenanceIssues({ apartment: id })]);
  if (!apartment) notFound();
  const canManage = canManageOperations(user.role);
  const saved = typeof query.saved === "string" ? query.saved : undefined;
  const toggleAction = setApartmentActiveAction.bind(null, apartment.id, !apartment.is_active);

  return (
    <div className="page-shell page-narrow">
      <SavedBanner value={saved} />
      <header className="page-header detail-header">
        <div><p className="eyebrow">Apartment record</p><h1>{apartment.name}</h1><div className="header-pills"><StatusPill status={apartment.status} /><ActivePill isActive={apartment.is_active} /></div></div>
        {canManage && <div className="header-actions"><Link className="button button-secondary" href={`/apartments/${apartment.id}/edit`}>Edit record</Link></div>}
      </header>

      <section className="detail-grid panel">
        <div><span>Apartment type</span><strong>{apartment.apartment_type}</strong></div>
        <div><span>Floor</span><strong>{apartment.floor}</strong></div>
        <div><span>Created</span><strong>{new Date(apartment.created_at).toLocaleDateString("en-GB")}</strong></div>
        <div><span>Last updated</span><strong>{new Date(apartment.updated_at).toLocaleString("en-GB")}</strong></div>
        <div className="detail-wide"><span>Operational notes</span><p>{apartment.notes || "No notes have been added."}</p></div>
      </section>

      <section className="panel task-section apartment-tasks">
        <div className="panel-header"><div><p className="eyebrow">Reliability and availability</p><h2>Maintenance</h2></div><div className="header-actions"><Link href={`/maintenance?apartment=${apartment.id}`}>View history</Link><Link href={`/maintenance/new?apartment=${apartment.id}`}>Report issue</Link></div></div>
        {maintenanceIssues.length === 0 ? <p className="section-empty">No maintenance issues are associated with this apartment.</p> : <div className="apartment-housekeeping-summary">{maintenanceIssues.slice(0, 4).map((issue) => <Link href={`/maintenance/${issue.task_id}`} key={issue.id}><span><small>{issue.operational_impact === "out_of_service" && !["completed", "cancelled"].includes(issue.task.status) ? "Active blocker · apartment held in maintenance" : "Maintenance history"}</small><strong>{issue.task.title}</strong><span>{MAINTENANCE_SEVERITY_LABELS[issue.severity]} · {MAINTENANCE_IMPACT_LABELS[issue.operational_impact]}</span></span><TaskStatusPill status={issue.task.status} /></Link>)}</div>}
      </section>

      <section className="panel task-section apartment-tasks">
        <div className="panel-header"><div><p className="eyebrow">Apartment readiness</p><h2>Housekeeping</h2></div><Link href={`/housekeeping?apartment=${apartment.id}`}>View cleaning history</Link></div>
        {cleaningJobs.length === 0 ? <p className="section-empty">No housekeeping jobs are associated with this apartment.</p> : <div className="apartment-housekeeping-summary">{cleaningJobs.slice(0, 3).map((job, index) => { const completed = job.task.checklist.filter((item) => item.is_completed).length; const isActive = !["completed", "cancelled"].includes(job.task.status); return <Link href={`/housekeeping/${job.task_id}`} key={job.id}><span><small>{index === 0 && isActive ? "Current cleaning job" : "Cleaning history"}</small><strong>{job.template_name_snapshot}</strong><span>{job.task.assignee ? `${job.task.assignee.first_name} ${job.task.assignee.last_name}` : "Unassigned"} · {completed}/{job.task.checklist.length} checklist</span></span><TaskStatusPill status={job.task.status} /></Link>; })}</div>}
      </section>

      <section className="panel task-section apartment-tasks">
        <div className="panel-header"><div><p className="eyebrow">Operational work</p><h2>Recent tasks</h2></div><Link href={`/tasks?apartment=${apartment.id}`}>View all</Link></div>
        {tasks.length === 0 ? <p className="section-empty">No tasks are associated with this apartment.</p> : <div className="related-task-list">{tasks.slice(0, 5).map((task) => <Link href={task.task_type === "Housekeeping" ? `/housekeeping/${task.id}` : task.task_type === "Maintenance" ? `/maintenance/${task.id}` : `/tasks/${task.id}`} key={task.id}><span><strong>{task.title}</strong><small>{task.task_type === "Housekeeping" ? "Cleaning history · " : task.task_type === "Maintenance" ? "Maintenance · " : ""}{task.assignee ? `${task.assignee.first_name} ${task.assignee.last_name}` : "Unassigned"}</small></span><TaskStatusPill status={task.status} /></Link>)}</div>}
      </section>

      {canManage && (
        <section className="panel safeguard-panel">
          <div><p className="eyebrow">Record availability</p><h2>{apartment.is_active ? "Deactivate this apartment" : "Reactivate this apartment"}</h2><p>{apartment.is_active ? "The record remains in history but is clearly removed from active operations." : "The apartment will return to active operational lists."}</p></div>
          <form action={toggleAction}>
            <ConfirmSubmitButton confirmMessage={`Are you sure you want to ${apartment.is_active ? "deactivate" : "reactivate"} ${apartment.name}?`} className={apartment.is_active ? "button button-danger" : "button button-secondary"}>
              {apartment.is_active ? "Deactivate" : "Reactivate"}
            </ConfirmSubmitButton>
          </form>
        </section>
      )}
    </div>
  );
}
