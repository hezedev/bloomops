"use client";

import Link from "next/link";
import { useActionState } from "react";

import { SubmitButton } from "@/components/submit-button";
import { TASK_PRIORITIES, TASK_PRIORITY_LABELS } from "@/lib/domain/constants";
import { INITIAL_FORM_STATE, type FormState } from "@/lib/domain/validation";
import type { Apartment, Employee, Task } from "@/types/database";

type TaskAction = (state: FormState, formData: FormData) => Promise<FormState>;

function localDateTime(value: string | null | undefined): string {
  if (!value) return "";
  const date = new Date(value);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

export function TaskForm({
  action,
  task,
  apartments,
  employees,
}: {
  action: TaskAction;
  task?: Task;
  apartments: Pick<Apartment, "id" | "name">[];
  employees: Pick<Employee, "id" | "first_name" | "last_name" | "department">[];
}) {
  const [state, formAction] = useActionState(action, INITIAL_FORM_STATE);
  const error = (field: string) => state.fieldErrors?.[field]?.[0];

  return (
    <form className="record-form panel form-sections" action={formAction} noValidate>
      <fieldset className="form-section">
        <legend>Details</legend>
        <div className="form-grid">
          <div className="field-group field-wide">
            <label htmlFor="title">Task title</label>
            <input id="title" name="title" defaultValue={task?.title} placeholder="Inspect arrival-ready apartment" required />
            {error("title") && <p className="field-error">{error("title")}</p>}
          </div>
          <div className="field-group">
            <label htmlFor="task_type">Task type / category</label>
            <input id="task_type" name="task_type" defaultValue={task?.task_type ?? "General"} placeholder="General" required />
            {error("task_type") && <p className="field-error">{error("task_type")}</p>}
          </div>
          <div className="field-group">
            <label htmlFor="apartment_id">Apartment <span>Optional</span></label>
            <select id="apartment_id" name="apartment_id" defaultValue={task?.apartment_id ?? ""}>
              <option value="">No apartment</option>
              {apartments.map((apartment) => <option key={apartment.id} value={apartment.id}>{apartment.name}</option>)}
            </select>
            {error("apartment_id") && <p className="field-error">{error("apartment_id")}</p>}
          </div>
          <div className="field-group field-wide">
            <label htmlFor="instructions">Instructions <span>Optional</span></label>
            <textarea id="instructions" name="instructions" rows={5} defaultValue={task?.instructions ?? ""} placeholder="Give the employee clear, actionable context." />
            {error("instructions") && <p className="field-error">{error("instructions")}</p>}
          </div>
        </div>
      </fieldset>

      <fieldset className="form-section">
        <legend>Assignment</legend>
        <div className="form-grid">
          <div className="field-group field-wide">
            <label htmlFor="assigned_employee_id">Assignee <span>Optional</span></label>
            <select id="assigned_employee_id" name="assigned_employee_id" defaultValue={task?.assigned_employee_id ?? ""}>
              <option value="">Unassigned</option>
              {employees.map((employee) => <option key={employee.id} value={employee.id}>{employee.first_name} {employee.last_name} · {employee.department}</option>)}
            </select>
            {error("assigned_employee_id") && <p className="field-error">{error("assigned_employee_id")}</p>}
          </div>
        </div>
        <p className="form-help">Assignment is flexible across active departments in Phase 2. Later workflow phases may add department-specific eligibility rules.</p>
      </fieldset>

      <fieldset className="form-section">
        <legend>Timing and priority</legend>
        <div className="form-grid">
          <div className="field-group">
            <label htmlFor="priority">Priority</label>
            <select id="priority" name="priority" defaultValue={task?.priority ?? "normal"}>
              {TASK_PRIORITIES.map((priority) => <option key={priority} value={priority}>{TASK_PRIORITY_LABELS[priority]}</option>)}
            </select>
            {error("priority") && <p className="field-error">{error("priority")}</p>}
          </div>
          <div className="field-group">
            <label htmlFor="due_at">Due date and time <span>Optional</span></label>
            <input id="due_at" name="due_at" type="datetime-local" defaultValue={localDateTime(task?.due_at)} />
            {error("due_at") && <p className="field-error">{error("due_at")}</p>}
          </div>
        </div>
      </fieldset>

      {!task && (
        <fieldset className="form-section">
          <legend>Checklist</legend>
          <div className="form-grid">
            <div className="field-group field-wide">
              <label htmlFor="checklist">Checklist <span>Optional · one required item per line</span></label>
              <textarea id="checklist" name="checklist" rows={5} placeholder={"Confirm supplies\nComplete assigned work\nAdd completion note"} />
              {error("checklist") && <p className="field-error">{error("checklist")}</p>}
            </div>
          </div>
        </fieldset>
      )}

      {state.message && <div className="notice notice-error" role="alert">{state.message}</div>}
      <div className="form-actions">
        <Link className="button button-quiet" href={task ? `/tasks/${task.id}` : "/tasks"}>Cancel</Link>
        <SubmitButton>{task ? "Save changes" : "Create task"}</SubmitButton>
      </div>
    </form>
  );
}
