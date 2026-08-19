import { BUSINESS_TIMEZONE, addDays, businessDate, weekStart } from "@/lib/domain/attendance";
import type { AttendanceExceptionCode, MaintenanceSeverity, TaskPriority, TaskStatus } from "@/types/database";

/**
 * Phase 6 aggregates operational truth already produced by Phases 1-5. It does not
 * define new lifecycle semantics: task, housekeeping, maintenance, and attendance
 * meanings are imported from their owning phase rather than restated here.
 */

export type AttentionDomain = "task" | "housekeeping" | "maintenance" | "attendance";

export type AttentionSeverity = "critical" | "high" | "normal";

/**
 * Documented attention rules, most important first. The order of this list is the
 * tie-break used when a record matches more than one rule and the secondary sort key
 * for the rendered list, so it is deliberately explicit rather than derived.
 */
export const ATTENTION_RULES = [
  "maintenance_blocking",
  "maintenance_critical",
  "attendance_missing_punch",
  "maintenance_overdue",
  "maintenance_unassigned",
  "housekeeping_overdue",
  "task_overdue",
  "task_urgent_unassigned",
  "housekeeping_rework",
  "housekeeping_unassigned",
  "maintenance_verification",
  "housekeeping_inspection",
  "task_review",
  "attendance_exception",
  "timesheet_pending",
] as const;

export type AttentionRule = (typeof ATTENTION_RULES)[number];

export const ATTENTION_RULE_LABELS: Record<AttentionRule, string> = {
  maintenance_blocking: "Apartment out of service",
  maintenance_critical: "Critical maintenance issue",
  attendance_missing_punch: "Missing clock event",
  maintenance_overdue: "Maintenance overdue",
  maintenance_unassigned: "Maintenance unassigned",
  housekeeping_overdue: "Cleaning overdue",
  task_overdue: "Task overdue",
  task_urgent_unassigned: "Urgent task unassigned",
  housekeeping_rework: "Cleaning returned for rework",
  housekeeping_unassigned: "Cleaning unassigned",
  maintenance_verification: "Repair awaiting verification",
  housekeeping_inspection: "Cleaning awaiting inspection",
  task_review: "Task awaiting review",
  attendance_exception: "Attendance exception",
  timesheet_pending: "Timesheet awaiting approval",
};

const RULE_SEVERITY: Record<AttentionRule, AttentionSeverity> = {
  maintenance_blocking: "critical",
  maintenance_critical: "critical",
  attendance_missing_punch: "high",
  maintenance_overdue: "high",
  maintenance_unassigned: "high",
  housekeeping_overdue: "high",
  task_overdue: "high",
  task_urgent_unassigned: "high",
  housekeeping_rework: "high",
  housekeeping_unassigned: "high",
  maintenance_verification: "normal",
  housekeeping_inspection: "normal",
  task_review: "normal",
  attendance_exception: "normal",
  timesheet_pending: "normal",
};

const RULE_DOMAIN: Record<AttentionRule, AttentionDomain> = {
  maintenance_blocking: "maintenance",
  maintenance_critical: "maintenance",
  maintenance_overdue: "maintenance",
  maintenance_unassigned: "maintenance",
  maintenance_verification: "maintenance",
  housekeeping_overdue: "housekeeping",
  housekeeping_rework: "housekeeping",
  housekeeping_unassigned: "housekeeping",
  housekeeping_inspection: "housekeeping",
  task_overdue: "task",
  task_urgent_unassigned: "task",
  task_review: "task",
  attendance_missing_punch: "attendance",
  attendance_exception: "attendance",
  timesheet_pending: "attendance",
};

const SEVERITY_RANK: Record<AttentionSeverity, number> = { critical: 0, high: 1, normal: 2 };
const RULE_RANK = new Map(ATTENTION_RULES.map((rule, index) => [rule, index]));

export function attentionSeverity(rule: AttentionRule): AttentionSeverity {
  return RULE_SEVERITY[rule];
}

export function attentionDomain(rule: AttentionRule): AttentionDomain {
  return RULE_DOMAIN[rule];
}

export type AttentionItem = {
  /** Stable identity of the underlying record; also the de-duplication key. */
  recordId: string;
  rule: AttentionRule;
  domain: AttentionDomain;
  severity: AttentionSeverity;
  title: string;
  context: string | null;
  reason: string;
  /** Short operational time label, when the source record carries one. */
  time: string | null;
  href: string;
};

