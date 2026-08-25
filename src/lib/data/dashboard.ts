import "server-only";

import { requireActiveUser, requireManager } from "@/lib/auth/dal";
import { getAttendanceBoard, getAttendancePolicy, getMyAttendance } from "@/lib/data/attendance";
import { getApartmentCounts } from "@/lib/data/apartments";
import {
  addDays,
  breakMinutes as breakMinutesOf,
  businessDate,
  businessTime,
  scheduledMinutes,
  workedMinutes,
} from "@/lib/domain/attendance";
import {
  attendanceAttentionRule,
  buildAttentionList,
  housekeepingAttentionRule,
  maintenanceAttentionRule,
  periodInstants,
  taskAttentionRule,
  withinPeriod,
  type AttentionCandidate,
  type AttentionItem,
  type ReportPeriod,
} from "@/lib/domain/dashboard";
import { isTaskDueToday, isTaskOverdue } from "@/lib/domain/task-lifecycle";
import { createClient } from "@/lib/supabase/server";
import type {
  Apartment,
  ApartmentStatus,
  AttendanceBreak,
  AttendanceSession,
  Employee,
  HousekeepingJob,
  MaintenanceCategory,
  MaintenanceIssue,
  MaintenanceSeverity,
  Task,
  TaskStatus,
  Timesheet,
  WorkSchedule,
} from "@/types/database";

/**
 * Narrow task projection. The dashboard never loads task children (checklist,
 * comments, attachments, activity); those belong to task detail screens.
 */
type TaskRow = Pick<
  Task,
  | "id"
  | "title"
  | "status"
  | "priority"
  | "due_at"
  | "assigned_employee_id"
  | "apartment_id"
  | "task_type"
  | "created_at"
  | "started_at"
  | "submitted_at"
  | "completed_at"
>;

const TASK_COLUMNS =
  "id, title, status, priority, due_at, assigned_employee_id, apartment_id, task_type, created_at, started_at, submitted_at, completed_at";

const CLOSED: readonly TaskStatus[] = ["completed", "cancelled"];
const isOpen = (status: TaskStatus) => !CLOSED.includes(status);

export type OperationsSnapshot = {
  tasks: TaskRow[];
  housekeeping: Array<Pick<HousekeepingJob, "id" | "task_id" | "apartment_id" | "cleaning_type" | "inspected_at">>;
  maintenance: Array<
    Pick<MaintenanceIssue, "id" | "task_id" | "apartment_id" | "category" | "severity" | "operational_impact" | "reported_at" | "location_description">
  >;
  apartments: Array<Pick<Apartment, "id" | "name" | "status" | "is_active">>;
};

/**
 * One pass over the operational tables. Every query is server-side, RLS-scoped, and
 * selects only the columns the dashboard renders — no per-record detail fetches.
 */
async function loadOperationsSnapshot(includeArchived = false): Promise<OperationsSnapshot> {
  const supabase = await createClient();
  let taskQuery = supabase.from("tasks").select(TASK_COLUMNS);
  if (!includeArchived) taskQuery = taskQuery.eq("is_archived", false);

  const [tasks, housekeeping, maintenance, apartments] = await Promise.all([
    taskQuery,
    supabase.from("housekeeping_jobs").select("id, task_id, apartment_id, cleaning_type, inspected_at"),
    supabase
      .from("maintenance_issues")
      .select("id, task_id, apartment_id, category, severity, operational_impact, reported_at, location_description"),
    supabase.from("apartments").select("id, name, status, is_active"),
  ]);

  if (tasks.error || housekeeping.error || maintenance.error || apartments.error) {
    throw new Error("Operational data could not be loaded.");
  }

  return {
    tasks: (tasks.data ?? []) as TaskRow[],
    housekeeping: (housekeeping.data ?? []) as OperationsSnapshot["housekeeping"],
    maintenance: (maintenance.data ?? []) as OperationsSnapshot["maintenance"],
    apartments: (apartments.data ?? []) as OperationsSnapshot["apartments"],
  };
}

