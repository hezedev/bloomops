import { ConfirmSubmitButton } from "@/components/submit-button";
import { TASK_ACTIVITY_LABELS } from "@/lib/domain/constants";
import type { TaskActivityType, TaskAttachment } from "@/types/database";

/** Consistent section header rhythm across every operational module. */
export function SectionHead({
  eyebrow,
  title,
  meta,
  action,
}: {
  eyebrow: string;
  title: string;
  meta?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="panel-header">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h2>{title}</h2>
      </div>
      {action ?? (meta ? <span>{meta}</span> : null)}
    </div>
  );
}

export function ChecklistProgress({ completed, total }: { completed: number; total: number }) {
  const percent = total > 0 ? Math.round((completed / total) * 100) : 0;
  return (
    <div className="checklist-progress">
      <span className="checklist-bar" aria-hidden="true">
        <span style={{ width: `${percent}%` }} />
      </span>
      <span className="count">
        {completed} / {total} completed
      </span>
    </div>
  );
}

type TimelineEvent = {
  id: number;
  event_type: TaskActivityType;
  actorName: string;
  created_at: string;
};

export function ActivityTimeline({ events }: { events: TimelineEvent[] }) {
  if (events.length === 0) {
    return <p className="section-empty">No activity recorded yet.</p>;
  }
  return (
    <ol className="timeline">
      {events.map((event) => (
        <li key={event.id}>
          <span className="timeline-dot" aria-hidden="true" />
          <span className="timeline-body">
            <strong>{TASK_ACTIVITY_LABELS[event.event_type]}</strong>
            <span>{event.actorName}</span>
            <time>{new Date(event.created_at).toLocaleString("en-GB")}</time>
          </span>
        </li>
      ))}
    </ol>
  );
}

type EvidenceAttachment = TaskAttachment & { signedUrl: string | null };

/**
 * Compact evidence cards. Storage access is unchanged: the page still supplies
 * short-lived signed URLs and the same removal authorization as before.
 */
export function EvidenceList({
  attachments,
  canRemove,
  removeAction,
  contextLabel,
  emptyMessage = "No images attached.",
}: {
  attachments: EvidenceAttachment[];
  canRemove: (attachment: EvidenceAttachment) => boolean;
  removeAction: (attachmentId: string) => () => Promise<void>;
  contextLabel?: (attachment: EvidenceAttachment) => string | null;
  emptyMessage?: string;
}) {
  if (attachments.length === 0) {
    return <p className="section-empty">{emptyMessage}</p>;
  }
  return (
    <div className="evidence-grid">
      {attachments.map((attachment) => {
        const context = contextLabel?.(attachment) ?? null;
        return (
          <div className="evidence-item" key={attachment.id}>
            {context && <span className="evidence-context">{context}</span>}
            <strong>{attachment.file_name}</strong>
            <small>
              {Math.ceil(attachment.size_bytes / 1024)} KB ·{" "}
              {new Date(attachment.created_at).toLocaleDateString("en-GB")}
            </small>
            <div className="evidence-actions">
              {attachment.signedUrl ? (
                <a className="text-button" href={attachment.signedUrl} rel="noreferrer" target="_blank">
                  View image
                </a>
              ) : (
                <span className="evidence-context">Unavailable</span>
              )}
              {canRemove(attachment) && (
                <form action={removeAction(attachment.id)}>
                  <ConfirmSubmitButton className="text-button text-danger" confirmMessage="Permanently remove this image?">
                    Remove
                  </ConfirmSubmitButton>
                </form>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
