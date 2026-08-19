import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

const PASSWORD = process.env.BLOOM_OPS_TEST_PASSWORD ?? "";
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
const SERVICE_ROLE_KEY = process.env.BLOOM_OPS_LOCAL_SERVICE_ROLE_KEY ?? "";

if (!PASSWORD || !SUPABASE_URL || !PUBLISHABLE_KEY || !SERVICE_ROLE_KEY) {
  throw new Error("Run acceptance tests through npm run test:e2e:local.");
}

const accounts = {
  manager: "manager@bloom-ops.local",
  housekeeping: "housekeeping@bloom-ops.local",
  maintenance: "maintenance@bloom-ops.local",
};

const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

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

async function assertNoHorizontalOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
}

let workflowTaskId = "";

test.describe.serial("Phase 2 task management", () => {
  test.beforeAll(async () => {
    const { data: tasks } = await admin.from("tasks").select("id").in("title", ["P2 Acceptance Task", "P2 Cancellation Task"]);
    if (tasks?.length) {
      const { error } = await admin.from("tasks").delete().in("id", tasks.map((task) => task.id));
      expect(error).toBeNull();
    }
  });

  test("manager creates, edits, reassigns, filters, and monitors a task on desktop", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await login(page, accounts.manager);
    await page.goto("/tasks");
    await expect(page.getByRole("heading", { name: "Tasks", exact: true })).toBeVisible();
    await page.getByRole("link", { name: "+ Create task", exact: true }).click();
    await page.getByLabel("Task title").fill("P2 Acceptance Task");
    await page.getByLabel("Task type / category").fill("Operations");
    await page.getByLabel("Priority").selectOption("high");
    await page.getByLabel("Apartment").selectOption({ label: "A-101" });
    await page.getByLabel("Assignee").selectOption({ label: "Elena Rossi · housekeeping" });
    await page.getByLabel("Instructions").fill("Complete the two required steps and submit the work for review.");
    await page.getByLabel(/Checklist/).fill("Confirm arrival supplies\nRecord final condition");
    await page.getByRole("button", { name: "Create task" }).click();
    await expect(page.getByRole("heading", { name: "P2 Acceptance Task" })).toBeVisible();
    workflowTaskId = new URL(page.url()).pathname.split("/").at(-1) ?? "";
    expect(workflowTaskId).toMatch(/^[0-9a-f-]{36}$/);
    await expect(page.getByText("Elena Rossi", { exact: true })).toBeVisible();
    await expect(page.getByText("2/2 complete")).not.toBeVisible();

    await page.getByRole("link", { name: "Edit / reassign" }).click();
    await page.getByLabel("Assignee").selectOption({ label: "Noah Huber · maintenance" });
    await page.getByLabel("Priority").selectOption("urgent");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByText("Noah Huber", { exact: true })).toBeVisible();
    await page.getByRole("link", { name: "Edit / reassign" }).click();
    await page.getByLabel("Assignee").selectOption({ label: "Elena Rossi · housekeeping" });
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByText("Elena Rossi", { exact: true })).toBeVisible();

    await page.goto("/tasks?q=P2+Acceptance&priority=urgent");
    await expect(page.getByRole("link", { name: /P2 Acceptance Task/ })).toBeVisible();
    await assertNoHorizontalOverflow(page);
    await page.screenshot({ path: "test-results/acceptance/phase2-manager-tasks-desktop.png", fullPage: true });
    await logout(page);
  });

  test("assigned employee uses the complete mobile workflow with checklist, comment, and image", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await login(page, accounts.housekeeping);
    await page.goto("/tasks");
    await expect(page.getByRole("heading", { name: "My tasks", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: /P2 Acceptance Task/ })).toBeVisible();
    await page.getByRole("link", { name: /P2 Acceptance Task/ }).click();
    await expect(page.getByRole("heading", { name: "P2 Acceptance Task" })).toBeVisible();
    await page.getByRole("button", { name: "Start task" }).click();
    await expect(page.getByText("Task work is now in progress.")).toBeVisible();

    await page.getByRole("button", { name: "Complete Confirm arrival supplies" }).click();
    await page.getByRole("button", { name: "Complete Record final condition" }).click();
    await page.getByLabel("Add a comment").fill("Both operational steps are complete.");
    await page.getByRole("button", { name: "Add comment" }).click();
    await expect(page.getByText("Comment added.")).toBeVisible();

    await page.getByLabel(/Attach an image/).setInputFiles({
      name: "acceptance-photo.png",
      mimeType: "image/png",
      buffer: Buffer.from("89504e470d0a1a0a0000000d49484452", "hex"),
    });
    await page.getByRole("button", { name: "Upload image" }).click();
    await expect(page.getByText("Image attached.")).toBeVisible();
    await expect(page.getByText("acceptance-photo.png")).toBeVisible();

    await page.getByRole("button", { name: "Submit for review" }).click();
    await expect(page.getByText("Task submitted for review.")).toBeVisible();
    await assertNoHorizontalOverflow(page);
    await page.screenshot({ path: "test-results/acceptance/phase2-employee-task-mobile.png", fullPage: true });
    await logout(page);
  });

  test("restricted users cannot browse, reassign, or navigate to administrative task actions", async ({ page }) => {
    await login(page, accounts.maintenance);
    await page.goto(`/tasks/${workflowTaskId}`);
    await expect(page.getByText(/This page could not be found/i)).toBeVisible();
    await page.goto("/tasks/new");
    await expect(page.getByRole("heading", { name: "This area needs manager access" })).toBeVisible();
    await page.goto(`/tasks/${workflowTaskId}/edit`);
    await expect(page.getByRole("heading", { name: "This area needs manager access" })).toBeVisible();
    await logout(page);

    const employeeClient = createClient(SUPABASE_URL, PUBLISHABLE_KEY, { auth: { autoRefreshToken: false, persistSession: false } });
    const { error: loginError } = await employeeClient.auth.signInWithPassword({ email: accounts.housekeeping, password: PASSWORD });
    expect(loginError).toBeNull();
    const { data: noah } = await admin.from("employees").select("id").eq("email", "noah.huber@example.test").single();
    const { error: abuseError } = await employeeClient.from("tasks").update({ assigned_employee_id: noah?.id }).eq("id", workflowTaskId);
    expect(abuseError).not.toBeNull();
    const anonymousClient = createClient(SUPABASE_URL, PUBLISHABLE_KEY, { auth: { autoRefreshToken: false, persistSession: false } });
    const { data: anonymousTasks, error: anonymousError } = await anonymousClient.from("tasks").select("id");
    expect(anonymousTasks ?? []).toHaveLength(0);
    expect(anonymousError).not.toBeNull();
  });

  test("manager rejects, employee resumes, and manager completes with immutable history", async ({ page }) => {
    await login(page, accounts.manager);
    await page.goto(`/tasks/${workflowTaskId}`);
    await page.getByLabel("Rejection reason").fill("Please confirm the final condition once more.");
    await page.getByRole("button", { name: "Reject work" }).click();
    await expect(page.getByText("Task rejected with feedback.")).toBeVisible();
    await expect(page.getByText("Please confirm the final condition once more.")).toBeVisible();
    await logout(page);

    await login(page, accounts.housekeeping);
    await page.goto(`/tasks/${workflowTaskId}`);
    await expect(page.getByText("Please confirm the final condition once more.")).toBeVisible();
    await page.getByRole("button", { name: "Resume work" }).click();
    await page.getByRole("button", { name: "Submit for review" }).click();
    await logout(page);

    await login(page, accounts.manager);
    await page.goto(`/tasks/${workflowTaskId}`);
    await page.getByRole("button", { name: "Approve and complete" }).click();
    await expect(page.getByText("Task completed successfully.")).toBeVisible();
    await expect(page.getByText("Task completed", { exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Edit / reassign" })).not.toBeVisible();
  });

  test("manager can create and cancel a separate task safely", async ({ page }) => {
    await login(page, accounts.manager);
    await page.goto("/tasks/new");
    await page.getByLabel("Task title").fill("P2 Cancellation Task");
    await page.getByLabel("Task type / category").fill("Operations");
    await page.getByRole("button", { name: "Create task" }).click();
    page.once("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: "Cancel task" }).click();
    await expect(page.getByText("Task cancelled.")).toBeVisible();
    // The status pill appears in both the page header and the action card.
    await expect(page.getByText("Cancelled", { exact: true }).first()).toBeVisible();
  });
});
