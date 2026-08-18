"use client";

import { useActionState } from "react";

import {
  addChecklistItemAction,
  addTaskCommentAction,
  uploadTaskAttachmentAction,
} from "@/app/(protected)/tasks/actions";
import { SubmitButton } from "@/components/submit-button";
import { INITIAL_FORM_STATE } from "@/lib/domain/validation";
import { HOUSEKEEPING_PHOTO_CONTEXTS, HOUSEKEEPING_PHOTO_CONTEXT_LABELS, MAINTENANCE_PHOTO_CONTEXTS, MAINTENANCE_PHOTO_CONTEXT_LABELS } from "@/lib/domain/constants";

export function CommentForm({ taskId }: { taskId: string }) {
  const action = addTaskCommentAction.bind(null, taskId);
  const [state, formAction] = useActionState(action, INITIAL_FORM_STATE);
  return (
    <form className="compact-form" action={formAction}>
      <div className="field-group">
        <label htmlFor="task-comment">Add a comment</label>
        <textarea id="task-comment" name="body" rows={3} maxLength={2000} required placeholder="Share progress or operational context." />
      </div>
      {state.message && <div className={`notice ${state.success ? "notice-success" : "notice-error"}`} role="status">{state.message}</div>}
      <SubmitButton>Add comment</SubmitButton>
    </form>
  );
}

export function AttachmentForm({ taskId, housekeeping = false, maintenance = false, maintenanceReporter = false }: { taskId: string; housekeeping?: boolean; maintenance?: boolean; maintenanceReporter?: boolean }) {
  const action = uploadTaskAttachmentAction.bind(null, taskId);
  const [state, formAction] = useActionState(action, INITIAL_FORM_STATE);
  return (
    <form className="compact-form" action={formAction}>
      {housekeeping && <div className="field-group"><label htmlFor="housekeeping-photo-context">Photo context</label><select id="housekeeping-photo-context" name="housekeeping_context" defaultValue="general">{HOUSEKEEPING_PHOTO_CONTEXTS.map((context) => <option key={context} value={context}>{HOUSEKEEPING_PHOTO_CONTEXT_LABELS[context]}</option>)}</select></div>}
      {maintenance && <div className="field-group"><label htmlFor="maintenance-photo-context">Photo context</label><select id="maintenance-photo-context" name="maintenance_context" defaultValue="reported_problem">{MAINTENANCE_PHOTO_CONTEXTS.filter((context) => !maintenanceReporter || ["reported_problem", "damage", "other"].includes(context)).map((context) => <option key={context} value={context}>{MAINTENANCE_PHOTO_CONTEXT_LABELS[context]}</option>)}</select></div>}
      <div className="field-group">
        <label htmlFor="task-attachment">Attach an image <span>JPEG, PNG, or WebP · max 5 MB</span></label>
        <input id="task-attachment" name="attachment" type="file" accept="image/jpeg,image/png,image/webp" required />
      </div>
      {state.message && <div className={`notice ${state.success ? "notice-success" : "notice-error"}`} role="status">{state.message}</div>}
      <SubmitButton>Upload image</SubmitButton>
    </form>
  );
}

export function AddChecklistItemForm({ taskId }: { taskId: string }) {
  const action = addChecklistItemAction.bind(null, taskId);
  const [state, formAction] = useActionState(action, INITIAL_FORM_STATE);
  return (
    <form className="compact-form checklist-add" action={formAction}>
      <div className="field-group">
        <label htmlFor="checklist-description">Add checklist item</label>
        <input id="checklist-description" name="description" maxLength={500} required placeholder="Describe one clear step" />
      </div>
      <label className="checkbox-label"><input type="checkbox" name="is_required" defaultChecked /> Required before review</label>
      {state.message && <div className={`notice ${state.success ? "notice-success" : "notice-error"}`} role="status">{state.message}</div>}
      <SubmitButton>Add item</SubmitButton>
    </form>
  );
}
