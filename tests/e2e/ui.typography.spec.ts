import { expect, test, type Page } from "@playwright/test";

const PASSWORD = process.env.BLOOM_OPS_TEST_PASSWORD ?? "";
if (!PASSWORD) throw new Error("Run through npm run test:e2e:local.");
const accounts = {
  manager: "manager@bloom-ops.local",
  cleaner: "housekeeping@bloom-ops.local",
  maintenance: "maintenance@bloom-ops.local",
};
const DIR = "test-results/ui-font-review";

function viennaDate(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Vienna", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}
function mondayOf(d: string): string {
  const p = new Date(`${d}T00:00:00Z`);
  const iso = p.getUTCDay() === 0 ? 7 : p.getUTCDay();
  p.setUTCDate(p.getUTCDate() - (iso - 1));
  return p.toISOString().slice(0, 10);
}
const lastMonday = (() => {
  const m = new Date(`${mondayOf(viennaDate())}T00:00:00Z`);
  m.setUTCDate(m.getUTCDate() - 7);
  return m.toISOString().slice(0, 10);
})();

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
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
}
async function shot(page: Page, name: string) {
  await page.waitForLoadState("networkidle");
  await page.addStyleTag({ content: "nextjs-portal { display: none !important; }" });
  await noOverflow(page);
  await page.screenshot({ path: `${DIR}/${name}`, fullPage: true });
}
/** Resolved families for operational text, excluding deliberate brand display. */
async function workspaceFonts(page: Page) {
  return page.evaluate(() =>
    Array.from(document.querySelectorAll(
      "h1, h2, .queue-primary strong, .queue-cell, .clock-facts dd, .fact-grid dd, .ops-stat strong, .active-pill, button, input, select, label",
    ))
      .filter((n) => !n.closest(".brand"))
      .map((n) => getComputedStyle(n).fontFamily),
  );
}

async function workspaceTypeMetrics(page: Page) {
  return page.evaluate(() =>
    Array.from(document.querySelectorAll(
      "h1, h2, h3, p, small, .queue-primary strong, .queue-cell, .fact-grid dt, .fact-grid dd, .ops-stat strong, .active-pill, button, input, select, label",
    ))
      .filter((node) => !node.closest(".brand"))
      .filter((node) => getComputedStyle(node).display !== "none")
      .map((node) => {
        const style = getComputedStyle(node);
        return { size: Number.parseFloat(style.fontSize), weight: Number.parseInt(style.fontWeight, 10) };
      }),
  );
}

test.describe.serial("Application typography", () => {
  test("workspace resolves to Geist and the wordmark keeps its serif", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await login(page, accounts.manager);
    for (const route of [
      "/overview",
      "/apartments",
      "/tasks",
      "/housekeeping",
      "/maintenance",
      "/inventory",
      "/staff",
      "/attendance",
      "/reports",
      "/my-space",
    ]) {
      await page.goto(route);
      const fams = await workspaceFonts(page);
      expect(fams.length, `no sampled text on ${route}`).toBeGreaterThan(0);
      const serif = fams.filter((f) => /Georgia/i.test(f));
      expect(serif, `serif leaked into workspace on ${route}`).toHaveLength(0);
      const geist = fams.filter((f) => /Geist/i.test(f));
      expect(geist.length, `Geist not applied on ${route}`).toBe(fams.length);

      const metrics = await workspaceTypeMetrics(page);
      expect(metrics.length, `no type metrics sampled on ${route}`).toBeGreaterThan(0);
      expect(Math.min(...metrics.map((metric) => metric.size)), `text below 11px on ${route}`).toBeGreaterThanOrEqual(11);
      expect(
        metrics.filter((metric) => ![400, 500, 600].includes(metric.weight)),
        `unexpected font weight on ${route}`,
      ).toEqual([]);
    }
    const brand = await page.locator(".brand strong").first().evaluate((n) => getComputedStyle(n).fontFamily);
    expect(brand).toMatch(/Georgia/i);
  });

  test("native form controls inherit the application font", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await login(page, accounts.manager);
    await page.goto("/tasks/new");
    for (const sel of ["input#title", "select#priority", "textarea#instructions", "button"]) {
      const el = page.locator(sel).first();
      if (!(await el.count())) continue;
      expect(await el.evaluate((n) => getComputedStyle(n).fontFamily), sel).toMatch(/Geist/i);
    }
  });

  test("desktop captures at 1440", async ({ page }) => {
    // 8 captures plus an 8-route tablet sweep; this is capture volume, not a slow assertion.
    test.setTimeout(240_000);
    await page.setViewportSize({ width: 1440, height: 1000 });
    await login(page, accounts.manager);
    const routes: Array<[string, string]> = [
      ["/overview", "01-overview-desktop-1440.png"],
      ["/apartments", "02-apartments-desktop-1440.png"],
      ["/tasks", "03-tasks-desktop-1440.png"],
      ["/housekeeping", "04-housekeeping-desktop-1440.png"],
      ["/maintenance", "05-maintenance-desktop-1440.png"],
      ["/staff", "06-staff-desktop-1440.png"],
      ["/attendance", "07-attendance-desktop-1440.png"],
      ["/reports", "08-reports-desktop-1440.png"],
    ];
    for (const [route, file] of routes) { await page.goto(route); await shot(page, file); }
    // Tablet regression sweep at 768.
    await page.setViewportSize({ width: 768, height: 1024 });
    for (const [route] of routes) { await page.goto(route); await page.waitForLoadState("networkidle"); await noOverflow(page); }
    await logout(page);
  });

  test("mobile captures at 390", async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 390, height: 844 });
    await login(page, accounts.cleaner);
    await page.goto("/housekeeping"); await shot(page, "09-housekeeping-mobile-390.png");
    await page.goto("/attendance"); await shot(page, "11-attendance-mobile-390.png");
    await page.goto(`/attendance/timesheets?period=${lastMonday}`); await noOverflow(page);
    await logout(page);

    await login(page, accounts.maintenance);
    await page.goto("/maintenance"); await shot(page, "10-maintenance-mobile-390.png");
    await logout(page);

    await login(page, accounts.manager);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/reports"); await shot(page, "12-reports-mobile-390.png");
  });
});
