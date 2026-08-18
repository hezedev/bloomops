import type {
  AttendanceExceptionCode,
  AttendanceSessionStatus,
  TimesheetStatus,
} from "@/types/database";

/**
 * Bloom Living operates in Austria. Every stored moment is an absolute instant
 * (`timestamptz`); this constant only controls how instants are presented and how
 * business dates are derived. Durations are computed from the absolute instants, so
 * a shift crossing a DST boundary yields true elapsed time rather than wall-clock
 * arithmetic.
 */
export const BUSINESS_TIMEZONE = "Europe/Vienna";

/**
 * Company-policy thresholds. These are operational Bloom Ops settings, not legal or
 * payroll determinations, and are deliberately explicit rather than inferred.
 */
export const MISSING_CLOCK_OUT_AFTER_MINUTES = 16 * 60;
export const MISSING_CLOCK_IN_AFTER_MINUTES = 30;

export type GracePolicy = {
  lateGraceMinutes: number;
  earlyDepartureGraceMinutes: number;
};

export const DEFAULT_GRACE_POLICY: GracePolicy = {
  lateGraceMinutes: 5,
  earlyDepartureGraceMinutes: 5,
};

export type BreakInterval = { startedAt: string; endedAt: string | null };

export type SessionInput = {
  clockedInAt: string;
  clockedOutAt: string | null;
  status: AttendanceSessionStatus;
  breaks: BreakInterval[];
};

export type ScheduleInput = {
  startsAt: string;
  endsAt: string;
  unpaidBreakMinutes: number;
};

function instant(value: string): number {
  const parsed = Date.parse(value);
  if (Number.isNaN(parsed)) {
    throw new Error(`Invalid attendance timestamp: ${value}`);
  }
  return parsed;
}

/** Whole minutes between two instants, never negative. */
export function minutesBetween(from: string, to: string): number {
  return Math.max(0, Math.floor((instant(to) - instant(from)) / 60_000));
}

/** Business-day key (YYYY-MM-DD) for an instant in the operational timezone. */
export function businessDate(value: string, timeZone: string = BUSINESS_TIMEZONE): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(instant(value)));
}

/** Wall-clock HH:mm for an instant in the operational timezone. */
export function businessTime(value: string, timeZone: string = BUSINESS_TIMEZONE): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(instant(value)));
}

/** Monday of the ISO week containing a YYYY-MM-DD date. */
export function weekStart(date: string): string {
  const parsed = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error(`Invalid date: ${date}`);
  }
  const isoDay = parsed.getUTCDay() === 0 ? 7 : parsed.getUTCDay();
  parsed.setUTCDate(parsed.getUTCDate() - (isoDay - 1));
  return parsed.toISOString().slice(0, 10);
}

export function addDays(date: string, days: number): string {
  const parsed = new Date(`${date}T00:00:00Z`);
  parsed.setUTCDate(parsed.getUTCDate() + days);
  return parsed.toISOString().slice(0, 10);
}

export function weekEnd(date: string): string {
  return addDays(weekStart(date), 6);
}

/** Paid scheduled minutes: rostered span minus the planned unpaid break. */
export function scheduledMinutes(schedule: ScheduleInput | null): number | null {
  if (!schedule) return null;
  const span = minutesBetween(schedule.startsAt, schedule.endsAt);
  return Math.max(0, span - Math.max(0, schedule.unpaidBreakMinutes));
}

/** Break minutes taken; an unfinished break accrues up to `now`. */
export function breakMinutes(breaks: BreakInterval[], now: string): number {
  return breaks.reduce((total, entry) => {
    const end = entry.endedAt ?? now;
    return total + minutesBetween(entry.startedAt, end);
  }, 0);
}

/** Worked minutes excluding breaks; an open session accrues up to `now`. */
export function workedMinutes(session: SessionInput, now: string): number {
  const end = session.clockedOutAt ?? now;
  const gross = minutesBetween(session.clockedInAt, end);
  return Math.max(0, gross - breakMinutes(session.breaks, now));
}

/**
 * Minutes late beyond the configured grace. Returns null when no schedule exists —
 * unscheduled work is never reported as late.
 */
export function lateArrivalMinutes(
  schedule: ScheduleInput | null,
  clockedInAt: string,
  policy: GracePolicy = DEFAULT_GRACE_POLICY,
): number | null {
  if (!schedule) return null;
  const difference = Math.floor((instant(clockedInAt) - instant(schedule.startsAt)) / 60_000);
  return Math.max(0, difference - policy.lateGraceMinutes);
}

/**
 * Minutes left early beyond the configured grace. Returns null when there is no
 * schedule or the session is still open.
 */
export function earlyDepartureMinutes(
  schedule: ScheduleInput | null,
  clockedOutAt: string | null,
  policy: GracePolicy = DEFAULT_GRACE_POLICY,
): number | null {
  if (!schedule || !clockedOutAt) return null;
  const difference = Math.floor((instant(schedule.endsAt) - instant(clockedOutAt)) / 60_000);
  return Math.max(0, difference - policy.earlyDepartureGraceMinutes);
}

