import type { Metadata } from "next";
import Link from "next/link";

import { EmptyState } from "@/components/empty-state";
import { SubmitButton } from "@/components/submit-button";
import { requireManager } from "@/lib/auth/dal";
import { getOperationsReport } from "@/lib/data/dashboard";
import { businessDate, formatDuration, formatSignedDuration } from "@/lib/domain/attendance";
import {
  REPORT_PRESETS,
  REPORT_PRESET_LABELS,
  resolveReportPeriod,
} from "@/lib/domain/dashboard";
import {
  APARTMENT_STATUS_LABELS,
  MAINTENANCE_CATEGORY_LABELS,
  MAINTENANCE_SEVERITY_LABELS,
  TASK_STATUS_LABELS,
} from "@/lib/domain/constants";
import type { ApartmentStatus, TaskStatus } from "@/types/database";

export const metadata: Metadata = { title: "Reports" };
export const dynamic = "force-dynamic";

function single(value: string | string[] | undefined): string | undefined {
  return typeof value === "string" ? value : undefined;
}

/** A horizontal bar with its own numeric label, so the chart is never the only source. */
function DistributionBar({
  label,
  value,
  total,
}: {
  label: string;
  value: number;
  total: number;
}) {
  const percent = total > 0 ? Math.round((value / total) * 100) : 0;
  return (
    <div className="distribution-row">
      <span className="distribution-label">{label}</span>
      <span className="distribution-track" aria-hidden="true">
        <span className="distribution-fill" style={{ width: `${percent}%` }} />
      </span>
      <span className="distribution-value">
        {value} <small>({percent}%)</small>
      </span>
    </div>
  );
}

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{
    preset?: string | string[];
    from?: string | string[];
    to?: string | string[];
  }>;
}) {
  await requireManager();
  const query = await searchParams;
  const today = businessDate(new Date().toISOString());
  const period = resolveReportPeriod(
    single(query.preset),
    single(query.from),
    single(query.to),
    today,
  );
  const report = await getOperationsReport(period);

  const exportQuery = new URLSearchParams({
    preset: period.preset,
    from: period.start,
    to: period.end,
  });
  const taskStatusTotal = Object.values(report.tasks.byStatus).reduce((sum, value) => sum + value, 0);
  const severityTotal = report.maintenance.bySeverity.reduce((sum, row) => sum + row.count, 0);
  const categoryTotal = report.maintenance.byCategory.reduce((sum, row) => sum + row.count, 0);
  const apartmentTotal = Object.values(report.apartments.byStatus).reduce((sum, value) => sum + value, 0);

  return (
    <div className="page-shell dashboard-shell">
      <header className="page-header">
        <div>
          <p className="eyebrow">Management reporting</p>
          <h1>Operations reports</h1>
          <p className="page-subtitle">
            {period.label} · {period.start} to {period.end} · {report.timezone}
          </p>
        </div>
        <Link className="button button-quiet" href="/overview">
          Back to dashboard
        </Link>
      </header>

      {period.error && (
        <div className="notice notice-error" role="alert">
          {period.error} Showing today instead.
        </div>
      )}

      <form className="panel filter-bar" method="get">
        <div className="field-group">
          <label htmlFor="preset">Period</label>
          <select defaultValue={period.preset} id="preset" name="preset">
            {REPORT_PRESETS.map((value) => (
              <option key={value} value={value}>
                {REPORT_PRESET_LABELS[value]}
              </option>
            ))}
          </select>
        </div>
        <div className="field-group">
          <label htmlFor="from">Custom start</label>
          <input defaultValue={period.start} id="from" name="from" type="date" />
        </div>
        <div className="field-group">
          <label htmlFor="to">Custom end</label>
          <input defaultValue={period.end} id="to" name="to" type="date" />
        </div>
        <div className="form-actions">
          <SubmitButton className="button button-secondary" pendingLabel="Loading…">
            Apply period
          </SubmitButton>
        </div>
      </form>

      <section className="panel">
        <div className="panel-header">
          <div>
            <p className="eyebrow">Downloads</p>
            <h2>CSV export</h2>
          </div>
        </div>
        <div className="quick-actions">
          {(["tasks", "housekeeping", "maintenance", "attendance"] as const).map((report_) => (
            <a
              className="button button-secondary"
              href={`/reports/export?report=${report_}&${exportQuery.toString()}`}
              key={report_}
            >
              Download {report_} CSV
            </a>
          ))}
        </div>
        <p className="section-help">
          Exports respect the selected period and the same management authorization as this page.
        </p>
      </section>

      <div className="dashboard-grid">
        <section className="panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">Apartment operations</p>
              <h2>Current state</h2>
            </div>
            <span>{report.apartments.active} active</span>
          </div>
          <div className="distribution">
            {(Object.entries(report.apartments.byStatus) as Array<[ApartmentStatus, number]>).map(
              ([status, value]) => (
                <DistributionBar
                  key={status}
                  label={APARTMENT_STATUS_LABELS[status]}
                  total={apartmentTotal}
                  value={value}
                />
              ),
            )}
          </div>
          <p className="section-help">
            Apartment state is current, not historical: Bloom Ops keeps no apartment-status history, so this
            distribution is a snapshot rather than a period measure.
          </p>
        </section>

        <section className="panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">Task operations</p>
              <h2>{report.tasks.created} created</h2>
            </div>
            <span>{report.tasks.completed} completed</span>
          </div>
          <dl className="clock-facts">
            <div>
              <dt>Created in period</dt>
              <dd>{report.tasks.created}</dd>
            </div>
            <div>
              <dt>Completed in period</dt>
              <dd>{report.tasks.completed}</dd>
            </div>
            <div>
              <dt>Overdue open now</dt>
              <dd>{report.tasks.overdueOpen}</dd>
            </div>
          </dl>
          <div className="distribution">
            {(Object.entries(report.tasks.byStatus) as Array<[TaskStatus, number]>).map(
              ([status, value]) => (
                <DistributionBar
                  key={status}
                  label={TASK_STATUS_LABELS[status]}
                  total={taskStatusTotal}
                  value={value}
                />
              ),
            )}
          </div>
          {report.tasks.byType.length > 0 && (
            <div className="data-table report-table">
              <div className="table-row table-head">
                <span>Task type</span>
                <span>Created</span>
                <span>Completed</span>
              </div>
              {report.tasks.byType.map((row) => (
                <div className="table-row" key={row.type}>
                  <span className="primary-cell">{row.type}</span>
                  <span data-label="Created">{row.created}</span>
                  <span data-label="Completed">{row.completed}</span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">Housekeeping</p>
              <h2>{report.housekeeping.completed} completed</h2>
            </div>
            <span>{report.housekeeping.created} created</span>
          </div>
          <dl className="clock-facts">
            <div>
              <dt>Created</dt>
              <dd>{report.housekeeping.created}</dd>
            </div>
            <div>
              <dt>Completed</dt>
              <dd>{report.housekeeping.completed}</dd>
            </div>
            <div>
              <dt>Awaiting inspection now</dt>
              <dd>{report.housekeeping.awaitingInspection}</dd>
            </div>
            <div>
              <dt>In rework now</dt>
              <dd>{report.housekeeping.rejected}</dd>
            </div>
            <div>
              <dt>Average cleaning time</dt>
              <dd>
                {report.housekeeping.averageCleaningMinutes === null
                  ? "No data"
                  : formatDuration(report.housekeeping.averageCleaningMinutes)}
              </dd>
            </div>
            <div>
              <dt>Average inspection time</dt>
              <dd>
                {report.housekeeping.averageInspectionMinutes === null
                  ? "No data"
                  : formatDuration(report.housekeeping.averageInspectionMinutes)}
              </dd>
            </div>
          </dl>
          <p className="section-help">
            Durations derive from recorded start, submission, and completion timestamps. Jobs without those
            timestamps are excluded rather than estimated.
          </p>
        </section>

        <section className="panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">Maintenance</p>
              <h2>{report.maintenance.reported} reported</h2>
            </div>
            <span>{report.maintenance.closed} closed</span>
          </div>
          <dl className="clock-facts">
            <div>
              <dt>Reported</dt>
              <dd>{report.maintenance.reported}</dd>
            </div>
            <div>
              <dt>Closed</dt>
              <dd>{report.maintenance.closed}</dd>
            </div>
            <div>
              <dt>Blocking now</dt>
              <dd>{report.maintenance.blockingNow}</dd>
            </div>
            <div>
              <dt>Average resolution</dt>
              <dd>
                {report.maintenance.averageResolutionMinutes === null
                  ? "No data"
                  : formatDuration(report.maintenance.averageResolutionMinutes)}
              </dd>
            </div>
          </dl>
          {severityTotal === 0 ? (
            <p className="section-empty">No maintenance issues were reported in this period.</p>
          ) : (
            <div className="distribution">
              {report.maintenance.bySeverity.map((row) => (
                <DistributionBar
                  key={row.severity}
                  label={MAINTENANCE_SEVERITY_LABELS[row.severity]}
                  total={severityTotal}
                  value={row.count}
                />
              ))}
              {report.maintenance.byCategory.map((row) => (
                <DistributionBar
                  key={row.category}
                  label={MAINTENANCE_CATEGORY_LABELS[row.category]}
                  total={categoryTotal}
                  value={row.count}
                />
              ))}
            </div>
          )}
        </section>
      </div>

      <section className="panel">
        <div className="panel-header">
          <div>
            <p className="eyebrow">Attendance</p>
            <h2>Worked versus scheduled</h2>
          </div>
          <span>
            {report.attendance.approvedWeeks} approved · {report.attendance.pendingWeeks} pending
          </span>
        </div>
        <dl className="clock-facts totals-row">
          <div>
            <dt>Scheduled</dt>
            <dd>{formatDuration(report.attendance.scheduledMinutes)}</dd>
          </div>
          <div>
            <dt>Worked</dt>
            <dd>{formatDuration(report.attendance.workedMinutes)}</dd>
          </div>
          <div>
            <dt>Break</dt>
            <dd>{formatDuration(report.attendance.breakMinutes)}</dd>
          </div>
          <div>
            <dt>Overtime vs schedule</dt>
            <dd>{formatSignedDuration(report.attendance.overtimeMinutes)}</dd>
          </div>
          <div>
            <dt>Open or unfinished events</dt>
            <dd>{report.attendance.exceptions}</dd>
          </div>
        </dl>
        {report.attendance.rows.length === 0 ? (
          <EmptyState
            eyebrow="Attendance"
            title="No attendance in this period"
            description="Scheduled or recorded working time will appear here once staff clock in."
          />
        ) : (
          <div className="data-table report-table attendance-report-table">
            <div className="table-row table-head">
              <span>Employee</span>
              <span>Department</span>
              <span>Scheduled</span>
              <span>Worked</span>
              <span>Break</span>
              <span>Overtime vs schedule</span>
            </div>
            {report.attendance.rows.map((row) => (
              <div className="table-row" key={row.employeeId}>
                <span className="primary-cell">{row.name}</span>
                <span data-label="Department">{row.department}</span>
                <span data-label="Scheduled">{formatDuration(row.scheduledMinutes)}</span>
                <span data-label="Worked">{formatDuration(row.workedMinutes)}</span>
                <span data-label="Break">{formatDuration(row.breakMinutes)}</span>
                <span data-label="Overtime vs schedule">{formatSignedDuration(row.overtimeMinutes)}</span>
              </div>
            ))}
          </div>
        )}
        <p className="section-help">
          &ldquo;Overtime&rdquo; means time worked beyond the duration scheduled in Bloom Ops. It is an
          operational variance, not a statutory, wage, or payroll determination.
        </p>
      </section>
    </div>
  );
}
