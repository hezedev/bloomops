import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

const PASSWORD = process.env.BLOOM_OPS_TEST_PASSWORD ?? "";
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
const SERVICE_ROLE_KEY = process.env.BLOOM_OPS_LOCAL_SERVICE_ROLE_KEY ?? "";
if (!PASSWORD || !SUPABASE_URL || !PUBLISHABLE_KEY || !SERVICE_ROLE_KEY) throw new Error("Run through npm run test:e2e:local.");

const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { autoRefreshToken: false, persistSession: false } });
const accounts = {
  manager: "manager@bloom-ops.local",
  cleaner: "housekeeping@bloom-ops.local",
  maintenance: "maintenance@bloom-ops.local",
  inactive: "inactive@bloom-ops.local",
};
const CLEANER_EMPLOYEE_ID = "20000000-0000-4000-8000-000000000002";
const WORKING_EMPLOYEE_ID = "20000000-0000-4000-8000-000000000001";
const BREAK_EMPLOYEE_ID = "20000000-0000-4000-8000-000000000005";
const DEMO_EMPLOYEE_ID = "22000000-0000-4000-8000-000000000001";
const STALE_SESSION_ID = "a2000000-0000-4000-8000-000000000004";
const WORKING_SESSION_ID = "a2000000-0000-4000-8000-000000000001";
const BREAK_SESSION_ID = "a2000000-0000-4000-8000-000000000002";
const BREAK_RECORD_ID = "a3000000-0000-4000-8000-000000000001";

function viennaDateOf(moment: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Vienna",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(moment);
}

function viennaDate(offsetDays = 0): string {
  return viennaDateOf(new Date(Date.now() + offsetDays * 86_400_000));
}

function addDaysISO(date: string, days: number): string {
  const parsed = new Date(`${date}T00:00:00Z`);
  parsed.setUTCDate(parsed.getUTCDate() + days);
  return parsed.toISOString().slice(0, 10);
}

function mondayOf(date: string): string {
  const parsed = new Date(`${date}T00:00:00Z`);
  const isoDay = parsed.getUTCDay() === 0 ? 7 : parsed.getUTCDay();
  parsed.setUTCDate(parsed.getUTCDate() - (isoDay - 1));
  return parsed.toISOString().slice(0, 10);
}

const today = viennaDate();
// The stale session opens 20h ago; its correction must stay on that same business day.
const staleStart = new Date(Date.now() - 20 * 3_600_000);
const staleDay = viennaDateOf(staleStart);
const lastMonday = (() => {
  const monday = new Date(`${mondayOf(today)}T00:00:00Z`);
  monday.setUTCDate(monday.getUTCDate() - 7);
  return monday.toISOString().slice(0, 10);
})();

async function login(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Work email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in to Bloom Ops" }).click();
}

async function loginToOverview(page: Page, email: string) {
  await login(page, email);
  await expect(page).toHaveURL(/\/overview$/);
}

async function logout(page: Page) {
  await page.locator('button[aria-label="Log out"]:visible').click();
  await expect(page).toHaveURL(/\/login$/);
}

async function noOverflow(page: Page) {
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth),
  ).toBe(true);
}

