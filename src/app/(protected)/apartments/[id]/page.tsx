import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { setApartmentActiveAction } from "@/app/(protected)/apartments/actions";
import { SavedBanner } from "@/components/saved-banner";
import { ActivePill, StatusPill } from "@/components/status-pill";
import { ConfirmSubmitButton } from "@/components/submit-button";
import { TaskStatusPill } from "@/components/task-status";
import { requireActiveUser } from "@/lib/auth/dal";
import { canManageOperations } from "@/lib/domain/authorization";
import {
  APARTMENT_STATUS_LABELS,
  CLEANING_TYPE_LABELS,
  MAINTENANCE_IMPACT_LABELS,
  MAINTENANCE_SEVERITY_LABELS,
  TASK_STATUS_LABELS,
} from "@/lib/domain/constants";
import { getApartment } from "@/lib/data/apartments";
import { listHousekeepingJobs } from "@/lib/data/housekeeping";
import { listMaintenanceIssues } from "@/lib/data/maintenance";
import { listTasks } from "@/lib/data/tasks";

export const metadata: Metadata = { title: "Apartment operations" };
const isOpen = (status: string) => !["completed", "cancelled"].includes(status);

export default async function ApartmentDetailPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string | string[] }>;
}) {
  const [{ id }, query, user] = await Promise.all([params, searchParams, requireActiveUser()]);
  const [apartment, tasks, cleaningJobs, maintenanceIssues] = await Promise.all([
    getApartment(id), listTasks({ apartment: id }), listHousekeepingJobs({ apartment: id }), listMaintenanceIssues({ apartment: id }),
  ]);
  if (!apartment) notFound();

  const canManage = canManageOperations(user.role);
  const saved = typeof query.saved === "string" ? query.saved : undefined;
  const toggleAction = setApartmentActiveAction.bind(null, apartment.id, !apartment.is_active);
  const activeCleaning = cleaningJobs.find((job) => isOpen(job.task.status));
  const latestCleaning = activeCleaning ?? cleaningJobs[0];
  const openMaintenance = maintenanceIssues.filter((issue) => isOpen(issue.task.status));
  const blockingMaintenance = openMaintenance.filter((issue) => issue.operational_impact === "out_of_service");
  const housekeepingTaskIds = new Set(cleaningJobs.map((job) => job.task_id));
  const maintenanceTaskIds = new Set(maintenanceIssues.map((issue) => issue.task_id));
  const generalTasks = tasks.filter((task) => !housekeepingTaskIds.has(task.id) && !maintenanceTaskIds.has(task.id));
  const inspectionState = latestCleaning?.task.status === "review" ? "Awaiting supervisor"
    : latestCleaning?.task.status === "rejected" ? "Corrective action"
      : latestCleaning?.inspected_at ? `Passed ${new Date(latestCleaning.inspected_at).toLocaleDateString("en-GB")}`
        : "No inspection pending";

  const nextAction = blockingMaintenance.length > 0
    ? { eyebrow: "Blocked", title: "Resolve maintenance before readiness", description: `${blockingMaintenance.length} out-of-service ${blockingMaintenance.length === 1 ? "issue is" : "issues are"} holding this apartment.`, href: `/maintenance/${blockingMaintenance[0].task_id}`, label: "Open blocking issue", tone: "is-blocked" }
    : activeCleaning?.task.status === "review"
      ? { eyebrow: "Quality assurance", title: "Inspect the completed clean", description: "Checklist and evidence are ready for a supervisor decision.", href: `/housekeeping/${activeCleaning.task_id}`, label: "Open inspection", tone: "is-inspection" }
      : activeCleaning?.task.status === "rejected"
        ? { eyebrow: "Corrective action", title: "Cleaning requires rework", description: "The cleaner must resolve the inspection finding and resubmit.", href: `/housekeeping/${activeCleaning.task_id}`, label: "Open corrective action", tone: "is-blocked" }
        : activeCleaning
          ? { eyebrow: "Work in progress", title: TASK_STATUS_LABELS[activeCleaning.task.status], description: `${CLEANING_TYPE_LABELS[activeCleaning.cleaning_type]} assigned to ${activeCleaning.task.assignee ? `${activeCleaning.task.assignee.first_name} ${activeCleaning.task.assignee.last_name}` : "the housekeeping queue"}.`, href: `/housekeeping/${activeCleaning.task_id}`, label: "Open cleaning job", tone: "is-active" }
          : apartment.status === "ready"
            ? { eyebrow: "Readiness", title: "Apartment is ready", description: "No cleaning or blocking maintenance work is currently open.", href: `/apartments/${apartment.id}`, label: "Current record", tone: "is-ready" }
            : { eyebrow: "Readiness", title: APARTMENT_STATUS_LABELS[apartment.status], description: "Review the property context below and coordinate the next operational step.", href: `/tasks?apartment=${apartment.id}`, label: "View related tasks", tone: "is-active" };

  return (
    <div className="page-shell property-operations-shell">
      <SavedBanner value={saved} />
      <header className="page-header detail-header">
        <div><p className="eyebrow">Apartment operations</p><h1>{apartment.name}</h1><div className="header-pills"><StatusPill status={apartment.status} /><ActivePill isActive={apartment.is_active} /></div></div>
        <div className="header-actions"><Link className="button button-quiet" href="/apartments">Back to apartments</Link>{canManage && <Link className="button button-secondary" href={`/apartments/${apartment.id}/edit`}>Edit record</Link>}</div>
      </header>

      <nav className="property-journey" aria-label="Apartment operational journey">
        <div className="is-unavailable"><span>1</span><small>Guest context</small><strong>Not connected</strong></div>
        <Link className={activeCleaning ? "is-current" : ""} href={`/housekeeping?apartment=${apartment.id}`}><span>2</span><small>Cleaning</small><strong>{latestCleaning ? TASK_STATUS_LABELS[latestCleaning.task.status] : "No active clean"}</strong></Link>
        <Link className={latestCleaning?.task.status === "review" || latestCleaning?.task.status === "rejected" ? "is-current" : ""} href={`/housekeeping?apartment=${apartment.id}`}><span>3</span><small>Inspection</small><strong>{inspectionState}</strong></Link>
        <Link className={openMaintenance.length > 0 ? "is-current is-alert" : ""} href={`/maintenance?apartment=${apartment.id}`}><span>4</span><small>Maintenance</small><strong>{openMaintenance.length > 0 ? `${openMaintenance.length} open` : "No open issues"}</strong></Link>
        <div className={apartment.status === "ready" ? "is-ready" : "is-current"}><span>5</span><small>Readiness</small><strong>{APARTMENT_STATUS_LABELS[apartment.status]}</strong></div>
      </nav>

      <section className={`property-next-action ${nextAction.tone}`} aria-labelledby="next-action-title">
        <div><p className="eyebrow">{nextAction.eyebrow}</p><h2 id="next-action-title">{nextAction.title}</h2><p>{nextAction.description}</p></div>
        <Link className="button button-primary" href={nextAction.href}>{nextAction.label}</Link>
      </section>

      <div className="property-context-grid">
        <section className="panel property-profile">
          <div className="panel-header"><div><p className="eyebrow">Property profile</p><h2>Operational context</h2></div></div>
          <dl><div><dt>Apartment category</dt><dd>{apartment.apartment_type}</dd></div><div><dt>Floor</dt><dd>{apartment.floor}</dd></div><div><dt>Current readiness</dt><dd>{APARTMENT_STATUS_LABELS[apartment.status]}</dd></div><div><dt>Last updated</dt><dd>{new Date(apartment.updated_at).toLocaleString("en-GB")}</dd></div><div className="property-notes"><dt>Operational notes</dt><dd>{apartment.notes || "No apartment-specific notes have been added."}</dd></div></dl>
        </section>
        <aside className="property-context-side">
          <section className="panel reservation-context"><p className="eyebrow">Stay context</p><h2>Reservations</h2><span className="context-unavailable">Not connected</span><p>Bloom has no reservation or PMS source yet, so arrivals, departures, guest names, and occupancy context are intentionally absent.</p></section>
          <section className="panel property-tools"><p className="eyebrow">Property-wide resources</p><h2>Related operations</h2><Link href={`/inventory/apartments/${apartment.id}`}><span><strong>Apartment inventory</strong><small>Expected contents and turnover checks</small></span><span>→</span></Link><Link href="/inventory"><span><strong>Stock & assets</strong><small>Supplies and stock locations</small></span><span>→</span></Link>{canManage && <Link href="/reports"><span><strong>Reports</strong><small>Housekeeping, maintenance, and readiness</small></span><span>→</span></Link>}</section>
        </aside>
      </div>

      <section className="panel task-section apartment-tasks">
        <div className="panel-header"><div><p className="eyebrow">Cleaning → inspection</p><h2>Housekeeping</h2></div><div className="header-actions"><Link href={`/housekeeping?apartment=${apartment.id}`}>View history</Link>{canManage && <Link href={`/housekeeping/new?apartment=${apartment.id}`}>Schedule clean</Link>}</div></div>
        {cleaningJobs.length === 0 ? <p className="section-empty">No cleaning or inspection history is associated with this apartment.</p> : <div className="apartment-housekeeping-summary">{cleaningJobs.slice(0, 4).map((job) => { const completed = job.task.checklist.filter((item) => item.is_completed).length; const finalPhotos = job.task.attachments.filter((item) => item.housekeeping_context === "final_condition").length; return <Link href={`/housekeeping/${job.task_id}`} key={job.id}><span><small>{isOpen(job.task.status) ? "Current workflow" : "Completed workflow"}</small><strong>{CLEANING_TYPE_LABELS[job.cleaning_type]}</strong><span>{job.task.assignee ? `${job.task.assignee.first_name} ${job.task.assignee.last_name}` : "Unassigned"} · {completed}/{job.task.checklist.length} checks · {finalPhotos} final photos</span></span><TaskStatusPill status={job.task.status} /></Link>; })}</div>}
      </section>

      <section className="panel task-section apartment-tasks">
        <div className="panel-header"><div><p className="eyebrow">Issues → resolution</p><h2>Maintenance</h2></div><div className="header-actions"><Link href={`/maintenance?apartment=${apartment.id}`}>View history</Link><Link href={`/maintenance/new?apartment=${apartment.id}`}>Report issue</Link></div></div>
        {maintenanceIssues.length === 0 ? <p className="section-empty">No maintenance history is associated with this apartment.</p> : <div className="apartment-housekeeping-summary">{maintenanceIssues.slice(0, 4).map((issue) => <Link href={`/maintenance/${issue.task_id}`} key={issue.id}><span><small>{issue.operational_impact === "out_of_service" && isOpen(issue.task.status) ? "Active readiness blocker" : isOpen(issue.task.status) ? "Open issue" : "Resolved issue"}</small><strong>{issue.task.title}</strong><span>{MAINTENANCE_SEVERITY_LABELS[issue.severity]} · {MAINTENANCE_IMPACT_LABELS[issue.operational_impact]}</span></span><TaskStatusPill status={issue.task.status} /></Link>)}</div>}
      </section>

      <section className="panel task-section apartment-tasks">
        <div className="panel-header"><div><p className="eyebrow">Other coordinated work</p><h2>General tasks</h2></div><Link href={`/tasks?apartment=${apartment.id}`}>View all</Link></div>
        {generalTasks.length === 0 ? <p className="section-empty">No additional operational tasks are associated with this apartment.</p> : <div className="related-task-list">{generalTasks.slice(0, 5).map((task) => <Link href={`/tasks/${task.id}`} key={task.id}><span><strong>{task.title}</strong><small>{task.assignee ? `${task.assignee.first_name} ${task.assignee.last_name}` : "Unassigned"}</small></span><TaskStatusPill status={task.status} /></Link>)}</div>}
      </section>

      {canManage && <section className="panel safeguard-panel"><div><p className="eyebrow">Record availability</p><h2>{apartment.is_active ? "Deactivate this apartment" : "Reactivate this apartment"}</h2><p>{apartment.is_active ? "The record remains in history but is removed from active operations." : "The apartment will return to active operational lists."}</p></div><form action={toggleAction}><ConfirmSubmitButton confirmMessage={`Are you sure you want to ${apartment.is_active ? "deactivate" : "reactivate"} ${apartment.name}?`} className={apartment.is_active ? "button button-danger" : "button button-secondary"}>{apartment.is_active ? "Deactivate" : "Reactivate"}</ConfirmSubmitButton></form></section>}
    </div>
  );
}
