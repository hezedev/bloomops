import { describe, expect, it } from "vitest";
import {
  BUSINESS_TIMEZONE,
  DEFAULT_GRACE_POLICY,
  addDays,
  breakMinutes,
  businessDate,
  businessTime,
  canTransitionTimesheet,
  detectSessionExceptions,
  earlyDepartureMinutes,
  formatDuration,
  formatSignedDuration,
  isMissingClockIn,
  lateArrivalMinutes,
  minutesBetween,
  overtimeMinutes,
  scheduledMinutes,
  summarisePeriod,
  undertimeMinutes,
  weekEnd,
  weekStart,
  workedMinutes,
  type DayRow,
  type ScheduleInput,
  type SessionInput,
} from "@/lib/domain/attendance";

// 08:00–16:00 Vienna on a summer date (UTC+2) with a 30 minute unpaid break.
const summerSchedule: ScheduleInput = {
  startsAt: "2026-08-19T06:00:00Z",
  endsAt: "2026-08-19T14:00:00Z",
  unpaidBreakMinutes: 30,
};

function session(overrides: Partial<SessionInput> = {}): SessionInput {
  return {
    clockedInAt: "2026-08-19T06:00:00Z",
    clockedOutAt: "2026-08-19T14:00:00Z",
    status: "closed",
    breaks: [],
    ...overrides,
  };
}

describe("scheduled minutes", () => {
  it("subtracts the planned unpaid break from the rostered span", () => {
    expect(scheduledMinutes(summerSchedule)).toBe(450);
  });
  it("never returns negative paid time and reports null when unscheduled", () => {
    expect(scheduledMinutes({ ...summerSchedule, unpaidBreakMinutes: 600 })).toBe(0);
    expect(scheduledMinutes(null)).toBeNull();
  });
});

describe("worked and break minutes", () => {
  it("excludes a single break from worked time", () => {
    const worked = workedMinutes(
      session({ breaks: [{ startedAt: "2026-08-19T10:00:00Z", endedAt: "2026-08-19T10:30:00Z" }] }),
      "2026-08-19T14:00:00Z",
    );
    expect(worked).toBe(450);
  });

  it("accumulates multiple breaks in one session", () => {
    const breaks = [
      { startedAt: "2026-08-19T09:00:00Z", endedAt: "2026-08-19T09:15:00Z" },
      { startedAt: "2026-08-19T11:00:00Z", endedAt: "2026-08-19T11:30:00Z" },
      { startedAt: "2026-08-19T13:00:00Z", endedAt: "2026-08-19T13:10:00Z" },
    ];
    expect(breakMinutes(breaks, "2026-08-19T14:00:00Z")).toBe(55);
    expect(workedMinutes(session({ breaks }), "2026-08-19T14:00:00Z")).toBe(425);
  });

  it("accrues an open session and an open break up to the reference moment", () => {
    const live = session({
      clockedOutAt: null,
      status: "on_break",
      breaks: [{ startedAt: "2026-08-19T08:00:00Z", endedAt: null }],
    });
    // 06:00 -> 08:30 is 150 gross minutes, less the 30 minute open break.
    expect(workedMinutes(live, "2026-08-19T08:30:00Z")).toBe(120);
    expect(breakMinutes(live.breaks, "2026-08-19T08:30:00Z")).toBe(30);
  });

  it("never reports negative worked time when breaks cover the session", () => {
    const odd = session({
      clockedInAt: "2026-08-19T06:00:00Z",
      clockedOutAt: "2026-08-19T06:30:00Z",
      breaks: [{ startedAt: "2026-08-19T06:00:00Z", endedAt: "2026-08-19T07:30:00Z" }],
    });
    expect(workedMinutes(odd, "2026-08-19T07:30:00Z")).toBe(0);
  });
});

describe("late arrival and early departure with explicit grace", () => {
  it("ignores arrival inside the grace window and counts only the excess", () => {
    expect(lateArrivalMinutes(summerSchedule, "2026-08-19T06:04:00Z")).toBe(0);
    expect(lateArrivalMinutes(summerSchedule, "2026-08-19T06:05:00Z")).toBe(0);
    expect(lateArrivalMinutes(summerSchedule, "2026-08-19T06:20:00Z")).toBe(15);
  });

  it("treats early arrival as not late", () => {
    expect(lateArrivalMinutes(summerSchedule, "2026-08-19T05:30:00Z")).toBe(0);
  });

  it("counts early departure beyond grace and ignores an open session", () => {
    expect(earlyDepartureMinutes(summerSchedule, "2026-08-19T13:56:00Z")).toBe(0);
    expect(earlyDepartureMinutes(summerSchedule, "2026-08-19T13:30:00Z")).toBe(25);
    expect(earlyDepartureMinutes(summerSchedule, null)).toBeNull();
  });

  it("honours a stricter zero-grace policy", () => {
    const strict = { lateGraceMinutes: 0, earlyDepartureGraceMinutes: 0 };
    expect(lateArrivalMinutes(summerSchedule, "2026-08-19T06:03:00Z", strict)).toBe(3);
    expect(earlyDepartureMinutes(summerSchedule, "2026-08-19T13:57:00Z", strict)).toBe(3);
  });
});

