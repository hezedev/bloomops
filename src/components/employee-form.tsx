"use client";

import Link from "next/link";
import { useActionState } from "react";

import { SubmitButton } from "@/components/submit-button";
import {
  DEPARTMENT_LABELS,
  EMPLOYEE_DEPARTMENTS,
  EMPLOYEE_SEXES,
  EMPLOYEE_SEX_LABELS,
} from "@/lib/domain/constants";
import { INITIAL_FORM_STATE, type FormState } from "@/lib/domain/validation";
import type { Employee } from "@/types/database";

type EmployeeAction = (state: FormState, formData: FormData) => Promise<FormState>;

export function EmployeeForm({ action, employee }: { action: EmployeeAction; employee?: Employee }) {
  const [state, formAction] = useActionState(action, INITIAL_FORM_STATE);
  const error = (field: string) => state.fieldErrors?.[field]?.[0];

  return (
    <form className="record-form panel form-sections" action={formAction} noValidate>
      <fieldset className="form-section">
        <legend>Identity</legend>
        <div className="form-grid">
          <div className="field-group"><label htmlFor="first_name">First name</label><input id="first_name" name="first_name" defaultValue={employee?.first_name} required />{error("first_name") && <p className="field-error">{error("first_name")}</p>}</div>
          <div className="field-group"><label htmlFor="last_name">Last name</label><input id="last_name" name="last_name" defaultValue={employee?.last_name} required />{error("last_name") && <p className="field-error">{error("last_name")}</p>}</div>
          <div className="field-group"><label htmlFor="email">Email <span>Optional</span></label><input id="email" name="email" type="email" defaultValue={employee?.email ?? ""} />{error("email") && <p className="field-error">{error("email")}</p>}</div>
          <div className="field-group"><label htmlFor="phone">Phone <span>Optional</span></label><input id="phone" name="phone" type="tel" defaultValue={employee?.phone ?? ""} />{error("phone") && <p className="field-error">{error("phone")}</p>}</div>
          <div className="field-group"><label htmlFor="date_of_birth">Date of birth <span>Optional</span></label><input id="date_of_birth" name="date_of_birth" type="date" defaultValue={employee?.date_of_birth ?? ""} />{error("date_of_birth") && <p className="field-error">{error("date_of_birth")}</p>}</div>
          <div className="field-group"><label htmlFor="nationality">Nationality <span>Optional</span></label><input id="nationality" name="nationality" defaultValue={employee?.nationality ?? ""} autoComplete="country-name" />{error("nationality") && <p className="field-error">{error("nationality")}</p>}</div>
          <div className="field-group"><label htmlFor="sex">Sex <span>Optional</span></label><select id="sex" name="sex" defaultValue={employee?.sex ?? ""}><option value="">Not recorded</option>{EMPLOYEE_SEXES.map((sex) => <option key={sex} value={sex}>{EMPLOYEE_SEX_LABELS[sex]}</option>)}</select>{error("sex") && <p className="field-error">{error("sex")}</p>}</div>
        </div>
      </fieldset>

      <fieldset className="form-section">
        <legend>Operational role</legend>
        <div className="form-grid">
          <div className="field-group"><label htmlFor="department">Department</label><select id="department" name="department" defaultValue={employee?.department ?? "operations"}>{EMPLOYEE_DEPARTMENTS.map((department) => <option key={department} value={department}>{DEPARTMENT_LABELS[department]}</option>)}</select>{error("department") && <p className="field-error">{error("department")}</p>}</div>
          <div className="field-group"><label htmlFor="job_title">Job title</label><input id="job_title" name="job_title" defaultValue={employee?.job_title} required />{error("job_title") && <p className="field-error">{error("job_title")}</p>}</div>
          <div className="field-group"><label htmlFor="start_date">Start date <span>Optional</span></label><input id="start_date" name="start_date" type="date" defaultValue={employee?.start_date ?? ""} />{error("start_date") && <p className="field-error">{error("start_date")}</p>}</div>
        </div>
      </fieldset>

      <fieldset className="form-section">
        <legend>Account linkage</legend>
        <p className="form-help">Authentication accounts and protected roles are managed separately. This form cannot grant application access, change roles, or link a login identity.</p>
      </fieldset>

      <fieldset className="form-section">
        <legend>Notes</legend>
        <div className="form-grid">
          <div className="field-group field-wide"><label htmlFor="notes">Notes <span>Optional</span></label><textarea id="notes" name="notes" rows={4} defaultValue={employee?.notes ?? ""} placeholder="Internal employment notes" />{error("notes") && <p className="field-error">{error("notes")}</p>}</div>
        </div>
      </fieldset>

      {state.message && <div className="notice notice-error" role="alert">{state.message}</div>}
      <div className="form-actions"><Link className="button button-quiet" href={employee ? `/staff/${employee.id}` : "/staff"}>Cancel</Link><SubmitButton>{employee ? "Save changes" : "Create employee"}</SubmitButton></div>
    </form>
  );
}
