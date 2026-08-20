import type { Metadata } from "next";
import Link from "next/link";
import { cancelScheduleAction } from "@/app/(protected)/attendance/actions";
import { ScheduleForm } from "@/components/attendance-forms";
import { ConfirmSubmitButton } from "@/components/submit-button";
import { EmptyState } from "@/components/empty-state";
import { requireManager } from "@/lib/auth/dal";
import { getAttendancePolicy, listSchedules } from "@/lib/data/attendance";
import { addDays, businessDate, businessTime, formatDuration, scheduledMinutes } from "@/lib/domain/attendance";

export const metadata: Metadata = { title: "Work schedules" };

export default async function SchedulesPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string | string[]; saved?: string | string[] }>;
}) {
  await requireManager();
  const query = await searchParams;
  const policy = await getAttendancePolicy();
  const today = businessDate(new Date().toISOString(), policy.timezone);
  const from = typeof query.from === "string" ? query.from : addDays(today, -7);
  const to = addDays(from, 27);
  const saved = typeof query.saved === "string" ? query.saved : undefined;
  const { employees, schedules } = await listSchedules(from, to);

  return (
    <div className="page-shell module-shell">
      {saved === "cancelled" && (
        <div className="notice notice-success" role="status">
          <strong>Done.</strong> Scheduled period cancelled.
        </div>
      )}
      <header className="page-header">
        <div>
          <p className="eyebrow">Time &amp; attendance</p>
          <h1>Work schedules</h1>
          <p className="page-subtitle">
            Basic scheduled working periods from {from} to {to} · {policy.timezone}
          </p>
        </div>
        <Link className="button button-quiet" href="/attendance">
          Back to attendance
        </Link>
      </header>

      <ScheduleForm defaultDate={today} employees={employees} />

      <section className="panel">
        <div className="panel-header">
          <div>
            <p className="eyebrow">Planned work</p>
            <h2>Scheduled periods</h2>
          </div>
          <span>{schedules.length} entries</span>
        </div>
        {schedules.length === 0 ? (
          <EmptyState
            eyebrow="Schedules"
            title="No scheduled periods"
            description="Create a scheduled working period to compare planned and actual hours."
          />
        ) : (
          <div className="schedule-table">
            <div className="queue-head schedule-row">
              <span>Employee</span>
              <span>Date</span>
              <span>Planned</span>
              <span>Unpaid break</span>
              <span>Paid duration</span>
              <span>Status</span>
              <span />
            </div>
            {schedules.map((schedule) => (
              <div className="queue-row schedule-row" key={schedule.id}>
                <span className="primary-cell">{schedule.employeeName}</span>
                <span data-label="Date">{schedule.work_date}</span>
                <span data-label="Planned">
                  {businessTime(schedule.starts_at, policy.timezone)} –{" "}
                  {businessTime(schedule.ends_at, policy.timezone)}
                </span>
                <span data-label="Unpaid break">{schedule.unpaid_break_minutes} min</span>
                <span data-label="Paid duration">
                  {formatDuration(
                    scheduledMinutes({
                      startsAt: schedule.starts_at,
                      endsAt: schedule.ends_at,
                      unpaidBreakMinutes: schedule.unpaid_break_minutes,
                    }) ?? 0,
                  )}
                </span>
                <span data-label="Status">
                  <span className={`active-pill ${schedule.status === "cancelled" ? "is-overdue" : ""}`}>
                    {schedule.status === "cancelled" ? "Cancelled" : "Scheduled"}
                  </span>
                </span>
                <span data-label="Actions">
                  {schedule.status === "scheduled" && (
                    <form action={cancelScheduleAction.bind(null, schedule.id)}>
                      <ConfirmSubmitButton
                        className="text-button text-danger"
                        confirmMessage="Cancel this scheduled working period?"
                      >
                        Cancel
                      </ConfirmSubmitButton>
                    </form>
                  )}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
