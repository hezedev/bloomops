import type { Metadata } from "next";
import Link from "next/link";

import { reassignHousekeepingAction, transitionHousekeepingAction } from "@/app/(protected)/housekeeping/actions";
import { deleteTaskAttachmentAction, setChecklistItemAction } from "@/app/(protected)/tasks/actions";
import { SavedBanner } from "@/components/saved-banner";
import { AttachmentForm, CommentForm } from "@/components/task-interactions";
import { TaskPriorityPill, TaskStatusPill } from "@/components/task-status";
import { ActivityTimeline, ChecklistProgress, EvidenceList, SectionHead } from "@/components/workflow-ui";
import { ConfirmSubmitButton, SubmitButton } from "@/components/submit-button";
import { requireActiveUser } from "@/lib/auth/dal";
import { canManageOperations } from "@/lib/domain/authorization";
import { CLEANING_TYPE_LABELS, HOUSEKEEPING_PHOTO_CONTEXT_LABELS } from "@/lib/domain/constants";
import { getHousekeepingDetail, listHousekeepingOptions } from "@/lib/data/housekeeping";
import { allowedTaskTransitions } from "@/lib/domain/task-lifecycle";
import type { TaskStatus } from "@/types/database";

export const metadata: Metadata = { title: "Cleaning job" };

const ACTION_LABELS: Record<TaskStatus, string> = {
  todo: "Return to queue",
  in_progress: "Start cleaning",
  review: "Submit for inspection",
  completed: "Pass inspection & mark ready",
  rejected: "Request rework",
  cancelled: "Cancel cleaning job",
};

const SECONDARY: readonly TaskStatus[] = ["todo", "cancelled"];

const WORKFLOW_STEPS: Array<{ label: string; match: TaskStatus[] }> = [
  { label: "To clean", match: ["todo", "rejected"] },
  { label: "Cleaning", match: ["in_progress"] },
  { label: "Inspection", match: ["review"] },
  { label: "Ready", match: ["completed"] },
];

