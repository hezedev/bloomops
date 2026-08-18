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
import { requireActiveUser } from "@/lib/auth/dal";
import { getAttendanceBoard, getMyAttendance } from "@/lib/data/attendance";
import { canManageOperations } from "@/lib/domain/authorization";
import { businessTime, formatDuration } from "@/lib/domain/attendance";
import { ATTENDANCE_EXCEPTION_LABELS, ATTENDANCE_STATE_LABELS } from "@/lib/domain/constants";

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
          <dl className="clock-facts">
            <div>
              <dt>Today&apos;s schedule</dt>
              <dd>
                {mine.schedule
                  ? `${businessTime(mine.schedule.starts_at, mine.policy.timezone)} – ${businessTime(mine.schedule.ends_at, mine.policy.timezone)}`
                  : "No scheduled period"}
              </dd>
            </div>
            <div>
              <dt>Worked today</dt>
              <dd>{formatDuration(mine.worked)}</dd>
            </div>
            <div>
              <dt>Break today</dt>
              <dd>{formatDuration(mine.breaks)}</dd>
            </div>
            {mine.session && (
              <div>
                <dt>Clocked in</dt>
                <dd>{businessTime(mine.session.clocked_in_at, mine.policy.timezone)}</dd>
              </div>
            )}
            {openBreak && (
              <div>
                <dt>Break started</dt>
                <dd>{businessTime(openBreak.started_at, mine.policy.timezone)}</dd>
              </div>
            )}
          </dl>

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
                  <SubmitButton className="button button-secondary button-full" pendingLabel="Starting…">
                    Start break
                  </SubmitButton>
                </form>
                <form action={clockOutAction}>
                  <SubmitButton className="button button-primary button-full" pendingLabel="Clocking out…">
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

          <div className="panel-header">
            <div>
              <p className="eyebrow">Recent attendance</p>
              <h2>Last sessions</h2>
            </div>
            <Link className="button button-quiet" href="/attendance/timesheets">
              My timesheets
            </Link>
          </div>
          {mine.recent.length === 0 ? (
            <p className="section-empty">No attendance recorded yet.</p>
          ) : (
            <ul className="attendance-history">
              {mine.recent.map((session) => (
                <li key={session.id}>
                  <div>
                    <strong>{session.work_date}</strong>
                    <small>
                      {businessTime(session.clocked_in_at, mine.policy.timezone)} –{" "}
                      {session.clocked_out_at
                        ? businessTime(session.clocked_out_at, mine.policy.timezone)
                        : "open"}
                    </small>
                  </div>
                  <span className={`active-pill clock-state-${session.status === "closed" ? "off" : session.status}`}>
                    {session.status === "closed" ? "Complete" : session.status === "on_break" ? "On break" : "Open"}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );

  if (!canManage) {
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
            <p className="eyebrow">Time &amp; attendance</p>
            <h1>My work time</h1>
          </div>
        </header>
        {clockConsole}
      </div>
    );
  }

  const board = await getAttendanceBoard(typeof query.day === "string" ? query.day : undefined);
  const counts = {
    working: board.rows.filter((row) => row.state === "working").length,
    on_break: board.rows.filter((row) => row.state === "on_break").length,
    not_clocked_in: board.rows.filter((row) => row.state === "not_clocked_in").length,
    exceptions: board.rows.filter((row) => row.exceptions.length > 0).length,
  };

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
          <p className="eyebrow">Time &amp; attendance</p>
          <h1>Attendance board</h1>
          <p className="page-subtitle">
            Operational day {board.businessDay} · {board.policy.timezone}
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

      <section className="stat-strip">
        <div>
          <span>Working now</span>
          <strong>{counts.working}</strong>
        </div>
        <div>
          <span>On break</span>
          <strong>{counts.on_break}</strong>
        </div>
        <div>
          <span>Not clocked in</span>
          <strong>{counts.not_clocked_in}</strong>
        </div>
        <div>
          <span>Exceptions</span>
          <strong>{counts.exceptions}</strong>
        </div>
        <div>
          <span>Pending timesheets</span>
          <strong>{board.pendingTimesheets.length}</strong>
        </div>
      </section>

      <section className="panel">
        <div className="panel-header">
          <div>
            <p className="eyebrow">Today</p>
            <h2>Who is working</h2>
          </div>
          <span>{board.rows.length} active staff</span>
        </div>
        {board.rows.length === 0 ? (
          <EmptyState
            eyebrow="Attendance"
            title="No active employees"
            description="Add employee records to track attendance."
          />
        ) : (
          <div className="data-table attendance-table">
            <div className="table-row table-head">
              <span>Employee</span>
              <span>Department</span>
              <span>Scheduled</span>
              <span>Clock-in</span>
              <span>Status</span>
              <span>Worked</span>
              <span>Break</span>
              <span>Exceptions</span>
            </div>
            {board.rows.map((row) => (
              <div className="table-row" key={row.employee.id}>
                <span className="primary-cell">
                  {row.session ? (
                    <Link href={`/attendance/sessions/${row.session.id}`}>
                      {row.employee.first_name} {row.employee.last_name}
                    </Link>
                  ) : (
                    `${row.employee.first_name} ${row.employee.last_name}`
                  )}
                </span>
                <span data-label="Department">{row.employee.department}</span>
                <span data-label="Scheduled">
                  {row.schedule
                    ? `${businessTime(row.schedule.starts_at, board.policy.timezone)} – ${businessTime(row.schedule.ends_at, board.policy.timezone)}`
                    : "—"}
                </span>
                <span data-label="Clock-in">
                  {row.session ? businessTime(row.session.clocked_in_at, board.policy.timezone) : "—"}
                </span>
                <span data-label="Status">
                  <span className={`active-pill clock-state-${row.state === "not_clocked_in" || row.state === "finished" ? "off" : row.state}`}>
                    {ATTENDANCE_STATE_LABELS[row.state]}
                  </span>
                </span>
                <span data-label="Worked">{formatDuration(row.workedMinutes)}</span>
                <span data-label="Break">{formatDuration(row.breakMinutes)}</span>
                <span data-label="Exceptions">
                  {row.exceptions.length === 0 ? (
                    "None"
                  ) : (
                    <span className="exception-tags">
                      {row.exceptions.map((code) => (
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
        )}
      </section>

      {clockConsole}
    </div>
  );
}
