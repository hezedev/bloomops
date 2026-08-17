"use client";

import { useActionState } from "react";

import { createHousekeepingTemplateAction } from "@/app/(protected)/housekeeping/actions";
import { SubmitButton } from "@/components/submit-button";
import { CLEANING_TYPES, CLEANING_TYPE_LABELS } from "@/lib/domain/constants";
import { INITIAL_FORM_STATE } from "@/lib/domain/validation";

export function HousekeepingTemplateForm() {
  const [state, action] = useActionState(createHousekeepingTemplateAction, INITIAL_FORM_STATE);
  return <form className="panel record-form" action={action}><div className="form-grid"><div className="field-group"><label htmlFor="name">Template name</label><input id="name" name="name" maxLength={120} required /></div><div className="field-group"><label htmlFor="cleaning_type">Cleaning type</label><select id="cleaning_type" name="cleaning_type">{CLEANING_TYPES.map((type) => <option key={type} value={type}>{CLEANING_TYPE_LABELS[type]}</option>)}</select></div><div className="field-group form-span"><label htmlFor="description">Description</label><textarea id="description" name="description" rows={2} maxLength={1000} /></div><div className="field-group"><label htmlFor="required_items">Required items <span>One per line</span></label><textarea id="required_items" name="required_items" rows={6} required /></div><div className="field-group"><label htmlFor="optional_items">Optional items <span>One per line</span></label><textarea id="optional_items" name="optional_items" rows={6} /></div></div>{state.message && <div className={`notice ${state.success ? "notice-success" : "notice-error"}`} role="status">{state.message}</div>}<div className="form-actions"><SubmitButton>Create template</SubmitButton></div></form>;
}
