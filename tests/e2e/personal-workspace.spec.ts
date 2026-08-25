import { expect, test, type Page } from "@playwright/test";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const PASSWORD = process.env.BLOOM_OPS_TEST_PASSWORD ?? "";
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
const SERVICE_ROLE_KEY = process.env.BLOOM_OPS_LOCAL_SERVICE_ROLE_KEY ?? "";

if (!PASSWORD || !SUPABASE_URL || !PUBLISHABLE_KEY || !SERVICE_ROLE_KEY) {
  throw new Error("Run personal workspace tests through npm run test:e2e:local.");
}

const accounts = {
  manager: "manager@bloom-ops.local",
  housekeeping: "housekeeping@bloom-ops.local",
} as const;

let admin: SupabaseClient;
let managerId = "";

async function login(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Work email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in to Bloom Ops" }).click();
  await expect(page).toHaveURL(/\/overview$/);
}

async function publicClient(email: string) {
  const client = createClient(SUPABASE_URL, PUBLISHABLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { error } = await client.auth.signInWithPassword({ email, password: PASSWORD });
  if (error) throw error;
  return client;
}

async function noOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
}

test.describe.serial("Private personal workspace", () => {
  test.beforeAll(async () => {
    admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    if (error) throw error;
    managerId = data.users.find((user) => user.email === accounts.manager)?.id ?? "";
    if (!managerId) throw new Error("The local manager account is unavailable.");
    const { error: cleanupError } = await admin.from("personal_todos").delete().eq("owner_id", managerId);
    if (cleanupError) throw cleanupError;
  });

  test.afterAll(async () => {
    if (managerId) await admin.from("personal_todos").delete().eq("owner_id", managerId);
  });

  test("Gertraud manages company and personal to-dos in her private space", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await login(page, accounts.manager);
    await page.getByRole("link", { name: "My space" }).click();
    await expect(page).toHaveURL(/\/my-space$/);
    await expect(page.getByRole("heading", { name: "Gertraud's space" })).toBeVisible();
    await expect(page.getByText("Other managers and staff cannot see these items.")).toBeVisible();
    await noOverflow(page);

    await page.getByLabel("What needs doing?").fill("Review September staffing plan");
    await page.getByLabel("Area").selectOption("company");
    await page.getByLabel("Notes").fill("Check weekend coverage before the team meeting.");
    await page.getByRole("button", { name: "Add to my list" }).click();
    await expect(page.getByText("To-do added to your private list.")).toBeVisible();
    await expect(page.getByText("Review September staffing plan", { exact: true })).toBeVisible();
    await expect(page.getByRole("article").filter({ hasText: "Review September staffing plan" }).getByText("Company", { exact: true })).toBeVisible();

    await page.getByLabel("What needs doing?").fill("Book dentist appointment");
    await page.getByLabel("Area").selectOption("personal");
    await page.getByRole("button", { name: "Add to my list" }).click();
    await expect(page.getByText("Book dentist appointment", { exact: true })).toBeVisible();
    await expect(page.getByRole("article").filter({ hasText: "Book dentist appointment" }).getByText("Personal", { exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Complete Review September staffing plan" }).click();
    await expect(page.getByRole("button", { name: "Reopen Review September staffing plan" })).toBeVisible();

    page.once("dialog", (dialog) => dialog.accept());
    await page.getByRole("article").filter({ hasText: "Book dentist appointment" }).getByRole("button", { name: "Delete" }).click();
    await expect(page.getByText("Book dentist appointment", { exact: true })).toHaveCount(0);

    await page.setViewportSize({ width: 390, height: 844 });
    await noOverflow(page);
    await expect(page.getByRole("button", { name: "Reopen Review September staffing plan" })).toBeVisible();
  });

  test("staff cannot enter or query a manager's personal space", async ({ page }) => {
    await login(page, accounts.housekeeping);
    await expect(page.getByRole("link", { name: "My space" })).toHaveCount(0);
    await page.goto("/my-space");
    await expect(page).toHaveURL(/\/access-denied$/);

    const housekeeping = await publicClient(accounts.housekeeping);
    const { data, error } = await housekeeping.from("personal_todos").select("id, title");
    expect(error).toBeNull();
    expect(data).toEqual([]);
    const { error: insertError } = await housekeeping.from("personal_todos").insert({
      owner_id: (await housekeeping.auth.getUser()).data.user?.id ?? "",
      title: "Attempted private item",
      notes: null,
      scope: "personal",
      due_on: null,
      is_completed: false,
    });
    expect(insertError).not.toBeNull();
  });
});
