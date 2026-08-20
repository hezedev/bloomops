"use client";

import { useActionState } from "react";

import {
  correctBreakAction,
  correctSessionAction,
  createCorrectedSessionAction,
  createScheduleAction,
  updateAttendanceSettingsAction,
} from "@/app/(protected)/attendance/actions";
import { SubmitButton } from "@/components/submit-button";
import { INITIAL_FORM_STATE } from "@/lib/domain/validation";
import type { Employee } from "@/types/database";

function Notice({ message, success }: { message: string; success?: boolean }) {
  if (!message) return null;
  return (
    <div className={`notice ${success ? "notice-success" : "notice-error"}`} role="status">
      {message}
    </div>
  );
}

export function ScheduleForm({ employees, defaultDate }: { employees: Employee[]; defaultDate: string }) {
  const [state, action] = useActionState(createScheduleAction, INITIAL_FORM_STATE);
  return (
    <form className="panel record-form" action={action}>
      <div className="form-grid">
        <div className="field-group">
          <label htmlFor="employee_id">Employee</label>
          <select id="employee_id" name="employee_id" required defaultValue="">
            <option disabled value="">
              Choose an employee
            </option>
            {employees.map((employee) => (
              <option key={employee.id} value={employee.id}>
                {employee.first_name} {employee.last_name} · {employee.department}
              </option>
            ))}
          </select>
        </div>
        <div className="field-group">
          <label htmlFor="work_date">Work date</label>
          <input defaultValue={defaultDate} id="work_date" name="work_date" required type="date" />
        </div>
        <div className="field-group">
          <label htmlFor="start_local">Scheduled start</label>
          <input defaultValue="08:00" id="start_local" name="start_local" required type="time" />
        </div>
        <div className="field-group">
          <label htmlFor="end_local">Scheduled end</label>
          <input defaultValue="16:00" id="end_local" name="end_local" required type="time" />
        </div>
        <div className="field-group">
          <label htmlFor="unpaid_break_minutes">
            Unpaid break <span>Minutes</span>
          </label>
          <input
            defaultValue={30}
            id="unpaid_break_minutes"
            max={480}
            min={0}
            name="unpaid_break_minutes"
            type="number"
          />
        </div>
        <div className="field-group form-span">
          <label htmlFor="notes">Notes</label>
          <textarea id="notes" maxLength={1000} name="notes" rows={2} />
        </div>
      </div>
      <p className="section-help">
        Times are entered in the operational timezone (Europe/Vienna). An end earlier than the start is
        treated as an overnight period finishing the next day.
      </p>
      <Notice message={state.message} success={state.success} />
      <div className="form-actions">
        <SubmitButton>Create scheduled period</SubmitButton>
      </div>
    </form>
  );
}

export function SessionCorrectionForm({
  sessionId,
  clockedInLocal,
  clockedOutLocal,
}: {
  sessionId: string;
  clockedInLocal: string;
  clockedOutLocal: string;
}) {
  const bound = correctSessionAction.bind(null, sessionId);
  const [state, action] = useActionState(bound, INITIAL_FORM_STATE);
  return (
    <form className="record-form" action={action}>
      <div className="form-grid">
        <div className="field-group">
          <label htmlFor="clocked_in_local">Corrected clock-in</label>
          <input
            defaultValue={clockedInLocal}
            id="clocked_in_local"
            name="clocked_in_local"
            required
            type="datetime-local"
          />
        </div>
        <div className="field-group">
          <label htmlFor="clocked_out_local">Corrected clock-out</label>
          <input
            defaultValue={clockedOutLocal}
            id="clocked_out_local"
            name="clocked_out_local"
            type="datetime-local"
          />
        </div>
        <div className="field-group form-span">
          <label htmlFor="reason">
            Correction reason <span className="is-required">Required</span>
          </label>
          <textarea id="reason" maxLength={1000} name="reason" required rows={3} />
        </div>
      </div>
      <Notice message={state.message} success={state.success} />
      <div className="form-actions">
        <SubmitButton>Save correction</SubmitButton>
      </div>
    </form>
  );
}