/** A record considered for attention. `kind` prevents cross-domain duplication. */
export type AttentionCandidate = {
  recordId: string;
  rule: AttentionRule;
  title: string;
  context?: string | null;
  reason: string;
  time?: string | null;
  href: string;
};

/**
 * One alert per underlying record. When a record matches several rules the most
 * important rule wins, so a critical out-of-service issue is never also listed as
 * merely unassigned. Ordering is fully deterministic: severity, then rule order, then
 * title, then record id.
 */
export function buildAttentionList(candidates: AttentionCandidate[]): AttentionItem[] {
  const best = new Map<string, AttentionCandidate>();
  for (const candidate of candidates) {
    const current = best.get(candidate.recordId);
    if (!current || (RULE_RANK.get(candidate.rule) ?? 0) < (RULE_RANK.get(current.rule) ?? 0)) {
      best.set(candidate.recordId, candidate);
    }
  }

  return [...best.values()]
    .map((candidate) => ({
      recordId: candidate.recordId,
      rule: candidate.rule,
      domain: attentionDomain(candidate.rule),
      severity: attentionSeverity(candidate.rule),
      title: candidate.title,
      context: candidate.context ?? null,
      reason: candidate.reason,
      time: candidate.time ?? null,
      href: candidate.href,
    }))
    .sort((left, right) => {
      const bySeverity = SEVERITY_RANK[left.severity] - SEVERITY_RANK[right.severity];
      if (bySeverity !== 0) return bySeverity;
      const byRule = (RULE_RANK.get(left.rule) ?? 0) - (RULE_RANK.get(right.rule) ?? 0);
      if (byRule !== 0) return byRule;
      const byTitle = left.title.localeCompare(right.title);
      if (byTitle !== 0) return byTitle;
      return left.recordId.localeCompare(right.recordId);
    });
}

/** Maintenance rule selection, using Phase 4 severity and impact semantics. */
export function maintenanceAttentionRule(input: {
  severity: MaintenanceSeverity;
  blocking: boolean;
  status: TaskStatus;
  assigned: boolean;
  overdue: boolean;
}): AttentionRule | null {
  if (input.status === "completed" || input.status === "cancelled") return null;
  if (input.blocking) return "maintenance_blocking";
  if (input.severity === "critical") return "maintenance_critical";
  if (input.overdue) return "maintenance_overdue";
  if (!input.assigned) return "maintenance_unassigned";
  if (input.status === "review") return "maintenance_verification";
  return null;
}

/** Housekeeping rule selection, using Phase 3 lifecycle semantics. */
export function housekeepingAttentionRule(input: {
  status: TaskStatus;
  assigned: boolean;
  overdue: boolean;
}): AttentionRule | null {
  if (input.status === "completed" || input.status === "cancelled") return null;
  if (input.overdue) return "housekeeping_overdue";
  if (input.status === "rejected") return "housekeeping_rework";
  if (!input.assigned) return "housekeeping_unassigned";
  if (input.status === "review") return "housekeeping_inspection";
  return null;
}

/** Generic task rule selection. Housekeeping and maintenance tasks are excluded by
 *  the caller so a single task never produces two alerts. */
export function taskAttentionRule(input: {
  status: TaskStatus;
  priority: TaskPriority;
  assigned: boolean;
  overdue: boolean;
}): AttentionRule | null {
  if (input.status === "completed" || input.status === "cancelled") return null;
  if (input.overdue) return "task_overdue";
  if (input.priority === "urgent" && !input.assigned) return "task_urgent_unassigned";
  if (input.status === "review") return "task_review";
  return null;
}

/** Attendance rule selection from Phase 5 exception codes. */
export function attendanceAttentionRule(codes: AttendanceExceptionCode[]): AttentionRule | null {
  if (codes.length === 0) return null;
  if (codes.includes("missing_clock_out") || codes.includes("open_break")) {
    return "attendance_missing_punch";
  }
  return "attendance_exception";
}

export type ReportPreset = "today" | "week" | "month" | "custom";

export const REPORT_PRESETS: readonly ReportPreset[] = ["today", "week", "month", "custom"];

export const REPORT_PRESET_LABELS: Record<ReportPreset, string> = {
  today: "Today",
  week: "This week",
  month: "This month",
  custom: "Custom range",
};

export type ReportPeriod = {
  preset: ReportPreset;
  /** Inclusive Europe/Vienna business dates. */
  start: string;
  end: string;
  label: string;
  error: string | null;
};

