import { expect, test, type Page } from "@playwright/test";

const PASSWORD = process.env.BLOOM_OPS_TEST_PASSWORD ?? "";
if (!PASSWORD) throw new Error("Run through npm run test:e2e:local.");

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

test.describe.serial("Redesign shell and apartment board", () => {
  test("apartment board filters by status and drills into a record", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await login(page, accounts.manager);
    await page.goto("/apartments");
    await expect(page.getByRole("heading", { name: "Apartments" })).toBeVisible();

    const cards = page.locator(".apartment-grid a.apartment-card");
    const total = await cards.count();
    expect(total).toBeGreaterThan(0);

    const filters = page.getByRole("group", { name: "Filter by operational status" });
    await filters.getByRole("button", { name: /^Maintenance/ }).click();
    const filtered = await cards.count();
    expect(filtered).toBeGreaterThan(0);
    expect(filtered).toBeLessThan(total);
    // Every visible card carries the textual status label, never colour alone.
    for (const card of await cards.all()) {
      await expect(card).toContainText("Maintenance");
    }

    await filters.getByRole("button", { name: /^All/ }).click();
    await expect(cards).toHaveCount(total);

    const name = (await cards.first().locator("strong").first().innerText()).trim();
    await cards.first().click();
    await expect(page).toHaveURL(/\/apartments\/[0-9a-f-]{36}$/);
    await expect(page.getByRole("heading", { name })).toBeVisible();

    await noOverflow(page);
    await page.goto("/apartments");
    await page.screenshot({ path: "test-results/acceptance/redesign-apartments-1440.png", fullPage: true });
    await page.goto("/overview");
    await expect(page.getByRole("heading", { name: "Needs attention" })).toBeVisible();
    await noOverflow(page);
    await page.screenshot({ path: "test-results/acceptance/redesign-overview-1440.png", fullPage: true });

    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto("/apartments");
    await expect(page.getByRole("heading", { name: "Apartments" })).toBeVisible();
    await noOverflow(page);
    await page.screenshot({ path: "test-results/acceptance/redesign-apartments-768.png", fullPage: true });
    await logout(page);
  });

  test("mobile apartment filters stay on one swipeable row", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await login(page, accounts.manager);
    await page.goto("/apartments");
    await expect(page.getByRole("heading", { name: "Apartments" })).toBeVisible();

    const segmented = page.locator(".segmented");
    const layout = await segmented.evaluate((element) => {
      const tops = [...element.querySelectorAll("button")].map((button) => (button as HTMLElement).offsetTop);
      return {
        rows: new Set(tops).size,
        scrollable: element.scrollWidth > element.clientWidth,
        segments: tops.length,
      };
    });
    expect(layout.segments).toBeGreaterThan(4);
    // A single row that scrolls, rather than wrapping across several lines.
    expect(layout.rows).toBe(1);
    expect(layout.scrollable).toBe(true);

    await noOverflow(page);
    await page.screenshot({ path: "test-results/acceptance/redesign-apartments-390.png", fullPage: true });
    await logout(page);
  });

  test("management mobile navigation offers four destinations plus More", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await login(page, accounts.manager);

    const bar = page.locator(".mobile-nav-wrap");
    await expect(bar.locator(".app-nav > *")).toHaveCount(5);
    for (const label of ["Overview", "Apartments", "Tasks", "Attendance"]) {
      await expect(bar.getByRole("link", { name: label })).toBeVisible();
    }

    const more = bar.getByRole("button", { name: "More" });
    await expect(more).toHaveAttribute("aria-expanded", "false");
    await expect(bar.getByRole("menu")).toHaveCount(0);

    await more.click();
    await expect(more).toHaveAttribute("aria-expanded", "true");
    const menu = bar.getByRole("menu", { name: "More destinations" });
    await expect(menu).toBeVisible();
    for (const label of ["Housekeeping", "Maintenance", "Staff", "Reports", "Settings"]) {
      await expect(menu.getByRole("menuitem", { name: new RegExp(label) })).toBeVisible();
    }
    await noOverflow(page);
    await page.screenshot({ path: "test-results/acceptance/redesign-more-menu-390.png", fullPage: false });

    // Escape closes the menu without navigating.
    await page.keyboard.press("Escape");
    await expect(bar.getByRole("menu")).toHaveCount(0);
    await expect(page).toHaveURL(/\/overview$/);

    // Navigating from the menu closes it and marks More as the active area.
    await more.click();
    await menu.getByRole("menuitem", { name: /Housekeeping/ }).click();
    await expect(page).toHaveURL(/\/housekeeping$/);
    await expect(bar.getByRole("menu")).toHaveCount(0);
    await expect(bar.getByRole("button", { name: "More" })).toHaveClass(/is-active/);

    await page.goto("/overview");
    await expect(page.getByRole("heading", { name: "Needs attention" })).toBeVisible();
    await noOverflow(page);
    await page.screenshot({ path: "test-results/acceptance/redesign-overview-390.png", fullPage: true });
    await logout(page);
  });

  test("employee More menu never exposes management destinations", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await login(page, accounts.cleaner);

    const bar = page.locator(".mobile-nav-wrap");
    await expect(bar.locator(".app-nav > *")).toHaveCount(5);
    await expect(bar.getByRole("link", { name: "Staff" })).toHaveCount(0);
    await expect(bar.getByRole("link", { name: "Reports" })).toHaveCount(0);

    await bar.getByRole("button", { name: "More" }).click();
    const menu = bar.getByRole("menu", { name: "More destinations" });
    await expect(menu.getByRole("menuitem", { name: /Housekeeping/ })).toBeVisible();
    await expect(menu.getByRole("menuitem", { name: /My profile/ })).toBeVisible();
    await expect(menu.getByRole("menuitem", { name: /Staff/ })).toHaveCount(0);
    await expect(menu.getByRole("menuitem", { name: /Reports/ })).toHaveCount(0);

    // Server-side authorization still governs, not menu contents.
    await page.goto("/reports");
    await expect(page).toHaveURL(/\/access-denied$/);
    await noOverflow(page);
  });

  test("bottom navigation never covers the end of a page", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await login(page, accounts.manager);

    for (const route of ["/overview", "/apartments"]) {
      await page.goto(route);
      await page.waitForLoadState("networkidle");
      const clear = await page.evaluate(() => {
        const bar = document.querySelector(".mobile-nav-wrap") as HTMLElement | null;
        const shell = document.querySelector(".page-shell") as HTMLElement | null;
        if (!bar || !shell) return null;
        window.scrollTo(0, document.body.scrollHeight);
        const shellBottom = shell.getBoundingClientRect().bottom;
        return shellBottom <= bar.getBoundingClientRect().top;
      });
      expect(clear).toBe(true);
      await noOverflow(page);
    }
  });
});
