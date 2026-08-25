import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

const PASSWORD = process.env.BLOOM_OPS_TEST_PASSWORD ?? "";
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
if (!PASSWORD || !SUPABASE_URL || !PUBLISHABLE_KEY) throw new Error("Run inventory tests through npm run test:e2e:local.");

const accounts = { manager: "manager@bloom-ops.local", housekeeping: "housekeeping@bloom-ops.local" } as const;

async function login(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Work email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in to Bloom Ops" }).click();
  await expect(page).toHaveURL(/\/overview$/, { timeout: 30_000 });
}

async function noOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
}

test.describe.serial("Operational inventory", () => {
  const token = Date.now().toString().slice(-8);
  const itemName = `E2E Laundry detergent ${token}`;
  const sku = `E2E-LD-${token}`;

  test("Gertraud creates an item and records auditable stock movements", async ({ page }) => {
    test.slow();
    await page.setViewportSize({ width: 1440, height: 1000 });
    await login(page, accounts.manager);
    await page.getByRole("link", { name: "Inventory" }).click();
    await expect(page.getByRole("heading", { name: "Inventory", exact: true })).toBeVisible({ timeout: 30_000 });
    await page.locator(".page-header").getByRole("link", { name: "Stock item" }).click();
    await page.getByLabel("Item name").fill(itemName);
    await page.getByLabel("SKU").fill(sku);
    await page.getByLabel("Category").selectOption("cleaning_supplies");
    await page.getByLabel("Stock type").selectOption("consumable");
    await page.getByLabel("Counting unit").selectOption("bottle");
    await page.getByLabel("Default location").selectOption({ label: "Housekeeping store" });
    await page.getByLabel("Low-stock level").fill("10");
    await page.getByRole("button", { name: "Create item" }).click();
    await expect(page.getByRole("heading", { name: itemName })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText("Inventory item created.")).toBeVisible();

    await page.locator("#movement-quantity").fill("12");
    await page.locator("#movement-reason").fill("Initial supplier delivery");
    await page.getByRole("button", { name: "Update stock" }).click();
    await expect(page.getByText("Stock updated.")).toBeVisible();
    await expect(page.getByText("+12", { exact: true })).toBeVisible();

    await page.getByLabel("Movement").selectOption("consumed");
    await page.locator("#movement-quantity").fill("3");
    await page.locator("#movement-reason").fill("Used by housekeeping team");
    await page.getByRole("button", { name: "Update stock" }).click();
    await expect(page.getByText("-3", { exact: true })).toBeVisible();
    await expect(page.getByText("Location balance 9", { exact: true })).toBeVisible();
    await expect(page.getByText("Low stock", { exact: true })).toBeVisible();
    await noOverflow(page);

    await page.setViewportSize({ width: 390, height: 844 });
    await noOverflow(page);
    await expect(page.getByText("Initial supplier delivery")).toBeVisible();
  });

  test("staff can view active stock but cannot adjust it", async ({ page }) => {
    await login(page, accounts.housekeeping);
    await page.goto("/inventory");
    await expect(page.getByRole("heading", { name: "Inventory", exact: true })).toBeVisible();
    await expect(page.getByText(itemName, { exact: true })).toBeVisible();
    await page.getByText(itemName, { exact: true }).click();
    await expect(page.getByRole("heading", { name: itemName })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Adjust quantity" })).toHaveCount(0);
    await expect(page.getByText("Item settings")).toHaveCount(0);

    const client = createClient(SUPABASE_URL, PUBLISHABLE_KEY, { auth: { autoRefreshToken: false, persistSession: false } });
    const { error: signInError } = await client.auth.signInWithPassword({ email: accounts.housekeeping, password: PASSWORD });
    if (signInError) throw signInError;
    const id = page.url().split("/").pop() ?? "";
    const { error } = await client.rpc("adjust_inventory_stock", { target_item_id: id, selected_movement_type: "received", quantity_change: 1, movement_reason: "Unauthorized receipt" });
    expect(error).not.toBeNull();
  });
});