describe("schedule variance", () => {
  it("reports overtime and undertime against the scheduled duration", () => {
    expect(overtimeMinutes(500, 450)).toBe(50);
    expect(overtimeMinutes(400, 450)).toBe(0);
    expect(undertimeMinutes(400, 450)).toBe(50);
    expect(undertimeMinutes(500, 450)).toBe(0);
  });

  it("never invents overtime for unscheduled work", () => {
    expect(overtimeMinutes(600, null)).toBeNull();
    expect(undertimeMinutes(600, null)).toBeNull();
  });
});

describe("no-schedule behaviour", () => {
  it("does not label unscheduled work late or early, and flags it as unscheduled", () => {
    expect(lateArrivalMinutes(null, "2026-08-19T09:00:00Z")).toBeNull();
    expect(earlyDepartureMinutes(null, "2026-08-19T12:00:00Z")).toBeNull();
    const codes = detectSessionExceptions(session(), null, "2026-08-19T14:00:00Z");
    expect(codes).toContain("unscheduled_work");
    expect(codes).not.toContain("late_arrival");
    expect(codes).not.toContain("early_departure");
  });
});

describe("overnight and DST behaviour", () => {
  it("computes a shift that crosses midnight in Vienna", () => {
    const overnight: SessionInput = {
      clockedInAt: "2026-08-19T20:00:00Z", // 22:00 Vienna
      clockedOutAt: "2026-08-20T04:00:00Z", // 06:00 Vienna next day
      status: "closed",
      breaks: [{ startedAt: "2026-08-20T00:00:00Z", endedAt: "2026-08-20T00:30:00Z" }],
    };
    expect(workedMinutes(overnight, "2026-08-20T04:00:00Z")).toBe(450);
    expect(businessDate(overnight.clockedInAt)).toBe("2026-08-19");
    expect(businessDate(overnight.clockedOutAt!)).toBe("2026-08-20");
  });

  it("counts true elapsed time across the spring-forward transition", () => {
    // 2026-03-29 Vienna loses an hour at 02:00 local (01:00 UTC).
    const springForward: SessionInput = {
      clockedInAt: "2026-03-29T00:00:00Z", // 01:00 Vienna (CET)
      clockedOutAt: "2026-03-29T04:00:00Z", // 06:00 Vienna (CEST)
      status: "closed",
      breaks: [],
    };
    expect(workedMinutes(springForward, "2026-03-29T04:00:00Z")).toBe(240);
    expect(businessTime(springForward.clockedInAt)).toBe("01:00");
    expect(businessTime(springForward.clockedOutAt!)).toBe("06:00");
  });

  it("counts true elapsed time across the autumn fall-back transition", () => {
    // 2026-10-25 Vienna repeats an hour at 03:00 local (01:00 UTC).
    const fallBack: SessionInput = {
      clockedInAt: "2026-10-25T00:00:00Z", // 02:00 Vienna (CEST)
      clockedOutAt: "2026-10-25T04:00:00Z", // 05:00 Vienna (CET)
      status: "closed",
      breaks: [],
    };
    expect(workedMinutes(fallBack, "2026-10-25T04:00:00Z")).toBe(240);
    expect(businessTime(fallBack.clockedInAt)).toBe("02:00");
    expect(businessTime(fallBack.clockedOutAt!)).toBe("05:00");
  });

  it("derives the Vienna business date rather than the UTC date", () => {
    // 23:30 UTC is already the next calendar day in Vienna.
    expect(businessDate("2026-08-19T23:30:00Z")).toBe("2026-08-20");
    expect(BUSINESS_TIMEZONE).toBe("Europe/Vienna");
  });
});

describe("exception detection", () => {
  it("flags a session left open well past the threshold", () => {
    const stale = session({ clockedOutAt: null, status: "open" });
    expect(detectSessionExceptions(stale, summerSchedule, "2026-08-20T06:00:00Z")).toContain(
      "missing_clock_out",
    );
    expect(detectSessionExceptions(stale, summerSchedule, "2026-08-19T12:00:00Z")).not.toContain(
      "missing_clock_out",
    );
  });

  it("flags a closed session that still holds an unfinished break", () => {
    const dangling = session({ breaks: [{ startedAt: "2026-08-19T10:00:00Z", endedAt: null }] });
    expect(detectSessionExceptions(dangling, summerSchedule, "2026-08-19T14:00:00Z")).toContain(
      "open_break",
    );
  });

  it("flags late arrival and early departure together", () => {
    const poor = session({
      clockedInAt: "2026-08-19T06:40:00Z",
      clockedOutAt: "2026-08-19T13:00:00Z",
    });
    const codes = detectSessionExceptions(poor, summerSchedule, "2026-08-19T14:00:00Z");
    expect(codes).toEqual(expect.arrayContaining(["late_arrival", "early_departure"]));
  });

  it("returns no exceptions for a clean scheduled day", () => {
    expect(detectSessionExceptions(session(), summerSchedule, "2026-08-19T14:00:00Z")).toEqual([]);
  });

  it("detects a rostered employee who never clocked in", () => {
    expect(isMissingClockIn(summerSchedule, false, "2026-08-19T06:20:00Z")).toBe(false);
    expect(isMissingClockIn(summerSchedule, false, "2026-08-19T07:00:00Z")).toBe(true);
    expect(isMissingClockIn(summerSchedule, true, "2026-08-19T07:00:00Z")).toBe(false);
    expect(isMissingClockIn(null, false, "2026-08-19T07:00:00Z")).toBe(false);
  });
});

