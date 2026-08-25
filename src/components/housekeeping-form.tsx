"use client";

import { useActionState, useMemo, useState } from "react";

import { createHousekeepingJobAction } from "@/app/(protected)/housekeeping/actions";
import { SubmitButton } from "@/components/submit-button";
import { CLEANING_TYPES, CLEANING_TYPE_LABELS, TASK_PRIORITIES, TASK_PRIORITY_LABELS } from "@/lib/domain/constants";
import { INITIAL_FORM_STATE } from "@/lib/domain/validation";
import type { Apartment, CleaningType, Employee, HousekeepingChecklistTemplate, HousekeepingChecklistTemplateItem } from "@/types/database";

type TemplateOption = HousekeepingChecklistTemplate & { items: HousekeepingChecklistTemplateItem[] };

export function HousekeepingForm({ apartments, cleaners, templates, initialApartmentId }: { apartments: Apartment[]; cleaners: Employee[]; templates: TemplateOption[]; initialApartmentId?: string }) {
  const [state, formAction] = useActionState(createHousekeepingJobAction, INITIAL_FORM_STATE);
  const [cleaningType, setCleaningType] = useState<CleaningType>("checkout");
  const matchingTemplates = useMemo(() => templates.filter((template) => template.cleaning_type === cleaningType), [cleaningType, templates]);
  const selected = matchingTemplates[0];

  return (
    <form className="panel record-form" action={formAction}>
      <div className="form-grid">
        <div className="field-group"><label htmlFor="apartment_id">Apartment</label><select id="apartment_id" name="apartment_id" required defaultValue={apartments.some((apartment) => apartment.id === initialApartmentId) ? initialApartmentId : ""}><option value="" disabled>Choose apartment</option>{apartments.map((apartment) => <option key={apartment.id} value={apartment.id}>{apartment.name} · {apartment.status.replaceAll("_", " ")}</option>)}</select>{state.fieldErrors?.apartment_id?.map((error) => <small className="field-error" key={error}>{error}</small>)}</div>
        <div className="field-group"><label htmlFor="cleaning_type">Cleaning type</label><select id="cleaning_type" name="cleaning_type" value={cleaningType} onChange={(event) => setCleaningType(event.target.value as CleaningType)}>{CLEANING_TYPES.map((type) => <option key={type} value={type}>{CLEANING_TYPE_LABELS[type]}</option>)}</select></div>
        <div className="field-group"><label htmlFor="template_id">Checklist template</label><select key={cleaningType} id="template_id" name="template_id" required defaultValue={selected?.id}>{matchingTemplates.map((template) => <option key={template.id} value={template.id}>{template.name} · {template.items.length} steps</option>)}</select></div>
        <div className="field-group"><label htmlFor="assigned_employee_id">Assigned cleaner</label><select id="assigned_employee_id" name="assigned_employee_id" defaultValue=""><option value="">Unassigned</option>{cleaners.map((cleaner) => <option key={cleaner.id} value={cleaner.id}>{cleaner.first_name} {cleaner.last_name}</option>)}</select></div>
        <div className="field-group"><label htmlFor="priority">Priority</label><select id="priority" name="priority" defaultValue="normal">{TASK_PRIORITIES.map((priority) => <option key={priority} value={priority}>{TASK_PRIORITY_LABELS[priority]}</option>)}</select></div>
        <div className="field-group"><label htmlFor="due_at">Due date and time</label><input id="due_at" name="due_at" type="datetime-local" /></div>
        <div className="field-group form-span"><label htmlFor="instructions">Apartment-specific instructions</label><textarea id="instructions" name="instructions" rows={4} maxLength={5000} placeholder="Access notes, guest context, or special attention areas." /></div>
      </div>
      <label className="checkbox-label"><input name="requires_final_photo" type="checkbox" defaultChecked /> Require a final-condition image before inspection</label>
      {selected && <div className="template-preview"><strong>Template snapshot</strong><p>These steps are copied into the job and will not change if the template is edited later.</p><ol>{selected.items.map((item) => <li key={item.id}>{item.description}{!item.is_required && <span> · optional</span>}</li>)}</ol></div>}
      {state.message && <div className="notice notice-error" role="alert">{state.message}</div>}
      <div className="form-actions"><SubmitButton pendingLabel="Creating cleaning job…">Create cleaning job</SubmitButton></div>
    </form>
  );
}
