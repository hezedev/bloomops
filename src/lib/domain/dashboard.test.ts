import { describe, expect, it } from "vitest";
import {
  ATTENTION_RULES,
  MAX_REPORT_RANGE_DAYS,
  attendanceAttentionRule,
  attentionDomain,
  attentionSeverity,
  buildAttentionList,
  businessDayStart,
  csvField,
  housekeepingAttentionRule,
  maintenanceAttentionRule,
  periodInstants,
  resolveReportPeriod,
  taskAttentionRule,
  toCsv,
  withinPeriod,
  type AttentionCandidate,
} from "@/lib/domain/dashboard";

function candidate(overrides: Partial<AttentionCandidate> & Pick<AttentionCandidate, "recordId" | "rule">): AttentionCandidate {
  return {
    title: "Record",
    reason: "Reason",
    href: "/tasks",
    ...overrides,
  };
}

describe("maintenance attention rules", () => {
  it("prefers the blocking rule over every other maintenance condition", () => {
    expect(
      maintenanceAttentionRule({ severity: "critical", blocking: true, status: "todo", assigned: false, overdue: true }),
    ).toBe("maintenance_blocking");
  });

  it("reports critical severity before assignment or overdue state", () => {
    expect(
      maintenanceAttentionRule({ severity: "critical", blocking: false, status: "todo", assigned: false, overdue: true }),
    ).toBe("maintenance_critical");
  });

  it("falls through overdue, unassigned, and verification in order", () => {
    expect(
      maintenanceAttentionRule({ severity: "minor", blocking: false, status: "in_progress", assigned: true, overdue: true }),
    ).toBe("maintenance_overdue");
    expect(
      maintenanceAttentionRule({ severity: "minor", blocking: false, status: "todo", assigned: false, overdue: false }),
    ).toBe("maintenance_unassigned");
    expect(
      maintenanceAttentionRule({ severity: "minor", blocking: false, status: "review", assigned: true, overdue: false }),
    ).toBe("maintenance_verification");
  });

  it("ignores closed work entirely", () => {
    expect(
      maintenanceAttentionRule({ severity: "critical", blocking: true, status: "completed", assigned: true, overdue: true }),
    ).toBeNull();
    expect(
      maintenanceAttentionRule({ severity: "critical", blocking: true, status: "cancelled", assigned: true, overdue: true }),
    ).toBeNull();
  });

  it("returns nothing for healthy in-progress work", () => {
    expect(
      maintenanceAttentionRule({ severity: "minor", blocking: false, status: "in_progress", assigned: true, overdue: false }),
    ).toBeNull();
  });
});

describe("housekeeping and task attention rules", () => {
  it("orders housekeeping conditions deterministically", () => {
    expect(housekeepingAttentionRule({ status: "todo", assigned: true, overdue: true })).toBe("housekeeping_overdue");
    expect(housekeepingAttentionRule({ status: "rejected", assigned: true, overdue: false })).toBe("housekeeping_rework");
    expect(housekeepingAttentionRule({ status: "todo", assigned: false, overdue: false })).toBe("housekeeping_unassigned");
    expect(housekeepingAttentionRule({ status: "review", assigned: true, overdue: false })).toBe("housekeeping_inspection");
    expect(housekeepingAttentionRule({ status: "in_progress", assigned: true, overdue: false })).toBeNull();
    expect(housekeepingAttentionRule({ status: "completed", assigned: true, overdue: true })).toBeNull();
  });

  it("only flags urgent unassigned tasks, not urgent assigned ones", () => {
    expect(taskAttentionRule({ status: "todo", priority: "urgent", assigned: false, overdue: false })).toBe("task_urgent_unassigned");
    expect(taskAttentionRule({ status: "todo", priority: "urgent", assigned: true, overdue: false })).toBeNull();
    expect(taskAttentionRule({ status: "todo", priority: "normal", assigned: false, overdue: false })).toBeNull();
  });

  it("treats overdue as more important than review", () => {
    expect(taskAttentionRule({ status: "review", priority: "normal", assigned: true, overdue: true })).toBe("task_overdue");
    expect(taskAttentionRule({ status: "review", priority: "normal", assigned: true, overdue: false })).toBe("task_review");
  });
});

