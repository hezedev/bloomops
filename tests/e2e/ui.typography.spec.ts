import { expect, test, type Page } from "@playwright/test";

const PASSWORD = process.env.BLOOM_OPS_TEST_PASSWORD ?? "";
if (!PASSWORD) throw new Error("Run through npm run test:e2e:local.");
const accounts = { manager: "manager@bloom-ops.local", cleaner: "housekeeping@bloom-ops.local" };
const DIR = "test-results/ui-typography-review";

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
async function noOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
}
/** Resolved font family of every operational value on the page. */
async function valueFonts(page: Page) {
  return page.evaluate(() =>
    Array.from(document.querySelectorAll(".clock-facts dd, .fact-grid dd, .ops-stat strong, .distribution-value"))
      .map((n) => ({ text: (n.textContent ?? "").trim().slice(0, 22), font: getComputedStyle(n).fontFamily })),
  );
}
async function shot(page: Page, name: string) {
  await page.waitForLoadState("networkidle");
  await page.addStyleTag({ content: "nextjs-portal { display: none !important; }" });
  await noOverflow(page);
  await page.screenshot({ path: `${DIR}/${name}`, fullPage: true });
}

test.describe.serial("Typography consistency", () => {
  test("reports desktop and mobile use sans values", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await login(page, accounts.manager);
    await page.goto("/reports");
    await expect(page.getByRole("heading", { name: "Reports", exact: true })).toBeVisible();

    const fonts = await valueFonts(page);
    expect(fonts.length).toBeGreaterThan(0);
    const serif = fonts.filter((f) => /Georgia|serif/i.test(f.font) && !/sans-serif/i.test(f.font));
    if (serif.length) console.log("SERIF LEAK:", JSON.stringify(serif.slice(0, 8)));
    expect(serif, "no operational value may render serif").toHaveLength(0);

    await shot(page, "01-reports-desktop-1440.png");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/reports");
    await shot(page, "02-reports-mobile-390.png");
  });

  test("attendance manager board uses sans values", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await login(page, accounts.manager);
    await page.goto("/attendance");
    await expect(page.getByRole("heading", { name: "Today's attendance" })).toBeVisible();
    const serif = (await valueFonts(page)).filter((f) => /Georgia/i.test(f.font));
    expect(serif).toHaveLength(0);
    await shot(page, "03-attendance-manager-desktop-1440.png");
  });

  test("employee timesheet mobile uses sans values", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await login(page, accounts.cleaner);
    await page.goto(`/attendance/timesheets?period=${lastMonday}`);
    const serif = (await valueFonts(page)).filter((f) => /Georgia/i.test(f.font));
    if (serif.length) console.log("SERIF LEAK:", JSON.stringify(serif.slice(0, 8)));
    expect(serif).toHaveLength(0);
    await shot(page, "04-timesheet-employee-mobile-390.png");
  });

  test("the Bloom wordmark keeps its serif face", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await login(page, accounts.manager);
    const brand = await page.locator(".brand strong").first().evaluate((n) => getComputedStyle(n).fontFamily);
    expect(brand).toMatch(/Georgia/i);
  });
});