export default async function HousekeepingDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string | string[] }>;
}) {
  const [{ id }, query, user] = await Promise.all([params, searchParams, requireActiveUser()]);
  const [job, options] = await Promise.all([getHousekeepingDetail(id), listHousekeepingOptions()]);
  const task = job.task;
  const canManage = canManageOperations(user.role);
  const transitions = allowedTaskTransitions(task.status, canManage ? "management" : "assigned_employee");
  const saved = typeof query.saved === "string" ? query.saved : undefined;
  const rejection =
    task.status === "rejected" ? [...task.comments].reverse().find((comment) => comment.body.trim()) : undefined;
  const finalPhotos = task.attachments.filter((item) => item.housekeeping_context === "final_condition").length;
  const done = task.checklist.filter((item) => item.is_completed).length;
  const requiredItems = task.checklist.filter((item) => item.is_required);
  const requiredDone = requiredItems.filter((item) => item.is_completed).length;
  const checklistReady = requiredDone === requiredItems.length;
  const evidenceReady = !job.requires_final_photo || finalPhotos > 0;
  const showInspectionDecision = canManage && task.status === "review";
  const currentStep = WORKFLOW_STEPS.findIndex((step) => step.match.includes(task.status));
  const primary = transitions.filter(
    (status) => !SECONDARY.includes(status) && status !== "rejected" && !(showInspectionDecision && status === "completed"),
  );
  const secondary = transitions.filter((status) => SECONDARY.includes(status));
  const rejectAvailable = transitions.includes("rejected");
  const dueLabel = task.due_at
    ? new Date(task.due_at).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })
    : null;

  function transitionForm(status: TaskStatus, tone: "primary" | "secondary") {
    const action = transitionHousekeepingAction.bind(null, task.id, status);
    if (status === "cancelled") {
      return (
        <form action={action} key={status}>
          <ConfirmSubmitButton
            className="button button-danger button-full"
            confirmMessage="Cancel this cleaning job? Apartment readiness will be updated safely."
          >
            Cancel cleaning job
          </ConfirmSubmitButton>
        </form>
      );
    }
    return (
      <form action={action} key={status}>
        <SubmitButton className={`button button-${tone} button-full`}>
          {status === "in_progress" && task.status === "rejected" ? "Resume rework" : ACTION_LABELS[status]}
        </SubmitButton>
      </form>
    );
  }

  return (
    <div className="page-shell detail-shell housekeeping-detail">
      <SavedBanner value={saved} />

      <header className="page-header detail-header">
        <div>
          <p className="eyebrow">{CLEANING_TYPE_LABELS[job.cleaning_type]} cleaning</p>
          <h1>{task.apartment?.name} housekeeping</h1>
          <div className="detail-flags">
            <TaskStatusPill status={task.status} />
            <TaskPriorityPill priority={task.priority} />
            {task.overdue && <span className="active-pill is-overdue">Overdue</span>}
          </div>
        </div>
        <div className="header-actions">
          <Link className="button button-quiet" href="/housekeeping">
            Back to queue
          </Link>
          <Link
            className="button button-secondary"
            href={`/maintenance/new?apartment=${job.apartment_id}&source_housekeeping_job_id=${job.id}`}
          >
            Create maintenance issue
          </Link>
        </div>
      </header>

      {rejection && (
        <section className="notice notice-error rework-notice" role="alert">
          <strong>Rework requested</strong>
          <p>{rejection.body}</p>
        </section>
      )}

      {/* Cleaner-first block: apartment, cleaning, due, and the one action to take now. */}
      <section className="action-card is-focus">
        <div className="action-headline">
          <span className="object">{task.apartment?.name}</span>
          <span className="detail">
            {CLEANING_TYPE_LABELS[job.cleaning_type]} cleaning
            {task.assignee ? ` · ${task.assignee.first_name} ${task.assignee.last_name}` : " · Unassigned"}
          </span>
        </div>
        <div className="detail-flags">
          <TaskStatusPill status={task.status} />
          {dueLabel && (
            <span className={task.overdue ? "action-due is-overdue" : "action-due"}>
              {task.overdue ? "Overdue" : "Due"} {dueLabel}
            </span>
          )}
        </div>
        {primary.length === 0 && !rejectAvailable ? (
          <p className="section-empty">No actions are available in this state.</p>
        ) : (
          <div className="workflow-actions-stack">{primary.map((status) => transitionForm(status, "primary"))}</div>
        )}
      </section>

      <div className="workflow-grid">
        <div className="workflow-main">
          {showInspectionDecision && (
            <section className="panel inspection-console" aria-label="Room quality inspection">
              <SectionHead eyebrow="Supervisor inspection" title="Room quality check" meta="Decision required" />
              <p className="inspection-intro">
                Compare the finished room with the cleaning standard and submitted evidence. Pass the room or create one clear corrective action for reinspection.
              </p>

              <div className="inspection-readiness" aria-label="Inspection readiness">
                <div className={checklistReady ? "is-ready" : "is-missing"}>
                  <span aria-hidden="true">{checklistReady ? "✓" : "!"}</span>
                  <div><strong>Required checks</strong><small>{requiredDone}/{requiredItems.length} cleaner-completed</small></div>
                </div>
                <div className={evidenceReady ? "is-ready" : "is-missing"}>
                  <span aria-hidden="true">{evidenceReady ? "✓" : "!"}</span>
                  <div><strong>Final evidence</strong><small>{finalPhotos} final-condition {finalPhotos === 1 ? "photo" : "photos"}</small></div>
                </div>
                <div>
                  <span aria-hidden="true">{task.comments.length}</span>
                  <div><strong>Job notes</strong><small>Read before deciding</small></div>
                </div>
              </div>

              <div className="inspection-checks" aria-label="Cleaning standard review">
                {task.checklist.map((item) => (
                  <div className={item.is_completed ? "is-complete" : ""} key={item.id}>
                    <span className="inspection-check-mark" aria-hidden="true">{item.is_completed ? "✓" : "—"}</span>
                    <span><strong>{item.description}</strong><small>{item.is_completed ? "Cleaner marked complete" : item.is_required ? "Required check missing" : "Optional check not completed"}</small></span>
                  </div>
                ))}
              </div>

              <div className="inspection-decisions">
                <div className="inspection-pass">
                  <div><strong>Pass inspection</strong><p>The room meets the standard and becomes ready.</p></div>
                  {transitionForm("completed", "primary")}
                </div>
                <form action={transitionHousekeepingAction.bind(null, task.id, "rejected")} className="inspection-fail">
                  <div><strong>Corrective action</strong><p>Describe one specific problem for the cleaner to resolve.</p></div>
                  <div className="field-group">
                    <label htmlFor="inspection-failure-note">What failed inspection?</label>
                    <textarea id="inspection-failure-note" name="note" placeholder="Example: Re-clean the shower glass and upload a new final photo." required rows={3} />
                  </div>
                  <SubmitButton className="button button-danger button-full">Fail inspection &amp; request correction</SubmitButton>
                </form>
              </div>

              <div className="inspection-escalation">
                <div><strong>Not a cleaning problem?</strong><span>Create a linked maintenance issue for damage or a technical fault.</span></div>
                <Link className="button button-secondary" href={`/maintenance/new?apartment=${job.apartment_id}&source_housekeeping_job_id=${job.id}`}>Create maintenance issue</Link>
              </div>
            </section>
          )}

          {task.status === "completed" && job.inspected_at && (
            <section className="inspection-result" role="status">
              <span aria-hidden="true">✓</span>
              <div><strong>Inspection passed</strong><p>Approved {new Date(job.inspected_at).toLocaleString("en-GB")} and the apartment was marked ready.</p></div>
            </section>
          )}

          <section className="panel">
            <SectionHead
              eyebrow="Apartment standard"
              title="Cleaning checklist"
              meta={`${done}/${task.checklist.length}`}
            />
            {task.checklist.length === 0 ? (
              <p className="section-empty">No checklist items are attached to this job.</p>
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
                          disabled={task.status !== "in_progress"}
                        >
                          {item.is_completed ? "✓" : ""}
                        </button>
                      </form>
                      <span>
                        {item.description}
                        {!item.is_required && <small>Optional</small>}
                      </span>
                    </div>
                  ))}
                </div>
              </>
            )}
            {task.status !== "in_progress" && <p className="section-help">Start cleaning to update checklist items.</p>}
          </section>

          <section className="panel" id="cleaning-evidence">
            <SectionHead eyebrow="Private evidence" title="Cleaning photos" meta={`${finalPhotos} final-condition`} />
            <EvidenceList
              attachments={task.attachments}
              canRemove={(attachment) => canManage || attachment.uploader_user_id === user.id}
              contextLabel={(attachment) =>
                attachment.housekeeping_context
                  ? HOUSEKEEPING_PHOTO_CONTEXT_LABELS[attachment.housekeeping_context]
                  : "General"
              }
              emptyMessage="No cleaning photos yet."
              removeAction={(attachmentId) => deleteTaskAttachmentAction.bind(null, task.id, attachmentId)}
            />
            {!["completed", "cancelled"].includes(task.status) && <AttachmentForm taskId={task.id} housekeeping />}
            {job.requires_final_photo && (
              <p className="section-help">
                At least one image labeled “Final condition” is required before inspection.
              </p>
            )}
          </section>

          <section className="panel">
            <SectionHead eyebrow="Job details" title="Apartment and instructions" />
            <dl className="fact-grid">
              <div>
                <dt>Apartment state</dt>
                <dd>{task.apartment?.status.replaceAll("_", " ") ?? "Unavailable"}</dd>
              </div>
              <div>
                <dt>Checklist snapshot</dt>
                <dd>{job.template_name_snapshot}</dd>
              </div>
              <div className="fact-block">
                <span className="fact-key">Instructions</span>
                <p>{task.instructions || "Follow the checklist and document the final condition."}</p>
              </div>
              {task.apartment?.notes && (
                <div className="fact-block">
                  <span className="fact-key">Apartment notes</span>
                  <p>{task.apartment.notes}</p>
                </div>
              )}
            </dl>
          </section>

          <section className="panel">
            <SectionHead eyebrow="Cleaning notes" title="Comments" meta={String(task.comments.length)} />
            <div className="comment-list">
              {task.comments.length === 0 && <p className="section-empty">No notes yet.</p>}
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
            <SectionHead eyebrow="Controlled workflow" title={canManage ? "Inspection actions" : "Your next action"} />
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

            {transitions.length === 0 ? (
              <p className="section-empty">No actions are available in this state.</p>
            ) : (
              <>
                {/* The primary action lives in the action card above; this panel holds
                    the review decision and the quieter alternatives. */}
                {rejectAvailable && !showInspectionDecision && (
                  <form
                    action={transitionHousekeepingAction.bind(null, task.id, "rejected")}
                    className="transition-form workflow-secondary"
                  >
                    <div className="field-group">
                      <label htmlFor="rejection-note">Actionable rework reason</label>
                      <textarea
                        id="rejection-note"
                        name="note"
                        placeholder="Explain exactly what the cleaner must correct."
                        required
                        rows={3}
                      />
                    </div>
                    <SubmitButton className="button button-danger button-full">Reject for rework</SubmitButton>
                  </form>
                )}
                {secondary.length > 0 && (
                  <div className="workflow-secondary">
                    <p className="eyebrow">Other actions</p>
                    {secondary.map((status) => transitionForm(status, "secondary"))}
                  </div>
                )}
              </>
            )}
          </section>

          {canManage && !["completed", "cancelled"].includes(task.status) && (
            <section className="panel">
              <SectionHead eyebrow="Assignment" title="Cleaner" />
              <form action={reassignHousekeepingAction.bind(null, task.id)} className="inline-assignment">
                <div className="field-group">
                  <label htmlFor="assigned_employee_id">Assigned cleaner</label>
                  <select
                    defaultValue={task.assigned_employee_id ?? ""}
                    id="assigned_employee_id"
                    name="assigned_employee_id"
                  >
                    <option value="">Unassigned</option>
                    {options.cleaners.map((cleaner) => (
                      <option key={cleaner.id} value={cleaner.id}>
                        {cleaner.first_name} {cleaner.last_name}
                      </option>
                    ))}
                  </select>
                </div>
                <SubmitButton>Update assignment</SubmitButton>
              </form>
            </section>
          )}

          <section className="panel">
            <SectionHead eyebrow="Cleaning history" title="Activity" />
            <ActivityTimeline events={task.activity} />
            {job.inspected_at && (
              <p className="section-help">
                Inspection approved {new Date(job.inspected_at).toLocaleString("en-GB")}.
              </p>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