describe("attendance attention rules", () => {
  it("escalates missing punches above ordinary exceptions", () => {
    expect(attendanceAttentionRule(["late_arrival", "missing_clock_out"])).toBe("attendance_missing_punch");
    expect(attendanceAttentionRule(["open_break"])).toBe("attendance_missing_punch");
    expect(attendanceAttentionRule(["late_arrival"])).toBe("attendance_exception");
    expect(attendanceAttentionRule(["unscheduled_work"])).toBe("attendance_exception");
    expect(attendanceAttentionRule([])).toBeNull();
  });
});

describe("attention list assembly", () => {
  it("emits one alert per record and keeps the most important rule", () => {
    const items = buildAttentionList([
      candidate({ recordId: "issue-1", rule: "maintenance_unassigned" }),
      candidate({ recordId: "issue-1", rule: "maintenance_blocking" }),
      candidate({ recordId: "issue-1", rule: "maintenance_verification" }),
    ]);
    expect(items).toHaveLength(1);
    expect(items[0].rule).toBe("maintenance_blocking");
    expect(items[0].severity).toBe("critical");
    expect(items[0].domain).toBe("maintenance");
  });

  it("does not merge distinct records that share a rule", () => {
    const items = buildAttentionList([
      candidate({ recordId: "task-1", rule: "task_overdue", title: "B task" }),
      candidate({ recordId: "task-2", rule: "task_overdue", title: "A task" }),
    ]);
    expect(items).toHaveLength(2);
    expect(items.map((item) => item.title)).toEqual(["A task", "B task"]);
  });

  it("orders by severity, then rule importance, then title, then id", () => {
    const items = buildAttentionList([
      candidate({ recordId: "e", rule: "timesheet_pending", title: "Timesheet" }),
      candidate({ recordId: "d", rule: "task_review", title: "Review" }),
      candidate({ recordId: "c", rule: "task_overdue", title: "Overdue" }),
      candidate({ recordId: "b", rule: "maintenance_critical", title: "Critical" }),
      candidate({ recordId: "a", rule: "maintenance_blocking", title: "Blocking" }),
    ]);
    expect(items.map((item) => item.rule)).toEqual([
      "maintenance_blocking",
      "maintenance_critical",
      "task_overdue",
      "task_review",
      "timesheet_pending",
    ]);
  });

  it("breaks ties on record id when severity, rule and title all match", () => {
    const items = buildAttentionList([
      candidate({ recordId: "zzz", rule: "task_overdue", title: "Same" }),
      candidate({ recordId: "aaa", rule: "task_overdue", title: "Same" }),
    ]);
    expect(items.map((item) => item.recordId)).toEqual(["aaa", "zzz"]);
  });

  it("returns an empty list when nothing needs attention", () => {
    expect(buildAttentionList([])).toEqual([]);
  });

  it("keeps every rule mapped to a severity and a domain", () => {
    for (const rule of ATTENTION_RULES) {
      expect(["critical", "high", "normal"]).toContain(attentionSeverity(rule));
      expect(["task", "housekeeping", "maintenance", "attendance"]).toContain(attentionDomain(rule));
    }
  });
});

describe("report periods", () => {
  const today = "2026-08-19"; // a Wednesday

  it("resolves today, week, and month against the business date", () => {
    expect(resolveReportPeriod("today", undefined, undefined, today)).toMatchObject({
      start: today,
      end: today,
      error: null,
    });
    expect(resolveReportPeriod("week", undefined, undefined, today)).toMatchObject({
      start: "2026-08-17",
      end: "2026-08-23",
    });
    expect(resolveReportPeriod("month", undefined, undefined, today)).toMatchObject({
      start: "2026-08-01",
      end: "2026-08-31",
    });
  });

  it("computes the correct last day for short and leap months", () => {
    expect(resolveReportPeriod("month", undefined, undefined, "2026-02-10").end).toBe("2026-02-28");
    expect(resolveReportPeriod("month", undefined, undefined, "2028-02-10").end).toBe("2028-02-29");
    expect(resolveReportPeriod("month", undefined, undefined, "2026-04-10").end).toBe("2026-04-30");
  });

  it("defaults an unknown preset to today rather than guessing", () => {
    expect(resolveReportPeriod("quarter", undefined, undefined, today)).toMatchObject({
      preset: "today",
      start: today,
      end: today,
    });
  });

  it("accepts a valid custom range", () => {
    const period = resolveReportPeriod("custom", "2026-08-01", "2026-08-10", today);
    expect(period).toMatchObject({ start: "2026-08-01", end: "2026-08-10", error: null });
    expect(period.label).toBe("2026-08-01 to 2026-08-10");
  });

  it("rejects a reversed, malformed, missing, or oversized custom range", () => {
    expect(resolveReportPeriod("custom", "2026-08-10", "2026-08-01", today).error).toMatch(/not be after/);
    expect(resolveReportPeriod("custom", "10-08-2026", "2026-08-01", today).error).toMatch(/YYYY-MM-DD/);
    expect(resolveReportPeriod("custom", undefined, undefined, today).error).toMatch(/YYYY-MM-DD/);
    expect(resolveReportPeriod("custom", "2026-01-01", "2027-12-31", today).error).toMatch(
      new RegExp(String(MAX_REPORT_RANGE_DAYS)),
    );
  });

  it("falls back to today when a custom range is invalid", () => {
    const period = resolveReportPeriod("custom", "2026-08-10", "2026-08-01", today);
    expect(period.start).toBe(today);
    expect(period.end).toBe(today);
  });

  it("accepts a range of exactly the maximum length", () => {
    const period = resolveReportPeriod("custom", "2026-01-01", "2026-12-31", today);
    expect(period.error).toBeNull();
    expect(period.start).toBe("2026-01-01");
  });
});

