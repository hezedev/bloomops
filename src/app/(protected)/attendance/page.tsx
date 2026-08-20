import type { Metadata } from "next";
import Link from "next/link";
import {
  clockInAction,
  clockOutAction,
  endBreakAction,
  startBreakAction,
} from "@/app/(protected)/attendance/actions";
import { EmptyState } from "@/components/empty-state";
import { SubmitButton } from "@/components/submit-button";
import { SectionHead } from "@/components/workflow-ui";
import { requireActiveUser } from "@/lib/auth/dal";
import { getAttendanceBoard, getMyAttendance } from "@/lib/data/attendance";
import { canManageOperations } from "@/lib/domain/authorization";
import { businessTime, formatDuration } from "@/lib/domain/attendance";
import { ATTENTION_RULE_LABELS } from "@/lib/domain/dashboard";
import {
  ATTENDANCE_EXCEPTION_LABELS,
  ATTENDANCE_STATE_LABELS,
  DEPARTMENT_LABELS,
} from "@/lib/domain/constants";

export const metadata: Metadata = { title: "Attendance" };

const CLOCK_MESSAGES: Record<string, string> = {
  clocked_in: "You are clocked in.",
  break_started: "Break started.",
  break_ended: "Break ended. You are back at work.",
  clocked_out: "You are clocked out.",
};

const CLOCK_ERRORS: Record<string, string> = {
  already_clocked_in: "You are already clocked in.",
  already_on_break: "You are already on a break.",
  no_break: "No break is currently running.",
  break_running: "End your break before clocking out.",
  not_clocked_in: "You are not clocked in.",
  no_employee: "Your login is not linked to an active employee record. Ask a manager to link it.",
  inactive: "Your account is not active.",
  unavailable: "That attendance action could not be completed. Try again.",
};

