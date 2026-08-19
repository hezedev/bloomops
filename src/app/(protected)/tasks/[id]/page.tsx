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
import { ActivityTimeline, ChecklistProgress, EvidenceList, SectionHead } from "@/components/workflow-ui";
import { ConfirmSubmitButton, SubmitButton } from "@/components/submit-button";
import { requireActiveUser } from "@/lib/auth/dal";
import { canManageOperations } from "@/lib/domain/authorization";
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

/** Transitions that must read as secondary or destructive, never as the primary act. */
const SECONDARY: readonly TaskStatus[] = ["todo", "rejected", "cancelled"];

const WORKFLOW_STEPS: Array<{ label: string; match: TaskStatus[] }> = [
  { label: "To do", match: ["todo", "rejected"] },
  { label: "In progress", match: ["in_progress"] },
  { label: "Review", match: ["review"] },
  { label: "Completed", match: ["completed"] },
];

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
  const currentStep = WORKFLOW_STEPS.findIndex((step) => step.match.includes(task.status));
  const primary = transitions.filter((status) => !SECONDARY.includes(status));
  const secondary = transitions.filter((status) => SECONDARY.includes(status));
  const done = task.checklist.filter((item) => item.is_completed).length;
  const dueLabel = task.due_at
    ? new Date(task.due_at).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })
    : null;

  function transitionButton(status: TaskStatus, tone: "primary" | "secondary") {
    const action = transitionTaskAction.bind(null, task.id, status);
    if (status === "rejected") {
      return (
        <form action={action} className="transition-form" key={status}>
          <div className="field-group">
            <label htmlFor="rejection-note">Rejection reason</label>
            <textarea id="rejection-note" name="note" placeholder="Explain what must be corrected." required rows={3} />
          </div>
          <SubmitButton className="button button-danger button-full">Reject work</SubmitButton>
        </form>
      );
    }
    if (status === "cancelled") {
      return (
        <form action={action} key={status}>
          <ConfirmSubmitButton
            className="button button-danger button-full"
            confirmMessage="Cancel this task? Its activity history will remain."
          >
            {TRANSITION_LABELS[status]}
          </ConfirmSubmitButton>
        </form>
      );
    }
    return (
      <form action={action} key={status}>
        <SubmitButton className={`button button-${tone} button-full`}>
          {status === "in_progress" && task.status === "rejected" ? "Resume work" : TRANSITION_LABELS[status]}
        </SubmitButton>
      </form>
    );
  }

  return (
    <div className="page-shell detail-shell">
      <SavedBanner value={saved} />

      <header className="page-header detail-header">
        <div>
          <p className="eyebrow">{canManage ? "Task management" : "Assigned work"}</p>
          <h1>{task.title}</h1>
          <div className="detail-flags">
            <TaskStatusPill status={task.status} />
            <TaskPriorityPill priority={task.priority} />
            {task.overdue && <span className="active-pill is-overdue">Overdue</span>}
          </div>
        </div>
        <div className="header-actions">
          <Link className="button button-quiet" href="/tasks">
            Back to tasks
          </Link>
          {canManage && !["completed", "cancelled"].includes(task.status) && (
            <Link className="button button-secondary" href={`/tasks/${task.id}/edit`}>
              Edit / reassign
            </Link>
          )}
        </div>
      </header>

      {/* Worker-first block: what, where, when, and the one action to take now. */}
      <section className="action-card is-focus">
        <div className="action-headline">
          <span className="object">{task.title}</span>
          <span className="detail">
            {task.apartment?.name ? `${task.apartment.name} · ` : ""}
            {task.task_type}
            {task.assignee ? ` · ${task.assignee.first_name} ${task.assignee.last_name}` : " · Unassigned"}
          </span>
        </div>
        <div className="detail-flags">
          <TaskStatusPill status={task.status} />
          {(task.priority === "high" || task.priority === "urgent") && <TaskPriorityPill priority={task.priority} />}
          <span className={task.overdue ? "action-due is-overdue" : "action-due"}>
            {dueLabel ? `${task.overdue ? "Overdue" : "Due"} ${dueLabel}` : "No due date"}
          </span>
        </div>
        {primary.length === 0 ? (
          <p className="section-empty">No further actions are available in this state.</p>
        ) : (
          <div className="workflow-actions-stack">{primary.map((status) => transitionButton(status, "primary"))}</div>
        )}
      </section>

      <div className="workflow-grid">
        <div className="workflow-main">
          <section className="panel">
            <SectionHead eyebrow="Summary" title="Task details" />
            <dl className="fact-grid">
              <div>
                <dt>Type</dt>
                <dd>{task.task_type}</dd>
              </div>
              <div>
                <dt>Apartment</dt>
                <dd>{task.apartment?.name ?? "Not associated"}</dd>
              </div>
              <div>
                <dt>Assigned to</dt>
                <dd>{task.assignee ? `${task.assignee.first_name} ${task.assignee.last_name}` : "Unassigned"}</dd>
              </div>
              <div>
                <dt>Due</dt>
                <dd className={task.overdue ? "is-alert" : ""}>
                  {task.due_at
                    ? new Date(task.due_at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })
                    : "No due date"}
                </dd>
              </div>
              <div className="fact-block">
                <span className="fact-key">Instructions</span>
                <p>{task.instructions || "No instructions were provided."}</p>
              </div>
            </dl>
          </section>

          <section className="panel">
            <SectionHead eyebrow="Work steps" title="Checklist" meta={`${done}/${task.checklist.length}`} />
            {task.checklist.length === 0 ? (
              <p className="section-empty">No checklist items are required for this task.</p>
            ) : (
              <>
                <ChecklistProgress completed={done} total={task.checklist.length} />
                <div className="checklist-list">
                  {task.checklist.map((item) => (
                    <div className={item.is_completed ? "checklist-row is-complete" : "checklist-row"} key={item.id}>
                      <form action={setChecklistItemAction.bind(null, task.id, item.id, !item.is_completed)}>
                        <button
                          aria-label={`${item.is_completed ? "Reopen" : "Complete"} ${item.description}`}
                          className="check-button"
                          disabled={!canCheck}
                          type="submit"
                        >
                          {item.is_completed ? "✓" : ""}
                        </button>
                      </form>
                      <span>
                        {item.description}
                        {!item.is_required && <small>Optional</small>}
                      </span>
                      {canEditStructure && (
                        <form action={deleteChecklistItemAction.bind(null, task.id, item.id)}>
                          <ConfirmSubmitButton className="text-button text-danger" confirmMessage="Remove this checklist item?">
                            Remove
                          </ConfirmSubmitButton>
                        </form>
                      )}
                    </div>
                  ))}
                </div>
              </>
            )}
            {canEditStructure && <AddChecklistItemForm taskId={task.id} />}
            {!canCheck && task.checklist.length > 0 && (
              <p className="section-help">Checklist completion is available only while the task is in progress.</p>
            )}
          </section>

          <section className="panel">
            <SectionHead eyebrow="Private evidence" title="Images" meta={String(task.attachments.length)} />
            <EvidenceList
              attachments={task.attachments}
              canRemove={(attachment) => canManage || attachment.uploader_user_id === user.id}
              removeAction={(attachmentId) => deleteTaskAttachmentAction.bind(null, task.id, attachmentId)}
            />
            <AttachmentForm taskId={task.id} />
          </section>

          <section className="panel">
            <SectionHead eyebrow="Coordination" title="Comments" meta={String(task.comments.length)} />
            <div className="comment-list">
              {task.comments.length === 0 && <p className="section-empty">No comments yet.</p>}
              {task.comments.map((comment) => (
                <article key={comment.id}>
                  <div>
                    <strong>{comment.authorName}</strong>
                    <time>{new Date(comment.created_at).toLocaleString("en-GB")}</time>
                  </div>
                  <p>{comment.body}</p>
                </article>
              ))}
            </div>
            <CommentForm taskId={task.id} />
          </section>
        </div>

        <aside className="workflow-side">
          <section className="panel">
            <SectionHead eyebrow="Controlled workflow" title={canManage ? "Management actions" : "Your next action"} />
            <div className="workflow-rail" aria-hidden="true">
              {WORKFLOW_STEPS.map((step, index) => (
                <span
                  className={`workflow-step${index === currentStep ? " is-current" : index < currentStep ? " is-done" : ""}`}
                  key={step.label}
                >
                  <span className="bar" />
                  <span className="label">{step.label}</span>
                </span>
              ))}
            </div>
            <p className="section-help">
              Current status: <strong>{WORKFLOW_STEPS[currentStep]?.label ?? "Closed"}</strong>
            </p>

            {/* The primary action lives in the action card above; this panel holds the
                quieter alternatives so the same action never appears twice. */}
            {secondary.length === 0 ? (
              <p className="section-empty">No other actions are available in this state.</p>
            ) : (
              <div className="workflow-secondary">
                <p className="eyebrow">Other actions</p>
                {secondary.map((status) => transitionButton(status, "secondary"))}
              </div>
            )}
          </section>

          <section className="panel">
            <SectionHead eyebrow="Immutable history" title="Activity" />
            <ActivityTimeline events={task.activity} />
          </section>
        </aside>
      </div>

      {canManage && (["completed", "cancelled"].includes(task.status) || task.is_archived) && (
        <section className="panel archive-panel">
          <div>
            <p className="eyebrow">List visibility</p>
            <h2>{task.is_archived ? "Restore this task" : "Archive this task"}</h2>
            <p>
              {task.is_archived
                ? "The task will return to active task lists while retaining its complete history."
                : "The terminal task leaves active lists but remains available by direct link with its history intact."}
            </p>
          </div>
          <form action={setTaskArchivedAction.bind(null, task.id, !task.is_archived)}>
            <ConfirmSubmitButton
              className="button button-secondary"
              confirmMessage={`${task.is_archived ? "Restore" : "Archive"} this task?`}
            >
              {task.is_archived ? "Restore task" : "Archive task"}
            </ConfirmSubmitButton>
          </form>
        </section>
      )}
    </div>
  );
}
