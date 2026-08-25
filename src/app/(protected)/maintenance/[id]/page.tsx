import type { Metadata } from "next";
import Link from "next/link";

import { transitionMaintenanceAction, updateMaintenanceIssueAction } from "@/app/(protected)/maintenance/actions";
import {
  deleteChecklistItemAction,
  deleteTaskAttachmentAction,
  setChecklistItemAction,
} from "@/app/(protected)/tasks/actions";
import { MaintenanceWorkForm } from "@/components/maintenance-work-form";
import { SavedBanner } from "@/components/saved-banner";
import { AddChecklistItemForm, AttachmentForm, CommentForm } from "@/components/task-interactions";
import { TaskPriorityPill, TaskStatusPill } from "@/components/task-status";
import { ActivityTimeline, ChecklistProgress, EvidenceList, SectionHead } from "@/components/workflow-ui";
import { ConfirmSubmitButton, SubmitButton } from "@/components/submit-button";
import { requireActiveUser } from "@/lib/auth/dal";
import { canManageOperations } from "@/lib/domain/authorization";
import {
  MAINTENANCE_CATEGORIES,
  MAINTENANCE_CATEGORY_LABELS,
  MAINTENANCE_IMPACTS,
  MAINTENANCE_IMPACT_LABELS,
  MAINTENANCE_PHOTO_CONTEXT_LABELS,
  MAINTENANCE_SEVERITIES,
  MAINTENANCE_SEVERITY_LABELS,
  TASK_PRIORITIES,
  TASK_PRIORITY_LABELS,
} from "@/lib/domain/constants";
import { allowedTaskTransitions } from "@/lib/domain/task-lifecycle";
import { getMaintenanceDetail, listMaintenanceOptions } from "@/lib/data/maintenance";
import type { TaskStatus } from "@/types/database";

export const metadata: Metadata = { title: "Maintenance issue" };

const ACTION_LABELS: Record<TaskStatus, string> = {
  todo: "Return to queue",
  in_progress: "Start repair",
  review: "Submit for verification",
  completed: "Verify repair and close",
  rejected: "Reject for rework",
  cancelled: "Cancel issue",
};

const SECONDARY: readonly TaskStatus[] = ["todo", "cancelled"];

const WORKFLOW_STEPS: Array<{ label: string; match: TaskStatus[] }> = [
  { label: "To do", match: ["todo", "rejected"] },
  { label: "Repair", match: ["in_progress"] },
  { label: "Verification", match: ["review"] },
  { label: "Closed", match: ["completed"] },
];

