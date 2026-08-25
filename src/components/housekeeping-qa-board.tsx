import Link from "next/link";

import { TaskStatusPill } from "@/components/task-status";
import { CLEANING_TYPE_LABELS } from "@/lib/domain/constants";
import type { HousekeepingJobSummary } from "@/lib/data/housekeeping";

function evidenceReady(job: HousekeepingJobSummary) {
  const required = job.task.checklist.filter((item) => item.is_required);
  const checklistReady = required.every((item) => item.is_completed);
  const finalPhotoReady = !job.requires_final_photo || job.task.attachments.some((item) => item.housekeeping_context === "final_condition");
  return checklistReady && finalPhotoReady;
}

function correctiveReason(job: HousekeepingJobSummary) {
  return [...job.task.comments].reverse().find((comment) => comment.body.trim())?.body ?? "Correction details are in the work order.";
}

export function HousekeepingQaBoard({ jobs }: { jobs: HousekeepingJobSummary[] }) {
  const inspections = jobs.filter((job) => job.task.status === "review");
  const corrective = jobs.filter((job) => job.task.status === "rejected");
  const today = new Date().toDateString();
  const approvedToday = jobs.filter((job) => job.inspected_at && new Date(job.inspected_at).toDateString() === today).length;
  const evidenceComplete = inspections.filter(evidenceReady).length;

  return (
    <section className="housekeeping-qa" aria-labelledby="housekeeping-qa-title">
      <header className="qa-board-head">
        <div>
          <p className="eyebrow">Quality control</p>
          <h2 id="housekeeping-qa-title">Inspection desk</h2>
          <p>Review cleaner evidence, pass the room, or send a precise corrective action.</p>
        </div>
        <Link className="button button-quiet" href="/reports" prefetch={false}>
          Housekeeping reports
        </Link>
      </header>

      <div className="qa-metric-grid">
        <Link href="/housekeeping?status=review" prefetch={false}><strong>{inspections.length}</strong><span>Awaiting inspection</span></Link>
        <Link href="/housekeeping?status=rejected" prefetch={false}><strong>{corrective.length}</strong><span>Corrective actions</span></Link>
        <div><strong>{evidenceComplete}/{inspections.length}</strong><span>Evidence ready</span></div>
        <div><strong>{approvedToday}</strong><span>Passed today</span></div>
      </div>

      <div className="qa-lanes">
        <section aria-label="Ready to inspect">
          <header><h3>Ready to inspect</h3><span>{inspections.length}</span></header>
          <div className="qa-job-list">
            {inspections.length === 0 ? <p>No rooms are waiting for inspection.</p> : inspections.slice(0, 4).map((job) => {
              const done = job.task.checklist.filter((item) => item.is_completed).length;
              const photos = job.task.attachments.filter((item) => item.housekeeping_context === "final_condition").length;
              return (
                <Link href={`/housekeeping/${job.task_id}`} key={job.id} prefetch={false}>
                  <span className="qa-room"><strong>{job.task.apartment?.name ?? "Apartment"}</strong><small>{CLEANING_TYPE_LABELS[job.cleaning_type]} · {job.task.assignee ? `${job.task.assignee.first_name} ${job.task.assignee.last_name}` : "Unassigned"}</small></span>
                  <span className="qa-evidence"><strong>{done}/{job.task.checklist.length}</strong><small>checks</small></span>
                  <span className="qa-evidence"><strong>{photos}</strong><small>final photos</small></span>
                  <span className={evidenceReady(job) ? "qa-ready is-ready" : "qa-ready"}>{evidenceReady(job) ? "Evidence ready" : "Review evidence"}</span>
                </Link>
              );
            })}
          </div>
        </section>

        <section aria-label="Corrective actions">
          <header><h3>Corrective actions</h3><span>{corrective.length}</span></header>
          <div className="qa-job-list">
            {corrective.length === 0 ? <p>No corrective actions are open.</p> : corrective.slice(0, 4).map((job) => (
              <Link href={`/housekeeping/${job.task_id}`} key={job.id} prefetch={false}>
                <span className="qa-room"><strong>{job.task.apartment?.name ?? "Apartment"}</strong><small>{correctiveReason(job)}</small></span>
                <TaskStatusPill status={job.task.status} />
              </Link>
            ))}
          </div>
        </section>
      </div>
    </section>
  );
}