export default async function AttendancePage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string | string[]; error?: string | string[]; day?: string | string[] }>;
}) {
  const [user, query] = await Promise.all([requireActiveUser(), searchParams]);
  const saved = typeof query.saved === "string" ? CLOCK_MESSAGES[query.saved] : undefined;
  const failure = typeof query.error === "string" ? (CLOCK_ERRORS[query.error] ?? CLOCK_ERRORS.unavailable) : undefined;
  const canManage = canManageOperations(user.role);

  const mine = await getMyAttendance();
  const state = mine.session?.status === "on_break" ? "on_break" : mine.session ? "working" : "off";
  const openBreak = mine.session?.breaks.find((entry) => entry.ended_at === null) ?? null;
  const todaySessions = mine.recent.filter((session) => session.work_date === mine.day);
  const finishedToday = state === "off" && todaySessions.length > 0;

  const notices = (
    <>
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
    </>
  );

  /** A manager without a linked employee record has no clock to show, only an explanation. */
  const unlinkedNote = (
    <section className="panel">
      <SectionHead eyebrow="My attendance" title="No linked employee record" />
      <p className="section-help">
        Your login is not linked to an employee record, so your own time is not recorded here. Ask an
        Owner/Admin to link it.
      </p>
    </section>
  );

  /** Employee-first block: state, the numbers that matter, then the next action. */
  const clockConsole = (
    <section className="panel clock-console">
      <div className="panel-header">
        <div>
          <p className="eyebrow">My attendance</p>
          <h2>{ATTENDANCE_STATE_LABELS[state === "off" ? "not_clocked_in" : state]}</h2>
        </div>
        <span className={`active-pill clock-state-${state}`}>
          {state === "off" ? "Off duty" : state === "on_break" ? "On break" : "Working"}
        </span>
      </div>

      {!mine.employee ? (
        <EmptyState
          eyebrow="Attendance"
          title="No linked employee record"
          description="Attendance is recorded against an employee record. Ask an Owner/Admin to link your login."
        />
      ) : (
        <>
          <div className="clock-headline">
            {state === "working" && mine.session && (
              <>
                <span className="clock-primary">{businessTime(mine.session.clocked_in_at, mine.policy.timezone)}</span>
                <span className="clock-secondary">{formatDuration(mine.worked)} worked today</span>
              </>
            )}
            {state === "on_break" && openBreak && (
              <>
                <span className="clock-primary">{businessTime(openBreak.started_at, mine.policy.timezone)}</span>
                <span className="clock-secondary">Break started · {formatDuration(mine.breaks)} break today</span>
              </>
            )}
            {state === "off" && finishedToday && (
              <>
                <span className="clock-primary">{formatDuration(mine.worked)}</span>
                <span className="clock-secondary">Worked today</span>
              </>
            )}
            {state === "off" && !finishedToday && (
              <>
                <span className="clock-primary">—</span>
                <span className="clock-secondary">No work recorded today yet</span>
              </>
            )}
          </div>

          <div className="clock-actions">
            {state === "off" && (
              <form action={clockInAction}>
                <SubmitButton className="button button-primary button-full" pendingLabel="Clocking in…">
                  Clock in
                </SubmitButton>
              </form>
            )}
            {state === "working" && (
              <>
                <form action={startBreakAction}>
                  <SubmitButton className="button button-primary button-full" pendingLabel="Starting…">
                    Start break
                  </SubmitButton>
                </form>
                <form action={clockOutAction}>
                  <SubmitButton className="button button-secondary button-full" pendingLabel="Clocking out…">
                    Clock out
                  </SubmitButton>
                </form>
              </>
            )}
            {state === "on_break" && (
              <form action={endBreakAction}>
                <SubmitButton className="button button-primary button-full" pendingLabel="Ending…">
                  End break
                </SubmitButton>
              </form>
            )}
          </div>
        </>
      )}
    </section>
  );

  /** Compact "today" detail: schedule, actuals, breaks, totals. */
  const todayPanel = mine.employee ? (
    <section className="panel">
      <SectionHead eyebrow="Today" title="Shift detail" meta={mine.day} />
      <dl className="clock-facts shift-facts">
        <div>
          <dt>Scheduled shift</dt>
          <dd>
            {mine.schedule
              ? `${businessTime(mine.schedule.starts_at, mine.policy.timezone)} – ${businessTime(mine.schedule.ends_at, mine.policy.timezone)}`
              : "No scheduled shift"}
          </dd>
        </div>
        <div>
          <dt>Clocked in</dt>
          <dd>
            {todaySessions.length > 0
              ? businessTime(todaySessions[todaySessions.length - 1].clocked_in_at, mine.policy.timezone)
              : "—"}
          </dd>
        </div>
        <div>
          <dt>Clocked out</dt>
          <dd>
            {todaySessions[0]?.clocked_out_at
              ? businessTime(todaySessions[0].clocked_out_at, mine.policy.timezone)
              : state === "off"
                ? "—"
                : "In progress"}
          </dd>
        </div>
        <div>
          <dt>Worked</dt>
          <dd>{formatDuration(mine.worked)}</dd>
        </div>
        <div>
          <dt>Break</dt>
          <dd>{formatDuration(mine.breaks)}</dd>
        </div>
      </dl>
      {!mine.schedule && (
        <p className="section-help">
          No scheduled shift today, so this work is recorded as unscheduled rather than late.
        </p>
      )}
    </section>
  ) : null;

  const recentPanel = mine.employee ? (
    <section className="panel">
      <SectionHead eyebrow="Recent attendance" title="Last sessions" />
      {mine.recent.length === 0 ? (
        <p className="section-empty">No attendance recorded yet.</p>
      ) : (
        <ul className="record-list record-rows">
          {mine.recent.map((session) => (
            <li key={session.id}>
              <span className="record-main">
                <strong>{session.work_date}</strong>
                <small>
                  {businessTime(session.clocked_in_at, mine.policy.timezone)} –{" "}
                  {session.clocked_out_at ? businessTime(session.clocked_out_at, mine.policy.timezone) : "open"}
                </small>
              </span>
              <span className={`active-pill clock-state-${session.status === "closed" ? "off" : session.status}`}>
                {session.status === "closed" ? "Complete" : session.status === "on_break" ? "On break" : "Open"}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  ) : null;

  if (!canManage) {
    return (
      <div className="page-shell module-shell">
        {notices}
        <header className="page-header">
          <div>
            <h1>My work time</h1>
            <p>Clock in and out, take breaks, and review your recorded hours</p>
          </div>
          <Link className="button button-secondary" href="/attendance/timesheets">
            My timesheets
          </Link>
        </header>
        {clockConsole}
        {todayPanel}
        {recentPanel}
      </div>
    );
  }

  const board = await getAttendanceBoard(typeof query.day === "string" ? query.day : undefined);
  const stats: Array<{ label: string; value: number; tone?: string }> = [
    { label: "Working now", value: board.rows.filter((row) => row.state === "working").length },
    { label: "On break", value: board.rows.filter((row) => row.state === "on_break").length },
    { label: "Not clocked in", value: board.rows.filter((row) => row.state === "not_clocked_in").length },
    {
      label: "Exceptions",
      value: board.rows.filter((row) => row.exceptions.length > 0).length,
      tone: "is-alert",
    },
    { label: "Pending timesheets", value: board.pendingTimesheets.length, tone: "is-warn" },
  ];

  return (
    <div className="page-shell module-shell">
      {notices}
      <header className="page-header">
        <div>
          <h1>Attendance</h1>
          <p>
            Live staff attendance and time records · {board.businessDay} · {board.policy.timezone}
          </p>
        </div>
        <div className="header-actions">
          <Link className="button button-secondary" href="/attendance/schedules">
            Schedules
          </Link>
          <Link className="button button-primary" href="/attendance/timesheets">
            Timesheets
          </Link>
        </div>
      </header>

      <section className="ops-strip" aria-label="Attendance summary">
        {stats.map((stat) => (
          <span className={`ops-stat ${stat.tone ?? ""}`.trim()} key={stat.label}>
            <strong>{stat.value}</strong>
            {stat.label}
          </span>
        ))}
      </section>

      <section className="queue-panel" aria-label="Live attendance">
        <div className="queue-caption">
          <h2>Today&apos;s attendance</h2>
          <span>{board.rows.length} active staff</span>
        </div>
        {board.rows.length === 0 ? (
          <div className="queue-row">
            <span className="queue-cell is-muted">No active employees to show.</span>
          </div>
        ) : (
          <div className="attendance-table">
            <div className="queue-head attendance-queue-row">
              <span>Employee</span>
              <span>Department</span>
              <span>Schedule</span>
              <span>Actual</span>
              <span>Status</span>
              <span>Worked</span>
              <span>Exception</span>
            </div>
            {board.rows.map((row) => (
              <div className="queue-row attendance-queue-row" key={row.employee.id}>
                <span className="queue-primary">
                  <strong>
                    {row.employee.first_name} {row.employee.last_name}
                  </strong>
                </span>
                <span className="queue-meta">
                  <span className="queue-cell">{DEPARTMENT_LABELS[row.employee.department]}</span>
                  <span className={row.schedule ? "queue-cell" : "queue-cell is-muted"}>
                    {row.schedule
                      ? `${businessTime(row.schedule.starts_at, board.policy.timezone)}–${businessTime(row.schedule.ends_at, board.policy.timezone)}`
                      : "No schedule"}
                  </span>
                  <span className={row.session ? "queue-cell" : "queue-cell is-muted"}>
                    {row.session
                      ? `${businessTime(row.session.clocked_in_at, board.policy.timezone)}–${row.session.clocked_out_at ? businessTime(row.session.clocked_out_at, board.policy.timezone) : "now"}`
                      : "—"}
                  </span>
                  <span className="queue-cell">
                    <span
                      className={`active-pill clock-state-${row.state === "not_clocked_in" || row.state === "finished" ? "off" : row.state}`}
                    >
                      {ATTENDANCE_STATE_LABELS[row.state]}
                    </span>
                  </span>
                  <span className="queue-cell">{formatDuration(row.workedMinutes)}</span>
                  <span className="queue-cell">
                    {row.exceptions.length === 0 ? (
                      <span className="queue-cell is-muted">—</span>
                    ) : (
                      <span className="queue-flags">
                        {row.exceptions.map((code) =>
                          row.session ? (
                            <Link
                              className="exception-link"
                              href={`/attendance/sessions/${row.session.id}`}
                              key={code}
                            >
                              {ATTENDANCE_EXCEPTION_LABELS[code]}
                            </Link>
                          ) : (
                            <span className="exception-link is-static" key={code}>
                              {ATTENDANCE_EXCEPTION_LABELS[code]}
                            </span>
                          ),
                        )}
                      </span>
                    )}
                  </span>
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {board.pendingTimesheets.length > 0 && (
        <section className="panel">
          <SectionHead
            eyebrow="Awaiting review"
            title={ATTENTION_RULE_LABELS.timesheet_pending}
            meta={String(board.pendingTimesheets.length)}
          />
          <ul className="record-list">
            {board.pendingTimesheets.map((sheet) => (
              <li key={sheet.id}>
                <Link href={`/attendance/timesheets?employee=${sheet.employee_id}&period=${sheet.period_start}`}>
                  <span className="record-main">
                    <strong>{sheet.employeeName}</strong>
                    <small>Week of {sheet.period_start}</small>
                  </span>
                  <span className="active-pill is-neutral">Review</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {mine.employee ? clockConsole : unlinkedNote}
    </div>
  );
}
