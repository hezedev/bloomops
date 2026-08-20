import type { Metadata } from "next";
import Link from "next/link";
import { reviewTimesheetAction, submitTimesheetAction } from "@/app/(protected)/attendance/actions";
import { AttendanceSettingsForm } from "@/components/attendance-forms";
import { EmptyState } from "@/components/empty-state";
import { SubmitButton } from "@/components/submit-button";
import { requireActiveUser } from "@/lib/auth/dal";
import {
  getAttendancePolicy,
  getLinkedEmployee,
  getMonthlySummary,
  getTimesheetPeriod,
} from "@/lib/data/attendance";
import { canManageOperations } from "@/lib/domain/authorization";
import { addDays, businessDate, businessTime, formatDuration, formatSignedDuration, weekStart } from "@/lib/domain/attendance";
import { ATTENDANCE_EXCEPTION_LABELS, TIMESHEET_STATUS_LABELS } from "@/lib/domain/constants";
import { createClient } from "@/lib/supabase/server";
import type { Employee } from "@/types/database";

export const metadata: Metadata = { title: "Timesheets" };

const SAVED: Record<string, string> = {
  submitted: "Timesheet submitted for approval.",
  approve: "Timesheet approved.",
  return: "Timesheet returned to the employee.",
  reopen: "Approved timesheet reopened.",
};

const ERRORS: Record<string, string> = {
  blocked: "Resolve open sessions or unfinished breaks in this week first.",
  already_submitted: "This week has already been submitted.",
  self_review: "You cannot review your own timesheet.",
  note_required: "Add a note explaining the decision.",
  invalid: "That timesheet action was not valid.",
  unavailable: "The timesheet could not be updated. Try again.",
};