describe("period totals", () => {
  const rows: DayRow[] = [
    {
      date: "2026-08-17",
      scheduledMinutes: 450,
      workedMinutes: 470,
      breakMinutes: 30,
      overtimeMinutes: 20,
      lateMinutes: 0,
      earlyDepartureMinutes: 0,
      exceptions: [],
    },
    {
      date: "2026-08-18",
      scheduledMinutes: 450,
      workedMinutes: 400,
      breakMinutes: 30,
      overtimeMinutes: 0,
      lateMinutes: 12,
      earlyDepartureMinutes: 0,
      exceptions: ["late_arrival"],
    },
    {
      date: "2026-08-19",
      scheduledMinutes: null,
      workedMinutes: 120,
      breakMinutes: 0,
      overtimeMinutes: null,
      lateMinutes: null,
      earlyDepartureMinutes: null,
      exceptions: ["unscheduled_work"],
    },
  ];

  it("aggregates scheduled, worked, break, overtime and shortfall totals", () => {
    const totals = summarisePeriod(rows);
    expect(totals.scheduledMinutes).toBe(900);
    expect(totals.workedMinutes).toBe(990);
    expect(totals.breakMinutes).toBe(60);
    expect(totals.overtimeMinutes).toBe(20);
    expect(totals.undertimeMinutes).toBe(50);
    expect(totals.exceptionCount).toBe(2);
    expect(totals.scheduledDays).toBe(2);
    expect(totals.workedDays).toBe(3);
  });

  it("excludes unscheduled days from scheduled totals and shortfall", () => {
    const totals = summarisePeriod([rows[2]]);
    expect(totals.scheduledMinutes).toBe(0);
    expect(totals.undertimeMinutes).toBe(0);
    expect(totals.workedMinutes).toBe(120);
  });

  it("returns zeroed totals for an empty period", () => {
    expect(summarisePeriod([])).toEqual({
      scheduledMinutes: 0,
      workedMinutes: 0,
      breakMinutes: 0,
      overtimeMinutes: 0,
      undertimeMinutes: 0,
      exceptionCount: 0,
      scheduledDays: 0,
      workedDays: 0,
    });
  });
});

describe("week boundaries", () => {
  it("anchors weeks to Monday and ends on Sunday", () => {
    expect(weekStart("2026-08-19")).toBe("2026-08-17");
    expect(weekStart("2026-08-17")).toBe("2026-08-17");
    expect(weekStart("2026-08-23")).toBe("2026-08-17");
    expect(weekEnd("2026-08-19")).toBe("2026-08-23");
    expect(addDays("2026-08-31", 1)).toBe("2026-09-01");
  });
});

describe("timesheet lifecycle", () => {
  it("lets an employee submit an open or returned week only", () => {
    expect(canTransitionTimesheet("open", "submit", "employee")).toBe(true);
    expect(canTransitionTimesheet("returned", "submit", "employee")).toBe(true);
    expect(canTransitionTimesheet("submitted", "submit", "employee")).toBe(false);
    expect(canTransitionTimesheet("approved", "submit", "employee")).toBe(false);
  });

  it("never lets an employee approve, return, or reopen", () => {
    expect(canTransitionTimesheet("submitted", "approve", "employee")).toBe(false);
    expect(canTransitionTimesheet("submitted", "return", "employee")).toBe(false);
    expect(canTransitionTimesheet("approved", "reopen", "employee")).toBe(false);
  });

  it("lets management approve or return a submitted week and reopen an approved one", () => {
    expect(canTransitionTimesheet("submitted", "approve", "management")).toBe(true);
    expect(canTransitionTimesheet("submitted", "return", "management")).toBe(true);
    expect(canTransitionTimesheet("approved", "reopen", "management")).toBe(true);
    expect(canTransitionTimesheet("open", "approve", "management")).toBe(false);
    expect(canTransitionTimesheet("submitted", "reopen", "management")).toBe(false);
  });
});

describe("formatting and defaults", () => {
  it("formats durations and signed variances", () => {
    expect(formatDuration(134)).toBe("02h 14m");
    expect(formatDuration(0)).toBe("00h 00m");
    expect(formatSignedDuration(0)).toBe("0h 00m");
    expect(formatSignedDuration(45)).toBe("+00h 45m");
    expect(formatSignedDuration(-90)).toBe("−01h 30m");
  });

  it("exposes explicit company-policy grace defaults", () => {
    expect(DEFAULT_GRACE_POLICY).toEqual({ lateGraceMinutes: 5, earlyDepartureGraceMinutes: 5 });
    expect(minutesBetween("2026-08-19T06:00:00Z", "2026-08-19T06:00:59Z")).toBe(0);
  });
});
