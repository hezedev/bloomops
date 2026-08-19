import { expect, test, type Page } from "@playwright/test";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const PASSWORD = process.env.BLOOM_OPS_TEST_PASSWORD ?? "";
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
const SERVICE_ROLE_KEY = process.env.BLOOM_OPS_LOCAL_SERVICE_ROLE_KEY ?? "";

if (!PASSWORD || !SUPABASE_URL || !PUBLISHABLE_KEY || !SERVICE_ROLE_KEY) {
  throw new Error("Run acceptance tests through npm run test:e2e:local.");
}

const accounts = {
  owner: "owner@bloom-ops.local",
  manager: "manager@bloom-ops.local",
  housekeeping: "housekeeping@bloom-ops.local",
  maintenance: "maintenance@bloom-ops.local",
  inactive: "inactive@bloom-ops.local",
} as const;

let admin: SupabaseClient;

async function login(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Work email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in to Bloom Ops" }).click();
  await expect(page).not.toHaveURL(/\/login$/);
}

async function logout(page: Page) {
  await page.locator('button[aria-label="Log out"]:visible').click();
  await expect(page).toHaveURL(/\/login$/);
}

async function publicClient(email: string) {
  const client = createClient(SUPABASE_URL, PUBLISHABLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { error } = await client.auth.signInWithPassword({ email, password: PASSWORD });
  if (error) throw error;
  return client;
}

async function assertNoHorizontalOverflow(page: Page) {
  const dimensions = await page.evaluate(() => ({
    viewport: window.innerWidth,
    document: document.documentElement.scrollWidth,
  }));
  expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport + 1);
}

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  await admin.from("apartments").delete().like("name", "E2E-%");
  await admin.from("employees").delete().like("email", "%@e2e.bloom-ops.local");
});

test("logged-out access, missing registration, and invalid credentials are safe", async ({ page }) => {
  await page.goto("/overview");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("link", { name: /register|sign up/i })).toHaveCount(0);

  await page.getByLabel("Work email").fill(accounts.owner);
  await page.getByLabel("Password").fill("definitely-not-the-password");
  await page.getByRole("button", { name: "Sign in to Bloom Ops" }).click();
  await expect(page.locator(".notice-error")).toContainText("email or password is incorrect");
  await expect(page).toHaveURL(/\/login$/);

  const signup = await page.goto("/signup");
  expect(signup?.status()).toBe(404);

  const anonymousResponse = await page.request.get(
    `${SUPABASE_URL}/rest/v1/apartments?select=id`,
    { headers: { apikey: PUBLISHABLE_KEY } },
  );
  expect([401, 403]).toContain(anonymousResponse.status());
});

test("owner/admin completes apartment and staff CRUD lifecycle", async ({ page }) => {
  await login(page, accounts.owner);
  await expect(page).toHaveURL(/\/overview$/);
  await expect(page.getByText("Owner / Admin").first()).toBeVisible();

  await page.goto("/apartments");
  await expect(page.getByRole("heading", { name: "Apartments" })).toBeVisible();
  await page.getByRole("link", { name: /Add apartment/ }).click();
  await page.getByLabel("Apartment number or name").fill("E2E-901");
  await page.getByLabel("Apartment type").fill("Acceptance suite");
  await page.getByLabel("Floor").fill("9");
  await page.getByLabel("Operational status").selectOption("vacant");
  await page.getByLabel(/Notes/).fill("Created by local browser acceptance.");
  await page.getByRole("button", { name: "Create apartment" }).click();
  await expect(page.getByRole("heading", { name: "E2E-901" })).toBeVisible();

  await page.getByRole("link", { name: "Edit record" }).click();
  await page.getByLabel("Apartment type").fill("Acceptance edited");
  await page.getByLabel("Operational status").selectOption("ready");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Acceptance edited")).toBeVisible();

  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Deactivate" }).click();
  await expect(page.getByText("Inactive", { exact: true })).toBeVisible();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Reactivate" }).click();
  await expect(page.getByText("Active", { exact: true })).toBeVisible();

  await page.goto("/staff");
  await page.getByRole("link", { name: /Add employee/ }).click();
  await page.getByLabel("First name").fill("E2E");
  await page.getByLabel("Last name").fill("Employee");
  await page.getByLabel(/Email/).fill("owner-flow@e2e.bloom-ops.local");
  await page.getByLabel("Department").selectOption("operations");
  await page.getByLabel("Job title").fill("Acceptance Coordinator");
  await page.getByRole("button", { name: "Create employee" }).click();
  await expect(page.getByRole("heading", { name: "E2E Employee" })).toBeVisible();

  await page.getByRole("link", { name: "Edit record" }).click();
  await page.getByLabel("Job title").fill("Acceptance Lead");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Acceptance Lead")).toBeVisible();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Deactivate" }).click();
  await expect(page.getByText("Inactive", { exact: true })).toBeVisible();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Reactivate" }).click();
  await expect(page.getByText("Active", { exact: true })).toBeVisible();

  await logout(page);
  await page.goto("/apartments");
  await expect(page).toHaveURL(/\/login$/);
});

