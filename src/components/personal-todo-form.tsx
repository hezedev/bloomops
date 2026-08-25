"use client";

import { useActionState } from "react";

import { createPersonalTodoAction } from "@/app/(protected)/my-space/actions";
import { SubmitButton } from "@/components/submit-button";
import { PERSONAL_TODO_SCOPES, PERSONAL_TODO_SCOPE_LABELS } from "@/lib/domain/constants";
import { INITIAL_FORM_STATE } from "@/lib/domain/validation";

export function PersonalTodoForm() {
  const [state, action] = useActionState(createPersonalTodoAction, INITIAL_FORM_STATE);
  const error = (field: string) => state.fieldErrors?.[field]?.[0];

  return (
    <form action={action} className="panel personal-todo-form" noValidate>
      <div className="panel-header">
        <div>
          <p className="eyebrow">Quick capture</p>
          <h2>Add a to-do</h2>
        </div>
        <span>Private to you</span>
      </div>
      <div className="personal-todo-fields">
        <div className="field-group field-wide">
          <label htmlFor="personal-todo-title">What needs doing?</label>
          <input
            id="personal-todo-title"
            maxLength={200}
            name="title"
            placeholder="e.g. Review next month's staffing plan"
            required
          />
          {error("title") && <p className="field-error">{error("title")}</p>}
        </div>
        <div className="field-group">
          <label htmlFor="personal-todo-scope">Area</label>
          <select defaultValue="company" id="personal-todo-scope" name="scope">
            {PERSONAL_TODO_SCOPES.map((scope) => (
              <option key={scope} value={scope}>{PERSONAL_TODO_SCOPE_LABELS[scope]}</option>
            ))}
          </select>
          {error("scope") && <p className="field-error">{error("scope")}</p>}
        </div>
        <div className="field-group">
          <label htmlFor="personal-todo-due">Due date <span>Optional</span></label>
          <input id="personal-todo-due" name="due_on" type="date" />
          {error("due_on") && <p className="field-error">{error("due_on")}</p>}
        </div>
        <div className="field-group field-wide">
          <label htmlFor="personal-todo-notes">Notes <span>Optional</span></label>
          <textarea
            id="personal-todo-notes"
            maxLength={2000}
            name="notes"
            placeholder="Add context, a reminder, or the next step."
            rows={4}
          />
          {error("notes") && <p className="field-error">{error("notes")}</p>}
        </div>
      </div>
      {state.message && <div className="notice notice-error" role="alert">{state.message}</div>}
      <div className="personal-todo-form-actions">
        <SubmitButton pendingLabel="Adding…">Add to my list</SubmitButton>
      </div>
    </form>
  );
}
