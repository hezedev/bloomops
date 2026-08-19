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
});