test("manager can manage allowed records but protected identity fields reject abuse", async ({ page }) => {
  await login(page, accounts.manager);
  await expect(page.getByText("Manager").first()).toBeVisible();

  await page.goto("/apartments");
  await page.getByRole("link", { name: /E2E-901/ }).click();
  await page.getByRole("link", { name: "Edit record" }).click();
  await page.getByLabel(/Notes/).fill("Manager-approved operational note.");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Manager-approved operational note.")).toBeVisible();

  await page.goto("/staff");
  await page.getByRole("link", { name: /E2E Employee/ }).click();
  await page.getByRole("link", { name: "Edit record" }).click();
  await expect(page.locator('[name="role"]')).toHaveCount(0);
  await expect(page.locator('[name="profile_id"]')).toHaveCount(0);
  await page.getByLabel(/Phone/).fill("+43 555 0199");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("+43 555 0199")).toBeVisible();

  const manager = await publicClient(accounts.manager);
  const { data: authData } = await manager.auth.getUser();
  const { error: roleError } = await manager
    .from("profiles")
    .update({ role: "owner_admin" })
    .eq("id", authData.user?.id ?? "");
  expect(roleError).not.toBeNull();

  const { data: ownerProfile, error: ownerError } = await manager
    .from("profiles")
    .select("id")
    .eq("role", "owner_admin")
    .single();
  expect(ownerError).toBeNull();
  const { error: linkError } = await manager
    .from("employees")
    .update({ profile_id: ownerProfile?.id })
    .eq("email", "owner-flow@e2e.bloom-ops.local");
  expect(linkError).not.toBeNull();
  await manager.auth.signOut();
});

for (const restricted of [
  { role: "Housekeeping", email: accounts.housekeeping, heading: "Helen Housekeeping", employeeEmail: "elena.rossi@example.test" },
  { role: "Maintenance", email: accounts.maintenance, heading: "Mateo Maintenance", employeeEmail: "noah.huber@example.test" },
]) {
  test(`${restricted.role} receives read-only apartments and only their employee record`, async ({ page }) => {
    await login(page, restricted.email);
    await expect(page.getByText(restricted.role).first()).toBeVisible();
    await page.goto("/apartments");
    await expect(page.getByRole("heading", { name: "Apartments" })).toBeVisible();
    await expect(page.getByRole("link", { name: /Add apartment/ })).toHaveCount(0);
    await page.locator(".apartment-grid a.apartment-card").first().click();
    await expect(page.getByRole("link", { name: "Edit record" })).toHaveCount(0);

    await page.goto("/apartments/new");
    await expect(page).toHaveURL(/\/access-denied$/);
    await page.goto("/staff/new");
    await expect(page).toHaveURL(/\/access-denied$/);
    await page.goto("/staff");
    await expect(page).toHaveURL(/\/access-denied$/);

    await page.goto("/my-profile");
    await expect(page.getByRole("heading", { name: restricted.heading })).toBeVisible();
    await expect(page.getByText(restricted.employeeEmail)).toBeVisible();
    await expect(page.getByText("Application access")).toBeVisible();

    const restrictedClient = await publicClient(restricted.email);
    const { data: ownRecords, error: ownError } = await restrictedClient
      .from("employees")
      .select("first_name, last_name");
    expect(ownError).toBeNull();
    expect(ownRecords).toHaveLength(1);
    const { error: insertError } = await restrictedClient.from("apartments").insert({
      name: `E2E-${restricted.role}`,
      apartment_type: "Forbidden",
      floor: "0",
      status: "vacant",
      notes: null,
      is_active: true,
    });
    expect(insertError).not.toBeNull();
    await restrictedClient.auth.signOut();
  });
}

test("inactive Auth user reaches disabled experience and remains outside protected routes", async ({ page }) => {
  await login(page, accounts.inactive);
  await expect(page).toHaveURL(/\/account-disabled$/);
  await expect(page.getByRole("heading", { name: "This account is inactive" })).toBeVisible();
  await page.goto("/overview");
  await expect(page).toHaveURL(/\/account-disabled$/);
  await page.getByRole("button", { name: "Return to sign in" }).click();
  await expect(page).toHaveURL(/\/login$/);
});

