import "server-only";

import { requireActiveUser } from "@/lib/auth/dal";
import { canManageOperations } from "@/lib/domain/authorization";
import {
  DEFAULT_GRACE_POLICY,
  addDays,
  breakMinutes,
  businessDate,
  detectSessionExceptions,
  earlyDepartureMinutes,
  isMissingClockIn,
  lateArrivalMinutes,
  overtimeMinutes,
  scheduledMinutes,
  summarisePeriod,
  weekStart,
  workedMinutes,
  type DayRow,
  type GracePolicy,
  type PeriodTotals,
  type ScheduleInput,
  type SessionInput,
} from "@/lib/domain/attendance";
import { createClient } from "@/lib/supabase/server";
import type {
  AttendanceBreak,
  AttendanceEvent,
  AttendanceExceptionCode,
  AttendanceSession,
  AttendanceSettings,
  Employee,
  Profile,
  Timesheet,
  WorkSchedule,
} from "@/types/database";

export type SessionWithBreaks = AttendanceSession & { breaks: AttendanceBreak[] };

export type EmployeeAttendanceRow = {
  employee: Employee;
  schedule: WorkSchedule | null;
  session: SessionWithBreaks | null;
  workedMinutes: number;
  breakMinutes: number;
  scheduledMinutes: number | null;
  lateMinutes: number | null;
  earlyDepartureMinutes: number | null;
  exceptions: AttendanceExceptionCode[];
  state: "working" | "on_break" | "not_clocked_in" | "finished";
};

export type AttendanceBoard = {
  now: string;
  businessDay: string;
  policy: GracePolicy & { timezone: string };
  rows: EmployeeAttendanceRow[];
  pendingTimesheets: Array<Timesheet & { employeeName: string }>;
};

export type TimesheetPeriod = {
  employee: Employee;
  periodStart: string;
  periodEnd: string;
  timesheet: Timesheet | null;
  days: DayRow[];
  totals: PeriodTotals;
  sessions: SessionWithBreaks[];
};

function toSessionInput(session: SessionWithBreaks): SessionInput {
  return {
    clockedInAt: session.clocked_in_at,
    clockedOutAt: session.clocked_out_at,
    status: session.status,
    breaks: session.breaks.map((entry) => ({ startedAt: entry.started_at, endedAt: entry.ended_at })),
  };
}

function toScheduleInput(schedule: WorkSchedule | null): ScheduleInput | null {
  if (!schedule) return null;
  return {
    startsAt: schedule.starts_at,
    endsAt: schedule.ends_at,
    unpaidBreakMinutes: schedule.unpaid_break_minutes,
  };
}

export async function getAttendancePolicy(): Promise<GracePolicy & { timezone: string }> {
  const supabase = await createClient();
  const { data } = await supabase.from("attendance_settings").select("*").maybeSingle();
  const settings = data as AttendanceSettings | null;
  return {
    timezone: settings?.timezone ?? "Europe/Vienna",
    lateGraceMinutes: settings?.late_grace_minutes ?? DEFAULT_GRACE_POLICY.lateGraceMinutes,
    earlyDepartureGraceMinutes:
      settings?.early_departure_grace_minutes ?? DEFAULT_GRACE_POLICY.earlyDepartureGraceMinutes,
  };
}

export async function getLinkedEmployee(): Promise<Employee | null> {
  const user = await requireActiveUser();
  const supabase = await createClient();
  const { data } = await supabase
    .from("employees")
    .select("*")
    .eq("profile_id", user.id)
    .eq("is_active", true)
    .maybeSingle();
  return (data as Employee | null) ?? null;
}

async function loadSessions(
  employeeIds: string[],
  fromDate: string,
  toDate: string,
): Promise<Map<string, SessionWithBreaks[]>> {
  const supabase = await createClient();
  const grouped = new Map<string, SessionWithBreaks[]>();
  if (employeeIds.length === 0) return grouped;

  const { data: sessions } = await supabase
    .from("attendance_sessions")
    .select("*")
    .in("employee_id", employeeIds)
    .gte("work_date", fromDate)
    .lte("work_date", toDate)
    .order("clocked_in_at", { ascending: false });

  const rows = (sessions ?? []) as AttendanceSession[];
  const ids = rows.map((row) => row.id);
  const { data: breaks } = ids.length
    ? await supabase.from("attendance_breaks").select("*").in("session_id", ids).order("started_at")
    : { data: [] };

  const bySession = new Map<string, AttendanceBreak[]>();
  for (const entry of (breaks ?? []) as AttendanceBreak[]) {
    bySession.set(entry.session_id, [...(bySession.get(entry.session_id) ?? []), entry]);
  }
  for (const row of rows) {
    const withBreaks: SessionWithBreaks = { ...row, breaks: bySession.get(row.id) ?? [] };
    grouped.set(row.employee_id, [...(grouped.get(row.employee_id) ?? []), withBreaks]);
  }
  return grouped;
}

