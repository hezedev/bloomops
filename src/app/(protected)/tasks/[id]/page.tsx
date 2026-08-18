import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import {
  deleteChecklistItemAction,
  deleteTaskAttachmentAction,
  setTaskArchivedAction,
  setChecklistItemAction,
  transitionTaskAction,
} from "@/app/(protected)/tasks/actions";
import { SavedBanner } from "@/components/saved-banner";
import { AddChecklistItemForm, AttachmentForm, CommentForm } from "@/components/task-interactions";
import { TaskPriorityPill, TaskStatusPill } from "@/components/task-status";
import { ConfirmSubmitButton, SubmitButton } from "@/components/submit-button";
import { requireActiveUser } from "@/lib/auth/dal";
import { canManageOperations } from "@/lib/domain/authorization";
import { TASK_ACTIVITY_LABELS } from "@/lib/domain/constants";
import { allowedTaskTransitions } from "@/lib/domain/task-lifecycle";
import { getTaskDetail } from "@/lib/data/tasks";
import { isHousekeepingTask } from "@/lib/data/housekeeping";
import { isMaintenanceTask } from "@/lib/data/maintenance";
import type { TaskStatus } from "@/types/database";

export const metadata: Metadata = { title: "Task details" };

const TRANSITION_LABELS: Record<TaskStatus, string> = {
  todo: "Return to To Do",
  in_progress: "Start task",
  review: "Submit for review",
  completed: "Approve and complete",
  rejected: "Reject work",
  cancelled: "Cancel task",
};