test("validation, empty apartment, and empty staff states are reachable", async ({ page }) => {
  await login(page, accounts.owner);
  await page.goto("/apartments/new");
  await page.getByRole("button", { name: "Create apartment" }).click();
  await expect(page.locator(".notice-error")).toContainText("Check the highlighted fields");

  // Phase 3 seed jobs intentionally protect their apartments. Remove disposable
  // local work first so this foundation-level empty-state check remains valid.
  const { error: taskCleanupError } = await admin.from("tasks").delete().neq("id", "00000000-0000-0000-0000-000000000000");
  expect(taskCleanupError).toBeNull();

  const { data: apartments, error: apartmentReadError } = await admin.from("apartments").select("*");
  expect(apartmentReadError).toBeNull();
  try {
    const { error } = await admin.from("apartments").delete().neq("id", "00000000-0000-0000-0000-000000000000");
    expect(error).toBeNull();
    await page.goto("/apartments");
    await expect(page.getByRole("heading", { name: "No apartment records yet" })).toBeVisible();
  } finally {
    if (apartments?.length) {
      const { error } = await admin.from("apartments").insert(apartments);
      expect(error).toBeNull();
    }
  }

  const { data: employees, error: employeeReadError } = await admin.from("employees").select("*");
  expect(employeeReadError).toBeNull();
  try {
    const { error } = await admin.from("employees").delete().neq("id", "00000000-0000-0000-0000-000000000000");
    expect(error).toBeNull();
    await page.goto("/staff");
    await expect(page.getByRole("heading", { name: "No employee records yet" })).toBeVisible();
  } finally {
    if (employees?.length) {
      const { error } = await admin.from("employees").insert(employees);
      expect(error).toBeNull();
    }
  }
});

test("desktop pages fit at 1440px and produce acceptance screenshots", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/login");
  await assertNoHorizontalOverflow(page);
  await page.screenshot({ path: "test-results/acceptance/desktop-login.png", fullPage: true });
  await login(page, accounts.owner);

  const routes = [
    ["/overview", /^Good (morning|afternoon|evening|to see you), /],
    ["/apartments", "Apartments"],
    ["/apartments/new", "Add an apartment"],
    ["/staff", "Staff"],
    ["/staff/new", "Add an employee"],
  ] as const;
  for (const [route, heading] of routes) {
    await page.goto(route);
    await expect(page.getByRole("heading", { name: heading })).toBeVisible();
    await assertNoHorizontalOverflow(page);
  }
  await page.goto("/overview");
  await expect(page.locator(".sidebar")).toBeVisible();
  await page.screenshot({ path: "test-results/acceptance/desktop-overview.png", fullPage: true });
  await page.goto("/staff");
  await page.screenshot({ path: "test-results/acceptance/desktop-staff.png", fullPage: true });

  await page.getByRole("link", { name: /E2E Employee/ }).click();
  await assertNoHorizontalOverflow(page);
  await page.getByRole("link", { name: "Edit record" }).click();
  await expect(page.getByRole("heading", { name: /Edit E2E Employee/ })).toBeVisible();
  await assertNoHorizontalOverflow(page);
});

test("mobile pages and navigation remain usable at 390px", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/login");
  await assertNoHorizontalOverflow(page);
  await page.screenshot({ path: "test-results/acceptance/mobile-login.png", fullPage: true });
  await login(page, accounts.owner);

  const routes = [
    ["/overview", /^Good (morning|afternoon|evening|to see you), /],
    ["/apartments", "Apartments"],
    ["/apartments/new", "Add an apartment"],
    ["/staff", "Staff"],
    ["/staff/new", "Add an employee"],
  ] as const;
  for (const [route, heading] of routes) {
    await page.goto(route);
    await expect(page.getByRole("heading", { name: heading })).toBeVisible();
    await assertNoHorizontalOverflow(page);
  }
  await page.goto("/overview");
  await expect(page.locator(".mobile-nav-wrap")).toBeVisible();
  await expect(page.locator(".mobile-header")).toBeVisible();
  await page.screenshot({ path: "test-results/acceptance/mobile-overview.png", fullPage: true });
  await page.goto("/apartments");
  await page.screenshot({ path: "test-results/acceptance/mobile-apartments.png", fullPage: true });

  await page.locator(".apartment-grid a.apartment-card").first().click();
  await assertNoHorizontalOverflow(page);
  await page.getByRole("link", { name: "Edit record" }).click();
  await expect(page.getByRole("heading", { name: /^Edit / })).toBeVisible();
  await assertNoHorizontalOverflow(page);
  await page.goto("/staff");
  await expect(page.getByRole("heading", { name: "Staff" })).toBeVisible();
  await page.locator(".data-table a.table-row").first().click();
  await assertNoHorizontalOverflow(page);
  await page.getByRole("link", { name: "Edit record" }).click();
  await expect(page.getByRole("heading", { name: /^Edit / })).toBeVisible();
  await assertNoHorizontalOverflow(page);
  await page.screenshot({ path: "test-results/acceptance/mobile-staff-form.png", fullPage: true });
});