/** Employee-facing view of their own current attendance state. */
export async function getMyAttendance() {
  const employee = await getLinkedEmployee();
  const policy = await getAttendancePolicy();
  const now = new Date().toISOString();
  const day = businessDate(now, policy.timezone);
  if (!employee) {
    return { employee: null, policy, now, day, session: null, schedule: null, recent: [], worked: 0, breaks: 0 };
  }

  const supabase = await createClient();
  const [openSession, scheduleResult, recentResult] = await Promise.all([
    supabase
      .from("attendance_sessions")
      .select("*")
      .eq("employee_id", employee.id)
      .in("status", ["open", "on_break"])
      .maybeSingle(),
    supabase
      .from("work_schedules")
      .select("*")
      .eq("employee_id", employee.id)
      .eq("work_date", day)
      .eq("status", "scheduled")
      .maybeSingle(),
    supabase
      .from("attendance_sessions")
      .select("*")
      .eq("employee_id", employee.id)
      .order("clocked_in_at", { ascending: false })
      .limit(8),
  ]);

  const recentRows = (recentResult.data ?? []) as AttendanceSession[];
  const ids = recentRows.map((row) => row.id);
  const { data: breaks } = ids.length
    ? await supabase.from("attendance_breaks").select("*").in("session_id", ids).order("started_at")
    : { data: [] };
  const bySession = new Map<string, AttendanceBreak[]>();
  for (const entry of (breaks ?? []) as AttendanceBreak[]) {
    bySession.set(entry.session_id, [...(bySession.get(entry.session_id) ?? []), entry]);
  }

  const recent: SessionWithBreaks[] = recentRows.map((row) => ({
    ...row,
    breaks: bySession.get(row.id) ?? [],
  }));
  const current = openSession.data
    ? recent.find((row) => row.id === (openSession.data as AttendanceSession).id) ??
      ({ ...(openSession.data as AttendanceSession), breaks: [] } as SessionWithBreaks)
    : null;

  const todaySessions = recent.filter((row) => row.work_date === day);
  const worked = todaySessions.reduce((total, row) => total + workedMinutes(toSessionInput(row), now), 0);
  const breakTotal = todaySessions.reduce((total, row) => total + breakMinutes(toSessionInput(row).breaks, now), 0);

  return {
    employee,
    policy,
    now,
    day,
    session: current,
    schedule: (scheduleResult.data as WorkSchedule | null) ?? null,
    recent,
    worked,
    breaks: breakTotal,
  };
}

