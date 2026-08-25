import { expect, test, type Locator, type Page } from "@playwright/test";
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
  inactive: "inactive@bloom-ops.local",
};
const APARTMENT_ID = "60000000-0000-4000-8000-000000000001";

let criticalTaskId = "";
let overdueTaskId = "";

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

/** A labelled figure inside a dashboard panel's definition list. */
function fact(panel: Locator, label: string): Locator {
  return panel
    .locator("dl.metric-list > div, dl.clock-facts > div")
    .filter({ hasText: new RegExp(`^${label}`) });
}

/** Counts computed straight from the source tables, for reconciliation. */
async function sourceCounts() {
  const [{ data: issues }, { data: tasks }, { data: housekeeping }, { data: apartments }, { data: sessions }] =
    await Promise.all([
      admin.from("maintenance_issues").select("task_id, severity, operational_impact"),
      admin.from("tasks").select("id, status, priority, due_at, assigned_employee_id").eq("is_archived", false),
      admin.from("housekeeping_jobs").select("task_id"),
      admin.from("apartments").select("status, is_active"),
      admin.from("attendance_sessions").select("employee_id, status"),
    ]);

  const taskById = new Map((tasks ?? []).map((task) => [task.id, task]));
  const open = (status: string) => status !== "completed" && status !== "cancelled";
  const maintenanceTaskIds = new Set((issues ?? []).map((issue) => issue.task_id));
  const housekeepingTaskIds = new Set((housekeeping ?? []).map((job) => job.task_id));

  const openIssues = (issues ?? []).filter((issue) => {
    const task = taskById.get(issue.task_id);
    return task ? open(task.status) : false;
  });

  const genericTasks = (tasks ?? []).filter(
    (task) => !maintenanceTaskIds.has(task.id) && !housekeepingTaskIds.has(task.id),
  );

  return {
    criticalMaintenance: openIssues.filter((issue) => issue.severity === "critical").length,
    blockingMaintenance: openIssues.filter((issue) => issue.operational_impact === "out_of_service").length,
    openMaintenance: openIssues.length,
    apartmentsInMaintenance: (apartments ?? []).filter(
      (apartment) => apartment.is_active && apartment.status === "maintenance",
    ).length,
    genericOpen: genericTasks.filter((task) => open(task.status)).length,
    genericOverdue: genericTasks.filter(
      (task) => open(task.status) && task.due_at !== null && new Date(task.due_at) < new Date(),
    ).length,
    workingNow: (sessions ?? []).filter((session) => session.status !== "closed").length,
  };
}

