import type { Metadata } from "next";
import Link from "next/link";

import { reassignHousekeepingAction, transitionHousekeepingAction } from "@/app/(protected)/housekeeping/actions";
import { deleteTaskAttachmentAction, setChecklistItemAction } from "@/app/(protected)/tasks/actions";
import { SavedBanner } from "@/components/saved-banner";
import { AttachmentForm, CommentForm } from "@/components/task-interactions";
import { TaskPriorityPill, TaskStatusPill } from "@/components/task-status";
import { ConfirmSubmitButton, SubmitButton } from "@/components/submit-button";
import { requireActiveUser } from "@/lib/auth/dal";
import { canManageOperations } from "@/lib/domain/authorization";
import { CLEANING_TYPE_LABELS, HOUSEKEEPING_PHOTO_CONTEXT_LABELS, TASK_ACTIVITY_LABELS } from "@/lib/domain/constants";
import { getHousekeepingDetail, listHousekeepingOptions } from "@/lib/data/housekeeping";
import { allowedTaskTransitions } from "@/lib/domain/task-lifecycle";
import type { TaskStatus } from "@/types/database";

export const metadata: Metadata = { title: "Cleaning job" };

const ACTION_LABELS: Record<TaskStatus, string> = {
  todo: "Return to queue", in_progress: "Start cleaning", review: "Submit for inspection",
  completed: "Approve apartment as ready", rejected: "Reject for rework", cancelled: "Cancel cleaning job",
};