export default async function TaskDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string | string[] }>;
}) {
  const [{ id }, query, user] = await Promise.all([params, searchParams, requireActiveUser()]);
  const task = await getTaskDetail(id);
  if (await isHousekeepingTask(id)) redirect(`/housekeeping/${id}`);
  if (await isMaintenanceTask(id)) redirect(`/maintenance/${id}`);
  const canManage = canManageOperations(user.role);
  const actor = canManage ? "management" : "assigned_employee";
  const transitions = allowedTaskTransitions(task.status, actor);
  const saved = typeof query.saved === "string" ? query.saved : undefined;
  const canEditStructure = canManage && (task.status === "todo" || task.status === "rejected");
  const canCheck = task.status === "in_progress";

  return (
    <div className="page-shell task-detail-shell">
      <SavedBanner value={saved} />
      <header className="page-header detail-header">
        <div>
          <p className="eyebrow">{canManage ? "Task management" : "Assigned work"}</p>
          <h1>{task.title}</h1>
          <div className="header-pills"><TaskStatusPill status={task.status} /><TaskPriorityPill priority={task.priority} />{task.overdue && <span className="active-pill is-overdue">Overdue</span>}</div>
        </div>
        {canManage && !["completed", "cancelled"].includes(task.status) && <Link className="button button-secondary" href={`/tasks/${task.id}/edit`}>Edit / reassign</Link>}
      </header>

      <div className="task-detail-grid">
        <div className="task-main-column">
          <section className="panel task-summary-card">
            <div><span>Type</span><strong>{task.task_type}</strong></div>
            <div><span>Apartment</span><strong>{task.apartment?.name ?? "Not associated"}</strong></div>
            <div><span>Assigned to</span><strong>{task.assignee ? `${task.assignee.first_name} ${task.assignee.last_name}` : "Unassigned"}</strong></div>
            <div><span>Due</span><strong className={task.overdue ? "text-overdue" : ""}>{task.due_at ? new Date(task.due_at).toLocaleString("en-GB", { dateStyle: "long", timeStyle: "short" }) : "No due date"}</strong></div>
            <div className="task-instructions"><span>Instructions</span><p>{task.instructions || "No instructions were provided."}</p></div>
          </section>

          <section className="panel task-section">
            <div className="panel-header"><div><p className="eyebrow">Work steps</p><h2>Checklist</h2></div><span>{task.checklist.filter((item) => item.is_completed).length}/{task.checklist.length} complete</span></div>
            {task.checklist.length === 0 ? <p className="section-empty">No checklist items are required for this task.</p> : (
              <div className="checklist-list">
                {task.checklist.map((item) => {
                  const toggleAction = setChecklistItemAction.bind(null, task.id, item.id, !item.is_completed);
                  const deleteAction = deleteChecklistItemAction.bind(null, task.id, item.id);
                  return (
                    <div className={item.is_completed ? "checklist-row is-complete" : "checklist-row"} key={item.id}>
                      <form action={toggleAction}><button className="check-button" type="submit" disabled={!canCheck} aria-label={`${item.is_completed ? "Reopen" : "Complete"} ${item.description}`}>{item.is_completed ? "✓" : ""}</button></form>
                      <span>{item.description}{!item.is_required && <small>Optional</small>}</span>
                      {canEditStructure && <form action={deleteAction}><ConfirmSubmitButton className="text-button text-danger" confirmMessage="Remove this checklist item?">Remove</ConfirmSubmitButton></form>}
                    </div>
                  );
                })}
              </div>
            )}
            {canEditStructure && <AddChecklistItemForm taskId={task.id} />}
            {!canCheck && task.checklist.length > 0 && <p className="section-help">Checklist completion is available only while the task is in progress.</p>}
          </section>

          <section className="panel task-section">
            <div className="panel-header"><div><p className="eyebrow">Collaboration</p><h2>Comments</h2></div><span>{task.comments.length}</span></div>
            <div className="comment-list">
              {task.comments.length === 0 && <p className="section-empty">No comments yet.</p>}
              {task.comments.map((comment) => <article key={comment.id}><div><strong>{comment.authorName}</strong><time>{new Date(comment.created_at).toLocaleString("en-GB")}</time></div><p>{comment.body}</p></article>)}
            </div>
            <CommentForm taskId={task.id} />
          </section>

          <section className="panel task-section">
            <div className="panel-header"><div><p className="eyebrow">Private evidence</p><h2>Images</h2></div><span>{task.attachments.length}</span></div>
            <div className="attachment-list">
              {task.attachments.length === 0 && <p className="section-empty">No images attached.</p>}
              {task.attachments.map((attachment) => {
                const removeAction = deleteTaskAttachmentAction.bind(null, task.id, attachment.id);
                return <div key={attachment.id}><div><strong>{attachment.file_name}</strong><small>{Math.ceil(attachment.size_bytes / 1024)} KB · {new Date(attachment.created_at).toLocaleString("en-GB")}</small></div>{attachment.signedUrl && <a className="button button-secondary" href={attachment.signedUrl} target="_blank" rel="noreferrer">View image</a>}{(canManage || attachment.uploader_user_id === user.id) && <form action={removeAction}><ConfirmSubmitButton className="text-button text-danger" confirmMessage="Permanently remove this task image?">Remove</ConfirmSubmitButton></form>}</div>;
              })}
            </div>
            <AttachmentForm taskId={task.id} />
          </section>
        </div>

        <aside className="task-side-column">
          <section className="panel workflow-panel">
            <p className="eyebrow">Current workflow</p>
            <h2>{canManage ? "Management actions" : "Your next action"}</h2>
            {transitions.length === 0 ? <p className="section-empty">No further actions are available in this state.</p> : transitions.map((status) => {
              const action = transitionTaskAction.bind(null, task.id, status);
              if (status === "rejected") return <form className="transition-form" action={action} key={status}><div className="field-group"><label htmlFor="rejection-note">Rejection reason</label><textarea id="rejection-note" name="note" rows={3} required placeholder="Explain what must be corrected." /></div><SubmitButton className="button button-danger">Reject work</SubmitButton></form>;
              return <form action={action} key={status}>{status === "cancelled" ? <ConfirmSubmitButton className="button button-danger button-full" confirmMessage="Cancel this task? Its activity history will remain.">{TRANSITION_LABELS[status]}</ConfirmSubmitButton> : <SubmitButton className="button button-primary button-full">{status === "in_progress" && task.status === "rejected" ? "Resume work" : TRANSITION_LABELS[status]}</SubmitButton>}</form>;
            })}
          </section>

          <section className="panel task-section activity-panel">
            <div className="panel-header"><div><p className="eyebrow">Immutable history</p><h2>Activity</h2></div></div>
            <ol className="activity-list">
              {task.activity.map((event) => <li key={event.id}><span className="activity-dot" /><div><strong>{TASK_ACTIVITY_LABELS[event.event_type]}</strong><p>{event.actorName}</p><time>{new Date(event.created_at).toLocaleString("en-GB")}</time></div></li>)}
            </ol>
          </section>
        </aside>
      </div>

      {canManage && (["completed", "cancelled"].includes(task.status) || task.is_archived) && (
        <section className="panel safeguard-panel task-archive-panel">
          <div><p className="eyebrow">List visibility</p><h2>{task.is_archived ? "Restore this task" : "Archive this task"}</h2><p>{task.is_archived ? "The task will return to active task lists while retaining its complete history." : "The terminal task leaves active lists but remains available by direct link with its history intact."}</p></div>
          <form action={setTaskArchivedAction.bind(null, task.id, !task.is_archived)}><ConfirmSubmitButton className="button button-secondary" confirmMessage={`${task.is_archived ? "Restore" : "Archive"} this task?`}>{task.is_archived ? "Restore task" : "Archive task"}</ConfirmSubmitButton></form>
        </section>
      )}
    </div>
  );
}
