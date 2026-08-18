import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BreakCorrectionForm, MissingAttendanceForm, SessionCorrectionForm } from "@/components/attendance-forms";
import { requireManager } from "@/lib/auth/dal";
import { getAttendancePolicy, getSessionDetail } from "@/lib/data/attendance";
import { breakMinutes, businessTime, formatDuration, workedMinutes } from "@/lib/domain/attendance";
import { ATTENDANCE_EVENT_LABELS } from "@/lib/domain/constants";

export const metadata: Metadata = { title: "Attendance record" };

/** Renders an instant as the `datetime-local` value for the operational timezone. */
function localInputValue(value: string | null, timeZone: string): string {
  if (!value) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date(value));
  const lookup: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== "literal") lookup[part.type] = part.value;
  }
  return `${lookup.year}-${lookup.month}-${lookup.day}T${lookup.hour}:${lookup.minute}`;
}

export default async function AttendanceSessionPage({ params }: { params: Promise<{ id: string }> }) {
  await requireManager();
  const { id } = await params;
  const detail = await getSessionDetail(id);
  if (!detail) notFound();

  const policy = await getAttendancePolicy();
  const now = new Date().toISOString();
  const sessionInput = {
    clockedInAt: detail.session.clocked_in_at,
    clockedOutAt: detail.session.clocked_out_at,
    status: detail.session.status,
    breaks: detail.session.breaks.map((entry) => ({ startedAt: entry.started_at, endedAt: entry.ended_at })),
  };

  return (
    <div className="page-shell attendance-shell">
      <header className="page-header detail-header">
        <div>
          <p className="eyebrow">Attendance record</p>
          <h1>
            {detail.employee ? `${detail.employee.first_name} ${detail.employee.last_name}` : "Employee"} ·{" "}
            {detail.session.work_date}
          </h1>
          <div className="header-pills">
            <span className={`active-pill clock-state-${detail.session.status === "closed" ? "off" : detail.session.status}`}>
              {detail.session.status === "closed"
                ? "Complete"
                : detail.session.status === "on_break"
                  ? "On break"
                  : "Open"}
            </span>
            {detail.session.source === "manager_correction" && (
              <span className="active-pill is-overdue">Manager corrected</span>
            )}
          </div>
        </div>
        <Link className="button button-quiet" href="/attendance">
          Back to attendance
        </Link>
      </header>

      {detail.session.clocked_out_at === null && (
        <section className="notice notice-error" role="alert">
          <strong>Missing clock-out</strong>
          <p>
            This session has no clock-out. Record the correct time below with a reason; the original values stay
            in the attendance history.
          </p>
        </section>
      )}

      <section className="panel">
        <div className="panel-header">
          <div>
            <p className="eyebrow">Recorded time</p>
            <h2>Session</h2>
          </div>
          <span>{policy.timezone}</span>
        </div>
        <dl className="clock-facts">
          <div>
            <dt>Clock-in</dt>
            <dd>{businessTime(detail.session.clocked_in_at, policy.timezone)}</dd>
          </div>
          <div>
            <dt>Clock-out</dt>
            <dd>
              {detail.session.clocked_out_at
                ? businessTime(detail.session.clocked_out_at, policy.timezone)
                : "Not recorded"}
            </dd>
          </div>
          <div>
            <dt>Worked</dt>
            <dd>{formatDuration(workedMinutes(sessionInput, now))}</dd>
          </div>
          <div>
            <dt>Break</dt>
            <dd>{formatDuration(breakMinutes(sessionInput.breaks, now))}</dd>
          </div>
          <div>
            <dt>Source</dt>
            <dd>{detail.session.source === "employee" ? "Employee clock" : "Manager correction"}</dd>
          </div>
        </dl>
      </section>

      <section className="panel">
        <div className="panel-header">
          <div>
            <p className="eyebrow">Controlled correction</p>
            <h2>Correct this session</h2>
          </div>
        </div>
        <SessionCorrectionForm
          clockedInLocal={localInputValue(detail.session.clocked_in_at, policy.timezone)}
          clockedOutLocal={localInputValue(detail.session.clocked_out_at, policy.timezone)}
          sessionId={detail.session.id}
        />
      </section>

      <section className="panel">
        <div className="panel-header">
          <div>
            <p className="eyebrow">Breaks</p>
            <h2>Recorded breaks</h2>
          </div>
          <span>{detail.session.breaks.length}</span>
        </div>
        {detail.session.breaks.length === 0 ? (
          <p className="section-empty">No breaks recorded for this session.</p>
        ) : (
          detail.session.breaks.map((entry) => (
            <div className="break-row" key={entry.id}>
              <div>
                <strong>
                  {businessTime(entry.started_at, policy.timezone)} –{" "}
                  {entry.ended_at ? businessTime(entry.ended_at, policy.timezone) : "unfinished"}
                </strong>
                <small>{entry.source === "employee" ? "Employee recorded" : "Manager corrected"}</small>
              </div>
              <BreakCorrectionForm
                breakId={entry.id}
                endedLocal={localInputValue(entry.ended_at, policy.timezone)}
                startedLocal={localInputValue(entry.started_at, policy.timezone)}
              />
            </div>
          ))
        )}
      </section>

      {detail.employee && (
        <section className="panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">Missing attendance</p>
              <h2>Record an unlogged session</h2>
            </div>
          </div>
          <MissingAttendanceForm defaultDate={detail.session.work_date} employeeId={detail.employee.id} />
        </section>
      )}

      <section className="panel activity-panel">
        <div className="panel-header">
          <div>
            <p className="eyebrow">Immutable history</p>
            <h2>Attendance events</h2>
          </div>
          <span>{detail.events.length}</span>
        </div>
        {detail.events.length === 0 ? (
          <p className="section-empty">No attendance events recorded.</p>
        ) : (
          <ol className="activity-list">
            {detail.events.map((event) => (
              <li key={event.id}>
                <span className="activity-dot" />
                <div>
                  <strong>{ATTENDANCE_EVENT_LABELS[event.event_type]}</strong>
                  <p>{event.actorName}</p>
                  {event.reason && <p className="event-reason">“{event.reason}”</p>}
                  <time>{new Date(event.occurred_at).toLocaleString("en-GB")}</time>
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