export default async function TimesheetsPage({
  searchParams,
}: {
  searchParams: Promise<{
    employee?: string | string[];
    period?: string | string[];
    saved?: string | string[];
    error?: string | string[];
  }>;
}) {
  const [user, query] = await Promise.all([requireActiveUser(), searchParams]);
  const canManage = canManageOperations(user.role);
  const policy = await getAttendancePolicy();
  const today = businessDate(new Date().toISOString(), policy.timezone);
  const period = typeof query.period === "string" ? weekStart(query.period) : weekStart(today);
  const saved = typeof query.saved === "string" ? SAVED[query.saved] : undefined;
  const failure = typeof query.error === "string" ? (ERRORS[query.error] ?? ERRORS.unavailable) : undefined;

  const linked = await getLinkedEmployee();
  let employees: Employee[] = [];
  if (canManage) {
    const supabase = await createClient();
    const { data } = await supabase.from("employees").select("*").eq("is_active", true).order("last_name");
    employees = (data ?? []) as Employee[];
  }

  const requestedEmployee = typeof query.employee === "string" ? query.employee : undefined;
  const employeeId = canManage
    ? (requestedEmployee ?? linked?.id ?? employees[0]?.id)
    : linked?.id;

  if (!employeeId) {
    return (
      <div className="page-shell attendance-shell">
        <header className="page-header">
          <div>
            <p className="eyebrow">Time &amp; attendance</p>
            <h1>Timesheets</h1>
          </div>
        </header>
        <EmptyState
          eyebrow="Timesheets"
          title="No linked employee record"
          description="Timesheets are built from an employee record. Ask an Owner/Admin to link your login."
        />
      </div>
    );
  }

  const [sheet, monthly] = await Promise.all([
    getTimesheetPeriod(employeeId, period),
    getMonthlySummary(employeeId, period.slice(0, 7)),
  ]);
  if (!sheet) {
    return (
      <div className="page-shell attendance-shell">
        <EmptyState eyebrow="Timesheets" title="Timesheet unavailable" description="That employee record could not be read." />
      </div>
    );
  }

  const status = sheet.timesheet?.status ?? "open";
  const isOwn = linked?.id === employeeId;
  /** Presentation only: first clock-in and last clock-out already present in the period. */
  const actualWindow = (date: string) => {
    const daySessions = sheet.sessions.filter((session) => session.work_date === date);
    if (daySessions.length === 0) return null;
    const first = daySessions[daySessions.length - 1];
    const last = daySessions[0];
    const start = businessTime(first.clocked_in_at, policy.timezone);
    const end = last.clocked_out_at ? businessTime(last.clocked_out_at, policy.timezone) : "…";
    return `${start}–${end}`;
  };
  const weekday = (date: string) =>
    new Intl.DateTimeFormat("en-GB", { timeZone: policy.timezone, weekday: "short" }).format(
      new Date(`${date}T12:00:00Z`),
    );
  const blocking = sheet.days.some((day) =>
    day.exceptions.some((code) => code === "missing_clock_out" || code === "open_break"),
  );

  return (
    <div className="page-shell attendance-shell">
      {saved && (
        <div className="notice notice-success" role="status">
          <strong>Done.</strong> {saved}
        </div>
      )}
      {failure && (
        <div className="notice notice-error" role="alert">
          {failure}
        </div>
      )}

      <header className="page-header">
        <div>
          <p className="eyebrow">{isOwn ? "My timesheet" : "Timesheet review"}</p>
          <h1>
            {sheet.employee.first_name} {sheet.employee.last_name} · week of {sheet.periodStart}
          </h1>
          <p className="page-subtitle">
            {sheet.periodStart} to {sheet.periodEnd} · {policy.timezone}
          </p>
        </div>
        <Link className="button button-quiet" href="/attendance">
          Back to attendance
        </Link>
      </header>

      <form className="panel filter-bar" method="get">
        {canManage && (
          <div className="field-group">
            <label htmlFor="employee">Employee</label>
            <select defaultValue={employeeId} id="employee" name="employee">
              {employees.map((employee) => (
                <option key={employee.id} value={employee.id}>
                  {employee.first_name} {employee.last_name}
                </option>
              ))}
            </select>
          </div>
        )}
        <div className="field-group">
          <label htmlFor="period">Week starting</label>
          <input defaultValue={sheet.periodStart} id="period" name="period" type="date" />
        </div>
        <div className="form-actions">
          <SubmitButton className="button button-secondary" pendingLabel="Loading…">
            Show week
          </SubmitButton>
        </div>
      </form>

      <section className="panel">
        <div className="panel-header">
          <div>
            <p className="eyebrow">Weekly record</p>
            <h2>Scheduled versus actual</h2>
          </div>
          <span>{sheet.totals.exceptionCount} exceptions</span>
        </div>
        <div className="data-table timesheet-table">
          <div className="table-row table-head">
            <span>Day</span>
            <span>Actual</span>
            <span>Scheduled</span>
            <span>Worked</span>
            <span>Break</span>
            <span>Overtime vs schedule</span>
            <span>Exceptions</span>
          </div>
          {sheet.days.map((day) => (
            <div className="table-row" key={day.date}>
              <span className="primary-cell">
                <strong>{weekday(day.date)}</strong>
                <small>{day.date}</small>
              </span>
              <span className={actualWindow(day.date) ? "queue-due" : "queue-cell is-muted"} data-label="Actual">
                {actualWindow(day.date) ?? "No work"}
              </span>
              <span data-label="Scheduled">
                {day.scheduledMinutes === null ? "Unscheduled" : formatDuration(day.scheduledMinutes)}
              </span>
              <span data-label="Worked">{formatDuration(day.workedMinutes)}</span>
              <span data-label="Break">{formatDuration(day.breakMinutes)}</span>
              <span data-label="Overtime vs schedule">
                {day.overtimeMinutes === null ? "—" : formatSignedDuration(day.overtimeMinutes)}
              </span>
              <span data-label="Exceptions">
                {day.exceptions.length === 0 ? (
                  "None"
                ) : (
                  <span className="exception-tags">
                    {day.exceptions.map((code) => (
                      <span className="active-pill is-overdue" key={code}>
                        {ATTENDANCE_EXCEPTION_LABELS[code]}
                      </span>
                    ))}
                  </span>
                )}
              </span>
            </div>
          ))}
        </div>
        <dl className="clock-facts totals-row">
          <div>
            <dt>Scheduled</dt>
            <dd>{formatDuration(sheet.totals.scheduledMinutes)}</dd>
          </div>
          <div>
            <dt>Worked</dt>
            <dd>{formatDuration(sheet.totals.workedMinutes)}</dd>
          </div>
          <div>
            <dt>Break</dt>
            <dd>{formatDuration(sheet.totals.breakMinutes)}</dd>
          </div>
          <div>
            <dt>Overtime vs schedule</dt>
            <dd>{formatSignedDuration(sheet.totals.overtimeMinutes)}</dd>
          </div>
          <div>
            <dt>Shortfall vs schedule</dt>
            <dd>{formatSignedDuration(-sheet.totals.undertimeMinutes)}</dd>
          </div>
        </dl>
        <p className="section-help">
          &ldquo;Overtime&rdquo; here means time worked beyond the scheduled duration recorded in Bloom Ops. It
          is an operational variance, not a legal or payroll determination.
        </p>
      </section>

      <section className="panel">
        <div className="panel-header">
          <div>
            <p className="eyebrow">Monthly summary</p>
            <h2>{monthly.month}</h2>
          </div>
          <span>
            {monthly.approvedWeeks} approved · {monthly.pendingWeeks} pending
          </span>
        </div>
        <dl className="clock-facts totals-row">
          <div>
            <dt>Total worked</dt>
            <dd>{formatDuration(monthly.totals.workedMinutes)}</dd>
          </div>
          <div>
            <dt>Total scheduled</dt>
            <dd>{formatDuration(monthly.totals.scheduledMinutes)}</dd>
          </div>
          <div>
            <dt>Total break</dt>
            <dd>{formatDuration(monthly.totals.breakMinutes)}</dd>
          </div>
          <div>
            <dt>Overtime vs schedule</dt>
            <dd>{formatSignedDuration(monthly.totals.overtimeMinutes)}</dd>
          </div>
          <div>
            <dt>Exceptions</dt>
            <dd>{monthly.totals.exceptionCount}</dd>
          </div>
        </dl>
      </section>

      <section className="panel">
        <div className="panel-header">
          <div>
            <p className="eyebrow">Decision</p>
            <h2>Timesheet workflow</h2>
          </div>
          <span className="active-pill">{TIMESHEET_STATUS_LABELS[status]}</span>
        </div>
        {sheet.timesheet?.review_note && (
          <div className="notice notice-error" role="alert">
            <strong>Reviewer note</strong>
            <p>{sheet.timesheet.review_note}</p>
          </div>
        )}
        {blocking && (
          <p className="section-help">
            This week still contains an open session or unfinished break. Those must be corrected before it can
            be submitted or approved.
          </p>
        )}
        <div className="workflow-actions">
          {isOwn && (status === "open" || status === "returned") && (
            <form action={submitTimesheetAction.bind(null, sheet.periodStart)}>
              <SubmitButton className="button button-primary button-full">Submit my timesheet</SubmitButton>
            </form>
          )}
          {canManage && !isOwn && status === "submitted" && (
            <form action={reviewTimesheetAction.bind(null, employeeId, sheet.periodStart)}>
              <input name="action" type="hidden" value="approve" />
              <SubmitButton className="button button-primary button-full">Approve timesheet</SubmitButton>
            </form>
          )}
          {canManage && !isOwn && status === "submitted" && (
            <form action={reviewTimesheetAction.bind(null, employeeId, sheet.periodStart)}>
              <input name="action" type="hidden" value="return" />
              <div className="field-group">
                <label htmlFor="return-note">Return with a reason</label>
                <textarea id="return-note" maxLength={1000} name="note" required rows={2} />
              </div>
              <SubmitButton className="button button-danger button-full">Return to employee</SubmitButton>
            </form>
          )}
          {canManage && !isOwn && status === "approved" && (
            <form action={reviewTimesheetAction.bind(null, employeeId, sheet.periodStart)}>
              <input name="action" type="hidden" value="reopen" />
              <div className="field-group">
                <label htmlFor="reopen-note">Reopen with a reason</label>
                <textarea id="reopen-note" maxLength={1000} name="note" required rows={2} />
              </div>
              <SubmitButton className="button button-secondary button-full">Reopen approved week</SubmitButton>
            </form>
          )}
          {isOwn && status === "submitted" && (
            <p className="section-empty">Submitted and awaiting management approval.</p>
          )}
          {isOwn && status === "approved" && <p className="section-empty">This week has been approved.</p>}
          {canManage && isOwn && (
            <p className="section-help">
              You cannot approve your own timesheet. Another manager or an Owner/Admin must review it.
            </p>
          )}
        </div>
      </section>

      {canManage && (
        <section className="panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">Company policy</p>
              <h2>Attendance tolerances</h2>
            </div>
          </div>
          <AttendanceSettingsForm
            earlyDepartureGraceMinutes={policy.earlyDepartureGraceMinutes}
            lateGraceMinutes={policy.lateGraceMinutes}
          />
        </section>
      )}

      <p className="section-help">
        Weeks run Monday to Sunday. Next week starts {addDays(sheet.periodStart, 7)}.
      </p>
    </div>
  );
}