/** Classifies each task by the workflow that owns it, so no task is counted twice. */
function classify(snapshot: OperationsSnapshot) {
  const housekeepingByTask = new Map(snapshot.housekeeping.map((job) => [job.task_id, job]));
  const maintenanceByTask = new Map(snapshot.maintenance.map((issue) => [issue.task_id, issue]));
  const apartmentById = new Map(snapshot.apartments.map((apartment) => [apartment.id, apartment]));

  const generic: TaskRow[] = [];
  const housekeeping: TaskRow[] = [];
  const maintenance: TaskRow[] = [];
  for (const task of snapshot.tasks) {
    if (housekeepingByTask.has(task.id)) housekeeping.push(task);
    else if (maintenanceByTask.has(task.id)) maintenance.push(task);
    else generic.push(task);
  }
  return { generic, housekeeping, maintenance, housekeepingByTask, maintenanceByTask, apartmentById };
}

export type DomainCounts = {
  open: number;
  unassigned: number;
  inProgress: number;
  review: number;
  overdue: number;
  dueToday: number;
  completedToday: number;
};

function countTasks(tasks: TaskRow[], now: Date, today: string, timeZone: string): DomainCounts {
  return {
    open: tasks.filter((task) => isOpen(task.status)).length,
    unassigned: tasks.filter((task) => isOpen(task.status) && !task.assigned_employee_id).length,
    inProgress: tasks.filter((task) => task.status === "in_progress").length,
    review: tasks.filter((task) => task.status === "review").length,
    overdue: tasks.filter((task) => isTaskOverdue(task.due_at, task.status, now)).length,
    dueToday: tasks.filter((task) => isTaskDueToday(task.due_at, task.status, now)).length,
    completedToday: tasks.filter(
      (task) => task.completed_at !== null && businessDate(task.completed_at, timeZone) === today,
    ).length,
  };
}

export type ManagementDashboard = {
  now: string;
  today: string;
  timezone: string;
  apartments: { total: number; active: number; byStatus: Record<ApartmentStatus, number> };
  tasks: DomainCounts & { urgentUnassigned: number };
  housekeeping: DomainCounts & { rework: number };
  maintenance: DomainCounts & { critical: number; blocking: number; apartmentsInMaintenance: number };
  attendance: {
    working: number;
    onBreak: number;
    notClockedIn: number;
    exceptions: number;
    pendingTimesheets: number;
    scheduledToday: number;
  };
  workingNow: Array<{
    employeeId: string;
    name: string;
    department: string;
    state: "working" | "on_break";
    clockedInAt: string;
    workedMinutes: number;
    breakMinutes: number;
  }>;
  todayView: {
    tasksDue: number;
    housekeepingDue: number;
    maintenanceDue: number;
    scheduledStaff: number;
    workingNow: number;
    attendanceExceptions: number;
    completed: number;
  };
  recentTasks: Array<{
    id: string;
    title: string;
    status: TaskStatus;
    priority: Task["priority"];
    taskType: string;
    apartmentName: string | null;
    dueAt: string | null;
  }>;
  attention: AttentionItem[];
};

