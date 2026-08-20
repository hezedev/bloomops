import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

const PASSWORD = process.env.BLOOM_OPS_TEST_PASSWORD ?? "";
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const SERVICE_ROLE_KEY = process.env.BLOOM_OPS_LOCAL_SERVICE_ROLE_KEY ?? "";
if (!PASSWORD || !SUPABASE_URL || !SERVICE_ROLE_KEY) throw new Error("Run through npm run test:e2e:local.");

const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { autoRefreshToken: false, persistSession: false } });
const accounts = {
  manager: "manager@bloom-ops.local",
  cleaner: "housekeeping@bloom-ops.local",
};

async function login(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Work email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in to Bloom Ops" }).click();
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

test.describe.serial("Operational module presentation", () => {
  test("task queue filters, drills down, and shows a workflow rail", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await login(page, accounts.manager);
    await page.goto("/tasks");
    await expect(page.getByRole("heading", { name: "Tasks", exact: true })).toBeVisible();

    const rows = page.locator("a.queue-row");
    const total = await rows.count();
    expect(total).toBeGreaterThan(0);

    // The summary strip is a filter entry point, not a decorative statistic.
    await page.getByRole("link", { name: /Review$/ }).first().click();
    await expect(page).toHaveURL("/tasks?status=review");
    const reviewCount = await rows.count();
    expect(reviewCount).toBeLessThanOrEqual(total);
    for (const row of await rows.all()) {
      await expect(row).toContainText("Waiting for review");
    }

    await page.goto("/tasks");
    const title = (await rows.first().locator("strong").first().innerText()).trim();
    await rows.first().click();
    await expect(page).toHaveURL(/\/tasks\/[0-9a-f-]{36}$/);
    await expect(page.getByRole("heading", { name: title, exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Activity" })).toBeVisible();
    await expect(page.getByText(/^Current status:/)).toBeVisible();
    await noOverflow(page);
    await logout(page);
  });

  test("housekeeping queue groups by operational state and surfaces the rework reason", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await login(page, accounts.manager);
    await page.goto("/housekeeping");
    await expect(page.getByRole("heading", { name: "Housekeeping", exact: true })).toBeVisible();

    // Groups use canonical Phase 3 states and never list a job twice.
    const groups = page.locator("section.queue-group");
    expect(await groups.count()).toBeGreaterThan(0);
    const hrefs = await page.locator("a.queue-row").evaluateAll((nodes) =>
      nodes.map((node) => (node as HTMLAnchorElement).getAttribute("href")),
    );
    expect(new Set(hrefs).size).toBe(hrefs.length);

    const rework = page.locator("section.queue-group").filter({ hasText: "Rework requested" });
    if ((await rework.count()) > 0) {
      await expect(rework.first().locator("a.queue-row").first()).toContainText("Rejected");
    }

    // The apartment leads each row rather than a generic task title.
    await expect(page.locator("a.queue-row .hk-apartment").first()).toBeVisible();
    await noOverflow(page);
    await logout(page);
  });

  test("maintenance queue makes severity and out-of-service impact visible as text", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await login(page, accounts.manager);
    await page.goto("/maintenance?impact=out_of_service");
    await expect(page.getByRole("heading", { name: "Maintenance", exact: true })).toBeVisible();

    const rows = page.locator("a.queue-row");
    expect(await rows.count()).toBeGreaterThan(0);
    for (const row of await rows.all()) {
      // Never colour alone: both severity and impact carry their own label.
      await expect(row).toContainText("Out of service");
      await expect(row.locator(".severity-flag")).toHaveCount(1);
    }

    const open = rows.filter({ hasText: "To do" }).or(rows.filter({ hasText: "In progress" }));
    if ((await open.count()) > 0) {
      await open.first().click();
      await expect(page).toHaveURL(/\/maintenance\/[0-9a-f-]{36}$/);
      // A blocking issue announces itself rather than hiding in metadata.
      await expect(page.getByText("Out of service", { exact: true }).first()).toBeVisible();
      await expect(page.locator(".oos-banner")).toBeVisible();
    }
    await noOverflow(page);
    await logout(page);
  });

  test("manager inspection offers approve and rework with the reason field", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await login(page, accounts.manager);
    await page.goto("/housekeeping?status=review");
    const rows = page.locator("a.queue-row");
    if ((await rows.count()) === 0) {
      test.skip(true, "No cleaning job is awaiting inspection in this fixture set.");
    }
    await rows.first().click();
    await expect(page).toHaveURL(/\/housekeeping\/[0-9a-f-]{36}$/);

    await expect(page.getByRole("button", { name: "Approve cleaning" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Reject for rework" })).toBeVisible();
    await expect(page.getByLabel("Actionable rework reason")).toBeVisible();
    await noOverflow(page);
    await logout(page);
  });

  test("cleaner mobile job leads with the apartment and its primary action", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await login(page, accounts.cleaner);
    await page.goto("/housekeeping");
    const rows = page.locator("a.queue-row");
    if ((await rows.count()) === 0) {
      test.skip(true, "No cleaning job is assigned in this fixture set.");
    }
    await rows.first().click();
    await expect(page).toHaveURL(/\/housekeeping\/[0-9a-f-]{36}$/);

    const card = page.locator(".action-card");
    await expect(card).toBeVisible();
    const { data: apartments } = await admin.from("apartments").select("name");
    const names = (apartments ?? []).map((row) => row.name as string);
    const cardText = await card.innerText();
    expect(names.some((name) => cardText.includes(name))).toBe(true);

    // The action a cleaner must take sits above the checklist, not below it.
    const layout = await page.evaluate(() => {
      const action = document.querySelector(".action-card") as HTMLElement | null;
      const checklist = document.querySelector(".checklist-progress, .checklist-list") as HTMLElement | null;
      if (!action) return null;
      return {
        actionTop: action.getBoundingClientRect().top + window.scrollY,
        checklistTop: checklist ? checklist.getBoundingClientRect().top + window.scrollY : Number.MAX_SAFE_INTEGER,
      };
    });
    expect(layout).not.toBeNull();
    expect(layout!.actionTop).toBeLessThan(layout!.checklistTop);
    await noOverflow(page);
  });

  test("module queues stay within the viewport on tablet and mobile", async ({ page }) => {
    await login(page, accounts.manager);
    for (const size of [
      { width: 768, height: 1024 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(size);
      for (const route of ["/tasks", "/housekeeping", "/maintenance", "/housekeeping/templates"]) {
        await page.goto(route);
        await page.waitForLoadState("networkidle");
        await noOverflow(page);
      }
    }
  });

  test("people and reporting screens stay within the viewport on tablet and mobile", async ({ page }) => {
    await login(page, accounts.manager);
    for (const size of [
      { width: 768, height: 1024 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(size);
      for (const route of ["/staff", "/attendance", "/attendance/schedules", "/reports"]) {
        await page.goto(route);
        await page.waitForLoadState("networkidle");
        await noOverflow(page);
      }
    }
  });

  test("staff directory reads as one labelled record per person and opens the record", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await login(page, accounts.manager);
    await page.goto("/staff");

    const rows = page.locator("a.queue-row");
    expect(await rows.count()).toBeGreaterThan(0);
    // The department belongs to its own column, so the name cell must not repeat it.
    const first = rows.first();
    const name = (await first.locator(".queue-primary strong").innerText()).trim();
    expect(await first.locator(".queue-primary small").count()).toBe(0);

    await first.click();
    await expect(page).toHaveURL(/\/staff\/[0-9a-f-]{36}$/);
    await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
    // The header pill is the single source of employment status on the record.
    await expect(page.getByText("Active", { exact: true })).toHaveCount(1);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/staff");
    // The summary strip is one deliberate swipe row: it scrolls, and nothing wraps.
    const strip = await page.locator(".ops-strip").evaluate((node) => {
      const stats = Array.from(node.querySelectorAll<HTMLElement>(".ops-stat"));
      return {
        scrollable: node.scrollWidth > node.clientWidth,
        rows: new Set(stats.map((stat) => stat.getBoundingClientRect().top)).size,
        count: stats.length,
      };
    });
    expect(strip.scrollable).toBe(true);
    expect(strip.rows).toBe(1);
    // Every metric can be brought fully into view by scrolling.
    const lastVisible = await page.locator(".ops-strip").evaluate(async (node) => {
      const stats = Array.from(node.querySelectorAll<HTMLElement>(".ops-stat"));
      const last = stats[stats.length - 1];
      node.scrollLeft = node.scrollWidth;
      await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
      const strip = node.getBoundingClientRect();
      const box = last.getBoundingClientRect();
      return box.left >= strip.left - 1 && box.right <= strip.right + 1;
    });
    expect(lastVisible).toBe(true);

    const stacked = await page.locator("a.queue-row").first().evaluate((row) => {
      const cells = Array.from(row.querySelectorAll<HTMLElement>(".queue-cell[data-label]"));
      return cells.map((cell) => cell.getBoundingClientRect().top);
    });
    expect(stacked.length).toBeGreaterThan(1);
    // Every labelled field takes its own line rather than flowing into a chip run.
    expect(new Set(stacked).size).toBe(stacked.length);
    await noOverflow(page);
  });

  test("attendance board labels departments and links an exception to its session", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await login(page, accounts.manager);
    await page.goto("/attendance");
    await expect(page.getByRole("heading", { name: "Today's attendance" })).toBeVisible();

    const board = page.locator(".attendance-queue-row.queue-row");
    expect(await board.count()).toBeGreaterThan(0);
    // Raw enum values must never reach the board.
    await expect(page.locator(".attendance-table")).not.toContainText("housekeeping");
    await expect(page.locator(".attendance-table")).not.toContainText("maintenance");

    const exceptionLink = page.locator("a.exception-link").first();
    if (await exceptionLink.count()) {
      await exceptionLink.click();
      await expect(page).toHaveURL(/\/attendance\/sessions\/[0-9a-f-]{36}$/);
    }
  });

  test("employee clock keeps its action in the first screen on mobile", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await login(page, accounts.cleaner);
    await page.goto("/attendance");
    await expect(page.getByRole("heading", { name: "My work time" })).toBeVisible();

    const actionBottom = await page.locator(".clock-actions button").first().evaluate((node) => {
      const box = node.getBoundingClientRect();
      return box.top + box.height;
    });
    expect(actionBottom).toBeLessThanOrEqual(844);
    await noOverflow(page);
  });

  test("timesheet review states its status once and offers both decisions", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await login(page, accounts.manager);
    const { data: employee } = await admin
      .from("employees")
      .select("id")
      .eq("email", "elena.rossi@example.test")
      .single();
    await page.goto(`/attendance/timesheets?employee=${employee?.id}`);
    await expect(page.getByRole("heading", { name: "Scheduled versus actual" })).toBeVisible();
    // The workflow panel owns the status; the header must not restate it.
    await expect(page.locator(".page-subtitle .active-pill")).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Timesheet workflow" })).toBeVisible();
  });

  test("report period controls filter, expose a custom range, and keep exports reachable", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await login(page, accounts.manager);
    await page.goto("/reports");
    await expect(page.getByRole("heading", { name: "Reports", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Export attendance CSV" })).toBeVisible();

    await page.getByRole("link", { name: "This month", exact: true }).click();
    await expect(page).toHaveURL(/preset=month/);
    await expect(page.getByRole("link", { name: "This month", exact: true })).toHaveClass(/is-active/);

    await page.getByRole("link", { name: "Custom range", exact: true }).click();
    await expect(page.getByLabel("Custom start")).toBeVisible();
    await expect(page.getByLabel("Custom end")).toBeVisible();
    // A range that has not been entered yet is not an error.
    await expect(page.locator(".notice-error")).toHaveCount(0);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/reports");
    await expect(page.getByRole("link", { name: "Export tasks CSV" })).toBeVisible();
    await noOverflow(page);
  });
});