export function BreakCorrectionForm({
  breakId,
  startedLocal,
  endedLocal,
}: {
  breakId: string;
  startedLocal: string;
  endedLocal: string;
}) {
  const bound = correctBreakAction.bind(null, breakId);
  const [state, action] = useActionState(bound, INITIAL_FORM_STATE);
  return (
    <form className="record-form inline-correction" action={action}>
      <div className="form-grid">
        <div className="field-group">
          <label htmlFor={`break-start-${breakId}`}>Break start</label>
          <input
            defaultValue={startedLocal}
            id={`break-start-${breakId}`}
            name="clocked_in_local"
            required
            type="datetime-local"
          />
        </div>
        <div className="field-group">
          <label htmlFor={`break-end-${breakId}`}>Break end</label>
          <input
            defaultValue={endedLocal}
            id={`break-end-${breakId}`}
            name="clocked_out_local"
            required
            type="datetime-local"
          />
        </div>
        <div className="field-group form-span">
          <label htmlFor={`break-reason-${breakId}`}>
            Break correction reason <span className="is-required">Required</span>
          </label>
          <textarea id={`break-reason-${breakId}`} maxLength={1000} name="reason" required rows={2} />
        </div>
      </div>
      <Notice message={state.message} success={state.success} />
      <div className="form-actions">
        <SubmitButton className="button button-secondary">Correct break</SubmitButton>
      </div>
    </form>
  );
}

export function MissingAttendanceForm({
  employeeId,
  defaultDate,
}: {
  employeeId: string;
  defaultDate: string;
}) {
  const bound = createCorrectedSessionAction.bind(null, employeeId);
  const [state, action] = useActionState(bound, INITIAL_FORM_STATE);
  return (
    <form className="record-form" action={action}>
      <div className="form-grid">
        <div className="field-group">
          <label htmlFor="missing_in">Clock-in</label>
          <input
            defaultValue={`${defaultDate}T08:00`}
            id="missing_in"
            name="clocked_in_local"
            required
            type="datetime-local"
          />
        </div>
        <div className="field-group">
          <label htmlFor="missing_out">Clock-out</label>
          <input
            defaultValue={`${defaultDate}T16:00`}
            id="missing_out"
            name="clocked_out_local"
            required
            type="datetime-local"
          />
        </div>
        <div className="field-group form-span">
          <label htmlFor="missing_reason">
            Reason for this recorded session <span className="is-required">Required</span>
          </label>
          <textarea id="missing_reason" maxLength={1000} name="reason" required rows={3} />
        </div>
      </div>
      <Notice message={state.message} success={state.success} />
      <div className="form-actions">
        <SubmitButton>Record missing attendance</SubmitButton>
      </div>
    </form>
  );
}

export function AttendanceSettingsForm({
  lateGraceMinutes,
  earlyDepartureGraceMinutes,
}: {
  lateGraceMinutes: number;
  earlyDepartureGraceMinutes: number;
}) {
  const [state, action] = useActionState(updateAttendanceSettingsAction, INITIAL_FORM_STATE);
  return (
    <form className="record-form" action={action}>
      <div className="form-grid">
        <div className="field-group">
          <label htmlFor="late_grace_minutes">
            Late-arrival grace <span>Minutes</span>
          </label>
          <input
            defaultValue={lateGraceMinutes}
            id="late_grace_minutes"
            max={120}
            min={0}
            name="late_grace_minutes"
            type="number"
          />
        </div>
        <div className="field-group">
          <label htmlFor="early_departure_grace_minutes">
            Early-departure grace <span>Minutes</span>
          </label>
          <input
            defaultValue={earlyDepartureGraceMinutes}
            id="early_departure_grace_minutes"
            max={120}
            min={0}
            name="early_departure_grace_minutes"
            type="number"
          />
        </div>
      </div>
      <p className="section-help">
        These are Bloom Ops company-policy tolerances used to interpret attendance. They are not legal or
        payroll rules.
      </p>
      <Notice message={state.message} success={state.success} />
      <div className="form-actions">
        <SubmitButton>Save attendance policy</SubmitButton>
      </div>
    </form>
  );
}