describe("business-date boundaries", () => {
  it("starts a summer day at 22:00 UTC the previous day (CEST, UTC+2)", () => {
    expect(businessDayStart("2026-08-19")).toBe("2026-08-18T22:00:00.000Z");
  });

  it("starts a winter day at 23:00 UTC the previous day (CET, UTC+1)", () => {
    expect(businessDayStart("2026-01-15")).toBe("2026-01-14T23:00:00.000Z");
  });

  it("produces half-open instant bounds covering the whole period", () => {
    const bounds = periodInstants({ start: "2026-08-19", end: "2026-08-19" });
    expect(bounds.from).toBe("2026-08-18T22:00:00.000Z");
    expect(bounds.to).toBe("2026-08-19T22:00:00.000Z");
  });

  it("classifies instants by Vienna business date, not UTC date", () => {
    const period = { start: "2026-08-19", end: "2026-08-19" };
    // 22:30 UTC on the 18th is already 00:30 on the 19th in Vienna.
    expect(withinPeriod("2026-08-18T22:30:00Z", period)).toBe(true);
    expect(withinPeriod("2026-08-18T21:30:00Z", period)).toBe(false);
    // 22:30 UTC on the 19th has already rolled into the 20th in Vienna.
    expect(withinPeriod("2026-08-19T22:30:00Z", period)).toBe(false);
    expect(withinPeriod("2026-08-19T12:00:00Z", period)).toBe(true);
  });

  it("spans a DST transition without losing or duplicating a day", () => {
    const bounds = periodInstants({ start: "2026-03-28", end: "2026-03-30" });
    expect(bounds.from).toBe("2026-03-27T23:00:00.000Z");
    // The upper bound is the start of 31 March, already in CEST.
    // 29 March loses an hour, so three local days span 71 hours rather than 72.
    expect(bounds.to).toBe("2026-03-30T22:00:00.000Z");
    expect((Date.parse(bounds.to) - Date.parse(bounds.from)) / 3_600_000).toBe(71);
  });
});

describe("CSV encoding", () => {
  it("quotes separators, quotes, and newlines", () => {
    expect(csvField("plain")).toBe("plain");
    expect(csvField("with,comma")).toBe('"with,comma"');
    expect(csvField('say "hi"')).toBe('"say ""hi"""');
    expect(csvField("line\nbreak")).toBe('"line\nbreak"');
  });

  it("neutralises spreadsheet formula prefixes", () => {
    expect(csvField("=SUM(A1)")).toBe("'=SUM(A1)");
    expect(csvField("+1")).toBe("'+1");
    expect(csvField("-1")).toBe("'-1");
    expect(csvField("@cmd")).toBe("'@cmd");
  });

  it("renders empty cells for null and undefined", () => {
    expect(csvField(null)).toBe("");
    expect(csvField(undefined)).toBe("");
    expect(csvField(0)).toBe("0");
  });

  it("builds a CRLF-delimited document", () => {
    expect(toCsv(["a", "b"], [[1, "x,y"]])).toBe('a,b\r\n1,"x,y"');
  });
});