test.describe.serial("Phase 6 management dashboard", () => {
  test.beforeAll(async () => {
    const { error: apartmentError } = await admin.from("apartments").upsert({
      id: APARTMENT_ID,
      name: "P6-601",
      apartment_type: "Studio",
      floor: "6",
      status: "ready",
      notes: "Phase 6 dashboard apartment.",
      is_active: true,
    });
    expect(apartmentError).toBeNull();

    const { data: existing } = await admin.from("tasks").select("id").eq("apartment_id", APARTMENT_ID);
    if (existing?.length) {
      await admin.from("tasks").delete().in("id", existing.map((task) => task.id));
    }
    await admin.from("tasks").delete().eq("title", "P6 overdue urgent task");
    await admin.from("tasks").delete().eq("title", "P6 normal visible task");

    // Fixtures are created through the same workflow functions the application uses.
    const client = createClient(SUPABASE_URL, PUBLISHABLE_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    expect((await client.auth.signInWithPassword({ email: accounts.manager, password: PASSWORD })).error).toBeNull();

    const critical = await client.rpc("create_maintenance_issue", {
      problem_title: "P6 critical riser leak",
      problem_description: "Water is escaping in the riser cupboard and the apartment cannot be let.",
      target_apartment_id: APARTMENT_ID,
      internal_location: "",
      selected_category: "plumbing",
      selected_severity: "critical",
      selected_impact: "out_of_service",
      task_priority_value: "urgent",
      assigned_maintenance_id: null,
      task_due_at: null,
      housekeeping_source_id: null,
    });
    expect(critical.error).toBeNull();
    criticalTaskId = critical.data as string;

    const overdue = await client.rpc("create_task_with_checklist", {
      task_title: "P6 overdue urgent task",
      task_instructions: "A deliberately overdue urgent task for dashboard reconciliation.",
      task_apartment_id: null,
      task_type_name: "Operations",
      task_priority_value: "urgent",
      task_assigned_employee_id: null,
      task_due_at: new Date(Date.now() - 3 * 86_400_000).toISOString(),
      checklist_descriptions: [],
    });
    expect(overdue.error).toBeNull();
    overdueTaskId = overdue.data as string;

    const normal = await client.rpc("create_task_with_checklist", {
      task_title: "P6 normal visible task",
      task_instructions: "A normal task that must be visible without becoming an exception.",
      task_apartment_id: APARTMENT_ID,
      task_type_name: "Operations",
      task_priority_value: "normal",
      task_assigned_employee_id: null,
      task_due_at: null,
      checklist_descriptions: [],
    });
    expect(normal.error).toBeNull();
  });

  test("manager dashboard aggregates reconcile with the source records", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await loginToOverview(page, accounts.manager);

    await expect(page.getByRole("heading", { name: "Management dashboard" })).toHaveCount(0);
    await expect(page.getByText("Management dashboard")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Needs attention" })).toBeVisible();

    const expected = await sourceCounts();

    const maintenancePanel = page.locator(".panel").filter({ hasText: "open issues" }).first();
    await expect(fact(maintenancePanel, "Critical")).toHaveText(`Critical${expected.criticalMaintenance}`);
    await expect(fact(maintenancePanel, "Out of service")).toHaveText(
      `Out of service${expected.blockingMaintenance}`,
    );
    await expect(fact(maintenancePanel, "Apartments in maintenance")).toHaveText(
      `Apartments in maintenance${expected.apartmentsInMaintenance}`,
    );
    await expect(maintenancePanel.getByRole("heading", { name: `${expected.openMaintenance} open issues` })).toBeVisible();

    const taskPanel = page.locator(".panel").filter({ hasText: "Manage tasks" }).first();
    await expect(taskPanel.getByRole("heading", { name: `${expected.genericOpen} open` })).toBeVisible();
    await expect(fact(taskPanel, "Overdue")).toHaveText(`Overdue${expected.genericOverdue}`);

    const recentTasks = page.locator(".dashboard-recent-tasks");
    await expect(recentTasks.getByRole("heading", { name: "Latest open tasks" })).toBeVisible();
    await expect(recentTasks.getByRole("link", { name: /P6 normal visible task/ })).toBeVisible();

    // The blocking issue moved the apartment out of service, which the apartment panel must show.
    const { data: apartment } = await admin.from("apartments").select("status").eq("id", APARTMENT_ID).single();
    expect(apartment?.status).toBe("maintenance");

    await noOverflow(page);
    await page.screenshot({ path: "test-results/acceptance/phase6-manager-dashboard-desktop.png", fullPage: true });
  });

  test("attention items link to the underlying record and status counts drill down", async ({ page }) => {
    // This scenario intentionally visits five server-rendered routes. A clean
    // `next dev` run may compile several of them on demand, so retain strict
    // per-action expectations while allowing the full journey extra time.
    test.slow();
    await page.setViewportSize({ width: 1440, height: 1000 });
    await loginToOverview(page, accounts.manager);

    const attention = page.locator(".attention-list");
    await expect(attention).toContainText("Apartment out of service");
    await expect(attention).toContainText("P6 critical riser leak");
    await expect(attention).toContainText("Task overdue");

    // The critical blocking issue is reported once, under its most important rule only.
    await expect(attention.getByRole("link", { name: "P6 critical riser leak" })).toHaveCount(1);

    await attention.getByRole("link", { name: "P6 critical riser leak" }).click();
    await expect(page).toHaveURL(`/maintenance/${criticalTaskId}`);
    await expect(page.getByRole("heading", { name: "P6 critical riser leak" })).toBeVisible();

    await page.goto("/overview");
    await attention.getByRole("link", { name: "P6 overdue urgent task" }).click();
    await expect(page).toHaveURL(`/tasks/${overdueTaskId}`);
    await expect(page.getByRole("heading", { name: "P6 overdue urgent task" })).toBeVisible();

    await page.goto("/overview");
    await page
      .getByRole("region", { name: "Apartment status summary" })
      .getByRole("link", { name: /Maintenance/ })
      .click();
    await expect(page).toHaveURL("/maintenance?impact=out_of_service");
    await expect(page.getByRole("heading", { name: "Maintenance", exact: true })).toBeVisible();

    await page.goto("/overview");
    await expect(page.getByRole("heading", { name: "Working now" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Quick actions" })).toBeVisible();
    await page.getByRole("link", { name: "Report maintenance issue" }).click();
    await expect(page).toHaveURL("/maintenance/new");
  });

  test("reports respect the selected period and export CSV", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await loginToOverview(page, accounts.manager);
    await page.getByRole("link", { name: "Reports", exact: true }).first().click();
    await expect(page).toHaveURL("/reports");
    await expect(page.getByRole("heading", { name: "Reports", exact: true })).toBeVisible();

    // Today's period must reconcile with the blocking issues actually recorded.
    const expected = await sourceCounts();
    const maintenancePanel = page.locator(".panel").filter({ hasText: "reported" }).first();
    await expect(fact(maintenancePanel, "Blocking now")).toHaveText(
      `Blocking now${expected.blockingMaintenance}`,
    );

    // The period is now a segmented control of links rather than a select.
    await page.getByRole("link", { name: "This month", exact: true }).click();
    await expect(page.locator(".page-subtitle")).toContainText("This month");

    await page.getByRole("link", { name: "Custom range", exact: true }).click();
    await page.getByLabel("Custom start").fill("2020-01-01");
    await page.getByLabel("Custom end").fill("2019-01-01");
    await page.getByRole("button", { name: "Apply period" }).click();
    await expect(page.getByRole("alert")).toContainText("start date must not be after the end date");

    const response = await page.request.get("/reports/export?report=maintenance&preset=today");
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toContain("text/csv");
    const csv = await response.text();
    expect(csv).toContain("Blocking now");
    expect(csv.split("\r\n")[0]).toBe("Metric,Value");

    await noOverflow(page);
    await page.screenshot({ path: "test-results/acceptance/phase6-manager-reports-desktop.png", fullPage: true });
    await logout(page);
  });

  test("employee overview stays personal and hides management analytics on mobile", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await loginToOverview(page, accounts.cleaner);

    await expect(page.getByRole("heading", { name: "My active work" })).toBeVisible();
    await expect(page.getByText("Housekeeping shift")).toBeVisible();
    await expect(page.getByRole("link", { name: "Open housekeeping" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Report a repair" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Needs attention" })).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Working now" })).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Quick actions" })).toHaveCount(0);
    await expect(page.locator(".attention-list")).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Reports", exact: true })).toHaveCount(0);

    await noOverflow(page);
    await page.screenshot({ path: "test-results/acceptance/phase6-employee-overview-mobile.png", fullPage: true });
    await logout(page);
  });

  test("reporting is denied to employees, inactive accounts, and anonymous requests", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await loginToOverview(page, accounts.cleaner);

    await page.goto("/reports");
    await expect(page).toHaveURL(/\/access-denied$/);

    const denied = await page.request.get("/reports/export?report=attendance&preset=today");
    expect(denied.status()).toBe(403);
    expect(await denied.text()).not.toContain("Scheduled minutes");
    await logout(page);

    await login(page, accounts.inactive);
    await expect(page).toHaveURL(/\/account-disabled$/);
    await page.goto("/reports");
    await expect(page).toHaveURL(/\/account-disabled$/);
    // The disabled experience has no application shell, so it exits via its own control.
    await page.getByRole("button", { name: "Return to sign in" }).click();
    await expect(page).toHaveURL(/\/login$/);

    await page.goto("/reports");
    await expect(page).toHaveURL(/\/login$/);
    const anonymous = await page.request.get("/reports/export?report=attendance&preset=today");
    expect(anonymous.status()).toBe(403);
  });

  test("no completed phase still advertises a planned placeholder", async ({ page }) => {
    await loginToOverview(page, accounts.manager);

    for (const [placeholder, live] of [
      ["/planned/tasks", "/tasks"],
      ["/planned/housekeeping", "/housekeeping"],
      ["/planned/maintenance", "/maintenance"],
      ["/planned/attendance", "/attendance"],
    ] as const) {
      await page.goto(placeholder);
      await expect(page).toHaveURL(live);
      await expect(page.getByText("is planned, not simulated")).toHaveCount(0);
    }

    // Settings is genuinely unbuilt, so its placeholder must remain honest.
    await page.goto("/planned/settings");
    await expect(page).toHaveURL("/planned/settings");
    await expect(page.getByText("is planned, not simulated")).toBeVisible();
  });
});
