import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

const PASSWORD = process.env.BLOOM_OPS_TEST_PASSWORD ?? "";
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
const SERVICE_ROLE_KEY = process.env.BLOOM_OPS_LOCAL_SERVICE_ROLE_KEY ?? "";
if (!PASSWORD || !SUPABASE_URL || !PUBLISHABLE_KEY || !SERVICE_ROLE_KEY) throw new Error("Run through npm run test:e2e:local.");

const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { autoRefreshToken: false, persistSession: false } });
const accounts = { manager: "manager@bloom-ops.local", cleaner: "housekeeping@bloom-ops.local", maintenance: "maintenance@bloom-ops.local" };
const apartmentIds = ["70000000-0000-4000-8000-000000000001", "70000000-0000-4000-8000-000000000002"];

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

let workflowTaskId = "";

test.describe.serial("Phase 3 housekeeping", () => {
  test.beforeAll(async () => {
    const { data: tasks } = await admin.from("tasks").select("id").in("apartment_id", apartmentIds);
    if (tasks?.length) await admin.from("tasks").delete().in("id", tasks.map((task) => task.id));
    const { error } = await admin.from("apartments").upsert([
      { id: apartmentIds[0], name: "P3-901", apartment_type: "Studio", floor: "9", status: "occupied", notes: "Phase 3 acceptance apartment.", is_active: true },
      { id: apartmentIds[1], name: "P3-902", apartment_type: "Studio", floor: "9", status: "vacant", notes: "Phase 3 cancellation apartment.", is_active: true },
    ]);
    expect(error).toBeNull();
  });

  test("manager sees workload and creates checkout cleaning on desktop", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await login(page, accounts.manager);
    await page.goto("/planned/housekeeping");
    await expect(page).toHaveURL("/housekeeping");
    await page.goto("/housekeeping");
    await expect(page.getByRole("heading", { name: "Housekeeping", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Inspection desk" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Cleaner workload" })).toBeVisible();
    await page.screenshot({ path: "test-results/acceptance/phase3-manager-housekeeping-qa-dashboard.png", fullPage: true });
    await page.getByRole("link", { name: "+ Create cleaning job" }).click();
    await page.waitForLoadState("networkidle");
    await page.getByLabel("Cleaning type").selectOption("checkout");
    await page.getByLabel("Assigned cleaner").selectOption({ label: "Elena Rossi" });
    await page.getByLabel("Priority").selectOption("high");
    await page.getByLabel("Apartment-specific instructions").fill("Clean for the Phase 3 acceptance inspection.");
    await page.getByLabel("Apartment", { exact: true }).selectOption(apartmentIds[0]);
    await page.getByRole("button", { name: "Create cleaning job" }).click();
    await expect(page.getByRole("heading", { name: "P3-901 housekeeping" })).toBeVisible();
    workflowTaskId = new URL(page.url()).pathname.split("/").at(-1) ?? "";
    expect(workflowTaskId).toMatch(/^[0-9a-f-]{36}$/);
    await expect(page.getByText("Checkout turnover")).toBeVisible();
    const apartment = await admin.from("apartments").select("status").eq("id", apartmentIds[0]).single();
    expect(apartment.data?.status).toBe("cleaning_required");
    await noOverflow(page);
    await page.screenshot({ path: "test-results/acceptance/phase3-manager-housekeeping-desktop.png", fullPage: true });
    await logout(page);
  });

  test("cleaner completes the mobile checklist, final evidence, and inspection submission", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await login(page, accounts.cleaner);
    await page.goto("/housekeeping");
    await expect(page.getByRole("heading", { name: "My cleaning queue" })).toBeVisible();
    await page.getByRole("link", { name: /P3-901/ }).click();
    await page.getByRole("button", { name: "Start cleaning" }).click();
    await expect(page.getByText("Task work is now in progress.")).toBeVisible();

    const incompleteChecklist = page.getByRole("button", { name: /^Complete / });
    const checklistCount = await incompleteChecklist.count();
    for (let remaining = checklistCount; remaining > 0; remaining -= 1) {
      await incompleteChecklist.first().click();
      await expect(incompleteChecklist).toHaveCount(remaining - 1);
    }
    await page.getByLabel("Photo context").selectOption("final_condition");
    await page.getByLabel(/Attach an image/).setInputFiles({ name: "final-condition.png", mimeType: "image/png", buffer: Buffer.from("89504e470d0a1a0a0000000d49484452", "hex") });
    await page.getByRole("button", { name: "Upload image" }).click();
    await expect(page.getByText("Image attached.")).toBeVisible({ timeout: 15_000 });
    await page.getByRole("button", { name: "Submit for inspection" }).click();
    await expect(page.getByText("Task submitted for review.")).toBeVisible();
    const apartment = await admin.from("apartments").select("status").eq("id", apartmentIds[0]).single();
    expect(apartment.data?.status).toBe("inspection");
    await noOverflow(page);
    await page.screenshot({ path: "test-results/acceptance/phase3-cleaner-job-mobile.png", fullPage: true });
    await logout(page);
  });

  test("manager rejection returns actionable rework and cleaner resubmits", async ({ page }) => {
    await login(page, accounts.manager);
    await page.goto(`/housekeeping/${workflowTaskId}`);
    await expect(page.getByRole("heading", { name: "Room quality check" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Pass inspection & mark ready" })).toBeVisible();
    await page.screenshot({ path: "test-results/acceptance/phase3-manager-inspection-desktop.png", fullPage: true });
    await page.getByLabel("What failed inspection?").fill("Re-clean the shower glass before approval.");
    await page.getByRole("button", { name: "Fail inspection & request correction" }).click();
    await expect(page.getByRole("alert").getByText("Re-clean the shower glass before approval.")).toBeVisible();
    expect((await admin.from("apartments").select("status").eq("id", apartmentIds[0]).single()).data?.status).toBe("cleaning_required");
    await logout(page);

    await login(page, accounts.cleaner);
    await page.goto(`/housekeeping/${workflowTaskId}`);
    await expect(page.getByRole("alert").getByText("Re-clean the shower glass before approval.")).toBeVisible();
    await page.getByRole("button", { name: "Resume rework" }).click();
    await page.getByRole("button", { name: "Submit for inspection" }).click();
    await logout(page);

    await login(page, accounts.manager);
    await page.goto(`/housekeeping/${workflowTaskId}`);
    await page.getByRole("button", { name: "Pass inspection & mark ready" }).click();
    await expect(page.getByText("Task completed successfully.")).toBeVisible();
    expect((await admin.from("apartments").select("status").eq("id", apartmentIds[0]).single()).data?.status).toBe("ready");
  });

  test("maintenance cannot enter or mutate housekeeping", async ({ page }) => {
    await login(page, accounts.maintenance);
    await page.goto("/housekeeping");
    await expect(page.getByRole("heading", { name: "This area needs manager access" })).toBeVisible();
    await page.goto(`/housekeeping/${workflowTaskId}`);
    await expect(page.getByText(/This page could not be found/i)).toBeVisible();

    const client = createClient(SUPABASE_URL, PUBLISHABLE_KEY, { auth: { autoRefreshToken: false, persistSession: false } });
    expect((await client.auth.signInWithPassword({ email: accounts.maintenance, password: PASSWORD })).error).toBeNull();
    expect((await client.from("housekeeping_jobs").select("id")).data ?? []).toHaveLength(0);
    const attempt = await client.rpc("transition_housekeeping_job", { target_task_id: workflowTaskId, next_status: "in_progress", transition_note: null });
    expect(attempt.error).not.toBeNull();
  });

  test("cancelling unstarted work restores the apartment's prior status", async ({ page }) => {
    await login(page, accounts.manager);
    await page.goto("/housekeeping/new");
    await page.waitForLoadState("networkidle");
    await page.getByLabel("Apartment", { exact: true }).selectOption(apartmentIds[1]);
    await page.getByLabel("Cleaning type").selectOption("routine");
    await page.getByRole("button", { name: "Create cleaning job" }).click();
    page.once("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: "Cancel cleaning job" }).click();
    await expect(page.getByText("Task cancelled.")).toBeVisible();
    expect((await admin.from("apartments").select("status").eq("id", apartmentIds[1]).single()).data?.status).toBe("vacant");
  });
});