async function ensureCleanerSchedule(workDate: string) {
  const manager = createClient(SUPABASE_URL, PUBLISHABLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { error: loginError } = await manager.auth.signInWithPassword({
    email: accounts.manager,
    password: PASSWORD,
  });
  expect(loginError).toBeNull();

  const { data: existing, error: readError } = await manager
    .from("work_schedules")
    .select("id")
    .eq("employee_id", CLEANER_EMPLOYEE_ID)
    .eq("work_date", workDate)
    .eq("status", "scheduled")
    .maybeSingle();
  expect(readError).toBeNull();

  if (!existing) {
    const { error: createError } = await manager.rpc("create_work_schedule", {
      target_employee_id: CLEANER_EMPLOYEE_ID,
      target_date: workDate,
      start_local: "08:00",
      end_local: "16:00",
      break_minutes: 30,
      schedule_notes: "Playwright midnight-safe attendance fixture.",
    });
    expect(createError).toBeNull();
  }

  await manager.auth.signOut();
}

test.describe.serial("Phase 5 attendance", () => {
  test.beforeAll(async () => {
    // Build this suite's own board fixtures. Phase 1 deletes and restores every
    // employee record, which cascade-deletes attendance rows, so Phase 5 cannot rely
    // on the bootstrap fixtures surviving an earlier spec.
    const { error: demoError } = await admin.from("employees").upsert({
      id: DEMO_EMPLOYEE_ID,
      first_name: "Sofia",
      last_name: "Lang",
      email: "sofia.lang@example.test",
      department: "operations",
      job_title: "Guest Services Assistant",
      is_active: true,
      notes: "Attendance exception demo employee.",
    });
    expect(demoError).toBeNull();

    for (const employeeId of [CLEANER_EMPLOYEE_ID, WORKING_EMPLOYEE_ID, BREAK_EMPLOYEE_ID, DEMO_EMPLOYEE_ID]) {
      await admin.from("attendance_sessions").delete().eq("employee_id", employeeId);
    }
    await admin.from("work_schedules").delete().eq("employee_id", CLEANER_EMPLOYEE_ID).eq("work_date", today);

    const workingStart = new Date(Date.now() - 3 * 3_600_000);
    const breakStart = new Date(Date.now() - 20 * 60_000);
    const { error: sessionError } = await admin.from("attendance_sessions").insert([
      { id: WORKING_SESSION_ID, employee_id: WORKING_EMPLOYEE_ID, work_date: viennaDateOf(workingStart), clocked_in_at: workingStart.toISOString(), status: "open", source: "employee" },
      { id: BREAK_SESSION_ID, employee_id: BREAK_EMPLOYEE_ID, work_date: viennaDateOf(workingStart), clocked_in_at: workingStart.toISOString(), status: "on_break", source: "employee" },
      { id: STALE_SESSION_ID, employee_id: DEMO_EMPLOYEE_ID, work_date: viennaDateOf(staleStart), clocked_in_at: staleStart.toISOString(), status: "open", source: "employee" },
    ]);
    expect(sessionError).toBeNull();

    const { error: breakError } = await admin.from("attendance_breaks").insert({
      id: BREAK_RECORD_ID,
      session_id: BREAK_SESSION_ID,
      started_at: breakStart.toISOString(),
      source: "employee",
    });
    expect(breakError).toBeNull();

    // Rebuild last week's worked days and its submitted timesheet, which Phase 1's
    // employee lifecycle test also cascade-deletes.
    const { data: cleaner } = await admin
      .from("employees")
      .select("profile_id")
      .eq("id", CLEANER_EMPLOYEE_ID)
      .single();
    expect(cleaner?.profile_id).toBeTruthy();

    await admin.from("timesheets").delete().eq("employee_id", CLEANER_EMPLOYEE_ID);
    await admin.from("work_schedules").delete().eq("employee_id", CLEANER_EMPLOYEE_ID).gte("work_date", lastMonday);

    const workedDays = [0, 1].map((offset) => addDaysISO(lastMonday, offset));
    const { error: historyError } = await admin.from("attendance_sessions").insert(
      workedDays.map((date, index) => ({
        id: `a2000000-0000-4000-8000-00000000001${index}`,
        employee_id: CLEANER_EMPLOYEE_ID,
        work_date: date,
        clocked_in_at: `${date}T06:00:00.000Z`,
        clocked_out_at: `${date}T14:00:00.000Z`,
        status: "closed" as const,
        source: "employee" as const,
      })),
    );
    expect(historyError).toBeNull();

    const { error: timesheetError } = await admin.from("timesheets").insert({
      employee_id: CLEANER_EMPLOYEE_ID,
      period_start: lastMonday,
      period_end: addDaysISO(lastMonday, 6),
      status: "submitted",
      submitted_by: cleaner!.profile_id,
      submitted_at: new Date().toISOString(),
    });
    expect(timesheetError).toBeNull();
  });

  test("manager reviews the attendance board and schedules work on desktop", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await loginToOverview(page, accounts.manager);

    await page.goto("/planned/attendance");
    await expect(page).toHaveURL("/attendance");

    await expect(page.getByRole("heading", { name: "Attendance", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Today's attendance" })).toBeVisible();

    // Assert against the board rows, not the summary tiles, which reuse the same words.
    const board = page.locator(".attendance-table");
    await expect(board).toContainText("Sofia Lang");
    await expect(board.getByText("Working now", { exact: true }).first()).toBeVisible();
    await expect(board.getByText("On break", { exact: true }).first()).toBeVisible();
    await expect(board.getByText("Missing clock-out", { exact: true }).first()).toBeVisible();

    await noOverflow(page);
    await page.screenshot({ path: "test-results/acceptance/phase5-manager-board-desktop.png", fullPage: true });

    await page.getByRole("link", { name: "Schedules" }).click();
    await expect(page.getByRole("heading", { name: "Work schedules" })).toBeVisible();
    await page.getByLabel("Employee").selectOption(CLEANER_EMPLOYEE_ID);
    await page.getByLabel("Work date").fill(today);
    await page.getByLabel("Scheduled start").fill("08:00");
    await page.getByLabel("Scheduled end").fill("16:00");
    await page.getByLabel(/Unpaid break/).fill("30");
    await page.getByRole("button", { name: "Create scheduled period" }).click();
    await expect(page.getByText("Scheduled working period created.")).toBeVisible();

    // The database rejects a second overlapping period for the same employee.
    await page.getByLabel("Employee").selectOption(CLEANER_EMPLOYEE_ID);
    await page.getByLabel("Work date").fill(today);
    await page.getByRole("button", { name: "Create scheduled period" }).click();
    await expect(page.getByText("That employee already has an overlapping scheduled period.")).toBeVisible();

    await noOverflow(page);
    await page.screenshot({ path: "test-results/acceptance/phase5-manager-schedules-desktop.png", fullPage: true });
    await logout(page);
  });

  test("manager corrects a missing clock-out with a recorded reason", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await loginToOverview(page, accounts.manager);
    await page.goto(`/attendance/sessions/${STALE_SESSION_ID}`);

    await expect(page.getByRole("alert").filter({ hasText: "Missing clock-out" })).toBeVisible();
    const correctedOut = `${staleDay}T09:30`;
    await page.getByLabel("Corrected clock-out").fill(correctedOut);
    await page
      .getByLabel("Correction reason")
      .fill("Employee finished at 09:30 but the terminal was offline; confirmed with the duty manager.");
    await page.getByRole("button", { name: "Save correction" }).click();
    await expect(page.getByText("Attendance correction recorded.")).toBeVisible();

    const { data: session } = await admin
      .from("attendance_sessions")
      .select("status, source, clocked_out_at")
      .eq("id", STALE_SESSION_ID)
      .single();
    expect(session?.status).toBe("closed");
    expect(session?.source).toBe("manager_correction");

    // The original values survive in the append-only history.
    const { data: events } = await admin
      .from("attendance_events")
      .select("event_type, reason, old_data, new_data")
      .eq("session_id", STALE_SESSION_ID)
      .in("event_type", ["session_corrected", "missing_punch_resolved"]);
    expect(events?.length).toBeGreaterThan(0);
    expect(events?.[0]?.reason).toContain("terminal was offline");
    expect((events?.[0]?.old_data as { clocked_out_at: string | null })?.clocked_out_at).toBeNull();

    await expect(page.getByText("Missing punch resolved").first()).toBeVisible();
    await noOverflow(page);
    await page.screenshot({ path: "test-results/acceptance/phase5-manager-correction-desktop.png", fullPage: true });
    await logout(page);
  });

  test("employee completes the mobile clock, break, and clock-out workflow", async ({ page }) => {
    // The complete browser suite can straddle midnight in Europe/Vienna. Keep
    // both possible business dates scheduled so a correct date rollover does
    // not turn this workflow into unscheduled work midway through the test.
    const workflowDay = viennaDate();
    await ensureCleanerSchedule(workflowDay);
    await ensureCleanerSchedule(addDaysISO(workflowDay, 1));

    await page.setViewportSize({ width: 390, height: 844 });
    await loginToOverview(page, accounts.cleaner);
    await page.goto("/attendance");

    await expect(page.getByRole("heading", { name: "My work time" })).toBeVisible();
    // Scope to the clock console: the same range also appears in recent history rows.
    await expect(page.locator(".clock-facts").first()).toContainText("08:00 – 16:00");
    await expect(page.getByRole("heading", { name: "Not clocked in" })).toBeVisible();

    await page.getByRole("button", { name: "Clock in" }).click();
    await expect(page.getByText("You are clocked in.")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Working now" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Clock out" })).toBeVisible();

    await page.getByRole("button", { name: "Start break" }).click();
    await expect(page.getByText("Break started.")).toBeVisible();
    await expect(page.getByRole("heading", { name: "On break" })).toBeVisible();
    // Clocking out during a break is rejected rather than silently closing it.
    await expect(page.getByRole("button", { name: "Clock out" })).toHaveCount(0);

    await page.getByRole("button", { name: "End break" }).click();
    await expect(page.getByText("Break ended. You are back at work.")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Working now" })).toBeVisible();

    await page.getByRole("button", { name: "Clock out" }).click();
    await expect(page.getByText("You are clocked out.")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Not clocked in" })).toBeVisible();

    const { data: session } = await admin
      .from("attendance_sessions")
      .select("status, clocked_in_at, clocked_out_at")
      .eq("employee_id", CLEANER_EMPLOYEE_ID)
      .order("clocked_in_at", { ascending: false })
      .limit(1)
      .single();
    expect(session?.status).toBe("closed");
    expect(new Date(session!.clocked_out_at!).getTime()).toBeGreaterThan(new Date(session!.clocked_in_at).getTime());

    await noOverflow(page);
    await page.screenshot({ path: "test-results/acceptance/phase5-employee-clock-mobile.png", fullPage: true });
    await logout(page);
  });

  test("manager returns a submitted week, employee resubmits, and manager approves", async ({ page }) => {
    await loginToOverview(page, accounts.manager);
    await page.goto(`/attendance/timesheets?employee=${CLEANER_EMPLOYEE_ID}&period=${lastMonday}`);
    await expect(page.getByRole("heading", { name: "Scheduled versus actual" })).toBeVisible();
    // The derived weekly total must agree with the two seeded eight-hour sessions.
    await expect(page.locator(".totals-row").first()).toContainText("16h 00m");

    await page.getByLabel("Return with a reason").fill("Please confirm Tuesday's finish time before approval.");
    await page.getByRole("button", { name: "Return to employee" }).click();
    await expect(page.getByText("Timesheet returned to the employee.")).toBeVisible();
    await logout(page);

    await loginToOverview(page, accounts.cleaner);
    await page.goto(`/attendance/timesheets?period=${lastMonday}`);
    await expect(page.getByText("Please confirm Tuesday's finish time before approval.")).toBeVisible();
    await page.getByRole("button", { name: "Submit my timesheet" }).click();
    await expect(page.getByText("Timesheet submitted for approval.")).toBeVisible();
    // An employee is never offered approval controls for their own week.
    await expect(page.getByRole("button", { name: "Approve timesheet" })).toHaveCount(0);
    await logout(page);

    await loginToOverview(page, accounts.manager);
    await page.goto(`/attendance/timesheets?employee=${CLEANER_EMPLOYEE_ID}&period=${lastMonday}`);
    await page.getByRole("button", { name: "Approve timesheet" }).click();
    await expect(page.getByText("Timesheet approved.")).toBeVisible();

    const { data: sheet } = await admin
      .from("timesheets")
      .select("status")
      .eq("employee_id", CLEANER_EMPLOYEE_ID)
      .eq("period_start", lastMonday)
      .single();
    expect(sheet?.status).toBe("approved");
  });

  test("employees cannot reach manager attendance screens or a coworker record", async ({ page }) => {
    // This security journey deliberately crosses several protected routes and
    // two identities, including redirect-only pages compiled on first use.
    test.slow();
    await page.setViewportSize({ width: 390, height: 844 });
    await loginToOverview(page, accounts.cleaner);

    await page.goto("/attendance/schedules");
    await expect(page).toHaveURL(/\/access-denied$/);
    await page.goto(`/attendance/sessions/${STALE_SESSION_ID}`);
    await expect(page).toHaveURL(/\/access-denied$/);

    await page.goto("/attendance");
    await expect(page.getByRole("heading", { name: "Attendance", exact: true })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Schedules" })).toHaveCount(0);
    await logout(page);

    await login(page, accounts.inactive);
    await expect(page).toHaveURL(/\/account-disabled$/);
    await page.goto("/attendance");
    await expect(page).toHaveURL(/\/account-disabled$/);
  });

  test("attendance writes cannot bypass the workflow functions", async () => {
    const client = createClient(SUPABASE_URL, PUBLISHABLE_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    expect((await client.auth.signInWithPassword({ email: accounts.cleaner, password: PASSWORD })).error).toBeNull();

    // A coworker's attendance is invisible.
    const { data: coworker } = await client
      .from("attendance_sessions")
      .select("id")
      .eq("employee_id", DEMO_EMPLOYEE_ID);
    expect(coworker ?? []).toHaveLength(0);

    // Forging a session for another employee is refused outright.
    const forged = await client
      .from("attendance_sessions")
      .insert({ employee_id: DEMO_EMPLOYEE_ID, work_date: today, clocked_in_at: new Date().toISOString() })
      .select("id");
    expect(forged.error).not.toBeNull();

    // Rewriting one's own clock time is refused outright.
    const rewritten = await client
      .from("attendance_sessions")
      .update({ clocked_in_at: new Date(Date.now() - 7_200_000).toISOString() })
      .eq("employee_id", CLEANER_EMPLOYEE_ID)
      .select("id");
    expect(rewritten.error).not.toBeNull();

    // Approving one's own timesheet is refused by the database.
    const selfApproval = await client.rpc("review_timesheet", {
      target_employee_id: CLEANER_EMPLOYEE_ID,
      target_period: lastMonday,
      review_action: "approve",
      note: null,
    });
    expect(selfApproval.error).not.toBeNull();

    // Correcting one's own history is refused by the database.
    const selfCorrection = await client.rpc("correct_attendance_session", {
      target_session_id: STALE_SESSION_ID,
      new_clocked_in_local: `${today}T08:00`,
      new_clocked_out_local: `${today}T12:00`,
      correction_reason: "Attempting an unauthorized correction.",
    });
    expect(selfCorrection.error).not.toBeNull();

    // Attendance history cannot be rewritten.
    const history = await client.from("attendance_events").update({ reason: "rewritten" }).eq("employee_id", CLEANER_EMPLOYEE_ID).select("id");
    expect(history.error).not.toBeNull();
  });
});