/** Management dashboard. Requires an Owner/Admin or Manager. */
export async function getManagementDashboard(): Promise<ManagementDashboard> {
  await requireManager();
  const policy = await getAttendancePolicy();
  const now = new Date();
  const nowIso = now.toISOString();
  const today = businessDate(nowIso, policy.timezone);

  const [snapshot, apartmentCounts, board] = await Promise.all([
    loadOperationsSnapshot(),
    getApartmentCounts(),
    getAttendanceBoard(today),
  ]);
  const grouped = classify(snapshot);

  const taskCounts = countTasks(grouped.generic, now, today, policy.timezone);
  const housekeepingCounts = countTasks(grouped.housekeeping, now, today, policy.timezone);
  const maintenanceCounts = countTasks(grouped.maintenance, now, today, policy.timezone);

  const openMaintenance = grouped.maintenance.filter((task) => isOpen(task.status));
  const maintenanceMeta = (task: TaskRow) => grouped.maintenanceByTask.get(task.id)!;
  const blockingIssues = openMaintenance.filter(
    (task) => maintenanceMeta(task).operational_impact === "out_of_service",
  );
  const recentTasks = grouped.generic
    .filter((task) => isOpen(task.status))
    .sort((left, right) => right.created_at.localeCompare(left.created_at))
    .slice(0, 6)
    .map((task) => ({
      id: task.id,
      title: task.title,
      status: task.status,
      priority: task.priority,
      taskType: task.task_type,
      apartmentName: task.apartment_id ? (grouped.apartmentById.get(task.apartment_id)?.name ?? null) : null,
      dueAt: task.due_at,
    }));

  const candidates: AttentionCandidate[] = [];
  const apartmentName = (id: string | null) =>
    id ? (grouped.apartmentById.get(id)?.name ?? null) : null;
  /** Short due-time label from the record's own due date; null when it has none. */
  const dueLabel = (task: TaskRow) => {
    if (!task.due_at) return null;
    return isTaskOverdue(task.due_at, task.status, now)
      ? `Overdue · was due ${businessTime(task.due_at, policy.timezone)}`
      : `Due ${businessTime(task.due_at, policy.timezone)}`;
  };

  for (const task of grouped.maintenance) {
    const issue = maintenanceMeta(task);
    const rule = maintenanceAttentionRule({
      severity: issue.severity,
      blocking: issue.operational_impact === "out_of_service",
      status: task.status,
      assigned: Boolean(task.assigned_employee_id),
      overdue: isTaskOverdue(task.due_at, task.status, now),
    });
    if (!rule) continue;
    candidates.push({
      recordId: task.id,
      rule,
      title: task.title,
      context: apartmentName(task.apartment_id) ?? issue.location_description,
      reason: `${issue.severity} severity · ${issue.operational_impact.replace(/_/g, " ")}`,
      time: dueLabel(task),
      href: `/maintenance/${task.id}`,
    });
  }

  for (const task of grouped.housekeeping) {
    const rule = housekeepingAttentionRule({
      status: task.status,
      assigned: Boolean(task.assigned_employee_id),
      overdue: isTaskOverdue(task.due_at, task.status, now),
    });
    if (!rule) continue;
    candidates.push({
      recordId: task.id,
      rule,
      title: task.title,
      context: apartmentName(task.apartment_id),
      reason: grouped.housekeepingByTask.get(task.id)?.cleaning_type.replace(/_/g, " ") ?? "cleaning",
      time: dueLabel(task),
      href: `/housekeeping/${task.id}`,
    });
  }

  for (const task of grouped.generic) {
    const rule = taskAttentionRule({
      status: task.status,
      priority: task.priority,
      assigned: Boolean(task.assigned_employee_id),
      overdue: isTaskOverdue(task.due_at, task.status, now),
    });
    if (!rule) continue;
    candidates.push({
      recordId: task.id,
      rule,
      title: task.title,
      context: apartmentName(task.apartment_id),
      reason: `${task.priority} priority · ${task.task_type}`,
      time: dueLabel(task),
      href: `/tasks/${task.id}`,
    });
  }

  for (const row of board.rows) {
    const rule = attendanceAttentionRule(row.exceptions);
    if (!rule) continue;
    candidates.push({
      recordId: row.session ? row.session.id : `employee-${row.employee.id}`,
      rule,
      title: `${row.employee.first_name} ${row.employee.last_name}`,
      context: row.employee.department,
      reason: row.exceptions.join(", ").replace(/_/g, " "),
      time: row.session ? `Clocked in ${businessTime(row.session.clocked_in_at, policy.timezone)}` : null,
      href: row.session ? `/attendance/sessions/${row.session.id}` : "/attendance",
    });
  }

  for (const sheet of board.pendingTimesheets) {
    candidates.push({
      recordId: sheet.id,
      rule: "timesheet_pending",
      title: sheet.employeeName,
      context: `Week of ${sheet.period_start}`,
      reason: "Submitted and awaiting management approval",
      time: null,
      href: `/attendance/timesheets?employee=${sheet.employee_id}&period=${sheet.period_start}`,
    });
  }

  const workingNow = board.rows
    .filter((row) => row.state === "working" || row.state === "on_break")
    .map((row) => ({
      employeeId: row.employee.id,
      name: `${row.employee.first_name} ${row.employee.last_name}`,
      department: row.employee.department,
      state: row.state as "working" | "on_break",
      clockedInAt: row.session!.clocked_in_at,
      workedMinutes: row.workedMinutes,
      breakMinutes: row.breakMinutes,
    }))
    .sort((left, right) => left.name.localeCompare(right.name));

  return {
    now: nowIso,
    today,
    timezone: policy.timezone,
    apartments: apartmentCounts,
    tasks: {
      ...taskCounts,
      urgentUnassigned: grouped.generic.filter(
        (task) => isOpen(task.status) && task.priority === "urgent" && !task.assigned_employee_id,
      ).length,
    },
    housekeeping: {
      ...housekeepingCounts,
      rework: grouped.housekeeping.filter((task) => task.status === "rejected").length,
    },
    maintenance: {
      ...maintenanceCounts,
      critical: openMaintenance.filter((task) => maintenanceMeta(task).severity === "critical").length,
      blocking: blockingIssues.length,
      apartmentsInMaintenance: snapshot.apartments.filter(
        (apartment) => apartment.is_active && apartment.status === "maintenance",
      ).length,
    },
    attendance: {
      working: board.rows.filter((row) => row.state === "working").length,
      onBreak: board.rows.filter((row) => row.state === "on_break").length,
      notClockedIn: board.rows.filter((row) => row.state === "not_clocked_in").length,
      exceptions: board.rows.filter((row) => row.exceptions.length > 0).length,
      pendingTimesheets: board.pendingTimesheets.length,
      scheduledToday: board.rows.filter((row) => row.schedule !== null).length,
    },
    workingNow,
    todayView: {
      tasksDue: taskCounts.dueToday,
      housekeepingDue: housekeepingCounts.dueToday,
      maintenanceDue: maintenanceCounts.dueToday,
      scheduledStaff: board.rows.filter((row) => row.schedule !== null).length,
      workingNow: workingNow.length,
      attendanceExceptions: board.rows.filter((row) => row.exceptions.length > 0).length,
      completed:
        taskCounts.completedToday + housekeepingCounts.completedToday + maintenanceCounts.completedToday,
    },
    recentTasks,
    attention: buildAttentionList(candidates),
  };
}