const localDateTime = (value: string | null) =>
  value ? new Date(new Date(value).getTime() - new Date(value).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : "";

export default async function MaintenanceDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string | string[] }>;
}) {
  const [{ id }, query, user] = await Promise.all([params, searchParams, requireActiveUser()]);
  const [issue, options] = await Promise.all([getMaintenanceDetail(id), listMaintenanceOptions()]);
  const task = issue.task;
  const canManage = canManageOperations(user.role);
  const currentWorker = options.workers.find((worker) => worker.profile_id === user.id);
  const isAssignedWorker = currentWorker?.id === task.assigned_employee_id;
  const transitions =
    canManage || isAssignedWorker
      ? allowedTaskTransitions(task.status, canManage ? "management" : "assigned_employee")
      : [];
  const canRecordWork = canManage || (isAssignedWorker && ["in_progress", "rejected"].includes(task.status));
  const canEditChecklist = canManage && ["todo", "rejected"].includes(task.status);
  const canCheck = task.status === "in_progress" && (canManage || isAssignedWorker);
  const saved = typeof query.saved === "string" ? query.saved : undefined;
  const rejection =
    task.status === "rejected" ? [...task.comments].reverse().find((comment) => comment.body.trim()) : undefined;
  const repairPhotos = task.attachments.filter((item) => item.maintenance_context === "repaired_condition").length;
  const checklistDone = task.checklist.filter((item) => item.is_completed).length;
  const currentStep = WORKFLOW_STEPS.findIndex((step) => step.match.includes(task.status));
  const primary = transitions.filter((status) => !SECONDARY.includes(status) && status !== "rejected");
  const secondary = transitions.filter((status) => SECONDARY.includes(status));
  const rejectAvailable = transitions.includes("rejected");
  const blocking = issue.operational_impact === "out_of_service" && !["completed", "cancelled"].includes(task.status);
  const location = task.apartment?.name ?? issue.location_description ?? "Internal location";
  const dueLabel = task.due_at
    ? new Date(task.due_at).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })
    : null;

  function transitionForm(status: TaskStatus, tone: "primary" | "secondary") {
    const action = transitionMaintenanceAction.bind(null, task.id, status);
    if (status === "cancelled") {
      return (
        <form action={action} key={status}>
          <ConfirmSubmitButton
            className="button button-danger button-full"
            confirmMessage="Cancel this maintenance issue? Apartment state will be recalculated safely."
          >
            Cancel issue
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
    <div className="page-shell detail-shell maintenance-detail">
      <SavedBanner value={saved} />

      <header className="page-header detail-header">
        <div>
          <p className="eyebrow">{MAINTENANCE_CATEGORY_LABELS[issue.category]} maintenance</p>
          <h1>{task.title}</h1>
          <div className="detail-flags">
            <TaskStatusPill status={task.status} />
            <span className={`severity-flag severity-${issue.severity}`}>
              {MAINTENANCE_SEVERITY_LABELS[issue.severity]}
            </span>
            {issue.operational_impact !== "none" && (
              <span className={`impact-flag impact-${issue.operational_impact}`}>
                {MAINTENANCE_IMPACT_LABELS[issue.operational_impact]}
              </span>
            )}
            {task.priority === "urgent" && <TaskPriorityPill priority={task.priority} />}
          </div>
        </div>
        <Link className="button button-quiet" href="/maintenance">
          Back to queue
        </Link>
      </header>

      {blocking && (
        <section className="oos-banner" role="status">
          <strong>Out of service</strong>
          <span>
            {location} is unavailable while this issue remains open. It is restored only after the last blocking
            issue is verified and closed.
          </span>
        </section>
      )}

      {issue.category === "safety" && (
        <section className="notice notice-error" role="alert">
          <strong>Safety-related report</strong>
          <p>
            Keep people away from the affected area and follow the property’s established emergency and escalation
            procedures. This record does not replace professional safety assessment.
          </p>
        </section>
      )}

      {rejection && (
        <section className="notice notice-error rework-notice" role="alert">
          <strong>Rework requested</strong>
          <p>{rejection.body}</p>
        </section>
      )}

      {/* Worker-first block: what, where, how bad, when, and the next action. */}
      <section className="action-card is-focus">
        <div className="action-headline">
          <span className="object">{location}</span>
          <span className="detail">
            {task.title}
            {task.assignee ? ` · ${task.assignee.first_name} ${task.assignee.last_name}` : " · Unassigned"}
          </span>
        </div>
        <div className="detail-flags">
          <span className={`severity-flag severity-${issue.severity}`}>
            {MAINTENANCE_SEVERITY_LABELS[issue.severity]}
          </span>
          {issue.operational_impact !== "none" && (
            <span className={`impact-flag impact-${issue.operational_impact}`}>
              {MAINTENANCE_IMPACT_LABELS[issue.operational_impact]}
            </span>
          )}
          {dueLabel && (
            <span className={task.overdue ? "action-due is-overdue" : "action-due"}>
              {task.overdue ? "Overdue" : "Due"} {dueLabel}
            </span>
          )}
        </div>
        {primary.length === 0 ? (
          <p className="section-empty">No workflow actions are available to you in this state.</p>
        ) : (
          <div className="workflow-actions-stack">{primary.map((status) => transitionForm(status, "primary"))}</div>
        )}
      </section>

      <div className="workflow-grid">
        <div className="workflow-main">
          <section className="panel">
            <SectionHead eyebrow="Issue summary" title="Reported problem" />
            <dl className="fact-grid">
              <div>
                <dt>Location</dt>
                <dd>{location}</dd>
              </div>
              <div>
                <dt>Operational impact</dt>
                <dd className={blocking ? "is-alert" : ""}>{MAINTENANCE_IMPACT_LABELS[issue.operational_impact]}</dd>
              </div>
              <div>
                <dt>Assigned worker</dt>
                <dd>{task.assignee ? `${task.assignee.first_name} ${task.assignee.last_name}` : "Unassigned"}</dd>
              </div>
              <div>
                <dt>Reported</dt>
                <dd>
                  {issue.reporterName} · {new Date(issue.reported_at).toLocaleString("en-GB")}
                </dd>
              </div>
              {issue.sourceHousekeepingTaskId && (
                <div>
                  <dt>Reported from</dt>
                  <dd>
                    <Link href={`/housekeeping/${issue.sourceHousekeepingTaskId}`}>Housekeeping job</Link>
                  </dd>
                </div>
              )}
              <div className="fact-block">
                <span className="fact-key">Reported problem</span>
                <p>{task.instructions}</p>
              </div>
              {issue.location_description && task.apartment && (
                <div className="fact-block">
                  <span className="fact-key">Location detail</span>
                  <p>{issue.location_description}</p>
                </div>
              )}
            </dl>
          </section>

          <section className="panel">
            <SectionHead eyebrow="Repair record" title="Diagnosis and resolution" />
            {canRecordWork ? (
              <MaintenanceWorkForm issue={issue} />
            ) : (
              <dl className="fact-grid">
                <div className="fact-block">
                  <span className="fact-key">Diagnostic notes</span>
                  <p>{issue.diagnostic_notes || "No diagnosis recorded."}</p>
                </div>
                <div className="fact-block">
                  <span className="fact-key">Work performed</span>
                  <p>{issue.work_performed || "No repair work recorded."}</p>
                </div>
                <div className="fact-block">
                  <span className="fact-key">Parts / materials</span>
                  <p>{issue.parts_notes || "No parts recorded."}</p>
                </div>
                <div className="fact-block">
                  <span className="fact-key">Resolution summary</span>
                  <p>{issue.resolution_summary || "No resolution recorded."}</p>
                </div>
              </dl>
            )}
          </section>

          <section className="panel maintenance-checklist-panel">
            <SectionHead eyebrow="Repair procedure" title="Checklist" meta={`${checklistDone}/${task.checklist.length}`} />
            {task.checklist.length === 0 ? (
              <p className="section-empty">No repair checklist has been added.</p>
            ) : (
              <>
                <ChecklistProgress completed={checklistDone} total={task.checklist.length} />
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
                      <span>{item.description}{!item.is_required && <small>Optional</small>}</span>
                      {canEditChecklist && (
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
            {canEditChecklist && <AddChecklistItemForm taskId={task.id} />}
            {!canCheck && task.checklist.length > 0 && (
              <p className="section-help">Technicians complete repair steps while the work order is in progress.</p>
            )}
          </section>

          <section className="panel">
            <SectionHead eyebrow="Private evidence" title="Maintenance photos" meta={`${repairPhotos} repaired-condition`} />
            <EvidenceList
              attachments={task.attachments}
              canRemove={(attachment) => canManage || attachment.uploader_user_id === user.id}
              contextLabel={(attachment) =>
                attachment.maintenance_context ? MAINTENANCE_PHOTO_CONTEXT_LABELS[attachment.maintenance_context] : "Other"
              }
              emptyMessage="No maintenance photos yet."
              removeAction={(attachmentId) => deleteTaskAttachmentAction.bind(null, task.id, attachmentId)}
            />
            {!["completed", "cancelled"].includes(task.status) && (
              <AttachmentForm maintenance maintenanceReporter={!canManage && !isAssignedWorker} taskId={task.id} />
            )}
            {(issue.operational_impact === "out_of_service" || issue.severity === "critical") && (
              <p className="section-help">Repaired-condition evidence is required before manager verification.</p>
            )}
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
            {!["completed", "cancelled"].includes(task.status) && <CommentForm taskId={task.id} />}
          </section>
        </div>

        <aside className="workflow-side">
          <section className="panel">
            <SectionHead
              eyebrow="Controlled workflow"
              title={canManage ? "Verification actions" : isAssignedWorker ? "Your next action" : "Issue progress"}
            />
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
              <p className="section-empty">No workflow actions are available to you in this state.</p>
            ) : (
              <>
                {rejectAvailable && (
                  <form
                    action={transitionMaintenanceAction.bind(null, task.id, "rejected")}
                    className="transition-form workflow-secondary"
                  >
                    <div className="field-group">
                      <label htmlFor="rejection-note">Actionable rework reason</label>
                      <textarea id="rejection-note" name="note" required rows={3} />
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
              <SectionHead eyebrow="Triage controls" title="Assignment and impact" />
              <form action={updateMaintenanceIssueAction.bind(null, task.id)} className="compact-form">
                <div className="field-group">
                  <label htmlFor="category">Category</label>
                  <select defaultValue={issue.category} id="category" name="category">
                    {MAINTENANCE_CATEGORIES.map((value) => (
                      <option key={value} value={value}>
                        {MAINTENANCE_CATEGORY_LABELS[value]}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field-group">
                  <label htmlFor="severity">Severity</label>
                  <select defaultValue={issue.severity} id="severity" name="severity">
                    {MAINTENANCE_SEVERITIES.map((value) => (
                      <option key={value} value={value}>
                        {MAINTENANCE_SEVERITY_LABELS[value]}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field-group">
                  <label htmlFor="operational_impact">Impact</label>
                  <select defaultValue={issue.operational_impact} id="operational_impact" name="operational_impact">
                    {MAINTENANCE_IMPACTS.map((value) => (
                      <option key={value} value={value}>
                        {MAINTENANCE_IMPACT_LABELS[value]}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field-group">
                  <label htmlFor="priority">Task priority</label>
                  <select defaultValue={task.priority} id="priority" name="priority">
                    {TASK_PRIORITIES.map((value) => (
                      <option key={value} value={value}>
                        {TASK_PRIORITY_LABELS[value]}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field-group">
                  <label htmlFor="assigned_employee_id">Worker</label>
                  <select defaultValue={task.assigned_employee_id ?? ""} id="assigned_employee_id" name="assigned_employee_id">
                    <option value="">Unassigned</option>
                    {options.workers.map((worker) => (
                      <option key={worker.id} value={worker.id}>
                        {worker.first_name} {worker.last_name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field-group">
                  <label htmlFor="due_at">Due</label>
                  <input defaultValue={localDateTime(task.due_at)} id="due_at" name="due_at" type="datetime-local" />
                </div>
                <SubmitButton>Update maintenance issue</SubmitButton>
              </form>
            </section>
          )}

          <section className="panel">
            <SectionHead eyebrow="Maintenance history" title="Activity" />
            <ActivityTimeline events={task.activity} />
            {issue.verified_at && (
              <p className="section-help">Verified {new Date(issue.verified_at).toLocaleString("en-GB")}.</p>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
