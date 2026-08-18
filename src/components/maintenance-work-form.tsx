"use client";

import { useActionState } from "react";
import { updateMaintenanceWorkAction } from "@/app/(protected)/maintenance/actions";
import { SubmitButton } from "@/components/submit-button";
import { INITIAL_FORM_STATE } from "@/lib/domain/validation";
import type { MaintenanceIssue } from "@/types/database";

export function MaintenanceWorkForm({ issue }: { issue: MaintenanceIssue }) {
  const [state, action] = useActionState(updateMaintenanceWorkAction.bind(null, issue.task_id), INITIAL_FORM_STATE);
  return <form className="compact-form" action={action}>
    <div className="field-group"><label htmlFor="diagnostic_notes">Diagnostic notes</label><textarea id="diagnostic_notes" name="diagnostic_notes" rows={4} maxLength={5000} defaultValue={issue.diagnostic_notes ?? ""} /></div>
    <div className="field-group"><label htmlFor="work_performed">Work performed</label><textarea id="work_performed" name="work_performed" rows={4} maxLength={5000} defaultValue={issue.work_performed ?? ""} /></div>
    <div className="field-group"><label htmlFor="parts_notes">Parts / materials</label><textarea id="parts_notes" name="parts_notes" rows={3} maxLength={3000} defaultValue={issue.parts_notes ?? ""} /></div>
    <div className="field-group"><label htmlFor="resolution_summary">Repair resolution summary</label><textarea id="resolution_summary" name="resolution_summary" rows={4} maxLength={3000} defaultValue={issue.resolution_summary ?? ""} placeholder="Required before submitting for manager review." /></div>
    {state.message && <div className={`notice ${state.success ? "notice-success" : "notice-error"}`} role="status">{state.message}</div>}
    <SubmitButton>Save repair record</SubmitButton>
  </form>;
}