export type EmployeeOverview = {
  today: string;
  timezone: string;
  attendanceState: "working" | "on_break" | "off";
  clockedInAt: string | null;
  workedMinutes: number;
  breakMinutes: number;
  schedule: WorkSchedule | null;
  myTasks: Array<TaskRow & { area: "task" | "housekeeping" | "maintenance"; apartmentName: string | null }>;
  hasEmployeeRecord: boolean;
};

/** Concise personal summary for Housekeeping and Maintenance staff. */
export async function getEmployeeOverview(): Promise<EmployeeOverview> {
  await requireActiveUser();
  const mine = await getMyAttendance();

  if (!mine.employee) {
    return {
      today: mine.day,
      timezone: mine.policy.timezone,
      attendanceState: "off",
      clockedInAt: null,
      workedMinutes: 0,
      breakMinutes: 0,
      schedule: null,
      myTasks: [],
      hasEmployeeRecord: false,
    };
  }

  const supabase = await createClient();
  const { data: taskRows } = await supabase
    .from("tasks")
    .select(TASK_COLUMNS)
    .eq("is_archived", false)
    .eq("assigned_employee_id", mine.employee.id)
    .not("status", "in", "(completed,cancelled)")
    .order("due_at", { ascending: true, nullsFirst: false })
    .limit(12);

  const tasks = (taskRows ?? []) as TaskRow[];
  const ids = tasks.map((task) => task.id);
  const [housekeeping, maintenance, apartments] = await Promise.all([
    ids.length
      ? supabase.from("housekeeping_jobs").select("task_id").in("task_id", ids)
      : { data: [] },
    ids.length ? supabase.from("maintenance_issues").select("task_id").in("task_id", ids) : { data: [] },
    supabase.from("apartments").select("id, name"),
  ]);

  const housekeepingIds = new Set(((housekeeping.data ?? []) as Array<{ task_id: string }>).map((row) => row.task_id));
  const maintenanceIds = new Set(((maintenance.data ?? []) as Array<{ task_id: string }>).map((row) => row.task_id));
  const apartmentNames = new Map(
    ((apartments.data ?? []) as Array<Pick<Apartment, "id" | "name">>).map((row) => [row.id, row.name]),
  );

  return {
    today: mine.day,
    timezone: mine.policy.timezone,
    attendanceState: mine.session ? (mine.session.status === "on_break" ? "on_break" : "working") : "off",
    clockedInAt: mine.session?.clocked_in_at ?? null,
    workedMinutes: mine.worked,
    breakMinutes: mine.breaks,
    schedule: mine.schedule,
    myTasks: tasks.map((task) => ({
      ...task,
      area: housekeepingIds.has(task.id) ? "housekeeping" : maintenanceIds.has(task.id) ? "maintenance" : "task",
      apartmentName: task.apartment_id ? (apartmentNames.get(task.apartment_id) ?? null) : null,
    })),
    hasEmployeeRecord: true,
  };
}

