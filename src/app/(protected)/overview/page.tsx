import type { Metadata } from "next";
import Link from "next/link";

import { EmptyState } from "@/components/empty-state";
import { requireActiveUser } from "@/lib/auth/dal";
import { getEmployeeOverview, getManagementDashboard } from "@/lib/data/dashboard";
import { businessTime, formatDuration } from "@/lib/domain/attendance";
import { canManageOperations } from "@/lib/domain/authorization";
import { ATTENTION_RULE_LABELS } from "@/lib/domain/dashboard";
import { APARTMENT_STATUS_LABELS, ROLE_LABELS, TASK_STATUS_LABELS } from "@/lib/domain/constants";
import type { ApartmentStatus } from "@/types/database";

export const metadata: Metadata = { title: "Overview" };
export const dynamic = "force-dynamic";

/** Each apartment status links into the apartment directory rather than a fake view. */
const APARTMENT_LINKS: Record<ApartmentStatus, string> = {
  vacant: "/apartments",
  occupied: "/apartments",
  cleaning_required: "/housekeeping",
  cleaning: "/housekeeping",
  inspection: "/housekeeping?status=review",
  ready: "/apartments",
  maintenance: "/maintenance?impact=out_of_service",
};

export default async function OverviewPage() {
  const user = await requireActiveUser();

  if (!canManageOperations(user.role)) {
    const mine = await getEmployeeOverview();
    const stateLabel =
      mine.attendanceState === "working"
        ? "Working now"
        : mine.attendanceState === "on_break"
          ? "On break"
          : "Not clocked in";

    return (
      <div className="page-shell">
        <header className="page-header overview-header">
          <div>
            <p className="eyebrow">My day</p>
            <h1>Good to see you, {user.firstName || user.displayName}.</h1>
            <p>Your current work and attendance for {mine.today}.</p>
          </div>
          <div className="identity-card">
            <span>Signed in as</span>
            <strong>{user.email}</strong>
            <small>{ROLE_LABELS[user.role]}</small>
          </div>
        </header>

        <section className="panel clock-console">
          <div className="panel-header">
            <div>
              <p className="eyebrow">My attendance</p>
              <h2>{stateLabel}</h2>
            </div>
            <Link className="button button-secondary" href="/attendance">
              Open attendance
            </Link>
          </div>
          <dl className="clock-facts">
            <div>
              <dt>Today&apos;s schedule</dt>
              <dd>
                {mine.schedule
                  ? `${businessTime(mine.schedule.starts_at, mine.timezone)} – ${businessTime(mine.schedule.ends_at, mine.timezone)}`
                  : "No scheduled period"}
              </dd>
            </div>
            <div>
              <dt>Worked today</dt>
              <dd>{formatDuration(mine.workedMinutes)}</dd>
            </div>
            <div>
              <dt>Break today</dt>
              <dd>{formatDuration(mine.breakMinutes)}</dd>
            </div>
            {mine.clockedInAt && (
              <div>
                <dt>Clocked in</dt>
                <dd>{businessTime(mine.clockedInAt, mine.timezone)}</dd>
              </div>
            )}
          </dl>
        </section>

        <section className="panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">Assigned to me</p>
              <h2>My active work</h2>
            </div>
            <span>{mine.myTasks.length}</span>
          </div>
          {!mine.hasEmployeeRecord ? (
            <EmptyState
              eyebrow="My work"
              title="No linked employee record"
              description="Ask an Owner/Admin to link your login to an employee record."
            />
          ) : mine.myTasks.length === 0 ? (
            <EmptyState
              eyebrow="My work"
              title="Nothing assigned right now"
              description="Assigned tasks, cleaning jobs, and maintenance work will appear here."
            />
          ) : (
            <ul className="attendance-history">
              {mine.myTasks.map((task) => (
                <li key={task.id}>
                  <div>
                    <strong>
                      <Link
                        href={
                          task.area === "housekeeping"
                            ? `/housekeeping/${task.id}`
                            : task.area === "maintenance"
                              ? `/maintenance/${task.id}`
                              : `/tasks/${task.id}`
                        }
                      >
                        {task.title}
                      </Link>
                    </strong>
                    <small>
                      {task.apartmentName ? `${task.apartmentName} · ` : ""}
                      {TASK_STATUS_LABELS[task.status]}
                    </small>
                  </div>
                  <span className="active-pill">{task.area}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    );
  }

  const board = await getManagementDashboard();
  const quickActions = [
    { label: "Create task", href: "/tasks/new" },
    { label: "Create cleaning job", href: "/housekeeping/new" },
    { label: "Report maintenance issue", href: "/maintenance/new" },
    { label: "Create staff schedule", href: "/attendance/schedules" },
    { label: "View attendance", href: "/attendance" },
    { label: "Add apartment", href: "/apartments/new" },
    { label: "Add employee", href: "/staff/new" },
  ];

  return (
    <div className="page-shell dashboard-shell">
      <header className="page-header overview-header">
        <div>
          <p className="eyebrow">Management dashboard</p>
          <h1>Good to see you, {user.firstName || user.displayName}.</h1>
          <p className="page-subtitle">
            Operational day {board.today} · {board.timezone}
          </p>
        </div>
        <div className="header-actions">
          <Link className="button button-secondary" href="/reports">
            Reports
          </Link>
          <Link className="button button-primary" href="/attendance">
            Attendance
          </Link>
        </div>
      </header>

      <section className="panel" aria-label="Needs attention">
        <div className="panel-header">
          <div>
            <p className="eyebrow">Act next</p>
            <h2>Needs attention</h2>
          </div>
          <span>{board.attention.length} open</span>
        </div>
        {board.attention.length === 0 ? (
          <EmptyState
            eyebrow="Needs attention"
            title="Nothing needs attention"
            description="Overdue, unassigned, blocking, and exception conditions will appear here."
          />
        ) : (
          <ul className="attention-list">
            {board.attention.slice(0, 12).map((item) => (
              <li className={`attention-${item.severity}`} key={`${item.rule}-${item.recordId}`}>
                <span className={`active-pill attention-pill-${item.severity}`}>
                  {ATTENTION_RULE_LABELS[item.rule]}
                </span>
                <div>
                  <strong>
                    <Link href={item.href}>{item.title}</Link>
                  </strong>
                  <small>
                    {item.context ? `${item.context} · ` : ""}
                    {item.reason}
                  </small>
                </div>
                <span className="attention-domain">{item.domain}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="stat-strip" aria-label="Today">
        <div>
          <span>Working now</span>
          <strong>{board.todayView.workingNow}</strong>
        </div>
        <div>
          <span>Scheduled today</span>
          <strong>{board.todayView.scheduledStaff}</strong>
        </div>
        <div>
          <span>Due today</span>
          <strong>
            {board.todayView.tasksDue + board.todayView.housekeepingDue + board.todayView.maintenanceDue}
          </strong>
        </div>
        <div>
          <span>Completed today</span>
          <strong>{board.todayView.completed}</strong>
        </div>
        <div>
          <span>Attendance exceptions</span>
          <strong>{board.todayView.attendanceExceptions}</strong>
        </div>
      </section>

      <div className="dashboard-grid">
        <section className="panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">Apartments</p>
              <h2>{board.apartments.active} active</h2>
            </div>
            <Link href="/apartments">View apartments</Link>
          </div>
          <div className="status-summary">
            {(Object.entries(board.apartments.byStatus) as Array<[ApartmentStatus, number]>).map(
              ([status, value]) => (
                <Link href={APARTMENT_LINKS[status]} key={status}>
                  <span className={`summary-dot status-${status}`} />
                  <span>{APARTMENT_STATUS_LABELS[status]}</span>
                  <strong>{value}</strong>
                </Link>
              ),
            )}
          </div>
        </section>

        <section className="panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">Tasks</p>
              <h2>{board.tasks.open} open</h2>
            </div>
            <Link href="/tasks">Manage tasks</Link>
          </div>
          <dl className="clock-facts">
            <div>
              <dt>Unassigned</dt>
              <dd>{board.tasks.unassigned}</dd>
            </div>
            <div>
              <dt>In progress</dt>
              <dd>{board.tasks.inProgress}</dd>
            </div>
            <div>
              <dt>Waiting review</dt>
              <dd>{board.tasks.review}</dd>
            </div>
            <div>
              <dt>Overdue</dt>
              <dd>{board.tasks.overdue}</dd>
            </div>
            <div>
              <dt>Urgent unassigned</dt>
              <dd>{board.tasks.urgentUnassigned}</dd>
            </div>
            <div>
              <dt>Completed today</dt>
              <dd>{board.tasks.completedToday}</dd>
            </div>
          </dl>
        </section>

        <section className="panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">Housekeeping</p>
              <h2>{board.housekeeping.open} active jobs</h2>
            </div>
            <Link href="/housekeeping">Open housekeeping</Link>
          </div>
          <dl className="clock-facts">
            <div>
              <dt>Unassigned</dt>
              <dd>{board.housekeeping.unassigned}</dd>
            </div>
            <div>
              <dt>Cleaning</dt>
              <dd>{board.housekeeping.inProgress}</dd>
            </div>
            <div>
              <dt>Awaiting inspection</dt>
              <dd>{board.housekeeping.review}</dd>
            </div>
            <div>
              <dt>Rework</dt>
              <dd>{board.housekeeping.rework}</dd>
            </div>
            <div>
              <dt>Overdue</dt>
              <dd>{board.housekeeping.overdue}</dd>
            </div>
            <div>
              <dt>Completed today</dt>
              <dd>{board.housekeeping.completedToday}</dd>
            </div>
          </dl>
        </section>

        <section className="panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">Maintenance</p>
              <h2>{board.maintenance.open} open issues</h2>
            </div>
            <Link href="/maintenance">Open maintenance</Link>
          </div>
          <dl className="clock-facts">
            <div>
              <dt>Critical</dt>
              <dd>{board.maintenance.critical}</dd>
            </div>
            <div>
              <dt>Out of service</dt>
              <dd>{board.maintenance.blocking}</dd>
            </div>
            <div>
              <dt>Unassigned</dt>
              <dd>{board.maintenance.unassigned}</dd>
            </div>
            <div>
              <dt>Awaiting verification</dt>
              <dd>{board.maintenance.review}</dd>
            </div>
            <div>
              <dt>Overdue</dt>
              <dd>{board.maintenance.overdue}</dd>
            </div>
            <div>
              <dt>Apartments in maintenance</dt>
              <dd>{board.maintenance.apartmentsInMaintenance}</dd>
            </div>
          </dl>
        </section>
      </div>

      <section className="panel">
        <div className="panel-header">
          <div>
            <p className="eyebrow">Attendance</p>
            <h2>Working now</h2>
          </div>
          <Link href="/attendance">Attendance board</Link>
        </div>
        {board.workingNow.length === 0 ? (
          <EmptyState
            eyebrow="Attendance"
            title="Nobody is clocked in"
            description="Staff currently working or on break will appear here."
          />
        ) : (
          <div className="data-table working-table">
            <div className="table-row table-head">
              <span>Employee</span>
              <span>Department</span>
              <span>State</span>
              <span>Clock-in</span>
              <span>Worked</span>
              <span>Break</span>
            </div>
            {board.workingNow.map((row) => (
              <div className="table-row" key={row.employeeId}>
                <span className="primary-cell">{row.name}</span>
                <span data-label="Department">{row.department}</span>
                <span data-label="State">
                  <span className={`active-pill clock-state-${row.state}`}>
                    {row.state === "on_break" ? "On break" : "Working now"}
                  </span>
                </span>
                <span data-label="Clock-in">{businessTime(row.clockedInAt, board.timezone)}</span>
                <span data-label="Worked">{formatDuration(row.workedMinutes)}</span>
                <span data-label="Break">{formatDuration(row.breakMinutes)}</span>
              </div>
            ))}
          </div>
        )}
        <p className="section-help">
          Bloom Ops has no reservation source, so guest arrivals, departures, and occupancy forecasts are
          deliberately not shown.
        </p>
      </section>

      <section className="panel">
        <div className="panel-header">
          <div>
            <p className="eyebrow">Shortcuts</p>
            <h2>Quick actions</h2>
          </div>
        </div>
        <div className="quick-actions">
          {quickActions.map((action) => (
            <Link className="button button-secondary" href={action.href} key={action.href}>
              {action.label}
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