/** Management operational board for a single business day. */
export async function getAttendanceBoard(day?: string): Promise<AttendanceBoard> {
  const user = await requireActiveUser();
  if (!canManageOperations(user.role)) {
    throw new Error("Only management can read the attendance board.");
  }
  const supabase = await createClient();
  const policy = await getAttendancePolicy();
  const now = new Date().toISOString();
  const businessDay = day ?? businessDate(now, policy.timezone);

  const [{ data: employees }, { data: schedules }, { data: pending }, { data: profiles }] = await Promise.all([
    supabase.from("employees").select("*").eq("is_active", true).order("last_name"),
    supabase.from("work_schedules").select("*").eq("work_date", businessDay).eq("status", "scheduled"),
    supabase.from("timesheets").select("*").eq("status", "submitted").order("period_start", { ascending: false }),
    supabase.from("employees").select("id, first_name, last_name"),
  ]);

  const staff = (employees ?? []) as Employee[];
  const sessionsByEmployee = await loadSessions(
    staff.map((entry) => entry.id),
    addDays(businessDay, -1),
    businessDay,
  );
  const scheduleByEmployee = new Map(
    ((schedules ?? []) as WorkSchedule[]).map((entry) => [entry.employee_id, entry]),
  );
  const names = new Map(
    ((profiles ?? []) as Array<Pick<Employee, "id" | "first_name" | "last_name">>).map((entry) => [
      entry.id,
      `${entry.first_name} ${entry.last_name}`,
    ]),
  );

  const rows: EmployeeAttendanceRow[] = staff.map((employee) => {
    const schedule = scheduleByEmployee.get(employee.id) ?? null;
    const all = sessionsByEmployee.get(employee.id) ?? [];
    const today = all.filter((entry) => entry.work_date === businessDay);
    const open = all.find((entry) => entry.status === "open" || entry.status === "on_break") ?? null;
    const session = open ?? today[0] ?? null;

    const worked = today.reduce((total, entry) => total + workedMinutes(toSessionInput(entry), now), 0);
    const breaksTotal = today.reduce(
      (total, entry) => total + breakMinutes(toSessionInput(entry).breaks, now),
      0,
    );
    const scheduleInput = toScheduleInput(schedule);
    const exceptions: AttendanceExceptionCode[] = session
      ? detectSessionExceptions(toSessionInput(session), scheduleInput, now, policy)
      : [];
    if (isMissingClockIn(scheduleInput, today.length > 0, now, policy)) {
      exceptions.push("missing_clock_in");
    }

    const state: EmployeeAttendanceRow["state"] = open
      ? open.status === "on_break"
        ? "on_break"
        : "working"
      : today.length > 0
        ? "finished"
        : "not_clocked_in";

    return {
      employee,
      schedule,
      session,
      workedMinutes: worked,
      breakMinutes: breaksTotal,
      scheduledMinutes: scheduledMinutes(scheduleInput),
      lateMinutes: session ? lateArrivalMinutes(scheduleInput, session.clocked_in_at, policy) : null,
      earlyDepartureMinutes: session
        ? earlyDepartureMinutes(scheduleInput, session.clocked_out_at, policy)
        : null,
      exceptions,
      state,
    };
  });

  return {
    now,
    businessDay,
    policy,
    rows,
    pendingTimesheets: ((pending ?? []) as Timesheet[]).map((entry) => ({
      ...entry,
      employeeName: names.get(entry.employee_id) ?? "Team member",
    })),
  };
}

/** Deterministic weekly timesheet built from the underlying sessions. */
export async function getTimesheetPeriod(
  employeeId: string,
  periodStart: string,
): Promise<TimesheetPeriod | null> {
  await requireActiveUser();
  const supabase = await createClient();
  const policy = await getAttendancePolicy();
  const start = weekStart(periodStart);
  const end = addDays(start, 6);
  const now = new Date().toISOString();

  const { data: employeeRow } = await supabase.from("employees").select("*").eq("id", employeeId).maybeSingle();
  if (!employeeRow) return null;
  const employee = employeeRow as Employee;

  const [{ data: schedules }, { data: timesheetRow }] = await Promise.all([
    supabase
      .from("work_schedules")
      .select("*")
      .eq("employee_id", employeeId)
      .gte("work_date", start)
      .lte("work_date", end)
      .eq("status", "scheduled"),
    supabase
      .from("timesheets")
      .select("*")
      .eq("employee_id", employeeId)
      .eq("period_start", start)
      .maybeSingle(),
  ]);

  const sessionsByEmployee = await loadSessions([employeeId], start, end);
  const sessions = sessionsByEmployee.get(employeeId) ?? [];
  const scheduleByDate = new Map(((schedules ?? []) as WorkSchedule[]).map((entry) => [entry.work_date, entry]));

  const days: DayRow[] = [];
  for (let offset = 0; offset < 7; offset += 1) {
    const date = addDays(start, offset);
    const daySessions = sessions.filter((entry) => entry.work_date === date);
    const schedule = scheduleByDate.get(date) ?? null;
    const scheduleInput = toScheduleInput(schedule);
    const worked = daySessions.reduce((total, entry) => total + workedMinutes(toSessionInput(entry), now), 0);
    const breaksTotal = daySessions.reduce(
      (total, entry) => total + breakMinutes(toSessionInput(entry).breaks, now),
      0,
    );
    const exceptions = daySessions.flatMap((entry) =>
      detectSessionExceptions(toSessionInput(entry), scheduleInput, now, policy),
    );
    if (daySessions.length === 0 && schedule && isMissingClockIn(scheduleInput, false, now, policy)) {
      exceptions.push("missing_clock_in");
    }
    const scheduled = daySessions.length === 0 && !schedule ? null : scheduledMinutes(scheduleInput);
    const first = daySessions[daySessions.length - 1] ?? null;
    const last = daySessions[0] ?? null;

    days.push({
      date,
      scheduledMinutes: scheduled,
      workedMinutes: worked,
      breakMinutes: breaksTotal,
      overtimeMinutes: overtimeMinutes(worked, scheduled),
      lateMinutes: first ? lateArrivalMinutes(scheduleInput, first.clocked_in_at, policy) : null,
      earlyDepartureMinutes: last
        ? earlyDepartureMinutes(scheduleInput, last.clocked_out_at, policy)
        : null,
      exceptions: Array.from(new Set(exceptions)),
    });
  }

  return {
    employee,
    periodStart: start,
    periodEnd: end,
    timesheet: (timesheetRow as Timesheet | null) ?? null,
    days,
    totals: summarisePeriod(days),
    sessions,
  };
}