export type OperationsReport = {
  period: ReportPeriod;
  timezone: string;
  apartments: { active: number; byStatus: Record<ApartmentStatus, number> };
  tasks: {
    created: number;
    completed: number;
    overdueOpen: number;
    byStatus: Record<TaskStatus, number>;
    byType: Array<{ type: string; created: number; completed: number }>;
  };
  housekeeping: {
    created: number;
    completed: number;
    awaitingInspection: number;
    rejected: number;
    averageCleaningMinutes: number | null;
    averageInspectionMinutes: number | null;
  };
  maintenance: {
    reported: number;
    closed: number;
    blockingNow: number;
    byCategory: Array<{ category: MaintenanceCategory; count: number }>;
    bySeverity: Array<{ severity: MaintenanceSeverity; count: number }>;
    averageResolutionMinutes: number | null;
  };
  attendance: {
    scheduledMinutes: number;
    workedMinutes: number;
    breakMinutes: number;
    overtimeMinutes: number;
    exceptions: number;
    approvedWeeks: number;
    pendingWeeks: number;
    rows: Array<{
      employeeId: string;
      name: string;
      department: string;
      scheduledMinutes: number;
      workedMinutes: number;
      breakMinutes: number;
      overtimeMinutes: number;
    }>;
  };
};

function averageMinutes(values: number[]): number | null {
  if (values.length === 0) return null;
  return Math.round(values.reduce((total, value) => total + value, 0) / values.length);
}

function minutesBetweenInstants(from: string, to: string): number {
  return Math.max(0, Math.round((Date.parse(to) - Date.parse(from)) / 60_000));
}

/**
 * Period report. Counts of work created/completed come from immutable lifecycle
 * timestamps; apartment state and "blocking now" are deliberately current state,
 * because Bloom Ops stores no apartment-state history.
 */