export default async function HousekeepingDetailPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string | string[] }> }) {
  const [{ id }, query, user] = await Promise.all([params, searchParams, requireActiveUser()]);
  const [job, options] = await Promise.all([getHousekeepingDetail(id), listHousekeepingOptions()]);
  const task = job.task;
  const canManage = canManageOperations(user.role);
  const transitions = allowedTaskTransitions(task.status, canManage ? "management" : "assigned_employee");
  const saved = typeof query.saved === "string" ? query.saved : undefined;
  const rejection = task.status === "rejected" ? [...task.comments].reverse().find((comment) => comment.body.trim()) : undefined;
  const finalPhotos = task.attachments.filter((attachment) => attachment.housekeeping_context === "final_condition").length;

  return <div className="page-shell task-detail-shell housekeeping-detail">
    <SavedBanner value={saved} />
    <header className="page-header detail-header"><div><p className="eyebrow">{CLEANING_TYPE_LABELS[job.cleaning_type]} cleaning</p><h1>{task.apartment?.name} housekeeping</h1><div className="header-pills"><TaskStatusPill status={task.status} /><TaskPriorityPill priority={task.priority} /></div></div><div className="header-actions"><Link className="button button-secondary" href={`/maintenance/new?apartment=${job.apartment_id}&source_housekeeping_job_id=${job.id}`}>Report maintenance problem</Link><Link className="button button-quiet" href="/housekeeping">Back to queue</Link></div></header>
    {rejection && <section className="notice notice-error rework-notice" role="alert"><strong>Rework requested</strong><p>{rejection.body}</p></section>}
    <div className="task-detail-grid"><div className="task-main-column">
      <section className="panel task-summary-card"><div><span>Apartment state</span><strong>{task.apartment?.status.replaceAll("_", " ") ?? "Unavailable"}</strong></div><div><span>Cleaner</span><strong>{task.assignee ? `${task.assignee.first_name} ${task.assignee.last_name}` : "Unassigned"}</strong></div><div><span>Checklist snapshot</span><strong>{job.template_name_snapshot}</strong></div><div><span>Due</span><strong>{task.due_at ? new Date(task.due_at).toLocaleString("en-GB", { dateStyle: "long", timeStyle: "short" }) : "No due date"}</strong></div><div className="task-instructions"><span>Instructions</span><p>{task.instructions || "Follow the checklist and document the final condition."}</p>{task.apartment?.notes && <><span>Apartment notes</span><p>{task.apartment.notes}</p></>}</div></section>
      {canManage && !["completed", "cancelled"].includes(task.status) && <section className="panel task-section"><div className="panel-header"><div><p className="eyebrow">Assignment</p><h2>Cleaner</h2></div></div><form className="inline-assignment" action={reassignHousekeepingAction.bind(null, task.id)}><div className="field-group"><label htmlFor="assigned_employee_id">Assigned cleaner</label><select id="assigned_employee_id" name="assigned_employee_id" defaultValue={task.assigned_employee_id ?? ""}><option value="">Unassigned</option>{options.cleaners.map((cleaner) => <option key={cleaner.id} value={cleaner.id}>{cleaner.first_name} {cleaner.last_name}</option>)}</select></div><SubmitButton>Update assignment</SubmitButton></form></section>}
      <section className="panel task-section"><div className="panel-header"><div><p className="eyebrow">Apartment standard</p><h2>Cleaning checklist</h2></div><span>{task.checklist.filter((item) => item.is_completed).length}/{task.checklist.length}</span></div><div className="checklist-list">{task.checklist.map((item) => <div className={item.is_completed ? "checklist-row is-complete" : "checklist-row"} key={item.id}><form action={setChecklistItemAction.bind(null, task.id, item.id, !item.is_completed)}><button className="check-button" disabled={task.status !== "in_progress"} aria-label={`${item.is_completed ? "Reopen" : "Complete"} ${item.description}`}>{item.is_completed ? "✓" : ""}</button></form><span>{item.description}{!item.is_required && <small>Optional</small>}</span></div>)}</div>{task.status !== "in_progress" && <p className="section-help">Start cleaning to update checklist items.</p>}</section>
      <section className="panel task-section"><div className="panel-header"><div><p className="eyebrow">Private evidence</p><h2>Cleaning photos</h2></div><span>{finalPhotos} final-condition</span></div><div className="attachment-list">{task.attachments.length === 0 && <p className="section-empty">No cleaning photos yet.</p>}{task.attachments.map((attachment) => <div key={attachment.id}><div><strong>{attachment.file_name}</strong><small>{attachment.housekeeping_context ? HOUSEKEEPING_PHOTO_CONTEXT_LABELS[attachment.housekeeping_context] : "General"} · {new Date(attachment.created_at).toLocaleString("en-GB")}</small></div>{attachment.signedUrl && <a className="button button-secondary" href={attachment.signedUrl} target="_blank" rel="noreferrer">View image</a>}{(canManage || attachment.uploader_user_id === user.id) && <form action={deleteTaskAttachmentAction.bind(null, task.id, attachment.id)}><ConfirmSubmitButton className="text-button text-danger" confirmMessage="Permanently remove this image?">Remove</ConfirmSubmitButton></form>}</div>)}</div>{!["completed", "cancelled"].includes(task.status) && <AttachmentForm taskId={task.id} housekeeping />}{job.requires_final_photo && <p className="section-help">At least one image labeled “Final condition” is required before inspection.</p>}</section>
      <section className="panel task-section"><div className="panel-header"><div><p className="eyebrow">Cleaning notes</p><h2>Comments</h2></div><span>{task.comments.length}</span></div><div className="comment-list">{task.comments.length === 0 && <p className="section-empty">No notes yet.</p>}{task.comments.map((comment) => <article key={comment.id}><div><strong>{comment.authorName}</strong><time>{new Date(comment.created_at).toLocaleString("en-GB")}</time></div><p>{comment.body}</p></article>)}</div><CommentForm taskId={task.id} /></section>
    </div><aside className="task-side-column">
      <section className="panel workflow-panel"><p className="eyebrow">Controlled workflow</p><h2>{canManage ? "Inspection actions" : "Your next action"}</h2><div className="workflow-track"><span className={task.status === "todo" || task.status === "rejected" ? "is-current" : ""}>Needs cleaning</span><span className={task.status === "in_progress" ? "is-current" : ""}>Cleaning</span><span className={task.status === "review" ? "is-current" : ""}>Inspection</span><span className={task.status === "completed" ? "is-current" : ""}>Ready</span></div>{transitions.length === 0 ? <p className="section-empty">No actions are available in this state.</p> : transitions.map((status) => { const action = transitionHousekeepingAction.bind(null, task.id, status); if (status === "rejected") return <form className="transition-form" action={action} key={status}><div className="field-group"><label htmlFor="rejection-note">Actionable rework reason</label><textarea id="rejection-note" name="note" rows={4} required placeholder="Explain exactly what the cleaner must correct." /></div><SubmitButton className="button button-danger">Reject for rework</SubmitButton></form>; return <form action={action} key={status}>{status === "cancelled" ? <ConfirmSubmitButton className="button button-danger button-full" confirmMessage="Cancel this cleaning job? Apartment readiness will be updated safely.">Cancel cleaning job</ConfirmSubmitButton> : <SubmitButton className="button button-primary button-full">{status === "in_progress" && task.status === "rejected" ? "Resume rework" : ACTION_LABELS[status]}</SubmitButton>}</form>; })}</section>
      <section className="panel task-section activity-panel"><div className="panel-header"><div><p className="eyebrow">Cleaning history</p><h2>Activity</h2></div></div><ol className="activity-list">{task.activity.map((event) => <li key={event.id}><span className="activity-dot" /><div><strong>{TASK_ACTIVITY_LABELS[event.event_type]}</strong><p>{event.actorName}</p><time>{new Date(event.created_at).toLocaleString("en-GB")}</time></div></li>)}</ol>{job.inspected_at && <p className="section-help">Inspection approved {new Date(job.inspected_at).toLocaleString("en-GB")}.</p>}</section>
    </aside></div>
  </div>;
}