/** Monthly roll-up derived from the same day rows as the weekly view. */
export async function getMonthlySummary(employeeId: string, month: string) {
  const start = `${month}-01`;
  const monthStart = new Date(`${start}T00:00:00Z`);
  const next = new Date(monthStart);
  next.setUTCMonth(next.getUTCMonth() + 1);
  const end = next.toISOString().slice(0, 10);

  const weeks: TimesheetPeriod[] = [];
  let cursor = weekStart(start);
  while (cursor < end) {
    const period = await getTimesheetPeriod(employeeId, cursor);
    if (period) weeks.push(period);
    cursor = addDays(cursor, 7);
  }

  const days = weeks.flatMap((week) => week.days).filter((day) => day.date >= start && day.date < end);
  return {
    month,
    days,
    totals: summarisePeriod(days),
    approvedWeeks: weeks.filter((week) => week.timesheet?.status === "approved").length,
    pendingWeeks: weeks.filter((week) => week.timesheet?.status !== "approved").length,
  };
}

export async function listSchedules(fromDate: string, toDate: string) {
  await requireActiveUser();
  const supabase = await createClient();
  const [{ data: schedules }, { data: employees }] = await Promise.all([
    supabase
      .from("work_schedules")
      .select("*")
      .gte("work_date", fromDate)
      .lte("work_date", toDate)
      .order("work_date")
      .order("starts_at"),
    supabase.from("employees").select("*").eq("is_active", true).order("last_name"),
  ]);
  const staff = (employees ?? []) as Employee[];
  const names = new Map(staff.map((entry) => [entry.id, `${entry.first_name} ${entry.last_name}`]));
  return {
    employees: staff,
    schedules: ((schedules ?? []) as WorkSchedule[]).map((entry) => ({
      ...entry,
      employeeName: names.get(entry.employee_id) ?? "Team member",
    })),
  };
}

export async function getSessionDetail(sessionId: string) {
  await requireActiveUser();
  const supabase = await createClient();
  const { data: sessionRow } = await supabase
    .from("attendance_sessions")
    .select("*")
    .eq("id", sessionId)
    .maybeSingle();
  if (!sessionRow) return null;
  const session = sessionRow as AttendanceSession;

  const [{ data: breaks }, { data: employeeRow }, { data: events }, { data: profiles }] = await Promise.all([
    supabase.from("attendance_breaks").select("*").eq("session_id", sessionId).order("started_at"),
    supabase.from("employees").select("*").eq("id", session.employee_id).maybeSingle(),
    supabase
      .from("attendance_events")
      .select("*")
      .eq("session_id", sessionId)
      .order("occurred_at", { ascending: false }),
    supabase.from("profiles").select("id, first_name, last_name, display_name"),
  ]);

  const actorNames = new Map(
    ((profiles ?? []) as Array<Pick<Profile, "id" | "first_name" | "last_name" | "display_name">>).map(
      (entry) => [entry.id, entry.display_name || `${entry.first_name} ${entry.last_name}`],
    ),
  );

  return {
    session: { ...session, breaks: ((breaks ?? []) as AttendanceBreak[]) } as SessionWithBreaks,
    employee: (employeeRow as Employee | null) ?? null,
    events: ((events ?? []) as AttendanceEvent[]).map((entry) => ({
      ...entry,
      actorName: entry.actor_user_id ? (actorNames.get(entry.actor_user_id) ?? "System") : "System",
    })),
  };
}

export async function listAttendanceHistory(employeeId: string, limit = 20) {
  await requireActiveUser();
  const supabase = await createClient();
  const { data } = await supabase
    .from("attendance_events")
    .select("*")
    .eq("employee_id", employeeId)
    .order("occurred_at", { ascending: false })
    .limit(limit);
  return (data ?? []) as AttendanceEvent[];
}
