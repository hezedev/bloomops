"use client";

import { useActionState } from "react";
import { createMaintenanceIssueAction } from "@/app/(protected)/maintenance/actions";
import { SubmitButton } from "@/components/submit-button";
import { MAINTENANCE_CATEGORIES, MAINTENANCE_CATEGORY_LABELS, MAINTENANCE_IMPACTS, MAINTENANCE_IMPACT_LABELS, MAINTENANCE_SEVERITIES, MAINTENANCE_SEVERITY_LABELS, TASK_PRIORITIES, TASK_PRIORITY_LABELS } from "@/lib/domain/constants";
import { INITIAL_FORM_STATE } from "@/lib/domain/validation";
import type { Apartment, Employee } from "@/types/database";

export function MaintenanceForm({ apartments, workers, canManage, apartmentId, sourceHousekeepingJobId }: { apartments: Apartment[]; workers: Employee[]; canManage: boolean; apartmentId?: string; sourceHousekeepingJobId?: string }) {
  const [state, action] = useActionState(createMaintenanceIssueAction, INITIAL_FORM_STATE);
  return <form className="panel form-card" action={action}>
    {sourceHousekeepingJobId && <input type="hidden" name="source_housekeeping_job_id" value={sourceHousekeepingJobId} />}
    <div className="form-grid"><div className="field-group field-span"><label htmlFor="title">Issue title</label><input id="title" name="title" required maxLength={160} placeholder="e.g. Kitchen sink leaking" /></div>
    <div className="field-group"><label htmlFor="apartment_id">Apartment <span>optional for internal locations</span></label><select id="apartment_id" name="apartment_id" defaultValue={apartmentId ?? ""}><option value="">Internal / shared location</option>{apartments.map((apartment) => <option key={apartment.id} value={apartment.id}>{apartment.name}</option>)}</select></div>
    <div className="field-group"><label htmlFor="location_description">Location details</label><input id="location_description" name="location_description" maxLength={240} placeholder="Apartment room or internal location" /></div>
    <div className="field-group"><label htmlFor="category">Category</label><select id="category" name="category" defaultValue="general">{MAINTENANCE_CATEGORIES.map((value) => <option key={value} value={value}>{MAINTENANCE_CATEGORY_LABELS[value]}</option>)}</select></div>
    <div className="field-group"><label htmlFor="severity">Severity</label><select id="severity" name="severity" defaultValue="moderate">{MAINTENANCE_SEVERITIES.map((value) => <option key={value} value={value}>{MAINTENANCE_SEVERITY_LABELS[value]}</option>)}</select></div>
    <div className="field-group"><label htmlFor="priority">Task priority</label><select id="priority" name="priority" defaultValue="high">{TASK_PRIORITIES.map((value) => <option key={value} value={value}>{TASK_PRIORITY_LABELS[value]}</option>)}</select><small>Critical severity requires High or Urgent.</small></div>
    {canManage && <><div className="field-group"><label htmlFor="operational_impact">Operational impact</label><select id="operational_impact" name="operational_impact" defaultValue="none">{MAINTENANCE_IMPACTS.map((value) => <option key={value} value={value}>{MAINTENANCE_IMPACT_LABELS[value]}</option>)}</select></div><div className="field-group"><label htmlFor="assigned_employee_id">Assign worker</label><select id="assigned_employee_id" name="assigned_employee_id" defaultValue=""><option value="">Unassigned</option>{workers.map((worker) => <option key={worker.id} value={worker.id}>{worker.first_name} {worker.last_name}</option>)}</select></div><div className="field-group"><label htmlFor="due_at">Due</label><input id="due_at" name="due_at" type="datetime-local" /></div></>}
    <div className="field-group field-span"><label htmlFor="description">Reported problem</label><textarea id="description" name="description" required maxLength={5000} rows={6} placeholder="Describe symptoms, visible damage, access constraints, and immediate safety concerns." /></div></div>
    {state.message && <div className={`notice ${state.success ? "notice-success" : "notice-error"}`} role="status">{state.message}</div>}
    <div className="form-actions"><SubmitButton>Report maintenance issue</SubmitButton></div>
  </form>;
}
