import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

const PASSWORD = process.env.BLOOM_OPS_TEST_PASSWORD ?? "";
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
const SERVICE_ROLE_KEY = process.env.BLOOM_OPS_LOCAL_SERVICE_ROLE_KEY ?? "";
if (!PASSWORD || !SUPABASE_URL || !PUBLISHABLE_KEY || !SERVICE_ROLE_KEY) throw new Error("Run through npm run test:e2e:local.");

const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { autoRefreshToken: false, persistSession: false } });
const accounts = { manager: "manager@bloom-ops.local", worker: "maintenance@bloom-ops.local", housekeeper: "housekeeping@bloom-ops.local" };
const apartmentId = "90000000-0000-4000-8000-000000000001";
const REWORK_REASON = "Retest the fitting after ten more minutes under pressure.";
let taskId = "";

async function login(page: Page, email: string) {
  await page.goto("/login"); await page.getByLabel("Work email").fill(email); await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in to Bloom Ops" }).click(); await expect(page).toHaveURL(/\/overview$/);
}
async function logout(page: Page) { await page.locator('button[aria-label="Log out"]:visible').click(); await expect(page).toHaveURL(/\/login$/); }
function reworkAlert(page: Page) { return page.getByRole("alert").filter({ hasText: "Rework requested" }); }
async function noOverflow(page: Page) { expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true); }