/**
 * Time worked beyond the scheduled duration. This is a Bloom Ops schedule variance,
 * NOT a statutory or payroll overtime determination. Null when unscheduled.
 */
export function overtimeMinutes(worked: number, scheduled: number | null): number | null {
  if (scheduled === null) return null;
  return Math.max(0, worked - scheduled);
}

/** Shortfall against the scheduled duration. Null when unscheduled. */
export function undertimeMinutes(worked: number, scheduled: number | null): number | null {
  if (scheduled === null) return null;
  return Math.max(0, scheduled - worked);
}

export function detectSessionExceptions(
  session: SessionInput,
  schedule: ScheduleInput | null,
  now: string,
  policy: GracePolicy = DEFAULT_GRACE_POLICY,
): AttendanceExceptionCode[] {
  const codes: AttendanceExceptionCode[] = [];
  const stillOpen = session.status !== "closed";

  if (stillOpen && minutesBetween(session.clockedInAt, now) > MISSING_CLOCK_OUT_AFTER_MINUTES) {
    codes.push("missing_clock_out");
  }
  if (session.breaks.some((entry) => entry.endedAt === null) && !stillOpen) {
    codes.push("open_break");
  }
  if (!schedule) {
    codes.push("unscheduled_work");
    return codes;
  }
  if ((lateArrivalMinutes(schedule, session.clockedInAt, policy) ?? 0) > 0) {
    codes.push("late_arrival");
  }
  if ((earlyDepartureMinutes(schedule, session.clockedOutAt, policy) ?? 0) > 0) {
    codes.push("early_departure");
  }
  return codes;
}

/** A rostered employee who has not clocked in well past their start is an exception. */
export function isMissingClockIn(
  schedule: ScheduleInput | null,
  hasSession: boolean,
  now: string,
  policy: GracePolicy = DEFAULT_GRACE_POLICY,
): boolean {
  if (!schedule || hasSession) return false;
  const overdueBy = Math.floor((instant(now) - instant(schedule.startsAt)) / 60_000);
  return overdueBy > policy.lateGraceMinutes + MISSING_CLOCK_IN_AFTER_MINUTES;
}

export type DayRow = {
  date: string;
  scheduledMinutes: number | null;
  workedMinutes: number;
  breakMinutes: number;
  overtimeMinutes: number | null;
  lateMinutes: number | null;
  earlyDepartureMinutes: number | null;
  exceptions: AttendanceExceptionCode[];
};

export type PeriodTotals = {
  scheduledMinutes: number;
  workedMinutes: number;
  breakMinutes: number;
  overtimeMinutes: number;
  undertimeMinutes: number;
  exceptionCount: number;
  scheduledDays: number;
  workedDays: number;
};

export function summarisePeriod(rows: DayRow[]): PeriodTotals {
  return rows.reduce<PeriodTotals>(
    (totals, row) => ({
      scheduledMinutes: totals.scheduledMinutes + (row.scheduledMinutes ?? 0),
      workedMinutes: totals.workedMinutes + row.workedMinutes,
      breakMinutes: totals.breakMinutes + row.breakMinutes,
      overtimeMinutes: totals.overtimeMinutes + (row.overtimeMinutes ?? 0),
      undertimeMinutes:
        totals.undertimeMinutes +
        (row.scheduledMinutes === null ? 0 : Math.max(0, row.scheduledMinutes - row.workedMinutes)),
      exceptionCount: totals.exceptionCount + row.exceptions.length,
      scheduledDays: totals.scheduledDays + (row.scheduledMinutes === null ? 0 : 1),
      workedDays: totals.workedDays + (row.workedMinutes > 0 ? 1 : 0),
    }),
    {
      scheduledMinutes: 0,
      workedMinutes: 0,
      breakMinutes: 0,
      overtimeMinutes: 0,
      undertimeMinutes: 0,
      exceptionCount: 0,
      scheduledDays: 0,
      workedDays: 0,
    },
  );
}

export type TimesheetAction = "submit" | "approve" | "return" | "reopen";

/**
 * open -> submitted -> approved, with submitted -> returned -> open and an
 * explicit management reopen of an approved week.
 */
export function canTransitionTimesheet(
  current: TimesheetStatus,
  action: TimesheetAction,
  actor: "employee" | "management",
): boolean {
  if (action === "submit") {
    return actor === "employee" && (current === "open" || current === "returned");
  }
  if (actor !== "management") return false;
  if (action === "approve") return current === "submitted";
  if (action === "return") return current === "submitted";
  return current === "approved";
}

export function formatDuration(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes));
  const hours = Math.floor(safe / 60);
  return `${String(hours).padStart(2, "0")}h ${String(safe % 60).padStart(2, "0")}m`;
}

export function formatSignedDuration(minutes: number): string {
  if (minutes === 0) return "0h 00m";
  const sign = minutes > 0 ? "+" : "−";
  return `${sign}${formatDuration(Math.abs(minutes))}`;
}