export const MAX_REPORT_RANGE_DAYS = 366;

function monthStart(date: string): string {
  return `${date.slice(0, 7)}-01`;
}

function monthEnd(date: string): string {
  const first = new Date(`${monthStart(date)}T00:00:00Z`);
  first.setUTCMonth(first.getUTCMonth() + 1);
  first.setUTCDate(first.getUTCDate() - 1);
  return first.toISOString().slice(0, 10);
}

function daysBetween(start: string, end: string): number {
  return Math.round(
    (Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86_400_000,
  );
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Resolves a reporting period against Europe/Vienna business dates. A custom range is
 * validated rather than silently corrected; an invalid range falls back to today and
 * reports why.
 */
export function resolveReportPeriod(
  preset: string | undefined,
  from: string | undefined,
  to: string | undefined,
  today: string,
): ReportPeriod {
  const chosen: ReportPreset = REPORT_PRESETS.includes(preset as ReportPreset)
    ? (preset as ReportPreset)
    : "today";

  if (chosen === "today") {
    return { preset: "today", start: today, end: today, label: "Today", error: null };
  }
  if (chosen === "week") {
    const start = weekStart(today);
    return {
      preset: "week",
      start,
      end: addDays(start, 6),
      label: "This week",
      error: null,
    };
  }
  if (chosen === "month") {
    return {
      preset: "month",
      start: monthStart(today),
      end: monthEnd(today),
      label: "This month",
      error: null,
    };
  }

  const fallback = (error: string): ReportPeriod => ({
    preset: "custom",
    start: today,
    end: today,
    label: "Today",
    error,
  });

  if (!from || !to || !DATE_PATTERN.test(from) || !DATE_PATTERN.test(to)) {
    return fallback("Enter a start and end date in YYYY-MM-DD format.");
  }
  if (Number.isNaN(Date.parse(`${from}T00:00:00Z`)) || Number.isNaN(Date.parse(`${to}T00:00:00Z`))) {
    return fallback("Enter a valid start and end date.");
  }
  if (from > to) {
    return fallback("The start date must not be after the end date.");
  }
  if (daysBetween(from, to) + 1 > MAX_REPORT_RANGE_DAYS) {
    return fallback(`Choose a range of ${MAX_REPORT_RANGE_DAYS} days or fewer.`);
  }

  return { preset: "custom", start: from, end: to, label: `${from} to ${to}`, error: null };
}

function zoneOffsetMs(instantMs: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  })
    .formatToParts(new Date(instantMs))
    .filter((part) => part.type !== "literal");
  const lookup = Object.fromEntries(parts.map((part) => [part.type, Number(part.value)]));
  return (
    Date.UTC(lookup.year, lookup.month - 1, lookup.day, lookup.hour, lookup.minute, lookup.second) -
    instantMs
  );
}

/** Instant at which a Europe/Vienna business day begins. DST-correct. */
export function businessDayStart(date: string, timeZone: string = BUSINESS_TIMEZONE): string {
  const naive = Date.parse(`${date}T00:00:00Z`);
  let guess = naive - zoneOffsetMs(naive, timeZone);
  guess = naive - zoneOffsetMs(guess, timeZone);
  return new Date(guess).toISOString();
}

/** Half-open instant bounds `[from, to)` covering an inclusive business-date range. */
export function periodInstants(
  period: Pick<ReportPeriod, "start" | "end">,
  timeZone: string = BUSINESS_TIMEZONE,
): { from: string; to: string } {
  return {
    from: businessDayStart(period.start, timeZone),
    to: businessDayStart(addDays(period.end, 1), timeZone),
  };
}

/** True when an instant falls inside the period, using business-date semantics. */
export function withinPeriod(
  instant: string,
  period: Pick<ReportPeriod, "start" | "end">,
  timeZone: string = BUSINESS_TIMEZONE,
): boolean {
  const day = businessDate(instant, timeZone);
  return day >= period.start && day <= period.end;
}

/** Escapes one CSV field. Formula-injection prefixes are neutralised. */
export function csvField(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  const text = String(value);
  const guarded = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return /[",\n\r]/.test(guarded) ? `"${guarded.replace(/"/g, '""')}"` : guarded;
}

export function toCsv(headers: string[], rows: Array<Array<string | number | null>>): string {
  return [headers, ...rows].map((row) => row.map(csvField).join(",")).join("\r\n");
}