test.describe.serial("Phase 4 maintenance", () => {
  test.beforeAll(async () => {
    const { data: linked } = await admin.from("tasks").select("id").eq("apartment_id", apartmentId);
    if (linked?.length) await admin.from("tasks").delete().in("id", linked.map((task) => task.id));
    const { error } = await admin.from("apartments").upsert({ id: apartmentId, name: "P4-901", apartment_type: "Studio", floor: "9", status: "ready", notes: "Phase 4 acceptance apartment.", is_active: true });
    expect(error).toBeNull();
  });

  test("manager triages an out-of-service issue on desktop", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 }); await login(page, accounts.manager);
    await page.goto("/planned/maintenance"); await expect(page).toHaveURL("/maintenance");
    await page.goto("/maintenance"); await expect(page.getByRole("heading", { name: "Maintenance", exact: true })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Maintenance views" })).toBeVisible();
    await page.screenshot({ path: "test-results/acceptance/phase4-manager-maintenance-workbench.png", fullPage: true });
    await page.getByRole("link", { name: "Table", exact: true }).click(); await expect(page.getByLabel("Maintenance table")).toBeVisible();
    await page.getByRole("link", { name: "Calendar", exact: true }).click(); await expect(page.getByLabel("Seven day maintenance schedule")).toBeVisible();
    await page.getByRole("link", { name: "Workload", exact: true }).click(); await expect(page.getByRole("heading", { name: "Maintenance workload" })).toBeVisible();
    await page.goto("/maintenance");
    await page.getByRole("link", { name: "+ Report issue" }).click();
    await page.getByLabel("Issue title").fill("P4 bathroom supply leak");
    await page.getByLabel("Apartment", { exact: false }).selectOption({ label: "P4-901" });
    await page.getByLabel("Location details").fill("Bathroom vanity");
    await page.getByLabel("Category").selectOption("plumbing"); await page.getByLabel("Severity").selectOption("major");
    await page.getByLabel("Task priority").selectOption("urgent"); await page.getByLabel("Operational impact").selectOption("out_of_service");
    await page.getByLabel("Assign worker").selectOption({ label: "Noah Huber" });
    await page.getByLabel("Reported problem").fill("Water is escaping from the cold supply fitting under the vanity.");
    await page.getByRole("button", { name: "Report maintenance issue" }).click();
    await expect(page.getByText("Maintenance issue reported successfully.")).toBeVisible();
    taskId = new URL(page.url()).pathname.split("/").at(-1) ?? ""; expect(taskId).toMatch(/^[0-9a-f-]{36}$/);
    await page.getByLabel("Add checklist item").fill("Pressure test repaired fitting");
    await page.getByRole("button", { name: "Add item" }).click(); await expect(page.getByText("Checklist item added.")).toBeVisible();
    expect((await admin.from("apartments").select("status").eq("id", apartmentId).single()).data?.status).toBe("maintenance");
    await expect(page.getByText("Out of service", { exact: true }).first()).toBeVisible(); await noOverflow(page);
    await page.screenshot({ path: "test-results/acceptance/phase4-manager-maintenance-desktop.png", fullPage: true }); await logout(page);
  });

  test("assigned maintenance worker diagnoses, documents, and submits on mobile", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 }); await login(page, accounts.worker); await page.goto("/maintenance");
    await expect(page.getByRole("heading", { name: "My maintenance work" })).toBeVisible();
    await page.getByRole("link", { name: /P4 bathroom supply leak/ }).click(); await page.getByRole("button", { name: "Start repair" }).click();
    await page.getByRole("button", { name: "Complete Pressure test repaired fitting" }).click();
    await page.getByLabel("Add a comment").fill("Water isolated; beginning fitting replacement.");
    await page.getByRole("button", { name: "Add comment" }).click(); await expect(page.getByText("Comment added.")).toBeVisible();
    await page.getByLabel("Diagnostic notes").fill("Compression fitting failed at the valve.");
    await page.getByLabel("Work performed").fill("Isolated water, replaced fitting, restored supply, and pressure tested.");
    await page.getByLabel("Parts / materials").fill("15 mm compression fitting");
    await page.getByLabel("Repair resolution summary").fill("Leak repaired and line remained dry during pressure test.");
    await page.getByRole("button", { name: "Save repair record" }).click(); await expect(page.getByText("Repair record saved.")).toBeVisible();
    await page.getByLabel("Photo context").selectOption("repaired_condition");
    await page.getByLabel(/Attach an image/).setInputFiles({ name: "repair.png", mimeType: "image/png", buffer: Buffer.from("89504e470d0a1a0a0000000d49484452", "hex") });
    await page.getByRole("button", { name: "Upload image" }).click(); await expect(page.getByText("Image attached.")).toBeVisible({ timeout: 15_000 });
    await page.getByRole("button", { name: "Submit for verification" }).click(); await expect(page.getByText("Task submitted for review.")).toBeVisible();
    await expect(page.getByRole("button", { name: /Verify repair and close/ })).toHaveCount(0); await noOverflow(page);
    await page.screenshot({ path: "test-results/acceptance/phase4-worker-maintenance-mobile.png", fullPage: true }); await logout(page);
  });

  test("manager rejects, worker resubmits, and manager safely restores apartment", async ({ page }) => {
    await login(page, accounts.manager); await page.goto(`/maintenance/${taskId}`);
    await page.getByLabel("Actionable rework reason").fill(REWORK_REASON);
    await page.getByRole("button", { name: "Reject for rework" }).click();
    await expect(page.getByText("Task rejected with feedback.")).toBeVisible();
    await expect(reworkAlert(page)).toHaveCount(1); await expect(reworkAlert(page)).toContainText(REWORK_REASON);
    await logout(page);
    await login(page, accounts.worker); await page.goto(`/maintenance/${taskId}`);
    await expect(reworkAlert(page)).toHaveCount(1); await expect(reworkAlert(page)).toContainText(REWORK_REASON);
    await page.getByRole("button", { name: "Resume rework" }).click();
    await expect(page.getByText("Task work is now in progress.")).toBeVisible();
    await expect(reworkAlert(page)).toHaveCount(0);
    await page.getByRole("button", { name: "Submit for verification" }).click();
    await expect(page.getByText("Task submitted for review.")).toBeVisible(); await logout(page);
    await login(page, accounts.manager); await page.goto(`/maintenance/${taskId}`);
    await page.getByRole("button", { name: "Verify repair and close" }).click(); await expect(page.getByText("Task completed successfully.")).toBeVisible();
    expect((await admin.from("apartments").select("status").eq("id", apartmentId).single()).data?.status).toBe("ready");
  });

  test("housekeeping reports from mobile without gaining maintenance controls", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 }); await login(page, accounts.housekeeper);
    await page.goto(`/maintenance/new?apartment=${apartmentId}`); await page.getByLabel("Issue title").fill("P4 loose towel rail");
    await page.getByLabel("Location details").fill("Bathroom"); await page.getByLabel("Category").selectOption("bathroom");
    await page.getByLabel("Severity").selectOption("moderate"); await page.getByLabel("Task priority").selectOption("high");
    await page.getByLabel("Reported problem").fill("The towel rail moved during cleaning and needs inspection.");
    await expect(page.getByLabel("Operational impact")).toHaveCount(0); await expect(page.getByLabel("Assign worker")).toHaveCount(0);
    await page.getByRole("button", { name: "Report maintenance issue" }).click(); await expect(page.getByText("Maintenance issue reported successfully.")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Assignment and impact" })).toHaveCount(0); await expect(page.getByRole("button", { name: "Save repair record" })).toHaveCount(0);
    await noOverflow(page); await page.screenshot({ path: "test-results/acceptance/phase4-housekeeping-report-mobile.png", fullPage: true });
  });

  test("housekeeping API cannot mutate its report", async () => {
    const client = createClient(SUPABASE_URL, PUBLISHABLE_KEY, { auth: { autoRefreshToken: false, persistSession: false } });
    expect((await client.auth.signInWithPassword({ email: accounts.housekeeper, password: PASSWORD })).error).toBeNull();
    const { data: own } = await client.from("maintenance_issues").select("id, operational_impact").order("reported_at", { ascending: false }).limit(1).single();
    expect(own?.operational_impact).toBe("none");
    const mutation = await client.from("maintenance_issues").update({ operational_impact: "out_of_service" }).eq("id", own!.id).select("id");
    expect(mutation.error).toBeNull(); expect(mutation.data).toHaveLength(0);
    expect((await admin.from("maintenance_issues").select("operational_impact").eq("id", own!.id).single()).data?.operational_impact).toBe("none");
  });
});
