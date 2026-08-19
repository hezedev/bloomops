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

/** Each status drills into the area that actually owns that state. */
const APARTMENT_LINKS: Record<ApartmentStatus, string> = {
  vacant: "/apartments",
  occupied: "/apartments",
  cleaning_required: "/housekeeping",
  cleaning: "/housekeeping",
  inspection: "/housekeeping?status=review",
  ready: "/apartments",
  maintenance: "/maintenance?impact=out_of_service",
};

/** Reading order for the state strip: settled states first, then work in flight. */
const STRIP_ORDER: ApartmentStatus[] = [
  "occupied",
  "ready",
  "vacant",
  "cleaning_required",
  "cleaning",
  "inspection",
  "maintenance",
];

function greeting(hour: number): string {
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

/** Compact clock line, e.g. "08:53 · 3h 09m". Presentation only. */
function compactWorked(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes));
  return `${Math.floor(safe / 60)}h ${String(safe % 60).padStart(2, "0")}m`;
}

function MetricList({ items }: { items: Array<[string, number | string]> }) {
  return (
    <dl className="metric-list">
      {items.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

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
      <div className="page-shell dashboard-shell">
        <header className="page-header">
          <div>
            <p className="eyebrow">My day</p>
            <h1>Good to see you, {user.firstName || user.displayName}.</h1>
            <p>
              {mine.today} · {ROLE_LABELS[user.role]}
            </p>
          </div>
          <Link className="button button-secondary" href="/attendance">
            Open attendance
          </Link>
        </header>

        <section className="panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">My attendance</p>
              <h2>{stateLabel}</h2>
            </div>
          </div>
          <MetricList
            items={[
              [
                "Today's schedule",
                mine.schedule
                  ? `${businessTime(mine.schedule.starts_at, mine.timezone)} – ${businessTime(mine.schedule.ends_at, mine.timezone)}`
                  : "None",
              ],
              ["Worked today", formatDuration(mine.workedMinutes)],
              ["Break today", formatDuration(mine.breakMinutes)],
              ...(mine.clockedInAt
                ? ([["Clocked in", businessTime(mine.clockedInAt, mine.timezone)]] as Array<[string, string]>)
                : []),
            ]}
          />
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
            <ul className="record-list">
              {mine.myTasks.map((task) => (
                <li key={task.id}>
                  <Link
                    href={
                      task.area === "housekeeping"
                        ? `/housekeeping/${task.id}`
                        : task.area === "maintenance"
                          ? `/maintenance/${task.id}`
                          : `/tasks/${task.id}`
                    }
                  >
                    <span className="record-main">
                      <strong>{task.title}</strong>
                      <small>
                        {task.apartmentName ? `${task.apartmentName} · ` : ""}
                        {TASK_STATUS_LABELS[task.status]}
                      </small>
                    </span>
                    <span className="active-pill">{task.area}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    );
  }

  const board = await getManagementDashboard();
  const localHour = Number(
    new Intl.DateTimeFormat("en-GB", { timeZone: board.timezone, hour: "2-digit", hour12: false }).format(
      new Date(board.now),
    ),
  );
  const dateLine = new Intl.DateTimeFormat("en-GB", {
    timeZone: board.timezone,
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date(board.now));

  const quickActions = [
    { label: "Create task", href: "/tasks/new" },
    { label: "Create cleaning job", href: "/housekeeping/new" },
    { label: "Report maintenance issue", href: "/maintenance/new" },
    { label: "Create staff schedule", href: "/attendance/schedules" },
    { label: "Add apartment", href: "/apartments/new" },
    { label: "Add employee", href: "/staff/new" },
  ];

  const dueToday =
    board.todayView.tasksDue + board.todayView.housekeepingDue + board.todayView.maintenanceDue;

  return (
    <div className="page-shell dashboard-shell">
      <header className="page-header dashboard-header">
        <div>
          <p className="eyebrow">Management dashboard</p>
          <h1>
            {greeting(localHour)}, {user.firstName || user.displayName}.
          </h1>
          <p>
            {dateLine} · {board.attention.length} items need attention · {board.todayView.workingNow} working
            now
          </p>
        </div>
        <div className="header-actions">
          <Link className="button button-secondary" href="/attendance">
            Attendance
          </Link>
          <Link className="button button-secondary" href="/reports">
            Reports
          </Link>
        </div>
      </header>

      <section className="apartment-strip" aria-label="Apartment status summary">
        <div className="strip-total">
          <strong>{board.apartments.active}</strong>
          <span>Apartments</span>
        </div>
        <div className="strip-states">
          {STRIP_ORDER.map((status) => (
            <Link className="strip-state" href={APARTMENT_LINKS[status]} key={status}>
              <span className={`strip-dot status-edge-${status}`} aria-hidden="true" />
              <span className="strip-count">{board.apartments.byStatus[status]}</span>
              <span className="strip-label">{APARTMENT_STATUS_LABELS[status]}</span>
            </Link>
          ))}
        </div>
      </section>

      <div className="dashboard-columns">
        <div className="dashboard-primary">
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
                description="Overdue, unassigned, blocking, and exception conditions appear here."
              />
            ) : (
              <ul className="attention-list">
                {board.attention.map((item) => (
                  <li key={`${item.rule}-${item.recordId}`}>
                    <Link href={item.href}>
                      <span className={`attention-marker attention-${item.severity}`} aria-hidden="true" />
                      <span className="attention-body">
                        <span className="attention-title">
                          <strong>{item.title}</strong>
                          <span className="attention-rule">{ATTENTION_RULE_LABELS[item.rule]}</span>
                        </span>
                        <span className="attention-meta">
                          <span className="attention-domain">{item.domain}</span>
                          {item.context && <span>{item.context}</span>}
                          <span>{item.reason}</span>
                        </span>
                      </span>
                      {item.time && <span className="attention-time">{item.time}</span>}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="panel">
            <div className="panel-header">
              <div>
                <p className="eyebrow">Today</p>
                <h2>Today&apos;s operations</h2>
              </div>
              <span>{board.today}</span>
            </div>
            <MetricList
              items={[
                ["Work due today", dueToday],
                ["Completed today", board.todayView.completed],
                ["Scheduled staff", board.todayView.scheduledStaff],
                ["Working now", board.todayView.workingNow],
                ["Attendance exceptions", board.todayView.attendanceExceptions],
                ["Pending timesheets", board.attendance.pendingTimesheets],
              ]}
            />
            <p className="section-help">
              Bloom Ops has no reservation source, so guest arrivals, departures, and occupancy forecasts are
              deliberately not shown.
            </p>
          </section>
        </div>

        <aside className="dashboard-secondary">
          <section className="panel">
            <div className="panel-header">
              <div>
                <p className="eyebrow">Attendance</p>
                <h2>Working now</h2>
              </div>
              <Link href="/attendance">Board</Link>
            </div>
            {board.workingNow.length === 0 ? (
              <p className="section-empty">Nobody is clocked in right now.</p>
            ) : (
              <ul className="people-list">
                {board.workingNow.map((row) => (
                  <li key={row.employeeId}>
                    <span className="avatar" aria-hidden="true">
                      {row.name
                        .split(" ")
                        .map((part) => part.charAt(0))
                        .join("")
                        .slice(0, 2)
                        .toUpperCase()}
                    </span>
                    <span className="people-main">
                      <strong>{row.name}</strong>
                      <small>
                        {row.department} · {businessTime(row.clockedInAt, board.timezone)} ·{" "}
                        {compactWorked(row.workedMinutes)}
                      </small>
                    </span>
                    <span className={`active-pill clock-state-${row.state}`}>
                      {row.state === "on_break" ? "Break" : "Working"}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="panel">
            <div className="panel-header">
              <div>
                <p className="eyebrow">Housekeeping</p>
                <h2>{board.housekeeping.open} active jobs</h2>
              </div>
              <Link href="/housekeeping">Open housekeeping</Link>
            </div>
            <MetricList
              items={[
                ["Unassigned", board.housekeeping.unassigned],
                ["Cleaning", board.housekeeping.inProgress],
                ["Awaiting inspection", board.housekeeping.review],
                ["Rework", board.housekeeping.rework],
                ["Overdue", board.housekeeping.overdue],
                ["Completed today", board.housekeeping.completedToday],
              ]}
            />
          </section>

          <section className="panel">
            <div className="panel-header">
              <div>
                <p className="eyebrow">Maintenance</p>
                <h2>{board.maintenance.open} open issues</h2>
              </div>
              <Link href="/maintenance">Open maintenance</Link>
            </div>
            <MetricList
              items={[
                ["Critical", board.maintenance.critical],
                ["Out of service", board.maintenance.blocking],
                ["Unassigned", board.maintenance.unassigned],
                ["Awaiting verification", board.maintenance.review],
                ["Overdue", board.maintenance.overdue],
                ["Apartments in maintenance", board.maintenance.apartmentsInMaintenance],
              ]}
            />
          </section>

          <section className="panel">
            <div className="panel-header">
              <div>
                <p className="eyebrow">Tasks</p>
                <h2>{board.tasks.open} open</h2>
              </div>
              <Link href="/tasks">Manage tasks</Link>
            </div>
            <MetricList
              items={[
                ["Unassigned", board.tasks.unassigned],
                ["In progress", board.tasks.inProgress],
                ["Waiting review", board.tasks.review],
                ["Overdue", board.tasks.overdue],
                ["Urgent unassigned", board.tasks.urgentUnassigned],
                ["Completed today", board.tasks.completedToday],
              ]}
            />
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
        </aside>
      </div>
    </div>
  );
}