export async function getOperationsReport(period: ReportPeriod): Promise<OperationsReport> {
  await requireManager();
  const policy = await getAttendancePolicy();
  const bounds = periodInstants(period, policy.timezone);

  const supabase = await createClient();
  const [snapshot, apartmentCounts, employeesResult, schedulesResult, sessionsResult, timesheetsResult] =
    await Promise.all([
      loadOperationsSnapshot(true),
      getApartmentCounts(),
      supabase.from("employees").select("*").eq("is_active", true).order("last_name"),
      supabase
        .from("work_schedules")
        .select("*")
        .eq("status", "scheduled")
        .gte("work_date", period.start)
        .lte("work_date", period.end),
      supabase
        .from("attendance_sessions")
        .select("*")
        .gte("work_date", period.start)
        .lte("work_date", period.end),
      supabase
        .from("timesheets")
        .select("*")
        .gte("period_start", addDays(period.start, -6))
        .lte("period_start", period.end),
    ]);

  const grouped = classify(snapshot);
  const inPeriod = (instant: string | null) =>
    instant !== null && instant >= bounds.from && instant < bounds.to;

  const byStatus = {
    todo: 0,
    in_progress: 0,
    review: 0,
    completed: 0,
    rejected: 0,
    cancelled: 0,
  } as Record<TaskStatus, number>;
  for (const task of grouped.generic) byStatus[task.status] += 1;

  const typeTotals = new Map<string, { created: number; completed: number }>();
  for (const task of grouped.generic) {
    const entry = typeTotals.get(task.task_type) ?? { created: 0, completed: 0 };
    if (inPeriod(task.created_at)) entry.created += 1;
    if (inPeriod(task.completed_at)) entry.completed += 1;
    typeTotals.set(task.task_type, entry);
  }

  const cleaningDurations: number[] = [];
  const inspectionDurations: number[] = [];
  for (const task of grouped.housekeeping) {
    if (!inPeriod(task.completed_at)) continue;
    if (task.started_at && task.submitted_at) {
      cleaningDurations.push(minutesBetweenInstants(task.started_at, task.submitted_at));
    }
    if (task.submitted_at && task.completed_at) {
      inspectionDurations.push(minutesBetweenInstants(task.submitted_at, task.completed_at));
    }
  }

  const resolutionDurations: number[] = [];
  for (const task of grouped.maintenance) {
    if (inPeriod(task.completed_at) && task.completed_at) {
      resolutionDurations.push(minutesBetweenInstants(task.created_at, task.completed_at));
    }
  }

  const categoryTotals = new Map<MaintenanceCategory, number>();
  const severityTotals = new Map<MaintenanceSeverity, number>();
  for (const task of grouped.maintenance) {
    const issue = grouped.maintenanceByTask.get(task.id)!;
    if (!withinPeriod(issue.reported_at, period, policy.timezone)) continue;
    categoryTotals.set(issue.category, (categoryTotals.get(issue.category) ?? 0) + 1);
    severityTotals.set(issue.severity, (severityTotals.get(issue.severity) ?? 0) + 1);
  }

  const employees = (employeesResult.data ?? []) as Employee[];
  const schedules = (schedulesResult.data ?? []) as WorkSchedule[];
  const sessions = (sessionsResult.data ?? []) as AttendanceSession[];
  const sessionIds = sessions.map((session) => session.id);
  const { data: breakRows } = sessionIds.length
    ? await supabase.from("attendance_breaks").select("*").in("session_id", sessionIds)
    : { data: [] };
  const breaksBySession = new Map<string, AttendanceBreak[]>();
  for (const entry of (breakRows ?? []) as AttendanceBreak[]) {
    breaksBySession.set(entry.session_id, [...(breaksBySession.get(entry.session_id) ?? []), entry]);
  }

  const nowIso = new Date().toISOString();
  const attendanceRows = employees.map((employee) => {
    const ownSchedules = schedules.filter((schedule) => schedule.employee_id === employee.id);
    const ownSessions = sessions.filter((session) => session.employee_id === employee.id);
    const scheduled = ownSchedules.reduce(
      (total, schedule) =>
        total +
        (scheduledMinutes({
          startsAt: schedule.starts_at,
          endsAt: schedule.ends_at,
          unpaidBreakMinutes: schedule.unpaid_break_minutes,
        }) ?? 0),
      0,
    );
    const worked = ownSessions.reduce((total, session) => {
      const breaks = (breaksBySession.get(session.id) ?? []).map((entry) => ({
        startedAt: entry.started_at,
        endedAt: entry.ended_at,
      }));
      return (
        total +
        workedMinutes(
          {
            clockedInAt: session.clocked_in_at,
            clockedOutAt: session.clocked_out_at,
            status: session.status,
            breaks,
          },
          nowIso,
        )
      );
    }, 0);
    const breaks = ownSessions.reduce(
      (total, session) =>
        total +
        breakMinutesOf(
          (breaksBySession.get(session.id) ?? []).map((entry) => ({
            startedAt: entry.started_at,
            endedAt: entry.ended_at,
          })),
          nowIso,
        ),
      0,
    );
    return {
      employeeId: employee.id,
      name: `${employee.first_name} ${employee.last_name}`,
      department: employee.department as string,
      scheduledMinutes: scheduled,
      workedMinutes: worked,
      breakMinutes: breaks,
      overtimeMinutes: scheduled === 0 ? 0 : Math.max(0, worked - scheduled),
    };
  });

  const timesheets = ((timesheetsResult.data ?? []) as Timesheet[]).filter(
    (sheet) => sheet.period_start <= period.end && addDays(sheet.period_start, 6) >= period.start,
  );

  const openSessionExceptions = sessions.filter(
    (session) =>
      session.status !== "closed" ||
      (breaksBySession.get(session.id) ?? []).some((entry) => entry.ended_at === null),
  ).length;

  return {
    period,
    timezone: policy.timezone,
    apartments: { active: apartmentCounts.active, byStatus: apartmentCounts.byStatus },
    tasks: {
      created: grouped.generic.filter((task) => inPeriod(task.created_at)).length,
      completed: grouped.generic.filter((task) => inPeriod(task.completed_at)).length,
      overdueOpen: grouped.generic.filter((task) => isTaskOverdue(task.due_at, task.status)).length,
      byStatus,
      byType: [...typeTotals.entries()]
        .map(([type, totals]) => ({ type, ...totals }))
        .filter((row) => row.created > 0 || row.completed > 0)
        .sort((left, right) => right.created - left.created || left.type.localeCompare(right.type)),
    },
    housekeeping: {
      created: grouped.housekeeping.filter((task) => inPeriod(task.created_at)).length,
      completed: grouped.housekeeping.filter((task) => inPeriod(task.completed_at)).length,
      awaitingInspection: grouped.housekeeping.filter((task) => task.status === "review").length,
      rejected: grouped.housekeeping.filter((task) => task.status === "rejected").length,
      averageCleaningMinutes: averageMinutes(cleaningDurations),
      averageInspectionMinutes: averageMinutes(inspectionDurations),
    },
    maintenance: {
      reported: grouped.maintenance.filter((task) => {
        const issue = grouped.maintenanceByTask.get(task.id)!;
        return withinPeriod(issue.reported_at, period, policy.timezone);
      }).length,
      closed: grouped.maintenance.filter((task) => inPeriod(task.completed_at)).length,
      blockingNow: grouped.maintenance.filter(
        (task) =>
          isOpen(task.status) &&
          grouped.maintenanceByTask.get(task.id)!.operational_impact === "out_of_service",
      ).length,
      byCategory: [...categoryTotals.entries()]
        .map(([category, count]) => ({ category, count }))
        .sort((left, right) => right.count - left.count || left.category.localeCompare(right.category)),
      bySeverity: [...severityTotals.entries()]
        .map(([severity, count]) => ({ severity, count }))
        .sort((left, right) => right.count - left.count || left.severity.localeCompare(right.severity)),
      averageResolutionMinutes: averageMinutes(resolutionDurations),
    },
    attendance: {
      scheduledMinutes: attendanceRows.reduce((total, row) => total + row.scheduledMinutes, 0),
      workedMinutes: attendanceRows.reduce((total, row) => total + row.workedMinutes, 0),
      breakMinutes: attendanceRows.reduce((total, row) => total + row.breakMinutes, 0),
      overtimeMinutes: attendanceRows.reduce((total, row) => total + row.overtimeMinutes, 0),
      exceptions: openSessionExceptions,
      approvedWeeks: timesheets.filter((sheet) => sheet.status === "approved").length,
      pendingWeeks: timesheets.filter((sheet) => sheet.status !== "approved").length,
      rows: attendanceRows.filter((row) => row.scheduledMinutes > 0 || row.workedMinutes > 0),
    },
  };
}
